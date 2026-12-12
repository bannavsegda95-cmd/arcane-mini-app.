
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({
      error: 'Method not allowed'
    });
  }

  const userId = String(req.query.user_id || '');

  if (!/^\d+$/.test(userId)) {
    return res.status(400).json({
      error: 'Некорректный Telegram ID'
    });
  }

  const apiKey = process.env.ARCANE_VPN_KEY?.trim();

  if (!apiKey) {
    return res.status(500).json({
      error: 'API key is not configured'
    });
  }

  try {
    const url =
      `https://arcane.makhkets.ru/panel/api/v1/customers/${encodeURIComponent(userId)}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json'
      }
    });

    const raw = await response.text();

    let data;

    try {
      data = JSON.parse(raw);
    } catch {
      console.error('ARCANE API returned non-JSON response. Status:', response.status);

      return res.status(502).json({
        error: 'VPN-сервер вернул некорректный ответ'
      });
    }

    if (!response.ok) {
      console.error('ARCANE API error:', response.status, data);

      return res.status(response.status).json({
        error: data.error || 'Ошибка VPN API',
        upstream_status: response.status
      });
    }

    return res.status(200).json(data);

  } catch (error) {
    console.error('Account API error:', error);

    return res.status(502).json({
      error: 'Не удалось связаться с VPN-сервером'
    });
  }
}
