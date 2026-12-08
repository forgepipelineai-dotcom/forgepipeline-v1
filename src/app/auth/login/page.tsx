// ForgePipeline AI - Login Page
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginPageClient } from './LoginPageClient';

export const metadata: Metadata = {
  title: 'Login — ForgePipeline AI',
  description: 'Sign in to your ForgePipeline AI account.',
};

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginPageClient />
    </Suspense>
  );
}
