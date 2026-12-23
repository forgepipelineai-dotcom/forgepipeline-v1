// ForgePipeline AI — Call Forwarding Setup Guide
'use client';

import Link from 'next/link';
import { useState } from 'react';

const C = {
  bg: '#0B0D10',
  surface: '#13161C',
  border: '#1E2229',
  copper: '#B87333',
  text: '#F9FAFB',
  muted: '#6B7280',
  green: '#10B981',
};

function Step({ num, children }: { num: number; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start', marginBottom: 12 }}>
      <div style={{
        width: 26, height: 26, borderRadius: '50%', background: '#1E2229',
        border: `1px solid ${C.border}`, display: 'flex', alignItems: 'center',
        justifyContent: 'center', fontSize: 12, fontWeight: 700, color: C.copper, flexShrink: 0,
      }}>
        {num}
      </div>
      <div style={{ fontSize: 14, color: '#D1D5DB', lineHeight: 1.6, paddingTop: 3 }}>{children}</div>
    </div>
  );
}

function Code({ children }: { children: string }) {
  return (
    <code style={{
      background: '#1E2229', border: `1px solid ${C.border}`,
      borderRadius: 6, padding: '2px 8px', fontSize: 14,
      fontFamily: 'monospace', color: '#F3F4F6', letterSpacing: '0.05em',
    }}>
      {children}
    </code>
  );
}

export default function CallForwardingPage() {
  const [testVisible, setTestVisible] = useState(false);
  const demoLine = '+14709343444';

  return (
    <div style={{ maxWidth: 820, display: 'flex', flexDirection: 'column', gap: 24 }}>

      <Link href="/dashboard/help" style={{ color: C.copper, fontSize: 13, textDecoration: 'none', fontWeight: 600 }}>
        Back to Help
      </Link>

      <div>
        <h1 style={{ fontSize: 26, fontWeight: 800, margin: '0 0 8px' }}>Call Forwarding Setup</h1>
        <p style={{ color: C.muted, margin: 0, fontSize: 15, lineHeight: 1.6 }}>
          Forward your phone to Tara so she answers when you can&apos;t. Pick your carrier below — takes under 2 minutes.
        </p>
      </div>

      {/* Test it banner */}
      <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: '20px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <p style={{ margin: 0, fontWeight: 700, fontSize: 15, color: C.text }}>Test it after setup</p>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: C.muted }}>
              Call your own number, let it ring 4 times. Tara should answer.
            </p>
          </div>
          <button
            onClick={() => setTestVisible(!testVisible)}
            style={{
              background: C.copper, color: '#0B0D10', border: 'none', borderRadius: 10,
              padding: '10px 20px', fontSize: 13, fontWeight: 700, cursor: 'pointer',
            }}
          >
            Show test instructions
          </button>
        </div>
        {testVisible && (
          <div style={{ marginTop: 16, padding: '14px 18px', background: '#0B0D10', borderRadius: 10, border: `1px solid ${C.border}` }}>
            <ol style={{ margin: 0, paddingLeft: 20, fontSize: 14, color: '#D1D5DB', lineHeight: 2 }}>
              <li>Set up call forwarding using the steps below.</li>
              <li>From a <strong>different phone</strong>, call your business line.</li>
              <li>Let it ring <strong>4–5 times</strong> without answering.</li>
              <li>Tara should answer and introduce herself.</li>
              <li>If she doesn&apos;t, check the forwarding code was entered correctly.</li>
            </ol>
            <div style={{ marginTop: 14 }}>
              <p style={{ margin: '0 0 8px', fontSize: 13, color: C.muted }}>Or call the Tara demo line directly:</p>
              <a
                href={`tel:${demoLine}`}
                style={{
                  display: 'inline-block', background: '#064E3B', color: C.green,
                  textDecoration: 'none', padding: '8px 16px', borderRadius: 8,
                  fontSize: 14, fontWeight: 700, fontFamily: 'monospace',
                }}
              >
                {demoLine}
              </a>
            </div>
          </div>
        )}
      </div>

      {/* AT&T — verified, show steps */}
      <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, overflow: 'hidden' }}>
        <div style={{ padding: '18px 24px', borderBottom: `1px solid ${C.border}` }}>
          <span style={{ fontSize: 17, fontWeight: 700, color: C.text }}>AT&amp;T</span>
        </div>
        <div style={{ padding: '20px 24px' }}>
          <div style={{
            background: '#0F1117', borderRadius: 10, padding: '12px 16px',
            border: `1px solid ${C.border}`, marginBottom: 20,
          }}>
            <p style={{ margin: 0, fontSize: 13, color: C.muted, lineHeight: 1.6 }}>
              <strong style={{ color: '#D1D5DB' }}>Forward on no answer</strong> — only forwards if you don&apos;t pick up after a few rings. Best for ForgePipeline.{' '}
              <strong style={{ color: '#D1D5DB' }}>Forward always</strong> — every call goes straight to Tara, even if you&apos;re available.
            </p>
          </div>

          <h3 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 700, color: C.text }}>How to enable</h3>
          <Step num={1}>Dial <Code>*61</Code> then your ForgePipeline forwarding number, then <Code>#</Code></Step>
          <Step num={2}>Full code: <Code>*61+1XXXXXXXXXX#</Code> (replace X&apos;s with your forwarding number)</Step>
          <Step num={3}>Press <strong style={{ color: C.text }}>Call/Send</strong>. You&apos;ll hear a confirmation tone.</Step>
          <div style={{ background: '#0F1117', borderRadius: 8, padding: '10px 14px', marginTop: 4, marginBottom: 20, fontSize: 13, color: C.muted }}>
            This sets <strong style={{ color: '#D1D5DB' }}>forward on no answer</strong>. For forward-always, use <Code>*21</Code> instead.
          </div>

          <h3 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 700, color: C.text }}>How to test</h3>
          <Step num={1}>Call your own number from a different phone. Let it ring 4 times — Tara should answer after the 4th ring.</Step>

          <h3 style={{ margin: '16px 0 12px', fontSize: 14, fontWeight: 700, color: C.text }}>How to turn it off</h3>
          <Step num={1}>To cancel forward-on-no-answer: dial <Code>#61#</Code> and press Call.</Step>
          <Step num={2}>To cancel forward-always: dial <Code>#21#</Code> and press Call.</Step>

          <div style={{ marginTop: 16, padding: '10px 14px', background: '#1E2229', borderRadius: 8, fontSize: 13, color: C.muted }}>
            AT&amp;T may also support <Code>*71</Code> for some plans. If <Code>*61</Code> doesn&apos;t work, try <Code>*71</Code> and contact AT&amp;T support.
          </div>
        </div>
      </div>

      {/* Verizon, T-Mobile, VoIP — setup call */}
      {['Verizon', 'T-Mobile', 'VoIP / Office Line'].map((carrier) => (
        <div key={carrier} style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: '18px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 17, fontWeight: 700, color: C.text }}>{carrier}</span>
          <span style={{ fontSize: 14, color: C.muted }}>We&apos;ll set this up together on your setup call.</span>
        </div>
      ))}

      {/* What the codes mean */}
      <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: '20px 24px' }}>
        <h2 style={{ margin: '0 0 16px', fontSize: 16, fontWeight: 700 }}>What do these codes mean?</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
          {[
            { label: 'Forward on no answer', desc: "Your phone rings first. If you don't pick up, it forwards to Tara. Best for ForgePipeline." },
            { label: 'Forward always', desc: "Every call goes straight to Tara without ringing you first. Use when you're totally unavailable." },
            { label: 'Forward when busy', desc: 'Only forwards when you\'re on another call. Good as a backup option.' },
            { label: 'Ring timeout', desc: 'How many seconds your phone rings before forwarding. Set to 20–25s (4 rings) for best results.' },
          ].map((item) => (
            <div key={item.label} style={{ background: '#0F1117', borderRadius: 10, padding: '14px 16px' }}>
              <p style={{ margin: '0 0 6px', fontSize: 13, fontWeight: 700, color: C.text }}>{item.label}</p>
              <p style={{ margin: 0, fontSize: 13, color: C.muted, lineHeight: 1.5 }}>{item.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Print hint */}
      <div style={{ padding: '12px 16px', background: '#0F1117', borderRadius: 10, fontSize: 12, color: C.muted, textAlign: 'center' }}>
        To print this page: <strong style={{ color: '#D1D5DB' }}>Cmd+P</strong> (Mac) or <strong style={{ color: '#D1D5DB' }}>Ctrl+P</strong> (Windows) — it&apos;s formatted for print.
      </div>

      <style>{`
        @media print {
          body { background: white !important; color: black !important; }
          aside, header { display: none !important; }
          main { padding: 0 !important; }
          button { display: none !important; }
        }
      `}</style>
    </div>
  );
}
