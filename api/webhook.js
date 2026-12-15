
import crypto from "crypto";

export const config = {
  api: {
    bodyParser: false
  }
};

async function readRawBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const secret = process.env.FRANCHISE_WEBHOOK_SECRET;
    const apiKey = process.env.ARCANE_VPN_KEY;
    const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, "");
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!secret || !apiKey || !supabaseUrl || !supabaseKey) {
      return res.status(500).json({ error: "Server configuration error" });
    }

    // Проверяем подпись исходного тела
    const rawBody = await readRawBody(req);
    const signature = req.headers["x-franchise-signature"];

    if (
      typeof signature !== "string" ||
      !/^[a-f0-9]{64}$/i.test(signature)
    ) {
      return res.status(401).json({ error: "Invalid signature" });
    }

    const expected = crypto
      .createHmac("sha256", secret)
      .update(rawBody)
      .digest();

    const received = Buffer.from(signature, "hex");

    if (!crypto.timingSafeEqual(expected, received)) {
      return res.status(401).json({ error: "Invalid signature" });
    }

    // Проверяем JSON уведомления
    JSON.parse(rawBody.toString("utf8"));

    // Ищем платежи, которые ещё не обработаны
    const query = new URLSearchParams({
      select: "transaction_id,telegram_user_id,days,amount_kopecks,status",
      "status": "in.(pending,confirmed)",
      "processed_at": "is.null",
      limit: "1000"
    });

    const listResponse = await fetch(
      `${supabaseUrl}/rest/v1/contest_payments?${query}`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`
        }
      }
    );

    if (!listResponse.ok) {
      throw new Error("Could not load pending payments");
    }

    const payments = await listResponse.json();
    let processed = 0;

    // Проверяем каждый платёж непосредственно через Remnawave
    for (const row of payments) {
      const paymentResponse = await fetch(
        `https://arcane.makhkets.ru/panel/api/v1/payments/${encodeURIComponent(row.transaction_id)}`,
        {
          headers: {
            Authorization: `Bearer ${apiKey}`,
            Accept: "application/json"
          }
        }
      );

      if (!paymentResponse.ok) continue;

      const payment = await paymentResponse.json();

      if (
        payment.status !== "confirmed" ||
        String(payment.user_id) !== String(row.telegram_user_id) ||
        Number(payment.amount_kopecks) !== Number(row.amount_kopecks)
      ) {
        continue;
      }

      // Сначала отмечаем платёж подтверждённым
      const updateResponse = await fetch(
        `${supabaseUrl}/rest/v1/contest_payments?transaction_id=eq.${encodeURIComponent(row.transaction_id)}`,
        {
          method: "PATCH",
          headers: {
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            status: "confirmed",
            confirmed_at: new Date().toISOString()
          })
        }
      );

      if (!updateResponse.ok) continue;

      // Начисляем билеты через защищённую SQL-функцию
      const ticketResponse = await fetch(
        `${supabaseUrl}/rest/v1/rpc/process_contest_payment`,
        {
          method: "POST",
          headers: {
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            p_transaction_id: row.transaction_id,
            p_telegram_user_id: Number(row.telegram_user_id),
            p_days: Number(row.days),
            p_username: null
          })
        }
      );

      if (ticketResponse.ok) {
        processed++;
      } else {
        console.error(
          "Ticket processing failed:",
          row.transaction_id,
          await ticketResponse.text()
        );
      }
    }

    return res.status(200).json({
      success: true,
      processed
    });

  } catch (error) {
    console.error("Webhook error:", error);

    return res.status(500).json({
      error: "Webhook processing failed"
    });
  }
}
