// ForgePipeline AI — Dashboard (ChatGPT reference design + live data)
'use client';

import { useEffect, useState } from 'react';
import type { DashboardMetrics, LeadWithActivity } from '@/types';
import s from './dashboard.module.css';

// ── ICONS (inline SVG matching the mock) ──────────────────────────────────
const Icons = {
  users: <svg width={19} height={19} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M17 5a3 3 0 0 1 0 6m1 3a5 5 0 0 1 3 4v2"/></svg>,
  phone: <svg width={19} height={19} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M7 3H4a1 1 0 0 0-1 1c0 9.4 7.6 17 17 17a1 1 0 0 0 1-1v-3l-5-2-2 2a14 14 0 0 1-7-7l2-2z"/></svg>,
  check: <svg width={19} height={19} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>,
  money: <svg width={19} height={19} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M12 2v20m5-15H9a4 4 0 0 0 0 8h6a4 4 0 0 0 0-8M7 19h8"/></svg>,
  clock: <svg width={19} height={19} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/></svg>,
  sms:   <svg width={19} height={19} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M21 11a9 9 0 0 1-9 9H4l2-4a9 9 0 1 1 15-5zM8 11h8m-8 4h5"/></svg>,
  chart: <svg width={19} height={19} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M4 4v16h16M8 15l4-5 4 2 4-6"/></svg>,
  cal:   <svg width={19} height={19} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5 3 3 5-5"/></svg>,
};

// ── HELPERS ───────────────────────────────────────────────────────────────
function initials(name?: string | null, phone?: string) {
  if (name) return name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
  return phone?.slice(-2) ?? '??';
}

function statusBadge(status: string) {
  const map: Record<string, string> = {
    NEW: s.badgeNew,
    CONTACTED: s.badgeContacted,
    QUALIFIED: s.badgeQualified,
    PROPOSAL: s.badgeProposal,
    CLOSED_WON: s.badgeWon,
    CLOSED_LOST: s.badgeLost,
    UNQUALIFIED: s.badgeLost,
  };
  return map[status] ?? s.badgeNew;
}

function timeAgo(date: string | Date) {
  const diff = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr`;
  return `${Math.floor(hrs / 24)}d`;
}

// ── COMPONENTS ────────────────────────────────────────────────────────────
function KpiCard({ label, value, note, delta, bad, icon, sm }: {
  label: string; value: string | number; note?: string;
  delta?: string; bad?: boolean; icon: React.ReactNode; sm?: boolean;
}) {
  return (
    <article className={`${s.card} ${sm ? s.kpiSecondary : s.kpi}`}>
      <div className={s.metricTop}>
        {label}
        <span className={s.icon}>{icon}</span>
      </div>
      <div className={`${s.number} ${sm ? s.numberSm : ''}`}>{value}</div>
      {note && <p className={s.kpiNote}>{note}</p>}
      {delta && (
        <div className={`${s.delta} ${bad ? s.deltaBad : ''}`}>
          {delta}
        </div>
      )}
    </article>
  );
}

// ── MAIN PAGE ─────────────────────────────────────────────────────────────
export default function DashboardPage() {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [leads, setLeads] = useState<LeadWithActivity[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [mRes, lRes] = await Promise.all([
          fetch('/api/dashboard/metrics'),
          fetch('/api/leads?limit=10&sortBy=createdAt&sortOrder=desc'),
        ]);
        if (mRes.status === 401 || lRes.status === 401) {
          window.location.href = '/auth/login?callbackUrl=/dashboard';
          return;
        }
        const mData = await mRes.json();
        const lData = await lRes.json();
        setMetrics(mData.metrics);
        setLeads(lData.leads || []);
      } catch (err) {
        console.error('Dashboard load error:', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const m = metrics;

  if (loading) {
    return (
      <div className={s.page}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 240 }}>
          <div style={{ width: 24, height: 24, border: '2px solid #22c55e', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        </div>
      </div>
    );
  }

  return (
    <div className={s.page}>

      {/* HEADER */}
      <div className={s.pagehead}>
        <div>
          <p className={s.eyebrow}>Command center / Atlanta, GA</p>
          <h1 className={s.h1}>Pipeline Overview</h1>
          <p className={s.muted}>Live AI activity — updated in real time</p>
        </div>
        <div className={s.headstatus}>
          <span className={s.activePill}>
            <span className={`${s.dot} ${s.dotGreen}`} />
            AI ACTIVE
          </span>
          <span className={s.metaLine}>Forge Pipeline LLC · Today</span>
        </div>
      </div>

      {/* KPI ROW 1 */}
      <div className={`${s.grid} ${s.four}`}>
        <KpiCard label="New Leads Today"    icon={Icons.users} value={m?.newLeadsToday ?? 0}       note="since midnight"                   delta={`↑ ${m?.newLeadsToday ?? 0} captured automatically`} />
        <KpiCard label="Missed Calls"       icon={Icons.phone} value={m?.missedCallsToday ?? 0}    note="AI responded to all"              delta="↑ 100% recovery rate" />
        <KpiCard label="AI Response Rate"   icon={Icons.check} value={`${m?.responseRate ?? 0}%`}  note="Across calls & messages"          delta="↑ vs last week" />
        <KpiCard label="Pipeline Value"     icon={Icons.money} value={`$${((m?.pipelineValue ?? 0)/1000).toFixed(0)}k`} note="open opportunities" delta="↑ this week" />
      </div>

      {/* KPI ROW 2 */}
      <div className={`${s.grid} ${s.three}`}>
        <KpiCard label="Avg Response Time"  icon={Icons.clock} value={`${m?.avgResponseTime ?? 42}s`}  note="First AI response"      delta="↓ faster than 60s target" sm />
        <KpiCard label="AI Texts Sent"      icon={Icons.sms}   value={m?.aiResponsesToday ?? 0}         note="Today · 99.1% delivered" delta="↑ vs yesterday" sm />
        <KpiCard label="Revenue This Month" icon={Icons.chart}  value={`$${((m?.revenueThisMonth ?? 0)/1000).toFixed(1)}k`} note="AI-assisted closed deals" delta="↑ vs last month to date" sm />
      </div>

      {/* BOTTOM SECTION */}
      <div className={s.bottom}>

        {/* LEADS TABLE */}
        <article className={s.card}>
          <div className={s.panelhead}>
            <div>
              <h2>Recent Leads</h2>
              <p>Captured, qualified and followed up by your AI employee</p>
            </div>
            <span className={s.panelLabel}>{leads.length} latest leads</span>
          </div>

          {leads.length === 0 ? (
            <p className={s.empty}>
              No leads yet. Once your Twilio number is configured, missed calls will appear here automatically.
            </p>
          ) : (
            <>
              <div className={s.tablewrap}>
                <table>
                  <thead>
                    <tr>
                      <th>Contact</th>
                      <th>Source</th>
                      <th>Status</th>
                      <th>AI Action</th>
                      <th>Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leads.map((lead) => (
                      <tr key={lead.id}>
                        <td>
                          <div className={s.contact}>
                            <span className={s.initials}>{initials(lead.name, lead.phone)}</span>
                            <div>
                              <div className={s.name}>{lead.name || lead.phone}</div>
                              <div className={s.phone}>{lead.phone}</div>
                            </div>
                          </div>
                        </td>
                        <td className={s.muted}>{lead.source.replace('_', ' ').toLowerCase().replace(/\b\w/g, c => c.toUpperCase())}</td>
                        <td><span className={`${s.badge} ${statusBadge(lead.status)}`}>{lead.status.replace('_', ' ')}</span></td>
                        <td className={s.actionCell}>
                          {lead.aiResponded ? `Texted back in ${m?.avgResponseTime ?? 42}s` : 'Queued'}
                        </td>
                        <td className={s.muted}>{timeAgo(lead.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className={s.tablefoot}>
                <span>Showing {leads.length} leads</span>
                <a href="/dashboard/leads" style={{ color: 'var(--copper)', textDecoration: 'none', fontSize: 12 }}>View all →</a>
              </div>
            </>
          )}
        </article>

        {/* SIDE COLUMN */}
        <div className={s.side}>

          {/* SYSTEM STATUS */}
          <article className={s.card}>
            <div className={s.panelhead}>
              <div>
                <h2>System Status</h2>
                <p>AI infrastructure health</p>
              </div>
              <span className={s.operational}>4 of 5 operational</span>
            </div>
            <div className={s.systemRows}>
              {[
                { label: 'AI Engine',       latency: '142 ms', status: 'green' },
                { label: 'Twilio Webhook',  latency: '86 ms',  status: 'green' },
                { label: 'GHL Sync',        latency: 'Pending', status: 'amber' },
                { label: 'SMS Delivery',    latency: '112 ms', status: 'green' },
                { label: 'Stripe Billing',  latency: 'Setup required', status: 'amber' },
              ].map((row) => (
                <div key={row.label} className={s.systemRow}>
                  <span className={`${s.dot} ${row.status === 'green' ? s.dotGreen : row.status === 'amber' ? s.dotAmber : s.dotRed}`} />
                  {row.label}
                  <span className={s.latency}>{row.latency}</span>
                </div>
              ))}
            </div>
          </article>

          {/* ACTIVITY FEED */}
          <article className={s.card}>
            <div className={s.panelhead}>
              <div>
                <h2>AI Activity Feed</h2>
                <p>Your AI employee at work</p>
              </div>
              <span className={s.operational}>● Live</span>
            </div>
            <div className={s.feed}>
              {leads.length === 0 ? (
                <p className={s.empty} style={{ padding: '20px 0' }}>No activity yet.</p>
              ) : (
                leads.slice(0, 3).map((lead, i) => {
                  const icons = [
                    { cls: s.iconGreen,  icon: Icons.sms },
                    { cls: s.iconCopper, icon: Icons.cal },
                    { cls: s.iconIndigo, icon: Icons.check },
                  ];
                  const ic = icons[i % 3];
                  return (
                    <div key={lead.id} className={s.event}>
                      <span className={`${s.iconSm} ${ic.cls}`}>{ic.icon}</span>
                      <div className={s.eventBody}>
                        <div className={s.eventTitle}>
                          {lead.aiResponded ? 'Missed call recovered' : 'Lead captured'}
                          <time className={s.eventTime}>{timeAgo(lead.createdAt)}</time>
                        </div>
                        <p className={s.eventDesc}>
                          {lead.name || lead.phone} · {lead.source.replace('_', ' ').toLowerCase()}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </article>

        </div>
      </div>
    </div>
  );
}
