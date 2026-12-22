export const dynamic = 'force-dynamic';
// ForgePipeline AI — Portal Recording Signed URL
// GET /api/portal/leads/[id]/recording
//
// SECURITY: Never return a public recording URL.
// Returns a Supabase signed URL that expires in 5 minutes (300 seconds).
// The original URL is NEVER sent to the client — only the signed expiring URL.

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { requireOrg } from '@/lib/auth/requireOrg';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';

const SIGNED_URL_EXPIRY_SECONDS = 300; // 5 minutes

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  // 1. Verify lead belongs to this org (Prisma bypasses RLS — explicit check required)
  const lead = await prisma.lead.findFirst({
    where: { id: params.id, organizationId: orgUser.organization.id },
    select: { id: true },
  });
  if (!lead) {
    return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
  }

  // 2. Get the most recent call log with a recording for this lead + org
  const callLog = await prisma.callLog.findFirst({
    where: {
      leadId: params.id,
      organizationId: orgUser.organization.id,
      recordingUrl: { not: null },
    },
    orderBy: { occurredAt: 'desc' },
    select: { recordingUrl: true },
  });

  if (!callLog?.recordingUrl) {
    return NextResponse.json({ signedUrl: null }, { status: 200 });
  }

  // 3. recordingUrl should be a Supabase storage path (not a public URL).
  //    Format: "recordings/{orgId}/{callId}.mp3" or a full supabase URL.
  //    Extract the storage path.
  const rawUrl = callLog.recordingUrl;
  let storagePath: string;

  // Handle both full Supabase storage URLs and bare paths
  const storagePathMatch = rawUrl.match(/\/storage\/v1\/object\/(?:public\/|sign\/)?([^?]+)/);
  if (storagePathMatch) {
    storagePath = storagePathMatch[1];
  } else if (rawUrl.startsWith('recordings/') || rawUrl.startsWith('call-recordings/')) {
    storagePath = rawUrl;
  } else {
    // Unknown format — refuse to return a potentially public URL
    console.error('[portal/recording] Unknown recording URL format, refusing to serve:', rawUrl.slice(0, 60));
    return NextResponse.json({ error: 'Recording unavailable' }, { status: 503 });
  }

  // 4. Generate a Supabase signed URL (private bucket, expires in 5 min)
  const supabase = createRouteHandlerClient({ cookies });
  const bucket = process.env.RECORDINGS_BUCKET ?? 'recordings';
  const { data, error: signError } = await supabase.storage
    .from(bucket)
    .createSignedUrl(storagePath, SIGNED_URL_EXPIRY_SECONDS);

  if (signError || !data?.signedUrl) {
    console.error('[portal/recording] Failed to sign URL:', signError?.message);
    return NextResponse.json({ error: 'Recording unavailable' }, { status: 503 });
  }

  // 5. Return signed URL only — never the original path or public URL
  return NextResponse.json({
    signedUrl: data.signedUrl,
    expiresIn: SIGNED_URL_EXPIRY_SECONDS,
  });
}
