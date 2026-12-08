import { createSign } from 'node:crypto';

const SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
let cachedToken = null;

function getServiceAccount() {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const calendarId = process.env.GOOGLE_CALENDAR_ID;
  if (!raw && !calendarId) return null;
  if (!raw || !calendarId) throw new Error('Google Calendar credentials are incomplete.');
  let account;
  try { account = JSON.parse(raw); } catch { throw new Error('Google service account JSON is invalid.'); }
  if (!account.client_email || !account.private_key) throw new Error('Google service account JSON is missing its email or private key.');
  return { account, calendarId };
}

async function getAccessToken(account) {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;
  const now = Math.floor(Date.now() / 1000);
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const unsigned = encode({ alg: 'RS256', typ: 'JWT' }) + '.' + encode({
    iss: account.client_email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600
  });
  const signer = createSign('RSA-SHA256');
  signer.update(unsigned);
  const assertion = unsigned + '.' + signer.sign(account.private_key, 'base64url');
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    })
  });
  const result = await response.json();
  if (!response.ok || !result.access_token) throw new Error('Google Calendar authentication failed.');
  cachedToken = { value: result.access_token, expiresAt: Date.now() + Number(result.expires_in || 3600) * 1000 };
  return cachedToken.value;
}

function localMidnight(date, timeZone) {
  const [year, month, day] = date.split('-').map(Number);
  const target = Date.UTC(year, month - 1, day);
  let guess = target;
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  });
  for (let i = 0; i < 3; i++) {
    const parts = Object.fromEntries(fmt.formatToParts(new Date(guess)).map(p => [p.type, p.value]));
    const represented = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
    guess += target - represented;
  }
  return new Date(guess).toISOString();
}

export function calendarConfigured() {
  return Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_JSON || process.env.GOOGLE_CALENDAR_ID);
}

export async function checkCalendarAvailability(arrival, departure) {
  const setup = getServiceAccount();
  if (!setup) return { configured: false, available: null };
  const accessToken = await getAccessToken(setup.account);
  const response = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      timeMin: localMidnight(arrival, 'America/Nassau'),
      timeMax: localMidnight(departure, 'America/Nassau'),
      timeZone: 'America/Nassau',
      items: [{ id: setup.calendarId }]
    })
  });
  const result = await response.json();
  if (!response.ok) {
    console.error('Google Calendar availability request failed:', response.status, result.error?.status || '');
    throw new Error('Google Calendar availability could not be checked.');
  }
  const calendar = result.calendars?.[setup.calendarId];
  if (!calendar) throw new Error('Google Calendar did not return availability for the reservations calendar.');
  return { configured: true, available: !(calendar.errors?.length) && calendar.busy.length === 0 };
}
