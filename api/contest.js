
import crypto from "crypto";

function verifyTelegramData(initData, botToken) {
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");

  if (!hash || !/^[a-f0-9]{64}$/i.test(hash)) return null;

  const authDate = Number(params.get("auth_date"));

  if (!authDate || Date.now() / 1000 - authDate > 86400) {
    return null;
  }

  const entries = [...params.entries()]
    .filter(([key]) => key !== "hash")
    .sort(([a], [b]) => a.localeCompare(b));

  const dataCheckString = entries
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secretKey = crypto
    .createHmac("sha256", "WebAppData")
    .update(botToken)
    .digest();

  const expectedHash = crypto
    .createHmac("sha256", secretKey)
    .update(dataCheckString)
    .digest();

  const receivedHash = Buffer.from(hash, "hex");

  if (
    expectedHash.length !== receivedHash.length ||
    !crypto.timingSafeEqual(expectedHash, receivedHash)
  ) {
    return null;
  }

  try {
    return JSON.parse(params.get("user"));
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, "");
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!botToken || !supabaseUrl || !supabaseKey) {
      return res.status(500).json({ error: "Server configuration error" });
    }

    const { initData } = req.body || {};

    if (typeof initData !== "string" || !initData) {
      return res.status(401).json({ error: "Telegram authorization required" });
    }

    const user = verifyTelegramData(initData, botToken);

    if (!user || !Number.isSafeInteger(user.id)) {
      return res.status(401).json({ error: "Invalid Telegram authorization" });
    }

    const headers = {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`
    };

    const participantUrl = new URL(
      `${supabaseUrl}/rest/v1/contest_participants`
    );

    participantUrl.searchParams.set(
      "select",
      "id,participant_number,created_at"
    );
    participantUrl.searchParams.set(
      "telegram_user_id",
      `eq.${user.id}`
    );
    participantUrl.searchParams.set("limit", "1");

    const participantResponse = await fetch(participantUrl, { headers });

    if (!participantResponse.ok) {
      throw new Error("Could not load participant");
    }

    const participants = await participantResponse.json();
    const participant = participants[0];

    if (!participant) {
      return res.status(200).json({
        participant: false,
        tickets: [],
        ticket_count: 0
      });
    }

    const ticketsUrl = new URL(
      `${supabaseUrl}/rest/v1/contest_tickets`
    );

    ticketsUrl.searchParams.set(
      "select",
      "ticket_code,created_at"
    );
    ticketsUrl.searchParams.set(
      "participant_id",
      `eq.${participant.id}`
    );
    ticketsUrl.searchParams.set("order", "created_at.asc");

    const ticketsResponse = await fetch(ticketsUrl, { headers });

    if (!ticketsResponse.ok) {
      throw new Error("Could not load tickets");
    }

    const tickets = await ticketsResponse.json();

    return res.status(200).json({
      participant: true,
      participant_number: participant.participant_number,
      participant_created_at: participant.created_at,
      ticket_count: tickets.length,
      tickets
    });

  } catch (error) {
    console.error("Contest API error:", error);

    return res.status(500).json({
      error: "Could not load contest data"
    });
  }
}
