// ForgePipeline AI — M1 Owner Approve/Deny Portal
// /dashboard/m1 — OWNER-only price management page (Dec 18 gate)
// Calls: GET /api/m1/prices, GET /api/m1/admin, POST /api/m1/admin
'use client';

import { useEffect, useState, useCallback } from 'react';
import type { ApprovedPrice } from '@/types/m1';

// ─── Palette ──────────────────────────────────────────────────────────────────
const C = {
  bg: '#0B1321',
  surface: '#13161C',
  surfaceHover: '#181C25',
  border: '#1E2229',
  copper: '#B87333',
  copperLight: '#D4924A',
  text: '#F9FAFB',
  muted: '#6B7280',
  green: '#10B981',
  red: '#EF4444',
  redDark: '#B91C1C',
  amber: '#F59E0B',
};

// ─── Toast ────────────────────────────────────────────────────────────────────
interface Toast {
  id: number;
  message: string;
  kind: 'success' | 'error';
}

let toastIdCounter = 0;

function ToastContainer({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: number) => void }) {
  return (
    <div style={{
      position: 'fixed', bottom: 24, right: 24, zIndex: 100,
      display: 'flex', flexDirection: 'column', gap: 8,
    }}>
      {toasts.map(t => (
        <div
          key={t.id}
          onClick={() => onDismiss(t.id)}
          style={{
            background: t.kind === 'success' ? '#064E3B' : '#450A0A',
            border: `1px solid ${t.kind === 'success' ? C.green : C.red}`,
            color: C.text, borderRadius: 10, padding: '12px 16px',
            fontSize: 14, maxWidth: 320, cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: 10,
            boxShadow: '0 4px 16px rgba(0,0,0,0.5)',
          }}
        >
          <span style={{ color: t.kind === 'success' ? C.green : C.red, fontSize: 16 }}>
            {t.kind === 'success' ? '✓' : '✕'}
          </span>
          {t.message}
        </div>
      ))}
    </div>
  );
}

// ─── Shared styles ────────────────────────────────────────────────────────────
function inputStyle(opts?: { width?: string }): React.CSSProperties {
  return {
    background: '#0B0D10',
    border: `1px solid ${C.border}`,
    borderRadius: 10,
    padding: '10px 14px',
    color: C.text,
    fontSize: 14,
    outline: 'none',
    width: opts?.width ?? '100%',
    boxSizing: 'border-box',
    fontFamily: 'inherit',
  };
}

function labelStyle(): React.CSSProperties {
  return {
    fontSize: 12,
    fontWeight: 600,
    color: C.muted,
    textTransform: 'uppercase',
    letterSpacing: '0.07em',
    marginBottom: 6,
    display: 'block',
  };
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function M1PricesPage() {
  const [prices, setPrices] = useState<ApprovedPrice[]>([]);
  const [isOwner, setIsOwner] = useState<boolean | null>(null); // null = loading
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);

  // Add-price form state
  const [formLabel, setFormLabel] = useState('');
  const [formValue, setFormValue] = useState('');
  const [formRequiresHuman, setFormRequiresHuman] = useState(false);
  const [formSubmitting, setFormSubmitting] = useState(false);

  // Retiring state: key → boolean
  const [retiring, setRetiring] = useState<Record<string, boolean>>({});

  // ─ Toast helpers ─
  const addToast = useCallback((message: string, kind: 'success' | 'error') => {
    const id = ++toastIdCounter;
    setToasts(prev => [...prev, { id, message, kind }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4000);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  // ─ Load role + prices ─
  const loadAll = useCallback(async () => {
    setLoadError(null);
    try {
      const [roleRes, pricesRes] = await Promise.all([
        fetch('/api/m1/admin'),
        fetch('/api/m1/prices'),
      ]);

      if (!roleRes.ok) {
        setLoadError('Unable to verify your permissions. Please refresh.');
        return;
      }
      const roleData = (await roleRes.json()) as { isOwner: boolean };
      setIsOwner(roleData.isOwner);

      if (pricesRes.ok) {
        const data = (await pricesRes.json()) as ApprovedPrice[];
        setPrices(data);
      } else {
        setLoadError('Failed to load prices. Please refresh.');
      }
    } catch {
      setLoadError('Network error. Please refresh.');
    }
  }, []);

  useEffect(() => { void loadAll(); }, [loadAll]);

  // ─ Retire a price ─
  const handleRetire = useCallback(async (key: string, label: string) => {
    setRetiring(prev => ({ ...prev, [key]: true }));
    try {
      const res = await fetch('/api/m1/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'retire', key }),
      });
      if (res.ok) {
        setPrices(prev => prev.filter(p => p.key !== key));
        addToast(`"${label}" retired successfully.`, 'success');
      } else {
        const err = (await res.json()) as { error?: string };
        addToast(err.error ?? 'Failed to retire price.', 'error');
      }
    } catch {
      addToast('Network error while retiring price.', 'error');
    } finally {
      setRetiring(prev => { const n = { ...prev }; delete n[key]; return n; });
    }
  }, [addToast]);

  // ─ Approve (upsert) a price ─
  const handleAddPrice = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formLabel.trim() || !formValue.trim()) {
      addToast('Label and value are required.', 'error');
      return;
    }
    setFormSubmitting(true);
    // Derive a key from the label: lowercase, underscored
    const key = formLabel.trim().toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
    try {
      const res = await fetch('/api/m1/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'upsert',
          key,
          label: formLabel.trim(),
          value: formValue.trim(),
          requires_human: formRequiresHuman,
        }),
      });
      if (res.ok) {
        addToast(`Price "${formLabel.trim()}" approved.`, 'success');
        setFormLabel('');
        setFormValue('');
        setFormRequiresHuman(false);
        await loadAll(); // refresh list
      } else {
        const err = (await res.json()) as { error?: string };
        addToast(err.error ?? 'Failed to approve price.', 'error');
      }
    } catch {
      addToast('Network error while approving price.', 'error');
    } finally {
      setFormSubmitting(false);
    }
  }, [formLabel, formValue, formRequiresHuman, addToast, loadAll]);

  // ─── Loading state ────────────────────────────────────────────────────────
  if (isOwner === null && !loadError) {
    return (
      <div style={{ color: C.muted, textAlign: 'center', paddingTop: 64, fontSize: 15 }}>
        Loading…
      </div>
    );
  }

  if (loadError) {
    return (
      <div style={{ color: C.red, textAlign: 'center', paddingTop: 64, fontSize: 15 }}>
        {loadError}
      </div>
    );
  }

  // ─── Non-owner gate ───────────────────────────────────────────────────────
  if (!isOwner) {
    return (
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', paddingTop: 80, gap: 12,
      }}>
        <span style={{ fontSize: 32 }}>🔒</span>
        <div style={{ color: C.text, fontSize: 16, fontWeight: 600 }}>Owner Access Required</div>
        <div style={{ color: C.muted, fontSize: 14, maxWidth: 360, textAlign: 'center' }}>
          You need owner permissions to manage approved prices.
        </div>
      </div>
    );
  }

  // ─── Owner UI ─────────────────────────────────────────────────────────────
  return (
    <>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      <div style={{ maxWidth: 900, margin: '0 auto' }}>

        {/* ── Header ── */}
        <div style={{ marginBottom: 28 }}>
          <h1 style={{ color: C.text, fontSize: 22, fontWeight: 700, margin: 0, lineHeight: 1.3 }}>
            M1 Approved Prices
          </h1>
          <p style={{ color: C.muted, fontSize: 14, margin: '6px 0 0' }}>
            Tara only quotes prices that appear on this list. Retire or add entries below.
          </p>
        </div>

        {/* ── Active Prices Table ── */}
        <div style={{
          background: C.surface, border: `1px solid ${C.border}`,
          borderRadius: 14, overflow: 'hidden', marginBottom: 32,
        }}>
          <div style={{
            padding: '16px 20px', borderBottom: `1px solid ${C.border}`,
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          }}>
            <span style={{ fontWeight: 600, fontSize: 15, color: C.text }}>
              Active Approved Prices
            </span>
            <span style={{
              background: '#0B1321', border: `1px solid ${C.border}`,
              borderRadius: 20, padding: '2px 12px', fontSize: 12,
              color: C.muted, fontWeight: 500,
            }}>
              {prices.length} {prices.length === 1 ? 'price' : 'prices'}
            </span>
          </div>

          {prices.length === 0 ? (
            <div style={{ padding: 40, textAlign: 'center', color: C.muted, fontSize: 14 }}>
              No approved prices yet. Add one below.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{
                width: '100%', borderCollapse: 'collapse',
                fontSize: 14, color: C.text,
              }}>
                <thead>
                  <tr style={{ background: '#0B0D10' }}>
                    {(['Label', 'Value', 'Requires Human', 'Approved At', ''] as const).map(h => (
                      <th key={h} style={{
                        textAlign: 'left', padding: '10px 16px',
                        fontSize: 11, fontWeight: 600, color: C.muted,
                        textTransform: 'uppercase', letterSpacing: '0.07em',
                        borderBottom: `1px solid ${C.border}`,
                        whiteSpace: 'nowrap',
                      }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {prices.map((p, i) => (
                    <tr
                      key={p.id}
                      style={{
                        borderBottom: i < prices.length - 1 ? `1px solid ${C.border}` : 'none',
                        transition: 'background 0.1s',
                      }}
                      onMouseEnter={e => { (e.currentTarget as HTMLTableRowElement).style.background = C.surfaceHover; }}
                      onMouseLeave={e => { (e.currentTarget as HTMLTableRowElement).style.background = 'transparent'; }}
                    >
                      <td style={{ padding: '12px 16px', fontWeight: 500 }}>{p.label}</td>
                      <td style={{ padding: '12px 16px', color: C.copper, fontFamily: 'monospace', fontWeight: 600 }}>
                        {p.value}
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        {p.requires_human ? (
                          <span style={{
                            background: '#451A03', border: '1px solid #92400E',
                            color: C.amber, borderRadius: 6, padding: '2px 8px',
                            fontSize: 11, fontWeight: 600,
                          }}>
                            Human required
                          </span>
                        ) : (
                          <span style={{
                            background: '#022C22', border: '1px solid #065F46',
                            color: C.green, borderRadius: 6, padding: '2px 8px',
                            fontSize: 11, fontWeight: 600,
                          }}>
                            Auto-quote OK
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '12px 16px', color: C.muted, fontSize: 12, whiteSpace: 'nowrap' }}>
                        {p.approved_at
                          ? new Date(p.approved_at).toLocaleDateString('en-US', {
                              month: 'short', day: 'numeric', year: 'numeric',
                            })
                          : '—'}
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                        <button
                          disabled={retiring[p.key]}
                          onClick={() => void handleRetire(p.key, p.label)}
                          style={{
                            background: 'transparent',
                            border: `1px solid ${C.border}`,
                            color: retiring[p.key] ? C.muted : C.red,
                            borderColor: retiring[p.key] ? C.border : '#3F1313',
                            borderRadius: 8, padding: '5px 14px',
                            fontSize: 13, cursor: retiring[p.key] ? 'not-allowed' : 'pointer',
                            fontFamily: 'inherit', fontWeight: 500,
                            transition: 'all 0.15s',
                            whiteSpace: 'nowrap',
                          }}
                          onMouseEnter={e => {
                            if (!retiring[p.key]) {
                              (e.currentTarget as HTMLButtonElement).style.background = '#1A0808';
                              (e.currentTarget as HTMLButtonElement).style.borderColor = C.red;
                            }
                          }}
                          onMouseLeave={e => {
                            if (!retiring[p.key]) {
                              (e.currentTarget as HTMLButtonElement).style.background = 'transparent';
                              (e.currentTarget as HTMLButtonElement).style.borderColor = '#3F1313';
                            }
                          }}
                          aria-label={`Retire price ${p.label}`}
                        >
                          {retiring[p.key] ? 'Retiring…' : 'Retire'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* ── Add Approved Price ── */}
        <div style={{
          background: C.surface, border: `1px solid ${C.border}`,
          borderRadius: 14, overflow: 'hidden',
        }}>
          <div style={{ padding: '16px 20px', borderBottom: `1px solid ${C.border}` }}>
            <span style={{ fontWeight: 600, fontSize: 15, color: C.text }}>
              Add Approved Price
            </span>
            <p style={{ color: C.muted, fontSize: 13, margin: '4px 0 0' }}>
              New prices are immediately active. Tara can quote them on the next call.
            </p>
          </div>

          <form onSubmit={e => void handleAddPrice(e)} style={{ padding: '20px' }}>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: 16, marginBottom: 16,
            }}>
              {/* Label */}
              <div>
                <label htmlFor="m1-label" style={labelStyle()}>Label</label>
                <input
                  id="m1-label"
                  type="text"
                  placeholder="e.g. Vinyl Wrap 12&quot;"
                  value={formLabel}
                  onChange={e => setFormLabel(e.target.value)}
                  style={inputStyle()}
                  disabled={formSubmitting}
                  autoComplete="off"
                />
              </div>

              {/* Value */}
              <div>
                <label htmlFor="m1-value" style={labelStyle()}>Value</label>
                <input
                  id="m1-value"
                  type="text"
                  placeholder="e.g. $3.50/sq ft or $120 flat"
                  value={formValue}
                  onChange={e => setFormValue(e.target.value)}
                  style={inputStyle()}
                  disabled={formSubmitting}
                  autoComplete="off"
                />
              </div>
            </div>

            {/* Requires human checkbox */}
            <div style={{ marginBottom: 20 }}>
              <label style={{
                display: 'flex', alignItems: 'flex-start', gap: 12,
                cursor: formSubmitting ? 'not-allowed' : 'pointer',
              }}>
                <div style={{ position: 'relative', marginTop: 2, flexShrink: 0 }}>
                  <input
                    id="m1-requires-human"
                    type="checkbox"
                    checked={formRequiresHuman}
                    onChange={e => setFormRequiresHuman(e.target.checked)}
                    disabled={formSubmitting}
                    style={{ width: 18, height: 18, accentColor: C.copper, cursor: 'pointer' }}
                  />
                </div>
                <div>
                  <span style={{ color: C.text, fontSize: 14, fontWeight: 500 }}>
                    Requires human confirmation before quoting
                  </span>
                  <div style={{ color: C.muted, fontSize: 12, marginTop: 2 }}>
                    When checked, Tara will not auto-quote this price — she&apos;ll flag it for owner review.
                  </div>
                </div>
              </label>
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={formSubmitting || !formLabel.trim() || !formValue.trim()}
              style={{
                background: formSubmitting || !formLabel.trim() || !formValue.trim()
                  ? '#1A1E27'
                  : C.copper,
                color: formSubmitting || !formLabel.trim() || !formValue.trim()
                  ? C.muted
                  : '#0B0D10',
                border: 'none', borderRadius: 10,
                padding: '11px 24px', fontSize: 14, fontWeight: 700,
                cursor: formSubmitting || !formLabel.trim() || !formValue.trim()
                  ? 'not-allowed'
                  : 'pointer',
                fontFamily: 'inherit',
                transition: 'all 0.15s',
              }}
              onMouseEnter={e => {
                const btn = e.currentTarget as HTMLButtonElement;
                if (!btn.disabled) btn.style.background = C.copperLight;
              }}
              onMouseLeave={e => {
                const btn = e.currentTarget as HTMLButtonElement;
                if (!btn.disabled) btn.style.background = C.copper;
              }}
            >
              {formSubmitting ? 'Approving…' : '✓ Approve Price'}
            </button>
          </form>
        </div>

        {/* ── Info footer ── */}
        <div style={{
          marginTop: 20, padding: '12px 16px',
          background: '#0B1321', border: `1px solid #1A2235`,
          borderRadius: 10, fontSize: 12, color: C.muted, lineHeight: 1.6,
        }}>
          <strong style={{ color: C.copper }}>M1 Security Gate</strong> — Tara is blocked from
          quoting any price not on this list. Retiring a price takes effect immediately on the next call.
          All changes are logged to analytics.
        </div>
      </div>
    </>
  );
}
