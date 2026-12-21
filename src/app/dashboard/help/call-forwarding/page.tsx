// ForgePipeline AI — Call Forwarding Setup Guide
// Printable layout: covers AT&T, Verizon, T-Mobile, VoIP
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
  amber: '#F59E0B',
  red: '#EF4444',
};

function Badge({ type }: { type: 'verified' | 'sourced' }) {
  if (type === 'verified') {
    return (
      <span style={{ fontSize: 11, fontWeight: 600, color: C.green, background: '#064E3B', padding: '2px 8px', borderRadius: 20 }}>
        ✅ Verified
      </span>
    );
  }
  return (
    <span style={{ fontSize: 11, fontWeight: 600, color: C.amber, background: '#451A03', padding: '2px 8px', borderRadius: 20 }}>
      ⚠️ Sourced
    </span>
  );
}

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

function CarrierCard({
  name,
  color,
  badge,
  enable,
  test,
  disable,
  note,
}: {
  name: string;
  color: string;
  badge: 'verified' | 'sourced';
  enable: React.ReactNode;
  test: React.ReactNode;
  disable: React.ReactNode;
  note?: string;
}) {
  const [open, setOpen] = useState(true);

  return (
    <div style={{
      background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16,
      overflow: 'hidden', marginBottom: 16,
    }}>
      {/* Header */}
      <button
        onClick={() => setOpen(!open)}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '18px 24px', background: 'none', border: 'none', cursor: 'pointer',
          borderBottom: open ? `1px solid ${C.border}` : 'none',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 20, fontWeight: 900, color, fontFamily: 'monospace' }}>{name}</span>
          <Badge type={badge} />
        </div>
        <span style={{ color: C.muted, fontSize: 18 }}>{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div style={{ padding: '20px 24px' }}>
          {/* Forward on no answer vs always */}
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
          {enable}

          <h3 style={{ margin: '16px 0 12px', fontSize: 14, fontWeight: 700, color: C.text }}>How to test</h3>
          {test}

          <h3 style={{ margin: '16px 0 12px', fontSize: 14, fontWeight: 700, color: C.text }}>How to turn it off</h3>
          {disable}

          {note && (
            <div style={{ marginTop: 16, padding: '10px 14px', background: '#1E2229', borderRadius: 8, fontSize: 13, color: C.muted }}>
              💡 {note}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function CallForwardingPage() {
  const [testVisible, setTestVisible] = useState(false);
  const demoLine = '+14709343444';

  return (
    <div style={{ maxWidth: 820, display: 'flex', flexDirection: 'column', gap: 24 }}>

      {/* Back link */}
      <Link href="/dashboard/help" style={{ color: C.copper, fontSize: 13, textDecoration: 'none', fontWeight: 600 }}>
        ← Back to Help
      </Link>

      {/* Header */}
      <div>
        <h1 style={{ fontSize: 26, fontWeight: 800, margin: '0 0 8px' }}>📲 Call Forwarding Setup</h1>
        <p style={{ color: C.muted, margin: 0, fontSize: 15, lineHeight: 1.6 }}>
          Forward your phone to Tara so she answers when you can&apos;t. Pick your carrier below — takes under 2 minutes.
        </p>
      </div>

      {/* Test it banner */}
      <div style={{
        background: '#13161C', border: `1px solid ${C.border}`, borderRadius: 16, padding: '20px 24px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <p style={{ margin: 0, fontWeight: 700, fontSize: 15, color: C.text }}>
              🧪 Test it after setup
            </p>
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
              <li>Set up call forwarding using the instructions below.</li>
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
                📞 {demoLine}
              </a>
            </div>
          </div>
        )}
      </div>

      {/* AT&T */}
      <CarrierCard
        name="AT&T"
        color="#00A8E0"
        badge="sourced"
        enable={
          <>
            <Step num={1}>Dial <Code>*61</Code> then your ForgePipeline forwarding number, then <Code>#</Code></Step>
            <Step num={2}>Full code: <Code>*61+1XXXXXXXXXX#</Code> (replace X&apos;s with your forwarding number)</Step>
            <Step num={3}>Press <strong style={{ color: C.text }}>Call/Send</strong>. You&apos;ll hear a confirmation tone.</Step>
            <div style={{ background: '#0F1117', borderRadius: 8, padding: '10px 14px', marginTop: 4, fontSize: 13, color: C.muted }}>
              This sets <strong style={{ color: '#D1D5DB' }}>forward on no answer</strong>. For forward-always, use <Code>*21</Code> instead.
            </div>
          </>
        }
        test={
          <Step num={1}>Call your own number from a different phone. Let it ring 4 times — Tara should answer after the 4th ring.</Step>
        }
        disable={
          <>
            <Step num={1}>To cancel forward-on-no-answer: dial <Code>#61#</Code> and press Call.</Step>
            <Step num={2}>To cancel forward-always: dial <Code>#21#</Code> and press Call.</Step>
          </>
        }
        note="AT&T may also support *71 for some plans. If *61 doesn't work, try *71 and contact AT&T support."
      />

      {/* Verizon */}
      <CarrierCard
        name="Verizon"
        color="#CD040B"
        badge="sourced"
        enable={
          <>
            <Step num={1}>Dial <Code>*71</Code> then your ForgePipeline forwarding number and press <strong style={{ color: C.text }}>Call/Send</strong></Step>
            <Step num={2}>Full code: <Code>*71+1XXXXXXXXXX</Code> — no # needed at end</Step>
            <Step num={3}>Wait for confirmation tone before hanging up.</Step>
            <div style={{ background: '#0F1117', borderRadius: 8, padding: '10px 14px', marginTop: 4, fontSize: 13, color: C.muted }}>
              <Code>*71</Code> = conditional forward (rings you first). For forward-always: <Code>*72</Code>.
            </div>
          </>
        }
        test={
          <Step num={1}>Call your line from another number. Let it ring 4–5 times without answering — Tara should pick up.</Step>
        }
        disable={
          <>
            <Step num={1}>Cancel conditional forward: dial <Code>*73</Code> and press Call.</Step>
            <Step num={2}>Cancel forward-always: dial <Code>*720</Code> and press Call.</Step>
          </>
        }
        note="Verizon business lines sometimes have different codes. Check My Verizon → Account Settings → Call Forwarding if codes don't work."
      />

      {/* T-Mobile */}
      <CarrierCard
        name="T-Mobile"
        color="#E20074"
        badge="sourced"
        enable={
          <>
            <Step num={1}>Dial <Code>**61*+1XXXXXXXXXX#</Code> (replace X&apos;s with forwarding number) and press Call</Step>
            <Step num={2}>Important: include the <Code>+1</Code> country code and both asterisks at the start</Step>
            <Step num={3}>Confirmation message will appear or play after a few seconds.</Step>
            <div style={{ background: '#0F1117', borderRadius: 8, padding: '10px 14px', marginTop: 4, fontSize: 13, color: C.muted }}>
              <Code>**61*</Code> = forward when unanswered. For busy: <Code>**67*</Code>. For forward-always: <Code>**21*</Code>.
            </div>
          </>
        }
        test={
          <Step num={1}>Call your line and let it ring 4 times. Tara should answer. If not, verify you used the full <Code>**61*+1XXXXXXXXXX#</Code> format.</Step>
        }
        disable={
          <>
            <Step num={1}>Cancel forward-when-unanswered: dial <Code>##61#</Code> and press Call.</Step>
            <Step num={2}>Cancel all forwards: dial <Code>##002#</Code> and press Call.</Step>
          </>
        }
        note="T-Mobile codes use MMI format (## prefix to cancel). Some T-Mobile prepaid plans require using the My T-Mobile app instead."
      />

      {/* VoIP */}
      <CarrierCard
        name="VoIP / Office Line"
        color="#6366F1"
        badge="sourced"
        enable={
          <>
            <Step num={1}>Log into your VoIP provider&apos;s admin portal (RingCentral, Vonage, 8x8, Ooma, etc.)</Step>
            <Step num={2}>Navigate to <strong style={{ color: C.text }}>Call Handling</strong> or <strong style={{ color: C.text }}>Call Forwarding</strong> settings</Step>
            <Step num={3}>Set &ldquo;Forward unanswered calls to:&rdquo; and enter your ForgePipeline number</Step>
            <Step num={4}>Set ring timeout to <strong style={{ color: C.text }}>20–25 seconds</strong> (4 rings) before forwarding</Step>
            <div style={{ background: '#0F1117', borderRadius: 8, padding: '10px 14px', marginTop: 8, fontSize: 13, color: C.muted }}>
              <strong style={{ color: '#D1D5DB' }}>SIP users:</strong> Look for &ldquo;No Answer Forward&rdquo; or &ldquo;Unconditional Forward&rdquo; in your SIP server settings.
              The SIP header to set is <Code>Diversion</Code> with your forwarding URI. Contact your SIP provider if unsure.
            </div>
          </>
        }
        test={
          <Step num={1}>Call your business number from an external line. Let it ring past your ring timeout — Tara should answer after your set delay.</Step>
        }
        disable={
          <>
            <Step num={1}>Return to your VoIP portal and disable call forwarding, or change the destination back to voicemail.</Step>
            <Step num={2}>Save settings — changes are usually instant with VoIP.</Step>
          </>
        }
        note="VoIP forwarding varies by provider. If you use a hosted PBX, contact your IT team or provider — they may need to configure forwarding at the system level."
      />

      {/* What the codes mean */}
      <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: '20px 24px' }}>
        <h2 style={{ margin: '0 0 16px', fontSize: 16, fontWeight: 700 }}>📖 What do these codes mean?</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
          {[
            { label: 'Forward on no answer', desc: 'Your phone rings first. If you don\'t pick up, it forwards to Tara. Best for ForgePipeline.' },
            { label: 'Forward always', desc: 'Every call goes straight to Tara without ringing you first. Use when you\'re totally unavailable.' },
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
        🖨️ To print this page: <strong style={{ color: '#D1D5DB' }}>Cmd+P</strong> (Mac) or <strong style={{ color: '#D1D5DB' }}>Ctrl+P</strong> (Windows) — it&apos;s formatted for print.
      </div>

      {/* Print styles */}
      <style>{`
        @media print {
          body { background: white !important; color: black !important; }
          aside, header { display: none !important; }
          main { padding: 0 !important; }
          button { display: none !important; }
          a[href^="tel"] { color: inherit !important; text-decoration: none !important; }
        }
      `}</style>
    </div>
  );
}
