export const dynamic = 'force-dynamic';
// ForgePipeline AI — POST /api/feedback
// Saves feedback to Supabase + emails Trevor.

import { NextRequest, NextResponse } from 'next/server';
import { requireOrg } from '@/lib/auth/requireOrg';
import { Resend } from 'resend';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const RESEND_API_KEY = process.env.RESEND_API_KEY ?? '';

function supaHeaders() {
  return {
    'Content-Type': 'application/json',
    apikey: SUPABASE_SERVICE_KEY,
    Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
    Prefer: 'return=minimal',
  };
}

export async function POST(req: NextRequest) {
  // Auth check — but allow unauthenticated feedback too (graceful)
  const { orgUser } = await requireOrg().catch(() => ({ orgUser: null })) as { orgUser: { id: string; organizationId: string } | null };

  const body = await req.json() as { message?: string; page_url?: string; include_screenshot?: boolean };
  const { message, page_url, include_screenshot } = body;

  if (!message?.trim()) {
    return NextResponse.json({ error: 'Message is required' }, { status: 400 });
  }

  // Insert into Supabase feedback table
  const insertRes = await fetch(`${SUPABASE_URL}/rest/v1/feedback`, {
    method: 'POST',
    headers: supaHeaders(),
    body: JSON.stringify({
      org_id: orgUser?.organizationId ?? null,
      user_id: orgUser?.id ?? null,
      message: message.trim(),
      page_url: include_screenshot ? (page_url ?? null) : null,
    }),
  }).catch(() => null);

  if (!insertRes?.ok) {
    console.error('[feedback] DB insert failed', await insertRes?.text());
    // Don't block — still try to email
  }

  // Email Trevor
  if (RESEND_API_KEY) {
    const resend = new Resend(RESEND_API_KEY);
    await resend.emails.send({
      from: 'ForgePipeline AI <no-reply@forgepipelineai.com>',
      to: 'trevor@printcutstick.net',
      subject: `[Portal Feedback] ${message.trim().slice(0, 60)}`,
      html: `
        <div style="font-family:sans-serif;max-width:600px;margin:0 auto;">
          <h2 style="color:#B87333;">Portal Feedback Received</h2>
          <div style="background:#f9f9f9;border-radius:8px;padding:16px 20px;margin:16px 0;">
            <p style="margin:0;white-space:pre-wrap;">${message.trim().replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>
          </div>
          ${include_screenshot && page_url ? `<p style="color:#666;font-size:13px;">Page: <a href="${page_url}">${page_url}</a></p>` : ''}
          <hr style="border:none;border-top:1px solid #eee;margin:20px 0;"/>
          <p style="color:#999;font-size:12px;">From ForgePipeline AI Portal • ${new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })} ET</p>
        </div>
      `,
    }).catch((err: unknown) => {
      console.error('[feedback] email failed', err);
    });
  }

  return NextResponse.json({ ok: true });
}
