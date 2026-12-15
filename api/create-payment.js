
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { user_id, days = 365 } = req.body || {};

    if (!user_id) {
      return res.status(400).json({ error: "Missing user_id" });
    }

    if (![180, 365].includes(Number(days))) {
      return res.status(400).json({ error: "Invalid subscription period" });
    }

    const franchiseKey = process.env.ARCANE_VPN_KEY;
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!franchiseKey || !supabaseUrl || !supabaseKey) {
      console.error("Missing server environment variables");
      return res.status(500).json({ error: "Server configuration error" });
    }

    // Создаём платёж в Remnawave
    const response = await fetch(
      "https://arcane.makhkets.ru/panel/api/v1/payments",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${franchiseKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          user_id,
          days: Number(days)
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json(data);
    }

    if (!data.transaction_id || !data.payment_url) {
      console.error("Invalid payment response:", data);
      return res.status(502).json({
        error: "Invalid payment response"
      });
    }

    // Сохраняем платёж в Supabase
    const dbResponse = await fetch(
      `${supabaseUrl.replace(/\/$/, "")}/rest/v1/contest_payments`,
      {
        method: "POST",
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal"
        },
        body: JSON.stringify({
          transaction_id: String(data.transaction_id),
          telegram_user_id: String(user_id),
          days: Number(days),
          amount_kopecks: Number(data.amount_kopecks),
          status: "pending"
        })
      }
    );

    if (!dbResponse.ok) {
      const dbError = await dbResponse.text();
      console.error("Supabase save error:", dbError);
      console.error("Unrecorded transaction:", data.transaction_id);

      return res.status(500).json({
        error: "Payment created but could not be recorded. Contact support."
      });
    }

    return res.status(200).json(data);

  } catch (error) {
    console.error("Payment server error:", error);

    return res.status(500).json({
      error: "Payment server error"
    });
  }
}
