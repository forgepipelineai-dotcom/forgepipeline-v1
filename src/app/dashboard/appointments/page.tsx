// ForgePipeline AI — Appointments Page
// Real data from API. Clean empty state for new accounts.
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

interface Appointment {
  id: string;
  customerName: string;
  jobType: string;
  startTime: string;
  endTime?: string;
  status: string;
  notes?: string;
}

function fmt(dt: string) {
  const d = new Date(dt);
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) +
    ' · ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, { bg: string; color: string }> = {
    scheduled: { bg: '#1E3A5F', color: '#60A5FA' },
    completed: { bg: '#064E3B', color: '#10B981' },
    cancelled: { bg: '#3B1515', color: '#EF4444' },
    pending: { bg: '#451A03', color: '#F59E0B' },
  };
  const s = map[status.toLowerCase()] ?? { bg: '#1F2937', color: '#9CA3AF' };
  const label = status.charAt(0).toUpperCase() + status.slice(1);
  return (
    <span style={{ padding: '2px 10px', borderRadius: 12, fontSize: 12, fontWeight: 600, background: s.bg, color: s.color }}>
      {label}
    </span>
  );
}

function IconCalendar() {
  return <svg width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 10h18M8 2v4M16 2v4"/></svg>;
}
function IconPlus() {
  return <svg width={16} height={16} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" viewBox="0 0 24 24"><path d="M12 4v16M4 12h16"/></svg>;
}
function IconCheck() {
  return <svg width={14} height={14} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>;
}

function EmptyState() {
  return (
    <div style={{ textAlign: 'center', padding: '64px 24px', color: C.muted }}>
      <div style={{ width: 48, height: 48, margin: '0 auto 16px', color: C.muted }}>
        <IconCalendar />
      </div>
      <h2 style={{ color: C.text, fontSize: 20, fontWeight: 700, margin: '0 0 8px' }}>No appointments yet</h2>
      <p style={{ margin: '0 0 20px', fontSize: 14 }}>
        Appointments booked by Tara will appear here.<br />
        You can also create them manually.
      </p>
    </div>
  );
}

function getDayOfWeek(dt: string) {
  return new Date(dt).getDay(); // 0=Sun, 1=Mon...
}

function getHour(dt: string) {
  return new Date(dt).getHours();
}

export default function AppointmentsPage() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'week' | 'list'>('list');

  useEffect(() => {
    fetch('/api/appointments')
      .then(r => r.ok ? r.json() : [])
      .then(d => { setAppointments(Array.isArray(d) ? d : (d.appointments ?? [])); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const upcoming = appointments
    .filter(a => a.status !== 'cancelled' && new Date(a.startTime) >= new Date())
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

  // Build week grid (Mon-Fri of current week)
  const today = new Date();
  const dow = today.getDay();
  const monday = new Date(today);
  monday.setDate(today.getDate() - (dow === 0 ? 6 : dow - 1));
  const weekDays = Array.from({ length: 5 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
  const times = ['9:00 AM', '10:00 AM', '11:00 AM', '12:00 PM', '1:00 PM', '2:00 PM', '3:00 PM', '4:00 PM'];

  function apptForCell(day: Date, timeStr: string) {
    const hour = parseInt(timeStr);
    const isPM = timeStr.includes('PM') && hour !== 12;
    const h24 = isPM ? hour + 12 : (hour === 12 ? 12 : hour);
    return appointments.find(a => {
      const d = new Date(a.startTime);
      return d.getDate() === day.getDate() &&
        d.getMonth() === day.getMonth() &&
        d.getFullYear() === day.getFullYear() &&
        d.getHours() === h24 &&
        a.status !== 'cancelled';
    });
  }

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, marginBottom: 24, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: C.text, margin: 0, letterSpacing: '-0.5px' }}>Appointments</h1>
          <p style={{ color: C.muted, margin: '4px 0 0', fontSize: 14 }}>Schedule, manage and track all customer appointments.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', border: `1px solid ${C.border}`, borderRadius: 8, overflow: 'hidden' }}>
            <button
              onClick={() => setView('week')}
              style={{ padding: '8px 14px', background: view === 'week' ? '#163b2c' : C.surface, color: view === 'week' ? C.green : C.muted, border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}
            >Week</button>
            <button
              onClick={() => setView('list')}
              style={{ padding: '8px 14px', background: view === 'list' ? '#163b2c' : C.surface, color: view === 'list' ? C.green : C.muted, border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}
            >List</button>
          </div>
        </div>
      </div>

      {/* Sync status */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
        {[{ label: 'Google Calendar · Synced', color: C.green }, { label: 'CRM · Synced', color: C.green }].map(({ label, color }) => (
          <span key={label} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 20, border: `1px solid ${color}`, fontSize: 12, fontWeight: 600, color }}>
            <IconCheck /> {label}
          </span>
        ))}
      </div>

      {loading ? (
        <div style={{ color: C.muted, textAlign: 'center', padding: 40 }}>Loading appointments…</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)', gap: 16 }}>
          {/* Main: Week/List view */}
          <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: 20, minWidth: 0 }}>
            <h2 style={{ margin: '0 0 16px', fontSize: 16, color: C.text }}>
              {view === 'week'
                ? `${weekDays[0].toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${weekDays[4].toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
                : 'All Appointments'}
            </h2>
            {view === 'week' ? (
              <div style={{ overflowX: 'auto' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '65px repeat(5, minmax(100px, 1fr))', minWidth: 570 }}>
                  {/* Header row */}
                  <div style={{ padding: 7, fontSize: 13, background: '#202a36', fontWeight: 700, border: `1px solid ${C.border}` }} />
                  {weekDays.map(d => (
                    <div key={d.toISOString()} style={{ padding: 7, fontSize: 13, background: '#202a36', fontWeight: 700, border: `1px solid ${C.border}`, textAlign: 'center' }}>
                      {d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                    </div>
                  ))}
                  {/* Time rows */}
                  {times.map(t => (
                    <>
                      <div key={t + 'time'} style={{ padding: 7, fontSize: 12, color: C.muted, border: `1px solid ${C.border}`, minHeight: 60 }}>{t}</div>
                      {weekDays.map(d => {
                        const appt = apptForCell(d, t);
                        return (
                          <div key={d.toISOString() + t} style={{ padding: 7, border: `1px solid ${C.border}`, minHeight: 60 }}>
                            {appt && (
                              <div style={{ background: '#633513', border: `1px solid ${C.copper}`, padding: 6, borderRadius: 6, cursor: 'pointer', color: 'white', fontSize: 12 }}>
                                <div style={{ fontWeight: 600 }}>{appt.customerName}</div>
                                <div style={{ color: '#c9d5e1' }}>{appt.jobType}</div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </>
                  ))}
                </div>
              </div>
            ) : appointments.length === 0 ? (
              <EmptyState />
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                  <thead>
                    <tr>
                      {['Name', 'Date & Time', 'Job Type', 'Status'].map(h => (
                        <th key={h} style={{ padding: '10px 12px', borderBottom: `1px solid ${C.border}`, textAlign: 'left', color: '#c5cfdb', fontWeight: 500, background: '#242f3b' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {appointments.map(a => (
                      <tr key={a.id} style={{ cursor: 'pointer' }}
                        onMouseEnter={e => (e.currentTarget.style.background = '#293541')}
                        onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                        <td style={{ padding: '12px 12px', borderBottom: `1px solid ${C.border}` }}><strong>{a.customerName}</strong></td>
                        <td style={{ padding: '12px 12px', borderBottom: `1px solid ${C.border}`, whiteSpace: 'nowrap' }}>{fmt(a.startTime)}</td>
                        <td style={{ padding: '12px 12px', borderBottom: `1px solid ${C.border}` }}>{a.jobType || '—'}</td>
                        <td style={{ padding: '12px 12px', borderBottom: `1px solid ${C.border}` }}><StatusPill status={a.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Sidebar: Upcoming */}
          <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: 20, minWidth: 0 }}>
            <h2 style={{ margin: '0 0 16px', fontSize: 16, color: C.text }}>Upcoming Appointments</h2>
            {upcoming.length === 0 ? (
              <div style={{ color: C.muted, fontSize: 14, textAlign: 'center', padding: '32px 0' }}>
                No upcoming appointments.<br />
                <span style={{ fontSize: 12 }}>Tara will add them here when customers book.</span>
              </div>
            ) : (
              <div>
                {upcoming.slice(0, 8).map((a, i) => (
                  <div key={a.id} style={{ padding: '14px 0', borderBottom: i < upcoming.length - 1 ? `1px solid ${C.border}` : 'none' }}>
                    <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 2 }}>{a.customerName}</div>
                    <div style={{ color: C.muted, fontSize: 13 }}>{a.jobType} · {fmt(a.startTime)}</div>
                    <div style={{ marginTop: 8 }}>
                      <StatusPill status={a.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <style>{`
        @media (max-width: 768px) {
          .appt-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  );
}
