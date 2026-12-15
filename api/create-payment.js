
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
      return res.status(400).json({
        error: "Invalid subscription period"
      });
    }

    const franchiseKey = process.env.ARCANE_VPN_KEY;

    if (!franchiseKey) {
      console.error("Missing ARCANE_VPN_KEY");
      return res.status(500).json({
        error: "Server configuration error"
      });
    }

    // Создаём платёж через API провайдера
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
      console.error("Payment provider error:", data);
      return res.status(response.status).json(data);
    }

    if (!data.transaction_id || !data.payment_url) {
      console.error("Invalid payment response:", data);
      return res.status(502).json({
        error: "Invalid payment response"
      });
    }

    // Возвращаем данные платежа приложению
    return res.status(200).json(data);

  } catch (error) {
    console.error("Payment server error:", error);

    return res.status(500).json({
      error: "Payment server error"
    });
  }
}
