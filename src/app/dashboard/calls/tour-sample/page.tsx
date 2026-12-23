// ForgePipeline AI — Tour Sample Call Detail
// Hardcoded demo page for Maria Lopez — only shown during guided tour.
// Never touches the database.
'use client';

import { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { isTourActive, getTourStep, setTourStep } from '@/lib/tour-state';

const C = {
  surface: '#13161C',
  border: '#1E2229',
  copper: '#B87333',
  text: '#F9FAFB',
  muted: '#6B7280',
  green: '#10B981',
  amber: '#F59E0B',
};

const CALLBACK_STATUSES = [
  { value: 'needs_callback', label: 'Needs Callback' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'quoted', label: 'Quoted' },
  { value: 'won', label: 'Won' },
  { value: 'lost', label: 'Lost' },
];

const SAMPLE_TRANSCRIPT = [
  { role: 'agent' as const, message: "Hi, thank you for calling! This is Tara with Sample Insurance Agency. How can I help you today?", timeInCallSecs: 2 },
  { role: 'user' as const, message: "Hi, I want to add a 2024 Honda CR-V to my auto policy. I also have a question about rental reimbursement.", timeInCallSecs: 10 },
  { role: 'agent' as const, message: "Of course, I'd be happy to help with that! I can note the CR-V addition and your rental reimbursement question. I'll make sure the owner follows up with you. What's the best number to reach you?", timeInCallSecs: 20 },
  { role: 'user' as const, message: "This number is fine. When do you think they'll call back?", timeInCallSecs: 42 },
  { role: 'agent' as const, message: "Usually within a few hours during business hours. I've logged your request as a priority callback. Is there anything else I can help you with?", timeInCallSecs: 55 },
  { role: 'user' as const, message: "No, that's all. Thanks!", timeInCallSecs: 70 },
  { role: 'agent' as const, message: "You're welcome! Have a great day, Maria!", timeInCallSecs: 76 },
];

function fmt(secs: number) {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

// Simple toast
function Toast({ message, onDone }: { message: string; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2500);
    return () => clearTimeout(t);
  }, [onDone]);

  return (
    <div style={{
      position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)',
      background: '#064E3B', border: '1px solid #10B981', color: '#F9FAFB',
      borderRadius: 10, padding: '12px 20px', fontSize: 14, fontWeight: 600,
      zIndex: 20000, boxShadow: '0 4px 20px rgba(0,0,0,0.5)', whiteSpace: 'nowrap',
    }}>
      {message}
    </div>
  );
}

export default function TourSampleCallPage() {
  const router = useRouter();
  const [callbackStatus, setCallbackStatus] = useState('needs_callback');
  const [toast, setToast] = useState('');
  const [tourStep, setLocalTourStep] = useState(1);
  const advanceCalledRef = useRef(false);

  useEffect(() => {
    if (isTourActive()) {
      setLocalTourStep(getTourStep());
    }
  }, []);

  function handleCallBack() {
    // Tour step 1: show toast instead of placing real call
    if (isTourActive() && getTourStep() === 1 && !advanceCalledRef.current) {
      advanceCalledRef.current = true;
      setToast('This would call Maria Lopez (+15555550101)');
      setTimeout(() => {
        // Advance tour to step 2
        setTourStep(2);
        setLocalTourStep(2);
        // Trigger TourManager re-render by dispatching a custom event
        window.dispatchEvent(new Event('fp-tour-step-change'));
        advanceCalledRef.current = false;
      }, 2500);
    }
  }

  function handleStatusChange(val: string) {
    setCallbackStatus(val);
    // Tour step 2: advance on any status change
    if (isTourActive() && getTourStep() === 2) {
      setTimeout(() => {
        setTourStep(3);
        // TourManager handles navigation to approvals
        (window as Window & { fpAdvanceTour?: () => void }).fpAdvanceTour?.();
      }, 400);
    }
  }

  const startTime = new Date(Date.now() - 25 * 60 * 1000);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 900 }}>
      {toast && <Toast message={toast} onDone={() => setToast('')} />}

      {/* Back link */}
      <Link href="/dashboard/calls" style={{ color: C.copper, fontSize: 13, textDecoration: 'none', fontWeight: 600 }}>
        ← Back to calls
      </Link>

      {/* Tour mode banner */}
      <div style={{
        background: 'rgba(184,115,51,0.1)',
        border: '1px solid rgba(184,115,51,0.4)',
        borderRadius: 10,
        padding: '10px 16px',
        fontSize: 13,
        color: C.copper,
        fontWeight: 600,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
      }}>
        🎓 Sample lead — tour mode · No real data is shown or stored
      </div>

      {/* Header card */}
      <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: '24px 28px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Maria Lopez</h1>
            <div style={{ fontSize: 14, color: C.muted, fontFamily: 'monospace', marginTop: 2 }}>+15555550101</div>
            <p style={{ margin: '8px 0 0', fontSize: 14, color: C.muted }}>
              {startTime.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
              {' · '}
              {startTime.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}
              {' · '}
              {fmt(94)}
            </p>
          </div>
          <span style={{ padding: '4px 14px', borderRadius: 20, fontSize: 13, fontWeight: 600, background: '#451A03', color: C.amber }}>
            Needs Callback
          </span>
        </div>

        {/* Callback actions */}
        <div style={{ marginTop: 20, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          <button
            data-tour="btn-callback"
            onClick={handleCallBack}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              background: C.copper, color: '#0B0D10',
              borderRadius: 10, padding: '10px 20px', fontSize: 14, fontWeight: 700,
              textDecoration: 'none', border: 'none', cursor: 'pointer',
              transition: 'all 0.15s',
            }}
          >
            📲 Call Back
          </button>

          <select
            data-tour="status-selector"
            value={callbackStatus}
            onChange={(e) => handleStatusChange(e.target.value)}
            style={{
              background: '#1E2229', border: `1px solid ${C.border}`,
              borderRadius: 10, padding: '10px 14px', color: C.text,
              fontSize: 13, cursor: 'pointer', outline: 'none',
            }}
            aria-label="Callback status"
          >
            {CALLBACK_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>

          <span style={{ fontSize: 12, color: C.muted }}>Update status after each callback attempt</span>
        </div>

        {/* No audio in tour mode */}
        <div style={{ marginTop: 16, fontSize: 13, color: C.muted }}>
          🔇 Audio not available in tour mode
        </div>
      </div>

      {/* Summary */}
      <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: '20px 24px' }}>
        <h2 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 700 }}>
          Adding a 2024 Honda CR-V — rental reimbursement question
        </h2>
        <p style={{ margin: 0, fontSize: 14, color: '#D1D5DB', lineHeight: 1.65 }}>
          Maria called about adding a 2024 Honda CR-V to her auto policy. She asked if rental reimbursement is included.
          Caller needs a callback to get a quote and confirm coverage details. NEEDS_CALLBACK.
        </p>
      </div>

      {/* Transcript */}
      <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: '20px 24px' }}>
        <h2 style={{ margin: '0 0 20px', fontSize: 16, fontWeight: 700 }}>Transcript</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {SAMPLE_TRANSCRIPT.map((line, i) => (
            <div
              key={i}
              style={{
                display: 'flex',
                gap: 12,
                alignItems: 'flex-start',
                flexDirection: line.role === 'agent' ? 'row' : 'row-reverse',
              }}
            >
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 11,
                  fontWeight: 700,
                  background: line.role === 'agent' ? '#B87333' : '#1E2229',
                  color: line.role === 'agent' ? '#0B0D10' : C.muted,
                }}
              >
                {line.role === 'agent' ? 'T' : 'U'}
              </div>
              <div style={{ flex: 1, maxWidth: 'calc(100% - 44px)' }}>
                <div style={{ fontSize: 11, color: C.muted, marginBottom: 4 }}>
                  {line.role === 'agent' ? 'Tara' : 'Maria'} · {fmt(line.timeInCallSecs)}
                </div>
                <div
                  style={{
                    background: line.role === 'agent' ? '#1A1E27' : '#0F1117',
                    border: `1px solid ${C.border}`,
                    borderRadius: 12,
                    padding: '10px 14px',
                    fontSize: 14,
                    lineHeight: 1.6,
                    color: line.role === 'agent' ? C.text : '#D1D5DB',
                  }}
                >
                  {line.message}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
