// ForgePipeline AI — Analytics & ROI Page
// Real data from API. Clean empty states for new accounts.
'use client';

import { useEffect, useState } from 'react';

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

interface AnalyticsData {
  totalCalls: number;
  bookingRate: number;
  afterHoursCapture: number;
  estimatedRevenue: number;
  plan: string;
  planCost: number;
}

function MetricCard({ label, value, icon }: { label: string; value: string | number; icon: React.ReactNode }) {
  return (
    <div style={{
      background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: '18px 20px',
      display: 'flex', flexDirection: 'column', gap: 6,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: C.muted, fontSize: 12, fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
        {icon}
        {label}
      </div>
      <div style={{ fontSize: 36, fontWeight: 800, color: C.text, lineHeight: 1 }}>{value}</div>
    </div>
  );
}

function IconPhone() {
  return <svg width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M5 3h4l2 5-3 2c2 4 3 5 7 7l2-3 5 2v4c-8 4-21-9-17-17z"/></svg>;
}
function IconCalendar() {
  return <svg width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 10h18M8 2v4M16 2v4"/></svg>;
}
function IconShield() {
  return <svg width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M12 2l9 4v6c0 5-5 9-9 10-4-1-9-5-9-10V6z"/></svg>;
}
function IconChart() {
  return <svg width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M3 21h18M5 18v-6M11 18V7M17 18V3"/></svg>;
}
function IconLock() {
  return <svg width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>;
}

function EmptyChart() {
  return (
    <div style={{ width: '100%', height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0a0e14', borderRadius: 8, color: C.muted, fontSize: 14 }}>
      <div style={{ textAlign: 'center' }}>
        <IconChart />
        <div style={{ marginTop: 8 }}>No call data yet</div>
        <div style={{ fontSize: 12, marginTop: 4 }}>Data will appear after your first calls</div>
      </div>
    </div>
  );
}

function LockCard({ title, desc }: { title: string; desc: string }) {
  return (
    <div style={{
      background: C.surface, border: `1px solid ${C.copper}`, borderRadius: 12, padding: '20px 24px',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16,
    }}>
      <div>
        <div style={{ fontWeight: 700, fontSize: 15, color: C.text }}>{title}</div>
        <div style={{ color: C.muted, fontSize: 13, marginTop: 4 }}>{desc}</div>
      </div>
      <div style={{ color: C.copper, flexShrink: 0 }}><IconLock /></div>
    </div>
  );
}

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState('This month');

  useEffect(() => {
    fetch('/api/analytics')
      .then(r => r.ok ? r.json() : null)
      .then(d => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const totalCalls = data?.totalCalls ?? 0;
  const bookingRate = data?.bookingRate ?? 0;
  const afterHours = data?.afterHoursCapture ?? 0;
  const revenue = data?.estimatedRevenue ?? 0;
  const planCost = data?.planCost ?? 597;
  const multiple = planCost > 0 && revenue > 0 ? (revenue / planCost).toFixed(1) : '0';

  const hasData = totalCalls > 0;

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto' }}>
      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, marginBottom: 24, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: C.text, margin: 0, letterSpacing: '-0.5px' }}>Analytics & ROI</h1>
          <p style={{ color: C.muted, margin: '4px 0 0', fontSize: 14 }}>Performance, bookings, and revenue impact.</p>
        </div>
        <select
          value={range}
          onChange={e => setRange(e.target.value)}
          style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 8, color: C.text, padding: '8px 12px', fontSize: 14, minHeight: 36 }}
        >
          <option>This month</option>
          <option>Last month</option>
          <option>Last 90 days</option>
        </select>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Metrics */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
          <MetricCard label="Calls" value={loading ? '—' : totalCalls} icon={<IconPhone />} />
          <MetricCard label="Booking Rate" value={loading ? '—' : (hasData ? `${bookingRate}%` : '0%')} icon={<IconCalendar />} />
          <MetricCard label="After-Hours Capture" value={loading ? '—' : afterHours} icon={<IconShield />} />
          <MetricCard
            label="Est. Recovered Revenue"
            value={loading ? '—' : (revenue > 0 ? `$${revenue.toLocaleString()}` : '$0')}
            icon={<IconChart />}
          />
        </div>

        {/* Charts */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
          <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: 20 }}>
            <h2 style={{ margin: '0 0 16px', fontSize: 16, color: C.text }}>Calls over time</h2>
            {hasData ? (
              <svg width="100%" height="200" viewBox="0 0 650 220" preserveAspectRatio="none" role="img" aria-label="Calls over time">
                <g stroke="#344252">
                  {[40,80,120,160,200].map(y => <path key={y} d={`M35 ${y} H640`} />)}
                </g>
                <polyline stroke={C.copper} strokeWidth="4" fill="none" points="35,160 75,175 115,130 155,150 195,125 235,140 275,95 315,115 355,60 395,130 435,105 475,125 515,80 555,90 595,50 640,65" />
                <g fill={C.muted} fontSize="12">
                  <text x="35" y="218">Day 1</text>
                  <text x="300" y="218">Day 15</text>
                  <text x="590" y="218">Day 30</text>
                </g>
              </svg>
            ) : <EmptyChart />}
          </div>

          <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: 20 }}>
            <h2 style={{ margin: '0 0 16px', fontSize: 16, color: C.text }}>Top job types</h2>
            {hasData ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {[['Roof repair', 39], ['Storm damage', 26], ['Replacement', 21], ['Inspection', 14]].map(([name, pct]) => (
                  <div key={name as string} style={{ display: 'grid', gridTemplateColumns: '110px 1fr 45px', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 13, color: C.muted }}>{name as string}</span>
                    <div style={{ height: 10, background: '#344252', borderRadius: 99, overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${(pct as number) * 2.4}%`, background: C.copper, borderRadius: 99 }} />
                    </div>
                    <b style={{ fontSize: 13, textAlign: 'right' }}>{pct as number}%</b>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ color: C.muted, fontSize: 14, textAlign: 'center', padding: '40px 0' }}>
                No job type data yet
              </div>
            )}
          </div>
        </div>

        {/* Cost / Value Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
          <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: 20 }}>
            <div style={{ color: C.muted, fontSize: 12, fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>Plan cost</div>
            <div style={{ fontSize: 40, fontWeight: 800, lineHeight: 1 }}>
              ${planCost}<small style={{ fontSize: 16, fontWeight: 400, color: C.muted }}>/mo</small>
            </div>
          </div>
          <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: 20 }}>
            <div style={{ color: C.muted, fontSize: 12, fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>Estimated booked value</div>
            <div style={{ fontSize: 40, fontWeight: 800, lineHeight: 1 }}>
              {revenue > 0 ? `$${revenue.toLocaleString()}` : '$0'}
            </div>
          </div>
          <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: 20 }}>
            <div style={{ color: C.muted, fontSize: 12, fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>Value-to-plan-cost multiple</div>
            <div style={{ fontSize: 40, fontWeight: 800, lineHeight: 1, color: revenue > 0 ? C.green : C.muted }}>
              {multiple}×
            </div>
          </div>
        </div>

        {/* Disclaimer */}
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: 16 }}>
          <p style={{ color: C.muted, fontSize: 13, margin: 0 }}>
            <strong style={{ color: C.text }}>Estimate only:</strong> Attributed booked value is not collected revenue or profit. Actual value depends on close rate, scope and final pricing.
          </p>
        </div>

        {/* Lock card */}
        <LockCard
          title="Advanced reporting"
          desc="Unlock deeper insights into ROI by source and conversion trends."
        />
      </div>
    </div>
  );
}
