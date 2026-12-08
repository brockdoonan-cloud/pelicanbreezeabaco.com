import { checkCalendarAvailability, calendarConfigured } from '../lib/google-calendar.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!process.env.STRIPE_SECRET_KEY) return res.status(503).json({ error: 'Secure checkout is not configured yet. Please contact the owner.' });
  try {
    const { arrival, departure, guests, name, contact, message } = req.body || {};
    if (!arrival || !departure || !name || !contact) return res.status(400).json({ error: 'Please complete all required fields.' });
    const start = new Date(`${arrival}T12:00:00Z`);
    const end = new Date(`${departure}T12:00:00Z`);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return res.status(400).json({ error: 'Please enter valid dates.' });
    const nights = Math.round((end - start) / 86400000);
    const today = new Date(); today.setUTCHours(0,0,0,0);
    if (nights < 7 || start < today) return res.status(400).json({ error: 'A minimum seven-night stay is required, and arrival must be in the future.' });
    if (Number(guests) < 1 || Number(guests) > 6) return res.status(400).json({ error: 'Maximum occupancy is six guests.' });
    if (calendarConfigured()) {
      try {
        const availability = await checkCalendarAvailability(arrival, departure);
        if (!availability.available) return res.status(409).json({ error: 'Those dates are already booked. Please choose different dates.' });
      } catch (calendarError) {
        console.error('Google Calendar checkout check failed:', calendarError.message);
        return res.status(503).json({ error: 'We could not confirm availability right now. Please try again shortly or contact the owner.' });
      }
    }
    const rentalCents = nights * 70000;
    const cleaningCents = 20000;
    const bookingFeeCents = Math.round((rentalCents + cleaningCents) * 0.03);
    const form = new URLSearchParams();
    form.set('mode', 'payment');
    form.set('success_url', 'https://pelicanbreezeabaco.com/?payment=success&session_id={CHECKOUT_SESSION_ID}');
    form.set('cancel_url', 'https://pelicanbreezeabaco.com/?payment=cancelled#booking');
    form.set('billing_address_collection', 'auto');
    form.set('phone_number_collection[enabled]', 'true');
    form.set('line_items[0][quantity]', '1');
    form.set('line_items[0][price_data][currency]', 'usd');
    form.set('line_items[0][price_data][unit_amount]', String(rentalCents));
    form.set('line_items[0][price_data][product_data][name]', `Pelican Breeze rental — ${nights} nights`);
    form.set('line_items[0][price_data][product_data][description]', `${arrival} to ${departure} · ${guests} guest(s) · $700 per night`);
    form.set('line_items[1][quantity]', '1');
    form.set('line_items[1][price_data][currency]', 'usd');
    form.set('line_items[1][price_data][unit_amount]', '50000');
    form.set('line_items[1][price_data][product_data][name]', 'Refundable security deposit');
    form.set('line_items[1][price_data][product_data][description]', 'USD $500 refundable after checkout, subject to property inspection and rental agreement');
    form.set('line_items[2][quantity]', '1');
    form.set('line_items[2][price_data][currency]', 'usd');
    form.set('line_items[2][price_data][unit_amount]', String(cleaningCents));
    form.set('line_items[2][price_data][product_data][name]', 'Cleaning fee');
    form.set('line_items[2][price_data][product_data][description]', 'One-time cleaning fee');
    form.set('line_items[3][quantity]', '1');
    form.set('line_items[3][price_data][currency]', 'usd');
    form.set('line_items[3][price_data][unit_amount]', String(bookingFeeCents));
    form.set('line_items[3][price_data][product_data][name]', '3% booking fee');
    form.set('line_items[3][price_data][product_data][description]', '3% of the rental subtotal plus cleaning fee');
    form.set('metadata[property]', 'Pelican Breeze');
    form.set('metadata[arrival]', arrival);
    form.set('metadata[departure]', departure);
    form.set('metadata[nights]', String(nights));
    form.set('metadata[guests]', String(guests));
    form.set('metadata[guest_name]', String(name).slice(0, 200));
    form.set('metadata[guest_contact]', String(contact).slice(0, 200));
    form.set('metadata[guest_message]', String(message || '').slice(0, 450));
    form.set('metadata[rental_amount_cents]', String(rentalCents));
    form.set('metadata[cleaning_fee_cents]', String(cleaningCents));
    form.set('metadata[booking_fee_cents]', String(bookingFeeCents));
    form.set('metadata[refundable_deposit_cents]', '50000');
    const stripeResponse = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString()
    });
    const session = await stripeResponse.json();
    if (!stripeResponse.ok) {
      console.error('Stripe checkout creation failed:', session.error?.type || stripeResponse.status);
      return res.status(502).json({ error: 'Stripe could not start checkout. Please try again or contact the owner.' });
    }
    return res.status(200).json({ url: session.url });
  } catch (error) {
    console.error('Checkout error:', error);
    return res.status(500).json({ error: 'Something went wrong starting checkout. Please contact the owner.' });
  }
}
