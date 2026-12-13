// ForgePipeline AI — Quick 3T Portal Page
// /dashboard/quick-3t — ADMIN ONLY (OWNER role / forgepipelineai@gmail.com org)
// Lets Trevor send 3T demo texts to leads with live message preview + history table.
'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import type { Recent3TLead } from '@/app/api/3t/recent/route';

// ─── Palette ──────────────────────────────────────────────────────────────────
const C = {
  bg: '#0B1321',
  surface: '#13161C',
  surfaceHover: '#181C25',
  border: '#1E2229',
  copper: '#B87333',
  copperHover: '#D4924A',
  text: '#F9FAFB',
  muted: '#6B7280',
  green: '#10B981',
  greenBg: '#064E3B',
  amber: '#F59E0B',
  amberBg: '#451A03',
  red: '#EF4444',
  redBg: '#450A0A',
};

// ─── Types ───────────────────────────────────────────────────────────────────

type ConsentSource = 'gave_it_to_me' | 'asked_for_info' | 'called_or_texted' | 'form_or_demo';

interface SendResult {
  status: 'sent' | 'queued' | 'skipped';
  reason?: string;
  sid?: string;
  queued_for?: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const TRADES: { label: string; value: string }[] = [
  { label: '— select trade —', value: '' },
  { label: 'Tax Professional', value: 'tax' },
  { label: 'Roofing', value: 'roof' },
  { label: 'Contractor', value: 'build' },
  { label: 'HVAC', value: 'hvac' },
  { label: 'Plumbing', value: 'plumb' },
  { label: 'Electrical', value: 'elec' },
  { label: 'Pest Control', value: 'pest' },
  { label: 'Tree Service', value: 'tree' },
  { label: 'Insurance Agency', value: 'ins' },
  { label: 'Water Restoration', value: 'water' },
  { label: 'Property Management', value: 'prop' },
];

const CONSENT_OPTIONS: { label: string; value: ConsentSource }[] = [
  { label: 'They gave me their number', value: 'gave_it_to_me' },
  { label: 'They asked for info', value: 'asked_for_info' },
  { label: 'They called or texted us', value: 'called_or_texted' },
  { label: 'Form or demo signup', value: 'form_or_demo' },
];

const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  new:        { bg: '#1E3A5F', text: '#60A5FA' },
  contacted:  { bg: '#2E1065', text: '#A78BFA' },
  booked:     { bg: '#064E3B', text: '#34D399' },
  won:        { bg: '#064E3B', text: '#10B981' },
  lost:       { bg: '#1F1F1F', text: '#6B7280' },
};

function statusColor(s: string) {
  return STATUS_COLORS[s] ?? { bg: '#1E2229', text: '#6B7280' };
}

// ─── Message preview builder ──────────────────────────────────────────────────

function buildPreview(name: string, trade: string): string {
  const firstName = name.trim().split(/\s+/)[0] ?? '';
  const demoParams = new URLSearchParams();
  if (firstName) demoParams.set('for', firstName);
  if (trade) demoParams.set('trade', trade);
  demoParams.set('utm_source', '3t');
  demoParams.set('utm_campaign', 'founding');
  const demoLink = `https://forgepipeline.online/tara?${demoParams.toString()}`;

  if (firstName) {
    return [
      `Hi ${firstName}, it's Trevor with ForgePipeline AI.`,
      '',
      `Meet TARA, The Automated Reception Agent. She answers every call and texts you only what matters.`,
      '',
      `TRY TARA NOW (2 min):`,
      demoLink,
      '',
      `See plans and pricing:`,
      `https://forgepipelineai.com?utm_source=3t&utm_campaign=founding`,
      '',
      `Reply STOP to opt out.`,
    ].join('\n');
  }

  return [
    `Hello, I'm Trevor with ForgePipeline AI. I would like to introduce you to TARA, The Automated Reception Agent. She answers every call, books appointments and much more. Try her here for yourself and see how she'd handle your customers:`,
    '',
    `https://forgepipeline.online/tara?utm_source=3t&utm_campaign=founding`,
    '',
    `Reply STOP to opt out.`,
  ].join('\n');
}

// ─── Phone validation ─────────────────────────────────────────────────────────

function isValidPhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return digits.length === 10;
}

// ─── Shared input style ───────────────────────────────────────────────────────

function inputSx(): React.CSSProperties {
  return {
    background: '#0B0D10',
    border: `1px solid ${C.border}`,
    borderRadius: 10,
    padding: '10px 14px',
    color: C.text,
    fontSize: 14,
    outline: 'none',
    width: '100%',
    boxSizing: 'border-box',
    fontFamily: 'inherit',
  };
}

// ─── Spinner ─────────────────────────────────────────────────────────────────

function Spinner() {
  return (
    <>
      <div style={{
        display: 'inline-block', width: 16, height: 16,
        border: `2px solid ${C.copper}`, borderTopColor: 'transparent',
        borderRadius: '50%', animation: 'spin3t 0.7s linear infinite',
        verticalAlign: 'middle',
      }} />
      <style>{`@keyframes spin3t { to { transform: rotate(360deg); } }`}</style>
    </>
  );
}

// ─── Recent 3Ts Table ─────────────────────────────────────────────────────────

function RecentTable() {
  const [leads, setLeads] = useState<Recent3TLead[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterStatus, setFilterStatus] = useState('');

  const load = useCallback(async (status: string) => {
    setLoading(true);
    try {
      const qs = status ? `?status=${encodeURIComponent(status)}&limit=20` : '?limit=20';
      const res = await fetch(`/api/3t/recent${qs}`);
      if (res.ok) {
        const data = (await res.json()) as { leads: Recent3TLead[] };
        setLeads(data.leads ?? []);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(filterStatus); }, [filterStatus, load]);

  function formatPhone(e164: string): string {
    const d = e164.replace('+1', '');
    if (d.length !== 10) return e164;
    return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  }

  function timeAgo(iso: string): string {
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  }

  return (
    <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, overflow: 'hidden' }}>
      {/* Table header */}
      <div style={{
        padding: '14px 16px', borderBottom: `1px solid ${C.border}`,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap',
      }}>
        <span style={{ fontWeight: 700, fontSize: 15 }}>Recent 3Ts</span>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            style={{ ...inputSx(), width: 'auto', padding: '6px 10px', fontSize: 13 }}
          >
            <option value="">All</option>
            <option value="new">New</option>
            <option value="contacted">Contacted</option>
            <option value="booked">Booked</option>
          </select>
          <button
            onClick={() => void load(filterStatus)}
            disabled={loading}
            style={{
              background: '#1E2229', border: `1px solid ${C.border}`, borderRadius: 8,
              color: C.muted, cursor: 'pointer', padding: '6px 12px', fontSize: 13,
              display: 'flex', alignItems: 'center', gap: 6,
            }}
          >
            {loading ? <Spinner /> : (
              <svg width={14} height={14} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path d="M23 4v6h-6M1 20v-6h6"/>
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
              </svg>
            )}
            Refresh
          </button>
        </div>
      </div>

      {/* Responsive table wrapper */}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: `1px solid ${C.border}` }}>
              {['Phone', 'Name', 'Trade', 'Sent', 'Status'].map((h) => (
                <th key={h} style={{
                  padding: '10px 16px', textAlign: 'left',
                  color: C.muted, fontWeight: 600, whiteSpace: 'nowrap',
                }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {leads.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ padding: '32px 16px', textAlign: 'center', color: C.muted }}>
                  {loading ? <Spinner /> : 'No 3T leads yet'}
                </td>
              </tr>
            ) : (
              leads.map((lead) => {
                const sc = statusColor(lead.status);
                return (
                  <tr key={lead.id} style={{ borderBottom: `1px solid ${C.border}` }}>
                    <td style={{ padding: '10px 16px', fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                      {formatPhone(lead.phone_e164)}
                    </td>
                    <td style={{ padding: '10px 16px', color: lead.name ? C.text : C.muted }}>
                      {lead.name ?? '—'}
                    </td>
                    <td style={{ padding: '10px 16px', color: C.muted, textTransform: 'capitalize' }}>
                      {lead.trade ?? '—'}
                    </td>
                    <td style={{ padding: '10px 16px', color: C.muted, whiteSpace: 'nowrap' }}>
                      {timeAgo(lead.created_at)}
                    </td>
                    <td style={{ padding: '10px 16px' }}>
                      <span style={{
                        background: sc.bg, color: sc.text,
                        borderRadius: 20, padding: '3px 10px', fontSize: 11, fontWeight: 600,
                        textTransform: 'capitalize', whiteSpace: 'nowrap',
                      }}>
                        {lead.status}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function Quick3TPage() {
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null); // null = loading

  // Form state
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [trade, setTrade] = useState('');
  const [avatar, setAvatar] = useState('');
  const [consent, setConsent] = useState<ConsentSource | ''>('');

  // Send state
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<SendResult | null>(null);

  // Ref for recent table refresh
  const refreshRef = useRef<(() => void) | null>(null);

  // ─ Admin check ─
  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/m1/admin');
        if (res.ok) {
          const data = (await res.json()) as { isOwner: boolean };
          setIsAdmin(data.isOwner);
        } else if (res.status === 401) {
          window.location.href = '/auth/login?callbackUrl=/dashboard/quick-3t';
        } else {
          setIsAdmin(false);
        }
      } catch {
        setIsAdmin(false);
      }
    })();
  }, []);

  // ─ Derived ─
  const phoneValid = isValidPhone(phone);
  const canSend = phoneValid && consent !== '' && !sending;
  const preview = buildPreview(name, trade);
  const avatarNum = avatar ? Math.min(13, Math.max(1, parseInt(avatar, 10))) : null;

  // ─ Submit ─
  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!canSend) return;
    setSending(true);
    setResult(null);
    try {
      const res = await fetch('/api/3t/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone,
          name: name.trim() || null,
          trade: trade || null,
          look: avatarNum,
          consent_source: consent,
        }),
      });
      const data = (await res.json()) as SendResult & { error?: string };
      if (!res.ok) {
        setResult({ status: 'skipped', reason: data.error ?? `HTTP ${res.status}` });
      } else {
        setResult(data);
        // Clear form on success
        if (data.status === 'sent' || data.status === 'queued') {
          setPhone('');
          setName('');
          setTrade('');
          setAvatar('');
          setConsent('');
        }
      }
    } catch (err) {
      setResult({ status: 'skipped', reason: err instanceof Error ? err.message : 'Network error' });
    } finally {
      setSending(false);
    }
  }

  // ─ Loading ─
  if (isAdmin === null) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 300, gap: 12 }}>
        <Spinner />
        <span style={{ color: C.muted }}>Checking permissions…</span>
        <style>{`@keyframes spin3t { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  // ─ Access denied ─
  if (!isAdmin) {
    return (
      <div style={{
        background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16,
        padding: '48px 24px', textAlign: 'center', maxWidth: 400, margin: '60px auto',
      }}>
        <div style={{ fontSize: 36, marginBottom: 12 }}>🔒</div>
        <div style={{ fontWeight: 700, fontSize: 18, marginBottom: 8 }}>Admin only</div>
        <div style={{ color: C.muted, fontSize: 14 }}>
          This page is restricted to ForgePipeline LLC admins.
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, maxWidth: 720 }}>

      {/* ── Page header ── */}
      <div>
        <h1 style={{ fontSize: 24, fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
          <IconLightning style={{ color: C.copper }} />
          Quick 3T
        </h1>
        <p style={{ color: C.muted, margin: '4px 0 0', fontSize: 14 }}>
          Send a 3T demo text to a lead instantly.
        </p>
      </div>

      {/* ── Send Form ── */}
      <form onSubmit={(e) => void handleSend(e)} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{
          background: C.surface, border: `1px solid ${C.border}`,
          borderRadius: 16, padding: '20px 16px', display: 'flex', flexDirection: 'column', gap: 16,
        }}>

          {/* Phone + Name row */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }} className="form-grid">
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                Phone *
              </span>
              <input
                type="tel"
                value={phone}
                onChange={(e) => { setPhone(e.target.value); setResult(null); }}
                placeholder="404-555-0123"
                required
                style={{
                  ...inputSx(),
                  borderColor: phone && !phoneValid ? '#EF4444' : C.border,
                }}
              />
              {phone && !phoneValid && (
                <span style={{ fontSize: 11, color: '#EF4444' }}>Enter a valid 10-digit US number</span>
              )}
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                Name
              </span>
              <input
                type="text"
                value={name}
                onChange={(e) => { setName(e.target.value); setResult(null); }}
                placeholder="Kim Lee (optional)"
                style={inputSx()}
              />
            </label>
          </div>

          {/* Trade + Avatar row */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }} className="form-grid">
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                Trade
              </span>
              <select
                value={trade}
                onChange={(e) => { setTrade(e.target.value); setResult(null); }}
                style={{ ...inputSx(), color: trade ? C.text : C.muted }}
              >
                {TRADES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                Avatar (1–13)
              </span>
              <input
                type="number"
                min={1}
                max={13}
                value={avatar}
                onChange={(e) => setAvatar(e.target.value)}
                placeholder="optional"
                style={inputSx()}
              />
            </label>
          </div>

          {/* Consent source */}
          <fieldset style={{ border: 'none', margin: 0, padding: 0 }}>
            <legend style={{ fontSize: 12, fontWeight: 600, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 10 }}>
              Consent Source *
            </legend>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {CONSENT_OPTIONS.map((opt) => (
                <label key={opt.value} style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  cursor: 'pointer', fontSize: 14,
                  color: consent === opt.value ? C.text : C.muted,
                  padding: '8px 10px', borderRadius: 8,
                  background: consent === opt.value ? '#1A2235' : 'transparent',
                  border: `1px solid ${consent === opt.value ? C.copper : 'transparent'}`,
                  transition: 'all 0.15s',
                }}>
                  <input
                    type="radio"
                    name="consent"
                    value={opt.value}
                    checked={consent === opt.value}
                    onChange={() => { setConsent(opt.value); setResult(null); }}
                    style={{ accentColor: C.copper }}
                  />
                  {opt.label}
                </label>
              ))}
            </div>
          </fieldset>

          {/* Send button */}
          <button
            type="submit"
            disabled={!canSend}
            style={{
              background: canSend ? C.copper : '#2A2E38',
              color: canSend ? '#0B0D10' : C.muted,
              border: 'none', borderRadius: 10, padding: '13px',
              fontSize: 15, fontWeight: 700, cursor: canSend ? 'pointer' : 'not-allowed',
              transition: 'background 0.15s, color 0.15s',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            }}
          >
            {sending ? (
              <><Spinner /> Sending…</>
            ) : (
              <><IconLightning style={{ width: 16, height: 16 }} /> Send Now</>
            )}
          </button>

          {/* Result banner */}
          {result && (
            <div style={{
              borderRadius: 10, padding: '12px 14px', fontSize: 14,
              background: result.status === 'sent'
                ? C.greenBg
                : result.status === 'queued'
                  ? C.amberBg
                  : C.redBg,
              border: `1px solid ${result.status === 'sent'
                ? C.green
                : result.status === 'queued'
                  ? C.amber
                  : C.red}`,
              color: result.status === 'sent'
                ? C.green
                : result.status === 'queued'
                  ? C.amber
                  : C.red,
              display: 'flex', alignItems: 'flex-start', gap: 8,
            }}>
              <span style={{ flexShrink: 0, fontSize: 16 }}>
                {result.status === 'sent' ? '✓' : result.status === 'queued' ? '⏱' : '⚠'}
              </span>
              <span>
                {result.status === 'sent'
                  ? `Sent! SID: ${result.sid ?? '—'}`
                  : result.status === 'queued'
                    ? `Queued for 8:00 AM ET`
                    : `Skipped: ${result.reason ?? 'unknown reason'}`}
              </span>
            </div>
          )}
        </div>

        {/* ── Message Preview ── */}
        <div style={{
          background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, overflow: 'hidden',
        }}>
          <div style={{ padding: '12px 16px', borderBottom: `1px solid ${C.border}`, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
              Message Preview
            </span>
            {name.trim() && (
              <span style={{
                fontSize: 10, background: '#1A2235', color: C.copper,
                borderRadius: 8, padding: '2px 8px', fontWeight: 600,
              }}>
                WITH NAME
              </span>
            )}
          </div>
          <pre style={{
            margin: 0, padding: '14px 16px',
            fontSize: 13, lineHeight: 1.6, color: C.text,
            fontFamily: 'inherit', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
          }}>
            {preview}
          </pre>
        </div>
      </form>

      {/* ── Recent 3Ts ── */}
      <RecentTable key={result?.sid ?? 'table'} />

      {/* ── Responsive CSS ── */}
      <style>{`
        @media (max-width: 540px) {
          .form-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  );
}

// ─── Icons ───────────────────────────────────────────────────────────────────

function IconLightning({ style }: { style?: React.CSSProperties }) {
  return (
    <svg
      width={20} height={20}
      fill="none" stroke="currentColor"
      strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
      viewBox="0 0 24 24" style={style}
    >
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
}
