// ForgePipeline AI - Register / Sign Up Page
import type { Metadata } from 'next';
import { RegisterPageClient } from './RegisterPageClient';

export const metadata: Metadata = {
  title: 'Create Account — ForgePipeline AI',
  description: 'Start your free 14-day trial of ForgePipeline AI.',
};

export default function RegisterPage() {
  return <RegisterPageClient />;
}
