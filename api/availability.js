import { checkCalendarAvailability } from '../lib/google-calendar.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const { arrival, departure } = req.query || {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(arrival || '') || !/^\d{4}-\d{2}-\d{2}$/.test(departure || '')) {
    return res.status(400).json({ error: 'Choose valid arrival and departure dates.' });
  }
  try {
    const result = await checkCalendarAvailability(arrival, departure);
    return res.status(200).json(result);
  } catch (error) {
    console.error('Availability check error:', error.message);
    return res.status(503).json({ error: 'Calendar availability is temporarily unavailable. Please contact the owner.' });
  }
}
