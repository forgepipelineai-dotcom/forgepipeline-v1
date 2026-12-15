// ForgePipeline AI — Root redirect to portal login V3.2
// Marketing site belongs on forgepipelineai.com (separate domain), NOT here.
// app.forgepipelineai.com = authenticated app only. Root → V3.2 login.
import { redirect } from 'next/navigation';

export default function RootPage() {
  redirect('/portal/login');
}
