// ForgePipeline AI - Onboarding / Setup Flow
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { createServerComponentClient } from '@supabase/auth-helpers-nextjs';
import { prisma } from '@/lib/db/client';
import { OnboardingPageClient } from './OnboardingPageClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Get Started — ForgePipeline AI',
  description: 'Set up ForgePipeline AI in 10 minutes. Connect your phone number and start capturing leads automatically.',
};

export default async function OnboardingPage() {
  const supabase = createServerComponentClient({ cookies });
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/auth/login?callbackUrl=/onboarding');
  }

  const dbUser = await prisma.user.findUnique({
    where: { supabaseId: user.id },
    select: { id: true },
  });

  if (dbUser) {
    redirect('/dashboard');
  }

  return (
    <OnboardingPageClient
      initialData={{
        firstName: user.user_metadata?.firstName ?? '',
        lastName: user.user_metadata?.lastName ?? '',
        email: user.email ?? '',
        company: user.user_metadata?.company ?? '',
      }}
    />
  );
}
