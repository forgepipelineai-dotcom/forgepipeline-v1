// ForgePipeline AI — Integrations Page
// Real integration status from API. Clean empty states.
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
  red: '#EF4444',
};

interface Integration {
  id: string;
  name: string;
  description: string;
  connected: boolean;
  lastSync?: string;
  badge: string;
}

const DEFAULT_INTEGRATIONS: Integration[] = [
  { id: 'google-calendar', name: 'Google Calendar', badge: '📅', description: 'Sync appointments and availability directly with Google Calendar to avoid double-bookings.', connected: false },
  { id: 'crm', name: 'CRM (HubSpot / Salesforce)', badge: '🏢', description: 'Push qualified leads and booked jobs directly into your CRM for seamless follow-up.', connected: false },
  { id: 'twilio', name: 'Twilio / Phone', badge: '📞', description: 'Route inbound calls through your Twilio number so Tara can answer, qualify, and book.', connected: false },
  { id: 'zapier', name: 'Zapier', badge: '⚡', description: 'Connect ForgePipeline AI to 5,000+ apps via Zapier workflows for custom automations.', connected: false },
  { id: 'slack', name: 'Slack', badge: '💬', description: 'Get real-time notifications in Slack for new leads, booked jobs, and escalations.', connected: false },
  { id: 'stripe', name: 'Stripe', badge: '💳', description: 'Accept deposits and payments through Stripe, integrated into your booking flow.', connected: false },
];

function StatusBadge({ connected }: { connected: boolean }) {
  return (
    <span style={{
      padding: '2px 10px', borderRadius: 12, fontSize: 12, fontWeight: 600,
      background: connected ? '#064E3B' : '#1F2937',
      color: connected ? C.green : C.muted,
    }}>
      {connected ? 'Connected' : 'Disconnected'}
    </span>
  );
}

function HealthBadge({ connected }: { connected: boolean }) {
  return (
    <span style={{
      padding: '2px 10px', borderRadius: 12, fontSize: 12, fontWeight: 600,
      background: connected ? '#064E3B' : '#3B1515',
      color: connected ? C.green : C.red,
    }}>
      {connected ? 'Healthy' : 'Not connected'}
    </span>
  );
}

export default function IntegrationsPage() {
  const [integrations, setIntegrations] = useState<Integration[]>(DEFAULT_INTEGRATIONS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/integrations')
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (d && Array.isArray(d.integrations)) {
          setIntegrations(prev => prev.map(p => {
            const live = d.integrations.find((x: Integration) => x.id === p.id);
            return live ? { ...p, ...live } : p;
          }));
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const connected = integrations.filter(x => x.connected).length;
  const disconnected = integrations.filter(x => !x.connected).length;

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 26, fontWeight: 800, color: C.text, margin: 0, letterSpacing: '-0.5px' }}>Integrations</h1>
        <p style={{ color: C.muted, margin: '4px 0 0', fontSize: 14 }}>Connect your tools to keep Tara, your data and your pipeline in sync.</p>
      </div>

      {/* Health Summary */}
      <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: '18px 24px', marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, fontSize: 17, color: C.text }}>Integration Health</h2>
          <div style={{ display: 'flex', gap: 8 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 12px', borderRadius: 20, border: `1px solid ${C.green}`, fontSize: 12, fontWeight: 600, color: C.green }}>
              {connected} Connected
            </span>
            {disconnected > 0 && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 12px', borderRadius: 20, border: `1px solid ${C.red}`, fontSize: 12, fontWeight: 600, color: C.red }}>
                {disconnected} Disconnected
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Grid of integration cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16 }}>
        {integrations.map(integ => (
          <div
            key={integ.id}
            style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: 20, display: 'flex', flexDirection: 'column', gap: 0 }}
          >
            {/* Top */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
              <div style={{ width: 48, height: 48, display: 'grid', placeItems: 'center', borderRadius: 10, background: '#28374a', fontSize: 22, flexShrink: 0 }}>
                {integ.badge}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h2 style={{ margin: '0 0 4px', fontSize: 16, color: C.text }}>{integ.name}</h2>
                <StatusBadge connected={integ.connected} />
              </div>
            </div>

            {/* Description */}
            <p style={{ color: C.muted, fontSize: 13, margin: '0 0 16px', lineHeight: 1.5 }}>{integ.description}</p>

            {/* Details */}
            <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                <span style={{ color: C.muted }}>Last sync</span>
                <span style={{ color: C.text }}>{integ.connected ? (integ.lastSync || 'Today') : '—'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                <span style={{ color: C.muted }}>Integration health</span>
                <HealthBadge connected={integ.connected} />
              </div>
            </div>

            {/* Action button */}
            <div style={{ marginTop: 16 }}>
              <button
                style={{
                  width: '100%', padding: '10px 16px', borderRadius: 8, fontSize: 14, fontWeight: 600,
                  cursor: 'pointer', border: `1px solid ${integ.connected ? C.border : C.copper}`,
                  background: integ.connected ? '#202a36' : C.copper,
                  color: integ.connected ? C.text : '#101318',
                }}
              >
                {integ.connected ? 'Manage' : 'Connect'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
