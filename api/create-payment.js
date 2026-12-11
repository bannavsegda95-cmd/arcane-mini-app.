export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { user_id, days = 365 } = req.body || {};

    if (!user_id) {
      return res.status(400).json({ error: 'Missing user_id' });
    }

    const response = await fetch(
      'https://arcane.makhkets.ru/panel/api/v1/payments',
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.ARCANE_VPN_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ user_id, days })
      }
    );

    const data = await response.json();

    return res.status(response.status).json(data);
  } catch (error) {
    return res.status(500).json({ error: 'Payment server error' });
  }
}