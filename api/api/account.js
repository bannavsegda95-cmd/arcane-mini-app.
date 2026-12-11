
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({
      error: 'Method not allowed'
    });
  }

  const userId = req.query.user_id;

  if (!userId || !/^\d+$/.test(String(userId))) {
    return res.status(400).json({
      error: 'Некорректный Telegram ID'
    });
  }

  const apiKey = process.env.ARCANE_VPN_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: 'API key is not configured'
    });
  }

  try {
    const response = await fetch(
      `https://arcane.makhkets.ru/panel/api/v1/customers/${userId}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: 'application/json'
        }
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error || 'Не удалось получить данные клиента'
      });
    }

    return res.status(200).json(data);

  } catch (error) {
    return res.status(500).json({
      error: 'Ошибка соединения с VPN API'
    });
  }
}
