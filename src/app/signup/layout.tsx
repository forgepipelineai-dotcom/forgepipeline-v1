// ForgePipeline AI — Sign-up Layout
// No sidebar. Centered card. Dark palette.
import type { Metadata } from 'next';
import Image from 'next/image';

export const metadata: Metadata = {
  title: 'Set Up Your Account — ForgePipeline AI',
  description: 'Complete your ForgePipeline AI account setup.',
};

export default function SignupLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#0B0D10',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-start',
        padding: '40px 16px 60px',
      }}
    >
      {/* Logo */}
      <div style={{ marginBottom: 32 }}>
        <Image
          src="/forgepipeline-logo.png"
          alt="ForgePipeline AI"
          width={160}
          height={40}
          style={{ objectFit: 'contain' }}
          priority
        />
      </div>

      {/* Card */}
      <div
        style={{
          background: '#13161C',
          border: '1px solid #1E2229',
          borderRadius: 12,
          padding: '36px 32px',
          width: '100%',
          maxWidth: 480,
        }}
      >
        {children}
      </div>

      {/* Footer */}
      <p style={{ marginTop: 24, color: '#6B7280', fontSize: 13, textAlign: 'center' }}>
        ForgePipeline AI &mdash; Never Miss a Lead
      </p>
    </div>
  );
}
