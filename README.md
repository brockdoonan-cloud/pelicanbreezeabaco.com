# Pelican Breeze — Marsh Harbour, Abaco

Website source for Pelican Breeze, a three-bedroom tiny home in Marsh Harbour, Abaco, The Bahamas.

## Property details
- Three queen beds (one downstairs, two upstairs); sleeps up to six
- One indoor bathroom with shower
- Enclosed outdoor shower and toilet
- Air conditioning and backup generator
- Pool access, ice machine, and private marina dock access
- USD $700 per night; seven-night minimum
- Separate $500 refundable security deposit

## Deployment
Static website files are served from the repository root. Vercel serverless functions live in `/api`.

Set `STRIPE_SECRET_KEY` in the Vercel project's environment variables before enabling live checkout. The booking flow collects the rental subtotal plus the refundable deposit and verifies payment status after Stripe returns the guest to the site.

Requested dates remain subject to owner confirmation; the current implementation does not reserve inventory or automatically confirm availability.
