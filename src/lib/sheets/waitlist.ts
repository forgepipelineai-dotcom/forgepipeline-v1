/**
 * Google Sheets — Waitlist tab writer
 * Uses the rune-sheets-writer service account (GOOGLE_SHEETS_SA_KEY_B64 env var).
 * No external npm packages — pure Node.js crypto + fetch.
 *
 * Sheet: Sales Pipeline (1btPTRhALoJyDV5Guo0EsibLncTfa9kY6twShOs59i4Y)
 * Tab:   Waitlist
 * Cols:  Timestamp | Name | Business | Email | Phone | Roles | Consent Text | Page URL | Lead ID
 */

import crypto from 'crypto';

const SHEET_ID = '1btPTRhALoJyDV5Guo0EsibLncTfa9kY6twShOs59i4Y';
const TAB = 'Waitlist';

/** Build a signed JWT for the service account and exchange it for an access token. */
async function getAccessToken(): Promise<string> {
  const keyB64 = process.env.GOOGLE_SHEETS_SA_KEY_B64;
  if (!keyB64) throw new Error('GOOGLE_SHEETS_SA_KEY_B64 not set');

  const sa = JSON.parse(Buffer.from(keyB64, 'base64').toString('utf8'));

  const b64url = (buf: Buffer | string) =>
    Buffer.from(buf).toString('base64url');

  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const claimSet = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/spreadsheets',
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now,
  }));

  const sigInput = `${header}.${claimSet}`;
  const sign = crypto.createSign('RSA-SHA256');
  sign.update(sigInput);
  const sig = sign.sign(sa.private_key, 'base64url');
  const jwt = `${sigInput}.${sig}`;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });

  const d = await res.json() as { access_token?: string; error?: string };
  if (!d.access_token) throw new Error(`SA token error: ${d.error}`);
  return d.access_token;
}

export interface WaitlistRow {
  timestamp: string;    // ISO
  name: string | null;
  business: string | null;
  email: string | null;
  phone: string | null;  // e.164 or null
  roles: string[];       // e.g. ['AI SDR', 'AI Dispatcher']
  consentText: string;
  pageUrl: string;
  leadId: string;
}

/** Append one row to the Waitlist tab. Throws on error. */
export async function appendWaitlistRow(row: WaitlistRow): Promise<void> {
  const tok = await getAccessToken();

  const values = [[
    row.timestamp,
    row.name ?? '',
    row.business ?? '',
    row.email ?? '',
    row.phone ?? '',
    row.roles.join(', '),
    row.consentText,
    row.pageUrl,
    row.leadId,
  ]];

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/${encodeURIComponent(TAB)}!A:I:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${tok}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ values }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Sheets append failed ${res.status}: ${body}`);
  }
}
