// ForgePipeline AI — Root redirect
// Server-side: redirect to portal login.
// Client-side: check for auth hash fragments before redirect so that
// Supabase implicit-flow links (password recovery, magic links) route correctly.
// The hash (#access_token=...&type=recovery) is never visible server-side;
// a client component is required to catch and forward it.
'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function RootPage() {
  const router = useRouter();

  useEffect(() => {
    const hash = window.location.hash;
    if (hash && hash.includes('type=recovery')) {
      // Password-reset implicit flow — forward to the reset-password page
      // with the hash intact so ResetPasswordClient can pick up the session.
      router.replace('/auth/reset-password' + hash);
    } else if (hash && (hash.includes('type=magiclink') || hash.includes('access_token'))) {
      // Magic-link / invite implicit flow — forward to auth callback
      router.replace('/auth/callback' + hash);
    } else {
      router.replace('/portal/login');
    }
  }, [router]);

  // Show nothing while the redirect runs
  return null;
}
