import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Data Processing Addendum — ForgePipeline AI',
};

export default function Page() {
  return (
    <main style={{ maxWidth: 760, margin: '0 auto', padding: '60px 24px', color: '#fff', fontFamily: 'system-ui, sans-serif', lineHeight: 1.7 }}>
      <p style={{ color: '#8a9bb0', fontSize: 12, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 2 }}>ForgePipeline AI · Legal</p>
      <h1 style={{ fontSize: 32, fontWeight: 800, marginBottom: 24, letterSpacing: -0.5 }}>Data Processing Addendum</h1>
      <p style={{ color: '#8a9bb0', marginBottom: 32 }}>Effective date: November 26, 2026 · Last updated: November 26, 2026</p>
      <p>ForgePipeline AI (&quot;Company,&quot; &quot;we,&quot; &quot;us,&quot; or &quot;our&quot;) is committed to transparency and compliance. This page will contain our full legal documentation.</p>
      <p style={{ marginTop: 24 }}>For questions, contact us at <a href="mailto:forgepipelineai@gmail.com" style={{ color: '#B87333' }}>forgepipelineai@gmail.com</a> or write to us at 5744 Norman Court, College Park, GA 30349.</p>
      <p style={{ marginTop: 48, color: '#3a4d63', fontSize: 13 }}>© 2026 ForgePipeline AI · <a href="/" style={{ color: '#B87333' }}>Home</a></p>
    </main>
  );
}
