// ForgePipeline AI — Calls Page
// Real ElevenLabs conversation data. No hardcoded samples.
'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { isTourActive, getTourStep, setTourStep } from '@/lib/tour-state';

interface Call {
  id: string;
  callerPhone: string | null;
  startTime: string;
  durationSecs: number;
  outcome: string;
  summaryTitle: string | null;
  terminationReason: string;
  direction: string;
}

const C = {
  bg: '#0B0D10',
  surface: '#13161C',
  border: '#1E2229',
  copper: '#B87333',
  text: '#F9FAFB',
  muted: '#6B7280',
  green: '#10B981',
  amber: '#F59E0B',
};

function OutcomePill({ outcome }: { outcome: string }) {
  const map: Record<string, { bg: string; color: string }> = {
    Booked: { bg: '#064E3B', color: '#10B981' },
    Qualified: { bg: '#1E3A5F', color: '#60A5FA' },
    Connected: { bg: '#1E3A5F', color: '#60A5FA' },
    'No Answer': { bg: '#1F2937', color: '#9CA3AF' },
    Ended: { bg: '#1F2937', color: '#9CA3AF' },
    Spam: { bg: '#1F2937', color: '#9CA3AF' },
  };
  const s = map[outcome] ?? { bg: '#1F2937', color: '#9CA3AF' };
  return (
    <span style={{ padding: '2px 10px', borderRadius: 12, fontSize: 12, fontWeight: 600, background: s.bg, color: s.color }}>
      {outcome}
    </span>
  );
}

function fmt(secs: number) {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function fmtDateTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' ' +
    d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}

// Tour sample data — only shown during tour, never persisted to DB
const TOUR_CALL: Call & { callerName: string } = {
  id: 'tour-sample',
  callerPhone: '+15555550101',
  callerName: 'Maria Lopez',
  startTime: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
  durationSecs: 94,
  outcome: 'NEEDS_CALLBACK',
  summaryTitle: 'Adding a 2024 Honda CR-V — rental reimbursement question',
  terminationReason: 'completed',
  direction: 'inbound',
};

export default function CallsPage() {
  const router = useRouter();
  const [calls, setCalls] = useState<Call[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [error, setError] = useState('');
  const [tourMode, setTourMode] = useState(false);

  useEffect(() => {
    const update = () => setTourMode(isTourActive() && getTourStep() === 0);
    update();
    // Re-check when tour starts or step changes (fpStartTour may be called
    // after this component has already mounted on the same page)
    window.addEventListener('fp-tour-start', update);
    window.addEventListener('fp-tour-step-change', update);
    return () => {
      window.removeEventListener('fp-tour-start', update);
      window.removeEventListener('fp-tour-step-change', update);
    };
  }, []);

  const loadCalls = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ pageSize: '100' });
      if (search) params.set('search', search);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      const res = await fetch(`/api/calls?${params}`);
      if (res.status === 401) {
        window.location.href = '/auth/login?callbackUrl=/dashboard/calls';
        return;
      }
      const data = (await res.json()) as { calls: Call[]; error?: string };
      setCalls(data.calls ?? []);
      if (data.error) setError(data.error);
    } catch {
      setError('Failed to load calls');
    } finally {
      setLoading(false);
    }
  }, [search, dateFrom, dateTo]);

  useEffect(() => {
    void loadCalls();
  }, [loadCalls]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, maxWidth: 1100 }}>

      {/* Header */}
      <div>
        <h1 style={{ fontSize: 24, fontWeight: 800, margin: 0 }}>Calls</h1>
        <p style={{ color: C.muted, margin: '4px 0 0', fontSize: 14 }}>
          Every call handled by Tara — click a row to view transcript and audio
        </p>
      </div>

      {/* Filters */}
      <div
        style={{
          background: C.surface,
          border: `1px solid ${C.border}`,
          borderRadius: 16,
          padding: '16px 20px',
          display: 'flex',
          gap: 12,
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <input
          type="text"
          placeholder="Search by phone number…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={inputStyle}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <label style={{ fontSize: 12, color: C.muted }}>From</label>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} style={{ ...inputStyle, width: 150 }} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <label style={{ fontSize: 12, color: C.muted }}>To</label>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} style={{ ...inputStyle, width: 150 }} />
        </div>
        <button
          onClick={() => { setSearch(''); setDateFrom(''); setDateTo(''); }}
          style={{ fontSize: 12, color: C.muted, background: 'none', border: 'none', cursor: 'pointer', padding: '6px 8px' }}
        >
          Clear
        </button>
      </div>

      {error && (
        <div style={{ background: '#7F1D1D', border: '1px solid #EF4444', borderRadius: 10, padding: '12px 16px', color: '#FCA5A5', fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* Table */}
      <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, overflow: 'hidden' }}>
        <div style={{ padding: '16px 24px', borderBottom: `1px solid ${C.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>{loading ? 'Loading…' : `${calls.length} call${calls.length !== 1 ? 's' : ''}`}</span>
        </div>

{loading ? (
          <div style={{ padding: 40, display: 'flex', justifyContent: 'center' }}>
            <div style={{ width: 24, height: 24, border: `2px solid ${C.copper}`, borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
            <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
          </div>
        ) : calls.length === 0 && !tourMode ? (
          <div style={{ padding: '48px 24px', textAlign: 'center', color: C.muted, fontSize: 14 }}>
            <p style={{ margin: 0, fontWeight: 600 }}>No calls yet</p>
            <p style={{ margin: '8px 0 0', fontSize: 13 }}>
              Once Tara starts answering calls, they&apos;ll appear here with full transcripts.
            </p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 540, borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr>
                  {['Caller', 'Date / Time', 'Duration', 'Outcome', 'Summary', ''].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: '10px 20px',
                        textAlign: 'left',
                        color: C.muted,
                        fontWeight: 500,
                        fontSize: 12,
                        borderBottom: `1px solid ${C.border}`,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {/* Tour sample row — injected at top during tour step 0 */}
                {tourMode && (
                  <tr
                    data-tour="tour-sample-row"
                    style={{ borderBottom: `1px solid ${C.border}`, cursor: 'pointer', background: 'rgba(184,115,51,0.05)' }}
                    onClick={() => {
                      setTourStep(1);
                      router.push('/dashboard/calls/tour-sample');
                    }}
                    onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.background = 'rgba(184,115,51,0.1)')}
                    onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.background = 'rgba(184,115,51,0.05)')}
                  >
                    <td style={{ padding: '14px 20px', color: C.text }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontFamily: 'monospace', fontSize: 13 }}>Maria Lopez</span>
                        <span style={{ fontSize: 10, background: 'rgba(184,115,51,0.2)', color: C.copper, border: `1px solid rgba(184,115,51,0.4)`, borderRadius: 4, padding: '1px 5px', fontWeight: 600 }}>Sample</span>
                      </div>
                      <div style={{ fontSize: 11, color: C.muted, fontFamily: 'monospace' }}>+15555550101</div>
                    </td>
                    <td style={{ padding: '14px 20px', color: C.muted, whiteSpace: 'nowrap' }}>
                      {fmtDateTime(TOUR_CALL.startTime)}
                    </td>
                    <td style={{ padding: '14px 20px', color: C.muted }}>
                      {fmt(TOUR_CALL.durationSecs)}
                    </td>
                    <td style={{ padding: '14px 20px' }}>
                      <OutcomePill outcome="Needs Callback" />
                    </td>
                    <td style={{ padding: '14px 20px', color: C.muted, maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {TOUR_CALL.summaryTitle}
                    </td>
                    <td style={{ padding: '14px 20px' }}>
                      <span style={{ color: C.copper, fontSize: 12, fontWeight: 600 }}>View →</span>
                    </td>
                  </tr>
                )}
                {calls.map((call, idx) => (
                  <tr
                    key={call.id}
                    data-tour={!tourMode && idx === 0 ? 'calls-first-row' : undefined}
                    style={{ borderBottom: `1px solid ${C.border}`, transition: 'background 0.1s' }}
                    onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.background = '#161A22')}
                    onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.background = 'transparent')}
                  >
                    <td style={{ padding: '14px 20px', color: C.text, fontFamily: 'monospace', fontSize: 13 }}>
                      {call.callerPhone ?? '—'}
                    </td>
                    <td style={{ padding: '14px 20px', color: C.muted, whiteSpace: 'nowrap' }}>
                      {fmtDateTime(call.startTime)}
                    </td>
                    <td style={{ padding: '14px 20px', color: C.muted }}>
                      {fmt(call.durationSecs)}
                    </td>
                    <td style={{ padding: '14px 20px' }}>
                      <OutcomePill outcome={call.outcome} />
                    </td>
                    <td style={{ padding: '14px 20px', color: C.muted, maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {call.summaryTitle ?? '—'}
                    </td>
                    <td style={{ padding: '14px 20px' }}>
                      <Link
                        href={`/dashboard/calls/${call.id}`}
                        style={{ color: C.copper, fontSize: 12, fontWeight: 600, textDecoration: 'none' }}
                      >
                        View →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  background: '#0B0D10',
  border: '1px solid #1E2229',
  borderRadius: 10,
  padding: '8px 14px',
  color: '#F9FAFB',
  fontSize: 13,
  outline: 'none',
  flex: 1,
  minWidth: 200,
};
