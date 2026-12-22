// ForgePipeline AI — Quick Start Guide
// Step-by-step portal onboarding with real annotated screenshots
'use client';

import Image from 'next/image';
import Link from 'next/link';

const C = {
  bg: '#0B1321',
  surface: '#111827',
  border: '#1E2740',
  copper: '#FF6A00',
  copperAlt: '#B87333',
  text: '#F9FAFB',
  muted: '#6B7280',
  dimmed: '#374151',
};

const STEPS = [
  {
    num: 1,
    title: 'Your Missed Calls',
    description:
      'Every call Tara answers shows up here. Each row gives you the caller, time, outcome, and a one-line summary so you know who to call back first.',
    screenshot: '/quickstart/screen-1-desktop-annotated.png',
    alt: 'Calls list showing all missed calls handled by Tara',
  },
  {
    num: 2,
    title: 'View Lead Details',
    description:
      "Click any row to see the full picture — caller info, what they needed, and the transcript of exactly what Tara said. No guessing.",
    screenshot: '/quickstart/screen-2-desktop-annotated.png',
    alt: 'Lead detail view showing caller info and Tara transcript',
  },
  {
    num: 3,
    title: 'Call Back & Update Status',
    description:
      "Hit \"Call Back\" to dial straight from the portal. When you're done, update the status to keep your pipeline clean and Tara informed.",
    screenshot: '/quickstart/screen-3-desktop-annotated.png',
    alt: 'Call back button and status dropdown',
  },
  {
    num: 4,
    title: 'Handle Approvals',
    description:
      "When a caller asks something Tara isn't sure about, it shows up here. Approve or deny in one tap — Tara learns from every decision.",
    screenshot: '/quickstart/screen-4-desktop-annotated.png',
    alt: 'Approvals page showing pending question from caller',
  },
  {
    num: 5,
    title: 'Set Your Alert Number',
    description:
      'Tell Tara where to send you notifications. Add your mobile number and choose how you want to hear about hot leads — text, email, or both.',
    screenshot: '/quickstart/screen-5-desktop-annotated.png',
    alt: 'Settings page showing alert phone and notification preferences',
  },
  {
    num: 6,
    title: 'Set Up Call Forwarding',
    description:
      'The last step: forward your business line to Tara. Pick your carrier, dial the code shown, and you\'re live. Takes under 2 minutes.',
    screenshot: '/quickstart/screen-6-desktop-annotated.png',
    alt: 'Call forwarding guide showing carrier selection and dial codes',
  },
];

export default function QuickStartPage() {
  return (
    <div
      style={{
        minHeight: '100vh',
        background: C.bg,
        color: C.text,
        fontFamily: 'system-ui, -apple-system, sans-serif',
        paddingBottom: 80,
      }}
    >
      {/* Header */}
      <div
        style={{
          borderBottom: `1px solid ${C.border}`,
          padding: '28px 32px 24px',
          background: C.surface,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
          <Link
            href="/dashboard/help"
            style={{
              color: C.muted,
              textDecoration: 'none',
              fontSize: 13,
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            ← Help & Onboarding
          </Link>
        </div>
        <h1
          style={{
            fontSize: 28,
            fontWeight: 700,
            margin: 0,
            letterSpacing: '-0.5px',
            color: C.text,
          }}
        >
          Quick Start Guide
        </h1>
        <p
          style={{
            margin: '8px 0 0',
            color: C.muted,
            fontSize: 15,
            lineHeight: 1.6,
          }}
        >
          Follow these 6 steps to get the most out of Tara on your first day.
        </p>

        {/* Download PDF link */}
        <div style={{ marginTop: 16 }}>
          <a
            href="/quickstart/Quick-Start-Guide.pdf"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              background: 'transparent',
              border: `1px solid ${C.border}`,
              borderRadius: 8,
              padding: '8px 16px',
              color: C.muted,
              textDecoration: 'none',
              fontSize: 13,
              fontWeight: 500,
              transition: 'border-color 0.2s, color 0.2s',
            }}
          >
            📄 Download PDF Guide
          </a>
        </div>
      </div>

      {/* Steps */}
      <div
        style={{
          maxWidth: 1200,
          margin: '0 auto',
          padding: '40px 32px',
        }}
      >
        {/* Progress bar */}
        <div
          style={{
            display: 'flex',
            gap: 8,
            marginBottom: 48,
            overflowX: 'auto',
            paddingBottom: 4,
          }}
        >
          {STEPS.map((step) => (
            <div
              key={step.num}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  background: C.copper,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 13,
                  fontWeight: 700,
                  color: '#fff',
                }}
              >
                {step.num}
              </div>
              <span style={{ fontSize: 13, color: C.muted, whiteSpace: 'nowrap' }}>
                {step.title}
              </span>
              {step.num < 6 && (
                <span style={{ color: C.dimmed, fontSize: 13, marginLeft: 4 }}>→</span>
              )}
            </div>
          ))}
        </div>

        {/* Step cards */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 64 }}>
          {STEPS.map((step) => (
            <div
              key={step.num}
              id={`step-${step.num}`}
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr',
                gap: 24,
              }}
            >
              {/* Step heading */}
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: '50%',
                    background: C.copper,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 18,
                    fontWeight: 800,
                    color: '#fff',
                    flexShrink: 0,
                    marginTop: 2,
                  }}
                >
                  {step.num}
                </div>
                <div>
                  <h2
                    style={{
                      fontSize: 22,
                      fontWeight: 700,
                      margin: '0 0 8px',
                      color: C.text,
                    }}
                  >
                    Step {step.num}: {step.title}
                  </h2>
                  <p
                    style={{
                      margin: 0,
                      color: '#9CA3AF',
                      fontSize: 15,
                      lineHeight: 1.7,
                      maxWidth: 680,
                    }}
                  >
                    {step.description}
                  </p>
                </div>
              </div>

              {/* Screenshot */}
              <div
                style={{
                  borderRadius: 12,
                  overflow: 'hidden',
                  border: `1px solid ${C.border}`,
                  background: C.surface,
                  position: 'relative',
                }}
              >
                {/* Browser chrome simulation */}
                <div
                  style={{
                    padding: '10px 16px',
                    background: '#0F1623',
                    borderBottom: `1px solid ${C.border}`,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#3B4151' }} />
                  <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#3B4151' }} />
                  <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#3B4151' }} />
                  <div
                    style={{
                      flex: 1,
                      background: '#1A2135',
                      borderRadius: 6,
                      padding: '3px 10px',
                      fontSize: 11,
                      color: C.muted,
                      marginLeft: 8,
                    }}
                  >
                    app.forgepipelineai.com
                  </div>
                </div>

                {/* Actual screenshot */}
                <div style={{ position: 'relative', width: '100%', paddingTop: '62.5%' }}>
                  <Image
                    src={step.screenshot}
                    alt={step.alt}
                    fill
                    style={{ objectFit: 'cover', objectPosition: 'top left' }}
                    priority={step.num <= 2}
                    unoptimized
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Footer CTA */}
        <div
          style={{
            marginTop: 64,
            padding: '32px',
            background: C.surface,
            borderRadius: 16,
            border: `1px solid ${C.border}`,
            textAlign: 'center',
          }}
        >
          <h3 style={{ fontSize: 20, fontWeight: 700, margin: '0 0 12px', color: C.text }}>
            🎉 You&apos;re all set!
          </h3>
          <p style={{ color: C.muted, fontSize: 15, margin: '0 0 24px', lineHeight: 1.6 }}>
            Tara is handling your calls. Check back regularly to review leads and approve any questions.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link
              href="/dashboard/calls"
              style={{
                background: C.copper,
                color: '#fff',
                padding: '12px 24px',
                borderRadius: 8,
                textDecoration: 'none',
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              View My Calls →
            </Link>
            <Link
              href="/dashboard/help/call-forwarding"
              style={{
                background: 'transparent',
                color: C.muted,
                padding: '12px 24px',
                borderRadius: 8,
                textDecoration: 'none',
                fontSize: 14,
                fontWeight: 500,
                border: `1px solid ${C.border}`,
              }}
            >
              Call Forwarding Guide
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
