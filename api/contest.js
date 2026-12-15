
import crypto from "crypto";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  let stage = "initialization";

  try {
    const { initData } = req.body || {};

    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!botToken || !supabaseUrl || !supabaseKey) {
      return res.status(500).json({
        error: "Missing environment variables",
        stage
      });
    }

    stage = "telegram_validation";

    if (!initData) {
      return res.status(401).json({ error: "Missing Telegram data" });
    }

    const params = new URLSearchParams(initData);
    const receivedHash = params.get("hash");

    if (!receivedHash) {
      return res.status(401).json({ error: "Invalid Telegram data" });
    }

    params.delete("hash");

    const dataCheckString = [...params.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${value}`)
      .join("\n");

    const secretKey = crypto
      .createHmac("sha256", "WebAppData")
      .update(botToken)
      .digest();

    const calculatedHash = crypto
      .createHmac("sha256", secretKey)
      .update(dataCheckString)
      .digest("hex");

    const received = Buffer.from(receivedHash, "hex");
    const calculated = Buffer.from(calculatedHash, "hex");

    if (
      received.length !== calculated.length ||
      !crypto.timingSafeEqual(received, calculated)
    ) {
      return res.status(401).json({
        error: "Telegram verification failed"
      });
    }

    const authDate = Number(params.get("auth_date"));

    if (!authDate || Date.now() / 1000 - authDate > 86400) {
      return res.status(401).json({
        error: "Telegram data expired"
      });
    }

    const user = JSON.parse(params.get("user") || "{}");

    if (!user.id) {
      return res.status(401).json({ error: "User not found" });
    }

    const baseUrl = supabaseUrl.replace(/\/$/, "");

    const headers = {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`
    };

    // Поиск участника
    stage = "participant_query";

    const participantUrl = new URL(
      `${baseUrl}/rest/v1/contest_participants`
    );

    participantUrl.searchParams.set("telegram_user_id", `eq.${user.id}`);
    participantUrl.searchParams.set("select", "id,participant_number");

    const participantResponse = await fetch(participantUrl, { headers });
    const participantText = await participantResponse.text();

    if (!participantResponse.ok) {
      console.error("Supabase participant error:", participantText);

      return res.status(500).json({
        error: "Supabase participant query failed",
        stage,
        status: participantResponse.status,
        details: participantText.slice(0, 1000)
      });
    }

    const participants = JSON.parse(participantText);
    const participant = participants[0];

    if (!participant) {
      return res.status(200).json({
        participant: false,
        participant_number: null,
        ticket_count: 0,
        tickets: []
      });
    }

    // Загрузка билетов
    stage = "tickets_query";

    const ticketsUrl = new URL(
      `${baseUrl}/rest/v1/contest_tickets`
    );

    ticketsUrl.searchParams.set(
      "participant_id",
      `eq.${participant.id}`
    );
    ticketsUrl.searchParams.set("select", "ticket_code");
    ticketsUrl.searchParams.set("order", "created_at.asc");

    const ticketsResponse = await fetch(ticketsUrl, { headers });
    const ticketsText = await ticketsResponse.text();

    if (!ticketsResponse.ok) {
      console.error("Supabase tickets error:", ticketsText);

      return res.status(500).json({
        error: "Supabase tickets query failed",
        stage,
        status: ticketsResponse.status,
        details: ticketsText.slice(0, 1000)
      });
    }

    const tickets = JSON.parse(ticketsText);

    return res.status(200).json({
      participant: true,
      participant_number: participant.participant_number,
      ticket_count: tickets.length,
      tickets
    });

  } catch (error) {
    console.error("Contest API error:", stage, error);

    return res.status(500).json({
      error: "Contest API failed",
      stage,
      details: error.message
    });
  }
}
