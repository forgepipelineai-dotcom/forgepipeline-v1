export const dynamic = 'force-dynamic';
// ForgePipeline AI — Business Owner Login
// Used by middleware when unauthenticated users hit /dashboard or /onboarding.
// This is NOT /portal/login (customer-facing portal).
// 2026-12-29: added to fix invite-link routing bug where middleware sent owners to customer portal.
import type { Metadata } from 'next';
import { LoginPageClient } from '../login/LoginPageClient';

export const metadata: Metadata = {
  title: 'Sign In — ForgePipeline AI',
  description: 'Sign in to your ForgePipeline AI business account.',
};

export default function OwnerLoginPage() {
  return <LoginPageClient />;
}
