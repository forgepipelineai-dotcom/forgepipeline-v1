export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/db/client';

const completeOnboardingSchema = z.object({
  industry: z.string().trim().min(1),
  phone: z.string().trim().optional().or(z.literal('')),
  website: z.string().trim().url().optional().or(z.literal('')),
  city: z.string().trim().optional().or(z.literal('')),
  state: z.string().trim().optional().or(z.literal('')),
  timezone: z.string().trim().min(1).default('America/New_York'),
});

function slugify(value: string) {
  const base = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

  return base || 'organization';
}

async function createUniqueSlug(tx: Prisma.TransactionClient, companyName: string) {
  const base = slugify(companyName);

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const candidate = attempt === 0 ? base : `${base}-${attempt + 1}`;
    const existing = await tx.organization.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });

    if (!existing) {
      return candidate;
    }
  }

  return `${base}-${Date.now().toString(36)}`;
}

export async function POST(request: NextRequest) {
  const supabase = createRouteHandlerClient({ cookies });
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = completeOnboardingSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.errors[0]?.message ?? 'Invalid onboarding payload' }, { status: 400 });
  }

  if (!user.email) {
    return NextResponse.json({ error: 'Authenticated user is missing an email address' }, { status: 400 });
  }

  const userEmail = user.email;
  const companyName = user.user_metadata?.company?.trim() || userEmail.split('@')[0];
  const ownerName = [user.user_metadata?.firstName, user.user_metadata?.lastName]
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    .join(' ')
    .trim() || null;

  try {
    const result = await prisma.$transaction(async (tx) => {
      const existingUser = await tx.user.findUnique({
        where: { supabaseId: user.id },
        include: { organization: true },
      });

      if (existingUser) {
        return {
          created: false,
          user: existingUser,
          organization: existingUser.organization,
        };
      }

      const slug = await createUniqueSlug(tx, companyName);
      const organization = await tx.organization.create({
        data: {
          name: companyName,
          slug,
          industry: parsed.data.industry,
          phone: parsed.data.phone || null,
          email: userEmail,
          website: parsed.data.website || null,
          city: parsed.data.city || null,
          state: parsed.data.state || null,
          timezone: parsed.data.timezone,
        },
      });

      const createdUser = await tx.user.create({
        data: {
          supabaseId: user.id,
          email: userEmail,
          name: ownerName,
          phone: parsed.data.phone || null,
          role: 'OWNER',
          organizationId: organization.id,
        },
      });

      return {
        created: true,
        user: createdUser,
        organization,
      };
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to complete onboarding';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
