// ForgePipeline AI — Dashboard Page
// Real data from ElevenLabs + Prisma DB. No hardcoded samples.
'use client';

import { useEffect, useState } from 'react';

// ── Types ─────────────────────────────────────────────────────────────────────
interface DashboardData {
  callsToday: number;
  leadsToday: number;
  estRevenue: number;
  taraLive: boolean;
  pipelineSnapshot: { stage: string; count: number }[];
  agentId: string | null;
  org: {
    name: string;
    plan: string;
    planStatus: string;
    trialEndsAt: string | null;
    avgJobValue: number;
  };
}

interface RecentCall {
  id: string;
  callerPhone: string | null;
  startTime: string;
  durationSecs: number;
  outcome: string;
  summaryTitle: string | null;
}

// ── Design tokens ─────────────────────────────────────────────────────────────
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

// ── Helper components ─────────────────────────────────────────────────────────
function MetricCard({
  label,
  value,
  sub,
  highlight,
}: {
  label: string;
  value: string | number;
  sub?: string;
  highlight?: boolean;
}) {
  return (
    <div
      style={{
        background: C.surface,
        border: `1px solid ${highlight ? C.copper : C.border}`,
        borderRadius: 16,
        padding: '20px 24px',
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      }}
    >
      <div style={{ fontSize: 12, color: C.muted, fontWeight: 500, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
        {label}
      </div>
      <div style={{ fontSize: 36, fontWeight: 800, color: highlight ? C.copper : C.text, lineHeight: 1 }}>
        {value}
      </div>
      {sub && <div style={{ fontSize: 12, color: C.muted }}>{sub}</div>}
    </div>
  );
}

function StatusPill({ live }: { live: boolean }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '4px 12px',
        borderRadius: 20,
        fontSize: 12,
        fontWeight: 600,
        background: live ? '#064E3B' : '#451A03',
        color: live ? C.green : C.amber,
        border: `1px solid ${live ? C.green : C.amber}`,
      }}
    >
      <span
        style={{
          width: 7,
          height: 7,
          borderRadius: '50%',
          background: live ? C.green : C.amber,
        }}
      />
      {live ? 'Tara Live' : 'Not live yet'}
    </span>
  );
}

function OutcomePill({ outcome }: { outcome: string }) {
  const map: Record<string, { bg: string; color: string }> = {
    Booked: { bg: '#064E3B', color: '#10B981' },
    Qualified: { bg: '#1E3A5F', color: '#60A5FA' },
    Connected: { bg: '#1E3A5F', color: '#60A5FA' },
    'No Answer': { bg: '#1F2937', color: '#9CA3AF' },
    Ended: { bg: '#1F2937', color: '#9CA3AF' },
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

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}

function ToggleSwitch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      style={{
        width: 44,
        height: 24,
        borderRadius: 12,
        background: checked ? C.green : '#374151',
        border: 'none',
        cursor: 'pointer',
        position: 'relative',
        transition: 'background 0.2s',
        padding: 0,
      }}
    >
      <span
        style={{
          position: 'absolute',
          top: 3,
          left: checked ? 23 : 3,
          width: 18,
          height: 18,
          borderRadius: '50%',
          background: '#fff',
          transition: 'left 0.2s',
        }}
      />
    </button>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [calls, setCalls] = useState<RecentCall[]>([]);
  const [loading, setLoading] = useState(true);
  const [togglingTara, setTogglingTara] = useState(false);
  // Default false — stays false until wentLiveAt is set via /api/admin/go-live
  const [taraLive, setTaraLive] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const [dRes, cRes] = await Promise.all([
          fetch('/api/dashboard'),
          fetch('/api/calls?pageSize=5'),
        ]);
        if (dRes.status === 401) {
          window.location.href = '/auth/login?callbackUrl=/dashboard';
          return;
        }
        const dData = (await dRes.json()) as DashboardData;
        const cData = (await cRes.json()) as { calls: RecentCall[] };
        setData(dData);
        setTaraLive(dData.taraLive);
        setCalls(cData.calls ?? []);
      } catch {
        // silent
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  async function handleTaraToggle(live: boolean) {
    setTaraLive(live);
    setTogglingTara(true);
    try {
      await fetch('/api/tara/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ live }),
      });
    } catch {
      // revert on error
      setTaraLive(!live);
    } finally {
      setTogglingTara(false);
    }
  }

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 300 }}>
        <div
          style={{
            width: 28,
            height: 28,
            border: `2px solid ${C.copper}`,
            borderTopColor: 'transparent',
            borderRadius: '50%',
            animation: 'spin 0.8s linear infinite',
          }}
        />
        <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      </div>
    );
  }

  const d = data;
  const trialDaysLeft = d?.org.trialEndsAt
    ? Math.max(0, Math.ceil((new Date(d.org.trialEndsAt).getTime() - Date.now()) / 86400000))
    : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, maxWidth: 1200 }}>

      {/* Trial banner */}
      {d?.org.planStatus === 'TRIAL' && trialDaysLeft !== null && (
        <div
          style={{
            background: '#451A03',
            border: `1px solid ${C.amber}`,
            borderRadius: 12,
            padding: '12px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <span style={{ color: C.amber, fontSize: 14 }}>
            Trial ends in <strong>{trialDaysLeft} day{trialDaysLeft !== 1 ? 's' : ''}</strong>
          </span>
          <a href="/dashboard/billing" style={{ color: C.copper, fontSize: 13, fontWeight: 600, textDecoration: 'none' }}>
            Upgrade now →
          </a>
        </div>
      )}

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800, margin: 0 }}>
            {d?.org.name ?? 'Dashboard'}
          </h1>
          <p style={{ color: C.muted, margin: '4px 0 0', fontSize: 14 }}>
            Your AI call command center — live data
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <StatusPill live={taraLive} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 13, color: C.muted }}>Tara</span>
            <ToggleSwitch
              checked={taraLive}
              onChange={handleTaraToggle}
            />
            {togglingTara && <span style={{ fontSize: 11, color: C.muted }}>Updating…</span>}
          </div>
        </div>
      </div>

      {/* Metrics row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
        <MetricCard
          label="Calls Today"
          value={d?.callsToday ?? 0}
          sub="via ElevenLabs / Tara"
        />
        <MetricCard
          label="Leads Captured Today"
          value={d?.leadsToday ?? 0}
          sub="since midnight"
        />
        <MetricCard
          label="Est. Revenue Recovered"
          value={`$${((d?.estRevenue ?? 0)).toLocaleString()}`}
          sub={`Based on $${d?.org.avgJobValue ?? 750} avg job value`}
          highlight
        />
        <MetricCard
          label="Tara Status"
          value={taraLive ? 'Live' : 'Not live yet'}
          sub={taraLive ? 'Answering calls' : "We'll turn Tara on with you"}
          highlight={taraLive}
        />
      </div>

      {/* Est. revenue tooltip note */}
      <p style={{ fontSize: 12, color: C.muted, marginTop: -12 }}>
        <em>Est. revenue recovered</em> is estimated based on your average job value setting.
        <a href="/dashboard/settings" style={{ color: C.copper, marginLeft: 6, textDecoration: 'none' }}>
          Update avg job value →
        </a>
      </p>

      {/* Two-column lower section */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 20, alignItems: 'start' }}>

        {/* Recent calls table */}
        <div
          style={{
            background: C.surface,
            border: `1px solid ${C.border}`,
            borderRadius: 16,
            overflow: 'hidden',
          }}
        >
          <div style={{ padding: '20px 24px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Recent Calls</h2>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: C.muted }}>Last 5 calls via Tara</p>
            </div>
            <a href="/dashboard/calls" style={{ fontSize: 13, color: C.copper, textDecoration: 'none', fontWeight: 600 }}>
              View all →
            </a>
          </div>

          {calls.length === 0 ? (
            <div style={{ padding: '32px 24px', textAlign: 'center', color: C.muted, fontSize: 14 }}>
              No calls yet. Once Tara starts answering, calls will appear here.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr>
                    {['Caller', 'Time', 'Duration', 'Outcome'].map((h) => (
                      <th
                        key={h}
                        style={{
                          padding: '8px 24px',
                          textAlign: 'left',
                          color: C.muted,
                          fontWeight: 500,
                          fontSize: 12,
                          borderTop: `1px solid ${C.border}`,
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
                  {calls.map((call) => (
                    <tr
                      key={call.id}
                      style={{ borderBottom: `1px solid ${C.border}` }}
                    >
                      <td style={{ padding: '14px 24px', color: C.text }}>
                        {call.callerPhone ?? 'Unknown'}
                      </td>
                      <td style={{ padding: '14px 24px', color: C.muted, whiteSpace: 'nowrap' }}>
                        {fmtTime(call.startTime)}
                      </td>
                      <td style={{ padding: '14px 24px', color: C.muted }}>
                        {fmt(call.durationSecs)}
                      </td>
                      <td style={{ padding: '14px 24px' }}>
                        <OutcomePill outcome={call.outcome} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Pipeline snapshot */}
        <div
          style={{
            background: C.surface,
            border: `1px solid ${C.border}`,
            borderRadius: 16,
            padding: '20px 24px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Pipeline</h2>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: C.muted }}>Leads by stage</p>
            </div>
            <a href="/dashboard/leads" style={{ fontSize: 13, color: C.copper, textDecoration: 'none', fontWeight: 600 }}>
              View →
            </a>
          </div>

          {(!d?.pipelineSnapshot || d.pipelineSnapshot.length === 0) ? (
            <p style={{ color: C.muted, fontSize: 13, margin: 0 }}>No leads yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {d.pipelineSnapshot.map((s) => (
                <div key={s.stage} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 13, color: C.text, textTransform: 'capitalize' }}>
                    {s.stage.replace(/_/g, ' ')}
                  </span>
                  <span
                    style={{
                      background: '#1E2229',
                      borderRadius: 20,
                      padding: '2px 10px',
                      fontSize: 12,
                      fontWeight: 700,
                      color: C.muted,
                    }}
                  >
                    {s.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
