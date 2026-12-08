// ForgePipeline AI — Team & Notifications Page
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
};

interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: string;
  lastActive?: string;
}

interface NotifPref {
  event: string;
  sms: boolean;
  email: boolean;
  push: boolean;
}

const DEFAULT_NOTIFS: NotifPref[] = [
  { event: 'New booking', sms: true, email: true, push: true },
  { event: 'Missed call', sms: true, email: true, push: false },
  { event: 'Emergency escalation', sms: true, email: true, push: true },
];

function Toggle({ checked }: { checked: boolean }) {
  return (
    <div style={{
      width: 40, height: 23, borderRadius: 99, background: checked ? C.green : '#526171',
      position: 'relative', display: 'inline-block', flexShrink: 0,
    }}>
      <div style={{
        position: 'absolute', left: checked ? 20 : 3, top: 3,
        width: 17, height: 17, borderRadius: '50%', background: 'white',
        transition: 'left 0.15s',
      }} />
    </div>
  );
}

function IconPlus() {
  return <svg width={15} height={15} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" viewBox="0 0 24 24"><path d="M12 4v16M4 12h16"/></svg>;
}
function IconLock() {
  return <svg width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>;
}

function RoleAccess(role: string) {
  if (role === 'Owner') return 'Full access';
  if (role === 'Manager') return 'Manage calls, leads and appointments';
  return 'View only';
}

export default function TeamPage() {
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [notifs, setNotifs] = useState<NotifPref[]>(DEFAULT_NOTIFS);
  const [loading, setLoading] = useState(true);
  const [inviting, setInviting] = useState(false);

  useEffect(() => {
    fetch('/api/team')
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (d?.members) setTeam(d.members);
        if (d?.notifications) setNotifs(d.notifications);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, marginBottom: 24, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: C.text, margin: 0, letterSpacing: '-0.5px' }}>Team & Notifications</h1>
          <p style={{ color: C.muted, margin: '4px 0 0', fontSize: 14 }}>Manage your team, roles and important alerts.</p>
        </div>
        <button
          onClick={() => setInviting(true)}
          style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '10px 18px', borderRadius: 8, border: `1px solid ${C.copper}`,
            background: C.copper, color: '#101318', fontWeight: 700, fontSize: 14, cursor: 'pointer',
          }}
        >
          <IconPlus /> Invite user
        </button>
      </div>

      {inviting && (
        <div style={{ background: C.surface, border: `1px solid ${C.copper}`, borderRadius: 12, padding: 20, marginBottom: 20 }}>
          <h3 style={{ margin: '0 0 16px', color: C.text }}>Invite a team member</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 12, alignItems: 'end' }}>
            <div>
              <label style={{ display: 'block', fontSize: 13, color: C.muted, marginBottom: 6 }}>Name</label>
              <input placeholder="Full name" style={{ width: '100%', background: '#111820', border: `1px solid #485666`, borderRadius: 8, padding: '10px 12px', color: C.text, fontSize: 14, minHeight: 42 }} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 13, color: C.muted, marginBottom: 6 }}>Email</label>
              <input placeholder="email@example.com" type="email" style={{ width: '100%', background: '#111820', border: `1px solid #485666`, borderRadius: 8, padding: '10px 12px', color: C.text, fontSize: 14, minHeight: 42 }} />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button style={{ padding: '10px 16px', borderRadius: 8, background: C.copper, color: '#101318', border: `1px solid ${C.copper}`, fontWeight: 600, cursor: 'pointer', fontSize: 14 }}>
                Send invite
              </button>
              <button onClick={() => setInviting(false)} style={{ padding: '10px 16px', borderRadius: 8, background: '#202a36', color: C.muted, border: `1px solid ${C.border}`, cursor: 'pointer', fontSize: 14 }}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Team table */}
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: 20 }}>
          <h2 style={{ margin: '0 0 16px', fontSize: 16, color: C.text }}>
            Team ({loading ? '…' : team.length})
          </h2>
          {loading ? (
            <div style={{ color: C.muted, fontSize: 14, padding: '20px 0' }}>Loading…</div>
          ) : team.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 24px', color: C.muted }}>
              <div style={{ fontSize: 32, marginBottom: 12 }}>👥</div>
              <div style={{ fontWeight: 700, color: C.text, fontSize: 16, marginBottom: 8 }}>No team members yet</div>
              <div style={{ fontSize: 13 }}>Invite your first team member to collaborate on calls, leads, and appointments.</div>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                <thead>
                  <tr>
                    {['Member', 'Role', 'Access', 'Last active'].map(h => (
                      <th key={h} style={{ padding: '10px 12px', borderBottom: `1px solid ${C.border}`, textAlign: 'left', color: '#c5cfdb', fontWeight: 500, background: '#242f3b' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {team.map(m => (
                    <tr key={m.id}
                      onMouseEnter={e => (e.currentTarget.style.background = '#293541')}
                      onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                      <td style={{ padding: '14px 12px', borderBottom: `1px solid ${C.border}` }}>
                        <strong style={{ display: 'block' }}>{m.name}</strong>
                        <small style={{ color: C.muted }}>{m.email}</small>
                      </td>
                      <td style={{ padding: '14px 12px', borderBottom: `1px solid ${C.border}` }}>
                        <select
                          defaultValue={m.role}
                          style={{ background: '#202a36', border: `1px solid ${C.border}`, borderRadius: 6, color: C.text, padding: '4px 8px', fontSize: 13 }}
                        >
                          {['Owner', 'Manager', 'Viewer'].map(r => <option key={r} value={r}>{r}</option>)}
                        </select>
                      </td>
                      <td style={{ padding: '14px 12px', borderBottom: `1px solid ${C.border}`, color: C.muted, fontSize: 13 }}>
                        {RoleAccess(m.role)}
                      </td>
                      <td style={{ padding: '14px 12px', borderBottom: `1px solid ${C.border}`, color: C.muted, fontSize: 13 }}>
                        {m.lastActive || 'Today'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Notification preferences */}
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: 20 }}>
          <h2 style={{ margin: '0 0 16px', fontSize: 16, color: C.text }}>Notification preferences</h2>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
              <thead>
                <tr>
                  {['Event', 'SMS', 'Email', 'Push'].map(h => (
                    <th key={h} style={{ padding: '10px 12px', borderBottom: `1px solid ${C.border}`, textAlign: 'left', color: '#c5cfdb', fontWeight: 500, background: '#242f3b' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {notifs.map(n => (
                  <tr key={n.event}
                    onMouseEnter={e => (e.currentTarget.style.background = '#293541')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                    <td style={{ padding: '14px 12px', borderBottom: `1px solid ${C.border}`, fontWeight: 500 }}>{n.event}</td>
                    <td style={{ padding: '14px 12px', borderBottom: `1px solid ${C.border}` }}><Toggle checked={n.sms} /></td>
                    <td style={{ padding: '14px 12px', borderBottom: `1px solid ${C.border}` }}><Toggle checked={n.email} /></td>
                    <td style={{ padding: '14px 12px', borderBottom: `1px solid ${C.border}` }}><Toggle checked={n.push} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Lock card */}
        <div style={{
          background: C.surface, border: `1px solid ${C.copper}`, borderRadius: 12, padding: '20px 24px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16,
        }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15, color: C.text }}>Custom notification rules</div>
            <div style={{ color: C.muted, fontSize: 13, marginTop: 4 }}>Create advanced conditional SMS, email and push alerts.</div>
          </div>
          <div style={{ color: C.copper, flexShrink: 0 }}><IconLock /></div>
        </div>
      </div>
    </div>
  );
}
