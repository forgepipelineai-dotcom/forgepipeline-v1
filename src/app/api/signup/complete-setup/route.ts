// ForgePipeline AI — POST /api/signup/complete-setup
// Saves org info + knowledge items + a2p submission, marks token used.
// Sends welcome email after redirect.
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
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

interface SetupBody {
  token: string;
  agencyName: string;
  businessPhone: string;
  businessHours: string;
  carrier: string;
  linesOfInsurance: string[];
  afterHoursMsg: string;
  ownerCell?: string;
  // A2P
  legalName?: string;
  businessType?: string;
  ein?: string;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  website?: string;
  contactEmail?: string;
}

export async function POST(req: NextRequest) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
    return NextResponse.json({ error: 'Server misconfiguration.' }, { status: 500 });
  }

  let body: SetupBody;
  try {
    body = await req.json() as SetupBody;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const { token } = body;
  if (!token) {
    return NextResponse.json({ error: 'Missing token.' }, { status: 400 });
  }

  // Validate token and get org_id + email
  const tokenRes = await fetch(
    `${SUPABASE_URL}/rest/v1/invite_tokens?token=eq.${encodeURIComponent(token)}&select=id,org_id,email,expires_at,used_at&limit=1`,
    { headers: supaHeaders() }
  ).catch(() => null);

  if (!tokenRes?.ok) {
    return NextResponse.json({ error: 'Could not validate token.' }, { status: 500 });
  }

  const tokenRows = await tokenRes.json() as Array<{
    id: string; org_id: string; email: string | null; expires_at: string; used_at: string | null;
  }>;
  const tokenRow = tokenRows[0];

  if (!tokenRow) return NextResponse.json({ error: 'Invalid token.' }, { status: 400 });
  if (tokenRow.used_at) return NextResponse.json({ error: 'This link has already been used.' }, { status: 400 });
  if (new Date(tokenRow.expires_at) < new Date()) return NextResponse.json({ error: 'Invite link has expired.' }, { status: 400 });

  const orgId = tokenRow.org_id;
  const userEmail = tokenRow.email ?? '';

  // 1. Update organization
  await prisma.organization.update({
    where: { id: orgId },
    data: {
      name: body.agencyName,
      businessHours: { text: body.businessHours },
      afterHoursMsg: body.afterHoursMsg,
      ownerPhone: body.businessPhone,
      ownerAlertPhone: body.ownerCell ?? null,
      smsAlertOptIn: !!(body.ownerCell),
      smsAlertOptInAt: body.ownerCell ? new Date() : null,
    },
  });

  // 2. Create knowledge items for carrier and lines of insurance
  const knowledgeItems = [
    {
      organizationId: orgId,
      type: 'FACT' as const,
      scope: 'PERMANENT' as const,
      body: `Phone carrier: ${body.carrier}`,
      status: 'APPROVED' as const,
    },
    {
      organizationId: orgId,
      type: 'FACT' as const,
      scope: 'PERMANENT' as const,
      body: `Lines of insurance offered: ${body.linesOfInsurance.join(', ')}`,
      status: 'APPROVED' as const,
    },
  ];

  await prisma.knowledgeItem.createMany({ data: knowledgeItems });

  // 3. Upsert A2P submission
  const hasA2pData = body.legalName || body.businessType || body.ein || body.address;
  if (hasA2pData) {
    await prisma.a2pSubmission.upsert({
      where: { orgId },
      create: {
        orgId,
        legalName: body.legalName ?? null,
        businessType: body.businessType ?? null,
        ein: body.ein ?? null,
        address: body.address ?? null,
        city: body.city ?? null,
        state: body.state ?? null,
        zip: body.zip ?? null,
        website: body.website ?? null,
        contactEmail: body.contactEmail ?? null,
        carrier: body.carrier,
        linesOfInsurance: body.linesOfInsurance,
        status: 'pending',
      },
      update: {
        legalName: body.legalName ?? null,
        businessType: body.businessType ?? null,
        ein: body.ein ?? null,
        address: body.address ?? null,
        city: body.city ?? null,
        state: body.state ?? null,
        zip: body.zip ?? null,
        website: body.website ?? null,
        contactEmail: body.contactEmail ?? null,
        carrier: body.carrier,
        linesOfInsurance: body.linesOfInsurance,
      },
    });
  }

  // 4. Mark token as used
  await fetch(
    `${SUPABASE_URL}/rest/v1/invite_tokens?id=eq.${encodeURIComponent(tokenRow.id)}`,
    {
      method: 'PATCH',
      headers: { ...supaHeaders(), Prefer: 'return=minimal' },
      body: JSON.stringify({ used_at: new Date().toISOString() }),
    }
  ).catch(() => {});

  // 5. Send welcome email (fire-and-forget)
  if (RESEND_API_KEY && userEmail) {
    const resend = new Resend(RESEND_API_KEY);
    resend.emails.send({
      from: 'ForgePipeline AI <no-reply@forgepipelineai.com>',
      to: userEmail,
      subject: 'Your ForgePipeline account is ready',
      html: `
        <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto; padding: 32px 24px; background: #0B0D10; color: #F9FAFB; border-radius: 8px;">
          <img src="https://app.forgepipelineai.com/forgepipeline-logo.png" alt="ForgePipeline AI" style="height: 36px; margin-bottom: 24px;" />
          <h2 style="color: #F9FAFB; font-size: 22px; margin-bottom: 8px;">Welcome to ForgePipeline AI</h2>
          <p style="color: #6B7280; font-size: 15px; line-height: 1.6; margin-bottom: 20px;">
            Your account is set up and Tara is ready to start answering calls for <strong style="color: #F9FAFB;">${body.agencyName}</strong>.
          </p>
          <p style="color: #6B7280; font-size: 15px; line-height: 1.6; margin-bottom: 24px;">
            Log in to your dashboard to review calls, manage leads, and customize Tara's responses.
          </p>
          <a href="https://app.forgepipelineai.com/dashboard/calls"
             style="display: inline-block; background: #B87333; color: #fff; border-radius: 8px; padding: 12px 24px; font-size: 15px; font-weight: 600; text-decoration: none; margin-bottom: 28px;">
            Go to Dashboard
          </a>
          <hr style="border: none; border-top: 1px solid #1E2229; margin-bottom: 20px;" />
          <p style="color: #6B7280; font-size: 13px; margin: 0;">
            Questions? Reply to this email or contact your ForgePipeline account manager.
          </p>
        </div>
      `,
    }).catch(() => {});
  }

  return NextResponse.json({ ok: true });
}
