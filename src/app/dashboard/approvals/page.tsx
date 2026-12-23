// ForgePipeline AI — Owner Approve/Deny Portal
// /dashboard/approvals — one-tap approve or deny pending requests from Tara
// Security Gate: Dec 21
'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { isTourActive, getTourStep } from '@/lib/tour-state';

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
  amber: '#F59E0B',
  blue: '#3B82F6',
};

// ─── Types ───────────────────────────────────────────────────────────────────
type ApprovalKind = 'DISCOUNT' | 'REFUND' | 'OUTBOUND' | 'PRICE_EXCEPTION' | 'OTHER';
type ApprovalStatus = 'PENDING' | 'APPROVED' | 'DENIED' | 'EXPIRED';

interface ApprovalRequest {
  id: string;
  kind: ApprovalKind;
  description: string;
  amount: number | null;
  phone: string | null;
  callId: string | null;
  status: ApprovalStatus;
  metadata: Record<string, unknown> | null;
  expiresAt: string | null;
  decidedAt: string | null;
  decidedBy: string | null;
  createdAt: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
const KIND_LABELS: Record<ApprovalKind, string> = {
  DISCOUNT: 'Discount',
  REFUND: 'Refund',
  OUTBOUND: 'Outbound Call',
  PRICE_EXCEPTION: 'Price Exception',
  OTHER: 'Other',
};

const KIND_COLORS: Record<ApprovalKind, string> = {
  DISCOUNT: '#7C3AED',
  REFUND: '#B45309',
  OUTBOUND: '#1D4ED8',
  PRICE_EXCEPTION: '#065F46',
  OTHER: '#374151',
};

function formatTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString('en-US', {
    month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  });
}

function isExpired(req: ApprovalRequest) {
  if (req.status !== 'PENDING') return false;
  if (!req.expiresAt) return false;
  return new Date(req.expiresAt) < new Date();
}

// ─── Toast ────────────────────────────────────────────────────────────────────
interface Toast { id: number; message: string; kind: 'success' | 'error' }
let toastIdCounter = 0;

function ToastContainer({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: number) => void }) {
  return (
    <div style={{ position: 'fixed', bottom: 24, right: 24, zIndex: 100, display: 'flex', flexDirection: 'column', gap: 8 }}>
      {toasts.map(t => (
        <div key={t.id} onClick={() => onDismiss(t.id)} style={{
          background: t.kind === 'success' ? '#064E3B' : '#450A0A',
          border: `1px solid ${t.kind === 'success' ? C.green : C.red}`,
          color: C.text, borderRadius: 10, padding: '12px 16px', fontSize: 14,
          maxWidth: 320, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10,
          boxShadow: '0 4px 16px rgba(0,0,0,0.5)',
        }}>
          <span style={{ color: t.kind === 'success' ? C.green : C.red }}>{t.kind === 'success' ? '✓' : '✕'}</span>
          {t.message}
        </div>
      ))}
    </div>
  );
}

// ─── Status Badge ─────────────────────────────────────────────────────────────
function StatusBadge({ status, expired }: { status: ApprovalStatus; expired: boolean }) {
  const effective = expired ? 'EXPIRED' : status;
  const cfg: Record<string, { bg: string; border: string; color: string; label: string }> = {
    PENDING: { bg: '#451A03', border: '#92400E', color: C.amber, label: 'Pending' },
    APPROVED: { bg: '#022C22', border: '#065F46', color: C.green, label: 'Approved' },
    DENIED: { bg: '#450A0A', border: '#991B1B', color: C.red, label: 'Denied' },
    EXPIRED: { bg: '#1F2937', border: '#374151', color: C.muted, label: 'Expired' },
  };
  const s = cfg[effective] ?? cfg.EXPIRED;
  return (
    <span style={{
      background: s.bg, border: `1px solid ${s.border}`, color: s.color,
      borderRadius: 6, padding: '2px 8px', fontSize: 11, fontWeight: 600,
    }}>{s.label}</span>
  );
}

// ─── Approval Card ────────────────────────────────────────────────────────────
function ApprovalCard({
  req,
  onDecide,
  deciding,
}: {
  req: ApprovalRequest;
  onDecide: (id: string, action: 'approve' | 'deny') => Promise<void>;
  deciding: boolean;
}) {
  const expired = isExpired(req);
  const canDecide = req.status === 'PENDING' && !expired;

  return (
    <div style={{
      background: C.surface, border: `1px solid ${C.border}`,
      borderRadius: 14, padding: '18px 20px', marginBottom: 12,
    }}>
      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{
            background: KIND_COLORS[req.kind], color: '#fff',
            borderRadius: 6, padding: '2px 8px', fontSize: 11, fontWeight: 700,
          }}>
            {KIND_LABELS[req.kind]}
          </span>
          {req.amount != null && (
            <span style={{ color: C.copper, fontFamily: 'monospace', fontWeight: 700, fontSize: 15 }}>
              ${req.amount.toFixed(2)}
            </span>
          )}
        </div>
        <StatusBadge status={req.status} expired={expired} />
      </div>

      {/* Description */}
      <p style={{ color: C.text, fontSize: 15, margin: '0 0 10px', lineHeight: 1.5 }}>
        {req.description}
      </p>

      {/* Meta */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: 12, color: C.muted, marginBottom: canDecide ? 14 : 0 }}>
        <span>Requested {formatTime(req.createdAt)}</span>
        {req.phone && <span>📞 {req.phone}</span>}
        {req.expiresAt && req.status === 'PENDING' && !expired && (
          <span>Expires {formatTime(req.expiresAt)}</span>
        )}
        {req.decidedAt && (
          <span>Decided {formatTime(req.decidedAt)}</span>
        )}
      </div>

      {/* Approve / Deny buttons */}
      {canDecide && (
        <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
          <button
            onClick={() => onDecide(req.id, 'approve')}
            disabled={deciding}
            style={{
              background: deciding ? '#1A1E27' : '#022C22',
              border: `1px solid ${deciding ? C.border : '#065F46'}`,
              color: deciding ? C.muted : C.green,
              borderRadius: 8, padding: '9px 20px', fontSize: 14, fontWeight: 700,
              cursor: deciding ? 'not-allowed' : 'pointer', fontFamily: 'inherit',
              transition: 'all 0.15s',
            }}
          >
            {deciding ? '…' : '✓ Approve'}
          </button>
          <button
            onClick={() => onDecide(req.id, 'deny')}
            disabled={deciding}
            style={{
              background: deciding ? '#1A1E27' : '#450A0A',
              border: `1px solid ${deciding ? C.border : '#991B1B'}`,
              color: deciding ? C.muted : C.red,
              borderRadius: 8, padding: '9px 20px', fontSize: 14, fontWeight: 700,
              cursor: deciding ? 'not-allowed' : 'pointer', fontFamily: 'inherit',
              transition: 'all 0.15s',
            }}
          >
            {deciding ? '…' : '✕ Deny'}
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Tour sample approval ─────────────────────────────────────────────────────
const TOUR_APPROVAL: ApprovalRequest = {
  id: 'tour-sample-approval',
  kind: 'OTHER',
  description: 'Maria Lopez (555-555-0101) asked if her auto policy includes rental car reimbursement.',
  amount: null,
  phone: '555-555-0101',
  callId: 'tour-sample',
  status: 'PENDING',
  metadata: null,
  expiresAt: null,
  decidedAt: null,
  decidedBy: null,
  createdAt: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
};

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function ApprovalsPage() {
  const router = useRouter();
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [deciding, setDeciding] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState<'all' | 'pending' | 'decided'>('pending');
  const [tourMode, setTourMode] = useState(false);
  const [tourApprovalStatus, setTourApprovalStatus] = useState<ApprovalStatus>('PENDING');
  const tourAdvancedRef = useRef(false);

  useEffect(() => {
    setTourMode(isTourActive() && getTourStep() === 3);
  }, []);

  const addToast = useCallback((message: string, kind: 'success' | 'error') => {
    const id = ++toastIdCounter;
    setToasts(prev => [...prev, { id, message, kind }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4000);
  }, []);

  const dismissToast = useCallback((id: number) => setToasts(prev => prev.filter(t => t.id !== id)), []);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await fetch('/api/approvals');
      if (!res.ok) { setLoadError('Failed to load approvals.'); return; }
      const data = await res.json() as ApprovalRequest[];
      setApprovals(data);
    } catch {
      setLoadError('Network error. Please refresh.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const handleDecide = useCallback(async (id: string, action: 'approve' | 'deny') => {
    setDeciding(prev => ({ ...prev, [id]: true }));
    try {
      const res = await fetch(`/api/approvals/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        const newStatus = action === 'approve' ? 'APPROVED' : 'DENIED';
        setApprovals(prev => prev.map(r => r.id === id ? { ...r, status: newStatus, decidedAt: new Date().toISOString() } : r));
        addToast(`Request ${action === 'approve' ? 'approved' : 'denied'}.`, 'success');
      } else {
        const err = await res.json() as { error?: string };
        addToast(err.error ?? `Failed to ${action}.`, 'error');
      }
    } catch {
      addToast('Network error.', 'error');
    } finally {
      setDeciding(prev => { const n = { ...prev }; delete n[id]; return n; });
    }
  }, [addToast]);

  const filtered = approvals.filter(r => {
    if (filter === 'pending') return r.status === 'PENDING' && !isExpired(r);
    if (filter === 'decided') return r.status !== 'PENDING' || isExpired(r);
    return true;
  });

  const pendingCount = approvals.filter(r => r.status === 'PENDING' && !isExpired(r)).length;

  async function handleTourDecide(action: 'approve' | 'deny') {
    if (tourAdvancedRef.current) return;
    tourAdvancedRef.current = true;
    const newStatus: ApprovalStatus = action === 'approve' ? 'APPROVED' : 'DENIED';
    setTourApprovalStatus(newStatus);
    addToast(action === 'approve' ? 'Approved — Tara will let her know' : 'Denied — noted in lead file', 'success');
    setTimeout(() => {
      (window as Window & { fpAdvanceTour?: () => void }).fpAdvanceTour?.();
    }, 800);
  }

  if (loading) return <div style={{ color: C.muted, textAlign: 'center', paddingTop: 64, fontSize: 15 }}>Loading…</div>;
  if (loadError) return <div style={{ color: C.red, textAlign: 'center', paddingTop: 64, fontSize: 15 }}>{loadError}</div>;

  return (
    <>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      <div style={{ maxWidth: 800, margin: '0 auto' }}>

        {/* Header */}
        <div style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <h1 style={{ color: C.text, fontSize: 22, fontWeight: 700, margin: 0 }}>
              Approvals
            </h1>
            {pendingCount > 0 && (
              <span style={{
                background: C.amber, color: '#0B0D10',
                borderRadius: 20, padding: '1px 10px', fontSize: 12, fontWeight: 700,
              }}>
                {pendingCount} pending
              </span>
            )}
          </div>
          <p style={{ color: C.muted, fontSize: 14, margin: '6px 0 0' }}>
            One-tap approve or deny requests from Tara for discounts, refunds, and outbound calls.
          </p>
        </div>

        {/* Filter tabs */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
          {(['pending', 'all', 'decided'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)} style={{
              background: filter === f ? C.copper : 'transparent',
              color: filter === f ? '#0B0D10' : C.muted,
              border: `1px solid ${filter === f ? C.copper : C.border}`,
              borderRadius: 8, padding: '6px 14px', fontSize: 13, fontWeight: 600,
              cursor: 'pointer', fontFamily: 'inherit', textTransform: 'capitalize',
            }}>
              {f}
            </button>
          ))}
        </div>

        {/* List */}

        {/* Tour sample approval — injected at top during step 3 */}
        {tourMode && (
          <div
            data-tour="approval-sample"
            style={{
              background: 'rgba(184,115,51,0.05)',
              border: `1px solid rgba(184,115,51,0.5)`,
              borderRadius: 14, padding: '18px 20px', marginBottom: 12,
            } as React.CSSProperties}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ background: '#374151', color: '#fff', borderRadius: 6, padding: '2px 8px', fontSize: 11, fontWeight: 700 }}>Other</span>
                <span style={{ fontSize: 10, background: 'rgba(184,115,51,0.2)', color: C.copper, border: `1px solid rgba(184,115,51,0.4)`, borderRadius: 4, padding: '1px 5px', fontWeight: 600 }}>🎓 Sample</span>
              </div>
              <StatusBadge status={tourApprovalStatus} expired={false} />
            </div>
            <p style={{ color: C.text, fontSize: 15, margin: '0 0 10px', lineHeight: 1.5 }}>
              {TOUR_APPROVAL.description}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: 12, color: C.muted, marginBottom: 14 }}>
              <span>Requested just now</span>
              <span>📞 555-555-0101</span>
            </div>
            {tourApprovalStatus === 'PENDING' && (
              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  onClick={() => void handleTourDecide('approve')}
                  style={{ background: '#022C22', border: `1px solid #065F46`, color: C.green, borderRadius: 8, padding: '9px 20px', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  ✓ Approve
                </button>
                <button
                  onClick={() => void handleTourDecide('deny')}
                  style={{ background: '#450A0A', border: `1px solid #991B1B`, color: C.red, borderRadius: 8, padding: '9px 20px', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  ✕ Deny
                </button>
              </div>
            )}
          </div>
        )}

        {filtered.length === 0 && !tourMode ? (
          <div style={{
            background: C.surface, border: `1px solid ${C.border}`,
            borderRadius: 14, padding: 48, textAlign: 'center',
          }}>
            <div style={{ fontSize: 32, marginBottom: 12 }}>✓</div>
            <div style={{ color: C.text, fontSize: 15, fontWeight: 600 }}>
              {filter === 'pending' ? 'No pending approvals' : 'No approvals found'}
            </div>
            <div style={{ color: C.muted, fontSize: 13, marginTop: 6 }}>
              {filter === 'pending' ? 'Tara will appear here when she needs your authorization.' : ''}
            </div>
          </div>
        ) : (
          filtered.map(req => (
            <ApprovalCard
              key={req.id}
              req={req}
              onDecide={handleDecide}
              deciding={deciding[req.id] ?? false}
            />
          ))
        )}
      </div>
    </>
  );
}
