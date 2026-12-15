// /auth/forgot-password → redirect to V3.2.1 portal login (which has inline password reset)
import { redirect } from 'next/navigation';

export default function ForgotPasswordPage() {
  redirect('/portal/login');
}
