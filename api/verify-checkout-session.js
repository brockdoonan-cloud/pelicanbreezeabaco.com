export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const id = String(req.query?.session_id || '');
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(id) || !process.env.STRIPE_SECRET_KEY) return res.status(400).json({ paid: false });
  try {
    const response = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}` }
    });
    if (!response.ok) return res.status(200).json({ paid: false });
    const session = await response.json();
    return res.status(200).json({ paid: session.payment_status === 'paid' });
  } catch (error) {
    console.error('Checkout verification failed:', error);
    return res.status(200).json({ paid: false });
  }
}
