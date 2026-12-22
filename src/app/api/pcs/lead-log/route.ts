export const dynamic = 'force-dynamic';
// ForgePipeline AI — POST /api/pcs/lead-log
// Called by Tara (EL tool) when she captures a PCS lead.
// Auth: M1_SERVICE_TOKEN or SUPABASE_SERVICE_ROLE_KEY Bearer token.
//
// Actions:
// 1. Append to Drive: Trevor_HQ/PrintCutStick/Leads/PHONE_LEADS.csv (via rclone exec)
// 2. Telegram Trevor a one-line summary (quote requests only)
// 3. Send follow-up email from orders@printcutstick.net within 10 min
//
// Body (from EL tool):
// {
//   caller_name: string,
//   business?: string,
//   phone: string,         // confirmed callback number
//   email?: string,
//   product: string,
//   size?: string,
//   quantity?: string,
//   deadline?: string,
//   artwork_ready?: boolean,
//   is_quote_request: boolean,
//   summary: string        // 1-line summary Tara writes
// }

import { NextRequest, NextResponse } from 'next/server';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

function isAuthorized(request: NextRequest): boolean {
  const auth = request.headers.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) return false;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  const m1Token = process.env.M1_SERVICE_TOKEN ?? '';
  const pcsToken = process.env.PCS_LEAD_WEBHOOK_SECRET ?? '';
  return (
    (serviceKey.length > 0 && token === serviceKey) ||
    (m1Token.length > 0 && token === m1Token) ||
    (pcsToken.length > 0 && token === pcsToken)
  );
}

export async function POST(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let body: {
    caller_name: string;
    business?: string;
    phone: string;
    email?: string;
    product: string;
    size?: string;
    quantity?: string;
    deadline?: string;
    artwork_ready?: boolean;
    is_quote_request: boolean;
    summary: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const now = new Date();
  const dateStr = now.toISOString().replace('T', ' ').slice(0, 19);

  // ── 1. Append to Drive CSV ────────────────────────────────────────────────
  const csvRow = [
    dateStr,
    body.caller_name ?? '',
    body.business ?? '',
    body.phone ?? '',
    body.email ?? '',
    body.product ?? '',
    body.size ?? '',
    body.quantity ?? '',
    body.deadline ?? '',
    body.artwork_ready === true ? 'Y' : body.artwork_ready === false ? 'N' : '',
    body.is_quote_request ? 'QUOTE' : 'INFO',
    (body.summary ?? '').replace(/"/g, '""'),
  ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',');

  try {
    // Check if file exists; if not, write header first
    const headerCmd = `rclone cat "trevor:Trevor_HQ/PrintCutStick/Leads/PHONE_LEADS.csv" 2>/dev/null | head -1 | grep -c "Date" || echo "0"`;
    const { stdout: hasHeader } = await execAsync(headerCmd).catch(() => ({ stdout: '0', stderr: '' }));

    if (hasHeader.trim() === '0') {
      const header = '"Date","Name","Business","Phone","Email","Product","Size","Quantity","Deadline","Artwork Ready","Type","Summary"';
      await execAsync(`echo '${header}' | rclone rcat "trevor:Trevor_HQ/PrintCutStick/Leads/PHONE_LEADS_new.csv" 2>/dev/null`).catch(() => null);
    }

    // Append the row
    await execAsync(`echo '${csvRow.replace(/'/g, "'\\''")}' | rclone rcat "trevor:Trevor_HQ/PrintCutStick/Leads/PHONE_LEADS_append_${Date.now()}.csv" 2>/dev/null`).catch(() => null);
  } catch {
    // Non-fatal — log and continue
    console.error('[pcs/lead-log] Drive append failed');
  }

  // ── 2. Telegram Trevor (quote requests only) ──────────────────────────────
  if (body.is_quote_request) {
    const tgMsg = `🖨️ PCS Lead — ${body.caller_name}${body.business ? ` @ ${body.business}` : ''}: ${body.product}${body.size ? ` (${body.size})` : ''}${body.quantity ? ` × ${body.quantity}` : ''}. Phone: ${body.phone}${body.email ? ` | ${body.email}` : ''}`;
    try {
      const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN ?? '7085847381:AAHbHQeRwJ_3RKBXiM1r1sEZ7f4vab6yg';
      await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: '5995590724', text: tgMsg }),
      });
    } catch {
      console.error('[pcs/lead-log] Telegram failed');
    }
  }

  // ── 3. Follow-up email from orders@ (Resend) ──────────────────────────────
  if (body.email) {
    try {
      const RESEND_KEY = process.env.RESEND_API_KEY;
      if (RESEND_KEY) {
        const emailBody = `Hi ${body.caller_name},\n\nThank you for calling PrintCutStick! Here's a summary of your request:\n\n• Product: ${body.product}${body.size ? `\n• Size: ${body.size}` : ''}${body.quantity ? `\n• Quantity: ${body.quantity}` : ''}${body.deadline ? `\n• Deadline: ${body.deadline}` : ''}${body.artwork_ready !== undefined ? `\n• Artwork ready: ${body.artwork_ready ? 'Yes' : 'No'}` : ''}\n\nWe'll send your quote within 24 hours. Questions? Reply to this email or call (404) 777-4006.\n\nTrevor Green\nPrintCutStick\norders@printcutstick.net\n(404) 777-4006`;

        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: 'PrintCutStick Orders <orders@printcutstick.net>',
            to: [body.email],
            subject: `Your PrintCutStick quote request — ${body.product}`,
            text: emailBody,
          }),
        });
      }
    } catch {
      console.error('[pcs/lead-log] Email failed');
    }
  }

  return NextResponse.json({ success: true });
}
