export const dynamic = 'force-dynamic';
// ForgePipeline AI — POST /api/settings/sms-consent
// Records or revokes SMS owner-alert consent (TCPA compliance).
// Logs: orgId, userId, timestamp, IP, exact consent text, consent version.

import { NextRequest, NextResponse } from 'next/server';
import { requireOrg } from '@/lib/auth/requireOrg';
import { prisma } from '@/lib/db/client';

// Current consent text shown in the portal (increment version when text changes)
const SMS_CONSENT_VERSION = 'portal-v1.0-2026-12-17';
const SMS_CONSENT_TEXT =
  'Text me lead alerts from ForgePipeline AI. Message frequency varies. ' +
  'Msg & data rates may apply. Reply STOP to opt out, HELP for help. ' +
  'See SMS Terms (https://forgepipelineai.com/sms-terms) and Privacy Policy ' +
  '(https://forgepipelineai.com/privacy-policy).';

export async function POST(request: NextRequest) {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  let body: { optIn: boolean };
  try {
    body = (await request.json()) as { optIn: boolean };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (typeof body.optIn !== 'boolean') {
    return NextResponse.json({ error: 'optIn must be a boolean' }, { status: 400 });
  }

  // Collect IP from request headers (Vercel forwards real IP via x-forwarded-for)
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    request.headers.get('x-real-ip') ??
    'unknown';

  await prisma.organization.update({
    where: { id: orgUser.organization.id },
    data: {
      smsConsentOptIn: body.optIn,
      smsConsentAt: body.optIn ? new Date() : null,
      smsConsentIp: body.optIn ? ip : null,
      smsConsentText: body.optIn ? SMS_CONSENT_TEXT : null,
      smsConsentVersion: body.optIn ? SMS_CONSENT_VERSION : null,
    },
  });

  return NextResponse.json({
    success: true,
    smsConsentOptIn: body.optIn,
    version: body.optIn ? SMS_CONSENT_VERSION : null,
  });
}
