// ForgePipeline AI — Call Detail Page
// Shows transcript, summary, and audio player for a single ElevenLabs conversation.
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface TranscriptLine {
  role: 'agent' | 'user';
  message: string;
  timeInCallSecs: number;
}

const CALLBACK_STATUSES = [
  { value: 'needs_callback', label: 'Needs Callback' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'quoted', label: 'Quoted' },
  { value: 'won', label: 'Won' },
  { value: 'lost', label: 'Lost' },
];

interface CallDetail {
  id: string;
  callerPhone: string | null;
  startTime: string;
  durationSecs: number;
  outcome: string;
  summaryTitle: string | null;
  transcriptSummary: string | null;
  terminationReason: string;
  transcript: TranscriptLine[];
  audioUrl: string;
}

const C = {
  surface: '#13161C',
  border: '#1E2229',
  copper: '#B87333',
  text: '#F9FAFB',
  muted: '#6B7280',
  green: '#10B981',
};

function fmt(secs: number) {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function CallDetailPage({ params }: { params: { id: string } }) {
  const [call, setCall] = useState<CallDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [callbackStatus, setCallbackStatus] = useState('needs_callback');
  const [callingBack, setCallingBack] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/calls/${params.id}`);
        if (res.status === 401) {
          window.location.href = '/auth/login';
          return;
        }
        if (!res.ok) {
          setError('Call not found');
          return;
        }
        const data = (await res.json()) as CallDetail;
        setCall(data);
      } catch {
        setError('Failed to load call');
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [params.id]);

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 300 }}>
        <div style={{ width: 24, height: 24, border: `2px solid ${C.copper}`, borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      </div>
    );
  }

  if (error || !call) {
    return (
      <div style={{ textAlign: 'center', padding: 48 }}>
        <p style={{ color: C.muted }}>{error || 'Call not found'}</p>
        <Link href="/dashboard/calls" style={{ color: C.copper, textDecoration: 'none' }}>← Back to calls</Link>
      </div>
    );
  }

  const startTime = new Date(call.startTime);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 900 }}>

      {/* Back link */}
      <Link href="/dashboard/calls" style={{ color: C.copper, fontSize: 13, textDecoration: 'none', fontWeight: 600 }}>
        ← Back to calls
      </Link>

      {/* Header card */}
      <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: '24px 28px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>
              {call.callerPhone ?? 'Unknown caller'}
            </h1>
            <p style={{ margin: '8px 0 0', fontSize: 14, color: C.muted }}>
              {startTime.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
              {' · '}
              {startTime.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}
              {' · '}
              {fmt(call.durationSecs)}
            </p>
          </div>
          <span style={{ padding: '4px 14px', borderRadius: 20, fontSize: 13, fontWeight: 600, background: '#064E3B', color: C.green }}>
            {call.outcome}
          </span>
        </div>

        {/* Callback actions */}
        <div style={{ marginTop: 20, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          <a
            data-tour="btn-callback"
            href={`tel:${call.callerPhone ?? ''}`}
            onClick={() => { setCallingBack(true); setTimeout(() => setCallingBack(false), 2000); }}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              background: callingBack ? '#064E3B' : C.copper, color: callingBack ? C.green : '#0B0D10',
              borderRadius: 10, padding: '10px 20px', fontSize: 14, fontWeight: 700,
              textDecoration: 'none', border: 'none', cursor: 'pointer',
              transition: 'all 0.15s',
            }}
          >
            {callingBack ? '📞 Calling…' : '📲 Call Back'}
          </a>

          <select
            data-tour="status-selector"
            value={callbackStatus}
            onChange={(e) => setCallbackStatus(e.target.value)}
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

        {/* Audio player */}
        {call.audioUrl ? (
          <div style={{ marginTop: 20 }}>
            <p style={{ fontSize: 12, color: C.muted, marginBottom: 8 }}>Call recording</p>
            {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
            <audio
              controls
              src={call.audioUrl}
              style={{ width: '100%', borderRadius: 8 }}
            />
          </div>
        ) : (
          <div style={{ marginTop: 16, fontSize: 13, color: C.muted }}>
            🔇 Audio not available for this call
          </div>
        )}
      </div>

      {/* Summary */}
      {(call.summaryTitle || call.transcriptSummary) && (
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: '20px 24px' }}>
          <h2 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 700 }}>
            {call.summaryTitle ?? 'Call Summary'}
          </h2>
          {call.transcriptSummary && (
            <p style={{ margin: 0, fontSize: 14, color: '#D1D5DB', lineHeight: 1.65 }}>
              {call.transcriptSummary}
            </p>
          )}
        </div>
      )}

      {/* Transcript */}
      <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: '20px 24px' }}>
        <h2 style={{ margin: '0 0 20px', fontSize: 16, fontWeight: 700 }}>Transcript</h2>
        {call.transcript.length === 0 ? (
          <p style={{ color: C.muted, fontSize: 14 }}>No transcript available.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {call.transcript.map((line, i) => (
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
                    {line.role === 'agent' ? 'Tara' : 'Caller'} · {fmt(line.timeInCallSecs)}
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
        )}
      </div>
    </div>
  );
}
