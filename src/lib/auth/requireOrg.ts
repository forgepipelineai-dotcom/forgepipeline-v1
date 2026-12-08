// ForgePipeline AI — shared helper: resolve authenticated user's org
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import type { Organization, User } from '@prisma/client';

export type OrgUser = User & { organization: Organization };

export async function requireOrg(): Promise<
  { orgUser: OrgUser; error: null } | { orgUser: null; error: NextResponse }
> {
  // Dev screenshot bypass
  if (process.env.SCREENSHOT_MODE === '1') {
    const previewUser = await prisma.user.findUnique({
      where: { supabaseId: 'preview-user-pcs-001' },
      include: { organization: true },
    });
    if (previewUser?.organization) {
      return { orgUser: previewUser as OrgUser, error: null };
    }
  }

  const supabase = createRouteHandlerClient({ cookies });
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { orgUser: null, error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }

  const dbUser = await prisma.user.findUnique({
    where: { supabaseId: user.id },
    include: { organization: true },
  });

  if (!dbUser?.organization) {
    return { orgUser: null, error: NextResponse.json({ error: 'Organization not found' }, { status: 404 }) };
  }

  return { orgUser: dbUser as OrgUser, error: null };
}
