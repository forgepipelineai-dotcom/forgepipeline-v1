// Hidden screen — redirect to dashboard
import { redirect } from 'next/navigation';
export default function AppointmentsPage() { redirect('/dashboard'); }
