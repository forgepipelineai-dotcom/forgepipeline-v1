// ForgePipeline AI - Login Page
// /auth/login → redirects to V3.2 portal login (/portal/login)
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Login — ForgePipeline AI',
  description: 'Sign in to your ForgePipeline AI account.',
};

export default function LoginPage() {
  redirect('/portal/login');
}
