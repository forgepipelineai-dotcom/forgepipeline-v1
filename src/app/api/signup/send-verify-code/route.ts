// ForgePipeline AI — POST /api/signup/send-verify-code
// Sends a 6-digit verification code via Resend. Stores in email_verify_codes.
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { Resend } from 'resend';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const RESEND_API_KEY = process.env.RESEND_API_KEY ?? '';

function supaHeaders() {
  return {
    'Content-Type': 'application/json',
    apikey: SUPABASE_SERVICE_KEY,
    Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
  };
}

function generate6DigitCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export async function POST(req: NextRequest) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
    return NextResponse.json({ error: 'Server misconfiguration.' }, { status: 500 });
  }

  let body: { token?: string };
  try {
    body = await req.json() as { token?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const { token } = body;
  if (!token) {
    return NextResponse.json({ error: 'Missing token.' }, { status: 400 });
  }

  // Look up email from invite token
  const tokenRes = await fetch(
    `${SUPABASE_URL}/rest/v1/invite_tokens?token=eq.${encodeURIComponent(token)}&select=email,expires_at,used_at&limit=1`,
    { headers: supaHeaders() }
  ).catch(() => null);

  if (!tokenRes?.ok) {
    return NextResponse.json({ error: 'Could not validate token.' }, { status: 500 });
  }

  const rows = await tokenRes.json() as Array<{ email: string | null; expires_at: string; used_at: string | null }>;
  const row = rows[0];

  if (!row || !row.email) {
    return NextResponse.json({ error: 'Complete step 1 first.' }, { status: 400 });
  }

  if (row.used_at) {
    return NextResponse.json({ error: 'This invite link has already been used.' }, { status: 400 });
  }

  const email = row.email;
  const code = generate6DigitCode();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  // Invalidate any existing unused codes for this email
  await fetch(
    `${SUPABASE_URL}/rest/v1/email_verify_codes?email=eq.${encodeURIComponent(email)}&used=eq.false`,
    {
      method: 'PATCH',
      headers: { ...supaHeaders(), Prefer: 'return=minimal' },
      body: JSON.stringify({ used: true }),
    }
  ).catch(() => {});

  // Insert new code
  const insertRes = await fetch(
    `${SUPABASE_URL}/rest/v1/email_verify_codes`,
    {
      method: 'POST',
      headers: { ...supaHeaders(), Prefer: 'return=minimal' },
      body: JSON.stringify({ email, code, expires_at: expiresAt }),
    }
  ).catch(() => null);

  if (!insertRes?.ok) {
    return NextResponse.json({ error: 'Failed to create verification code.' }, { status: 500 });
  }

  // Send via Resend
  if (RESEND_API_KEY) {
    const resend = new Resend(RESEND_API_KEY);
    await resend.emails.send({
      from: 'ForgePipeline AI <no-reply@forgepipelineai.com>',
      to: email,
      subject: `Your ForgePipeline verification code: ${code}`,
      html: `
        <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; padding: 32px 24px; background: #0B0D10; color: #F9FAFB; border-radius: 8px;">
          <img src="https://app.forgepipelineai.com/forgepipeline-logo.png" alt="ForgePipeline AI" style="height: 36px; margin-bottom: 24px;" />
          <h2 style="color: #F9FAFB; font-size: 20px; margin-bottom: 8px;">Verify your email</h2>
          <p style="color: #6B7280; font-size: 15px; margin-bottom: 24px;">Enter this code in your browser to continue setting up your account. It expires in 10 minutes.</p>
          <div style="background: #13161C; border: 1px solid #1E2229; border-radius: 8px; padding: 20px; text-align: center; margin-bottom: 24px;">
            <span style="font-size: 36px; font-weight: 700; letter-spacing: 0.3em; font-family: monospace; color: #B87333;">${code}</span>
          </div>
          <p style="color: #6B7280; font-size: 13px;">If you did not request this, you can safely ignore this email.</p>
        </div>
      `,
    }).catch(() => {});
  }

  return NextResponse.json({ ok: true });
}
