// ForgePipeline AI — Owner Audit Log
// /dashboard/audit — Security Gate: Dec 22
// Shows who did what, when — price changes, approval decisions, settings changes.
'use client';

import { useEffect, useState, useCallback } from 'react';

const C = {
  bg: '#0B1321', surface: '#13161C', surfaceHover: '#181C25',
  border: '#1E2229', copper: '#B87333', text: '#F9FAFB',
  muted: '#6B7280', green: '#10B981', red: '#EF4444', amber: '#F59E0B',
};

interface AuditEntry {
  id: string;
  actorEmail: string | null;
  action: string;
  resource: string | null;
  resourceId: string | null;
  description: string;
  occurredAt: string;
}

const ACTION_COLOR: Record<string, string> = {
  'price.created': '#065F46',
  'price.updated': '#1D4ED8',
  'price.retired': '#7C3AED',
  'approval.approved': '#065F46',
  'approval.denied': '#991B1B',
  'settings.changed': '#92400E',
  'login.success': '#1D4ED8',
  'member.added': '#065F46',
  'member.removed': '#991B1B',
};

const ACTION_LABEL: Record<string, string> = {
  'price.created': 'Price Added',
  'price.updated': 'Price Updated',
  'price.retired': 'Price Retired',
  'approval.approved': 'Approved',
  'approval.denied': 'Denied',
  'settings.changed': 'Settings',
  'login.success': 'Login',
  'member.added': 'Member Added',
  'member.removed': 'Member Removed',
};

function formatTime(iso: string) {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short', day: 'numeric', hour: 'numeric',
    minute: '2-digit', hour12: true,
  });
}

function ActionBadge({ action }: { action: string }) {
  const color = ACTION_COLOR[action] ?? '#374151';
  const label = ACTION_LABEL[action] ?? action;
  return (
    <span style={{
      background: color + '33',
      border: `1px solid ${color}`,
      color: '#F9FAFB', borderRadius: 6,
      padding: '2px 8px', fontSize: 11, fontWeight: 600,
      whiteSpace: 'nowrap',
    }}>{label}</span>
  );
}

export default function AuditPage() {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState('all');

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/audit');
      if (!res.ok) { setError('Failed to load audit log.'); return; }
      setLogs(await res.json() as AuditEntry[]);
    } catch {
      setError('Network error.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const categories = [
    { id: 'all', label: 'All' },
    { id: 'price', label: 'Prices' },
    { id: 'approval', label: 'Approvals' },
    { id: 'settings', label: 'Settings' },
    { id: 'login', label: 'Logins' },
    { id: 'member', label: 'Members' },
  ];

  const filtered = logs.filter(l =>
    filter === 'all' || l.action.startsWith(filter)
  );

  if (loading) return <div style={{ color: C.muted, textAlign: 'center', paddingTop: 64, fontSize: 15 }}>Loading…</div>;
  if (error) return <div style={{ color: C.red, textAlign: 'center', paddingTop: 64 }}>{error}</div>;

  return (
    <div style={{ maxWidth: 900, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ color: C.text, fontSize: 22, fontWeight: 700, margin: 0 }}>Audit Log</h1>
        <p style={{ color: C.muted, fontSize: 14, margin: '6px 0 0' }}>
          A record of all owner actions: price changes, approvals, settings, and logins.
        </p>
      </div>

      {/* Filter tabs */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
        {categories.map(cat => (
          <button key={cat.id} onClick={() => setFilter(cat.id)} style={{
            background: filter === cat.id ? C.copper : 'transparent',
            color: filter === cat.id ? '#0B0D10' : C.muted,
            border: `1px solid ${filter === cat.id ? C.copper : C.border}`,
            borderRadius: 8, padding: '6px 14px', fontSize: 13, fontWeight: 600,
            cursor: 'pointer', fontFamily: 'inherit',
          }}>{cat.label}</button>
        ))}
        <button onClick={load} style={{
          background: 'transparent', color: C.muted, border: `1px solid ${C.border}`,
          borderRadius: 8, padding: '6px 14px', fontSize: 13, cursor: 'pointer', fontFamily: 'inherit',
        }}>↻ Refresh</button>
      </div>

      {/* Log table */}
      <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 14, overflow: 'hidden' }}>
        {filtered.length === 0 ? (
          <div style={{ padding: 48, textAlign: 'center', color: C.muted, fontSize: 14 }}>
            No audit entries {filter !== 'all' ? `in "${filter}"` : ''} yet.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, color: C.text }}>
              <thead>
                <tr style={{ background: '#0B0D10' }}>
                  {['When', 'Action', 'Description', 'Actor'].map(h => (
                    <th key={h} style={{
                      textAlign: 'left', padding: '10px 16px',
                      fontSize: 11, fontWeight: 600, color: C.muted,
                      textTransform: 'uppercase', letterSpacing: '0.07em',
                      borderBottom: `1px solid ${C.border}`, whiteSpace: 'nowrap',
                    }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((entry, i) => (
                  <tr key={entry.id}
                    style={{ borderBottom: i < filtered.length - 1 ? `1px solid ${C.border}` : 'none' }}
                    onMouseEnter={e => { (e.currentTarget as HTMLTableRowElement).style.background = C.surfaceHover; }}
                    onMouseLeave={e => { (e.currentTarget as HTMLTableRowElement).style.background = 'transparent'; }}
                  >
                    <td style={{ padding: '12px 16px', color: C.muted, whiteSpace: 'nowrap', fontSize: 12 }}>
                      {formatTime(entry.occurredAt)}
                    </td>
                    <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>
                      <ActionBadge action={entry.action} />
                    </td>
                    <td style={{ padding: '12px 16px', maxWidth: 420 }}>
                      {entry.description}
                    </td>
                    <td style={{ padding: '12px 16px', color: C.muted, fontSize: 12, whiteSpace: 'nowrap' }}>
                      {entry.actorEmail ?? 'system'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {logs.length > 0 && (
        <div style={{ marginTop: 12, fontSize: 12, color: C.muted, textAlign: 'right' }}>
          Showing {filtered.length} of {logs.length} entries (last 200)
        </div>
      )}
    </div>
  );
}
