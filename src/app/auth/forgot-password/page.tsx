// ForgePipeline AI - Forgot Password Page
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ForgotPasswordClient } from './ForgotPasswordClient';

export const metadata: Metadata = {
  title: 'Forgot Password — ForgePipeline AI',
  description: 'Reset your ForgePipeline AI account password.',
};

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ForgotPasswordClient />
    </Suspense>
  );
}
