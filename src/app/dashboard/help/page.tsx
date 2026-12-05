// ForgePipeline AI — Help & Onboarding Page
'use client';

import { useEffect, useState } from 'react';

const C = {
  surface: '#13161C',
  border: '#1E2229',
  copper: '#B87333',
  text: '#F9FAFB',
  muted: '#6B7280',
  green: '#10B981',
};

interface CheckStep {
  label: string;
  key: string;
  done: boolean;
  action?: { label: string; href: string };
}

export default function HelpPage() {
  const [steps, setSteps] = useState<CheckStep[]>([
    { label: 'Add your business information', key: 'businessInfo', done: false, action: { label: 'Go to Settings →', href: '/dashboard/settings' } },
    { label: 'Connect your Tara phone number via Twilio', key: 'phone', done: false },
    { label: 'Set your business hours and after-hours message', key: 'hours', done: false, action: { label: 'Go to Settings →', href: '/dashboard/settings' } },
    { label: 'Make a test call to your Tara number', key: 'testCall', done: false },
    { label: 'Go live — flip Tara to Live mode', key: 'live', done: false, action: { label: 'Go to Settings →', href: '/dashboard/settings' } },
  ]);

  useEffect(() => {
    async function checkState() {
      try {
        const res = await fetch('/api/settings');
        if (!res.ok) return;
        const data = (await res.json()) as { org: { name: string; phone: string | null; afterHoursMsg: string | null; businessHours: unknown } };
        const { org } = data;
        setSteps((prev) =>
          prev.map((s) => {
            if (s.key === 'businessInfo') return { ...s, done: Boolean(org.name) };
            if (s.key === 'phone') return { ...s, done: Boolean(org.phone) };
            if (s.key === 'hours') return { ...s, done: Boolean(org.afterHoursMsg || org.businessHours) };
            return s;
          }),
        );
      } catch {
        // silent
      }
    }
    void checkState();
  }, []);

  const completedCount = steps.filter((s) => s.done).length;
  const pct = Math.round((completedCount / steps.length) * 100);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, maxWidth: 900 }}>

      {/* Header */}
      <div>
        <h1 style={{ fontSize: 24, fontWeight: 800, margin: 0 }}>Help & Onboarding</h1>
        <p style={{ color: C.muted, margin: '4px 0 0', fontSize: 14 }}>
          Complete setup to go live with Tara
        </p>
      </div>

      {/* Setup checklist */}
      <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: '24px 28px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Setup Checklist</h2>
            <p style={{ color: C.muted, margin: '4px 0 0', fontSize: 13 }}>{completedCount} of {steps.length} complete</p>
          </div>
          <div style={{ fontSize: 24, fontWeight: 800, color: pct === 100 ? C.green : C.copper }}>
            {pct}%
          </div>
        </div>

        {/* Progress bar */}
        <div style={{ height: 6, background: '#1E2229', borderRadius: 3, marginBottom: 24 }}>
          <div style={{ height: '100%', width: `${pct}%`, background: pct === 100 ? C.green : C.copper, borderRadius: 3, transition: 'width 0.5s' }} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {steps.map((step, i) => (
            <div
              key={step.key}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                padding: '14px 16px',
                background: '#0B0D10',
                border: `1px solid ${step.done ? '#064E3B' : C.border}`,
                borderRadius: 12,
              }}
            >
              <div
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 13,
                  fontWeight: 700,
                  flexShrink: 0,
                  background: step.done ? '#064E3B' : '#1E2229',
                  color: step.done ? C.green : C.muted,
                }}
              >
                {step.done ? '✓' : i + 1}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: step.done ? 500 : 600, color: step.done ? C.muted : C.text, textDecoration: step.done ? 'line-through' : 'none' }}>
                  {step.label}
                </div>
              </div>
              {step.action && !step.done && (
                <a
                  href={step.action.href}
                  style={{ fontSize: 12, color: C.copper, textDecoration: 'none', fontWeight: 600, whiteSpace: 'nowrap', flexShrink: 0 }}
                >
                  {step.action.label}
                </a>
              )}
              {step.done && <span style={{ color: C.green, fontSize: 12, whiteSpace: 'nowrap', flexShrink: 0 }}>✓ Done</span>}
            </div>
          ))}
        </div>
      </div>

      {/* Quick actions */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>

        {/* Test call */}
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: '20px 24px' }}>
          <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 700 }}>📞 Test Tara</h3>
          <p style={{ color: C.muted, fontSize: 13, margin: '0 0 16px' }}>
            Call the test line to hear Tara&apos;s greeting and confirm call flow.
          </p>
          <a
            href="tel:+14709703015"
            style={{
              display: 'inline-block',
              background: C.copper,
              color: '#0B0D10',
              textDecoration: 'none',
              borderRadius: 10,
              padding: '10px 20px',
              fontSize: 14,
              fontWeight: 700,
            }}
          >
            Call Test Line → +1 (470) 970-3015
          </a>
        </div>

        {/* Support */}
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: '20px 24px' }}>
          <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 700 }}>💬 Get Support</h3>
          <p style={{ color: C.muted, fontSize: 13, margin: '0 0 16px' }}>
            Questions about setup, Tara&apos;s responses, or your account?
          </p>
          <a
            href="mailto:support@forgepipelineai.com"
            style={{
              display: 'inline-block',
              background: C.surface,
              color: C.copper,
              textDecoration: 'none',
              borderRadius: 10,
              padding: '10px 20px',
              fontSize: 14,
              fontWeight: 600,
              border: `1px solid ${C.copper}`,
            }}
          >
            support@forgepipelineai.com
          </a>
        </div>

        {/* Quick links */}
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: '20px 24px' }}>
          <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 700 }}>🔗 Quick Links</h3>
          {[
            { label: 'Dashboard', href: '/dashboard' },
            { label: 'View all calls', href: '/dashboard/calls' },
            { label: 'Lead pipeline', href: '/dashboard/leads' },
            { label: 'Tara settings', href: '/dashboard/settings' },
            { label: 'Billing & plan', href: '/dashboard/billing' },
          ].map(({ label, href }) => (
            <a
              key={href}
              href={href}
              style={{
                display: 'block',
                padding: '8px 0',
                color: C.muted,
                textDecoration: 'none',
                fontSize: 14,
                borderBottom: `1px solid ${C.border}`,
              }}
            >
              {label}
            </a>
          ))}
        </div>
      </div>

      {/* FAQ */}
      <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: '24px 28px' }}>
        <h2 style={{ margin: '0 0 20px', fontSize: 16, fontWeight: 700 }}>Frequently Asked Questions</h2>
        {[
          { q: 'How does Tara answer calls?', a: 'Tara uses your ElevenLabs AI agent configured with your business info and knowledge base. When someone calls your Twilio number, the call routes to Tara automatically.' },
          { q: 'How do I pause Tara?', a: 'Use the Tara Live/Paused toggle on the Dashboard or Settings page. When paused, calls are forwarded to your owner cell number.' },
          { q: 'What is the estimated revenue?', a: 'The dashboard shows estimated revenue based on (leads today × avg job value). Set your avg job value in Settings to make it accurate for your business.' },
          { q: 'Can I see call transcripts?', a: 'Yes — go to the Calls page and click any row to see the full transcript, AI summary, and audio recording for that call.' },
          { q: 'How do I add business knowledge?', a: 'Go to Settings → Knowledge Base and add facts, pricing rules, or FAQs. Tara uses these when responding to callers.' },
        ].map(({ q, a }) => (
          <details key={q} style={{ borderBottom: `1px solid ${C.border}`, paddingBottom: 12, marginBottom: 12 }}>
            <summary style={{ cursor: 'pointer', fontSize: 14, fontWeight: 600, padding: '4px 0', listStyle: 'none', display: 'flex', justifyContent: 'space-between' }}>
              {q}
              <span style={{ color: C.muted }}>+</span>
            </summary>
            <p style={{ margin: '10px 0 0', fontSize: 13, color: C.muted, lineHeight: 1.6 }}>{a}</p>
          </details>
        ))}
      </div>
    </div>
  );
}
