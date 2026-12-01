// ForgePipeline AI — Root redirect to login
// Marketing site belongs on forgepipelineai.com (separate domain), NOT here.
// app.forgepipelineai.com = authenticated app only. Root → login.
import { redirect } from 'next/navigation';

export default function RootPage() {
  redirect('/auth/login');
}
