// ForgePipeline AI — Leads Pipeline Page (Kanban)
// Real data from Prisma DB. No hardcoded samples.
'use client';

import { useEffect, useState, useCallback } from 'react';
import type { LeadWithActivity } from '@/types';

const C = {
  surface: '#13161C',
  border: '#1E2229',
  copper: '#B87333',
  text: '#F9FAFB',
  muted: '#6B7280',
  green: '#10B981',
};

const STAGES = ['new', 'contacted', 'qualified', 'booked', 'closed'] as const;
const STAGE_LABELS: Record<string, string> = {
  new: 'New',
  contacted: 'Contacted',
  qualified: 'Qualified',
  booked: 'Booked',
  closed: 'Won',
};

const STAGE_COLORS: Record<string, string> = {
  new: '#3B82F6',
  contacted: '#8B5CF6',
  qualified: '#10B981',
  proposal: '#F59E0B',
  closed: '#6B7280',
};

function fmt$(v?: number | null) {
  if (!v) return '—';
  return '$' + v.toLocaleString();
}

function timeAgo(d: Date | string) {
  const diff = Date.now() - new Date(d).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function AddLeadModal({ onClose, onAdd }: { onClose: () => void; onAdd: () => void }) {
  const [form, setForm] = useState({ name: '', phone: '', jobType: '', estimatedValue: '', stage: 'new' });
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          estimatedValue: form.estimatedValue ? Number(form.estimatedValue) : undefined,
          source: 'MANUAL',
        }),
      });
      onAdd();
      onClose();
    } catch {
      // silent
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex',
        alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: 24,
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 20, padding: 28, width: '100%', maxWidth: 440 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Add Lead</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: C.muted, cursor: 'pointer', fontSize: 20 }}>×</button>
        </div>
        <form onSubmit={(e) => void handleSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {[
            { label: 'Name', key: 'name', type: 'text', required: true },
            { label: 'Phone', key: 'phone', type: 'tel', required: true },
            { label: 'Job Type', key: 'jobType', type: 'text' },
            { label: 'Estimated Value ($)', key: 'estimatedValue', type: 'number' },
          ].map(({ label, key, type, required }) => (
            <label key={key} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 13, color: C.muted }}>{label}{required && ' *'}</span>
              <input
                type={type}
                required={required}
                value={(form as Record<string, string>)[key]}
                onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                style={{ background: '#0B0D10', border: `1px solid ${C.border}`, borderRadius: 10, padding: '9px 14px', color: C.text, fontSize: 14, outline: 'none' }}
              />
            </label>
          ))}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 13, color: C.muted }}>Stage</span>
            <select
              value={form.stage}
              onChange={(e) => setForm((f) => ({ ...f, stage: e.target.value }))}
              style={{ background: '#0B0D10', border: `1px solid ${C.border}`, borderRadius: 10, padding: '9px 14px', color: C.text, fontSize: 14 }}
            >
              {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}
            </select>
          </label>
          <button
            type="submit"
            disabled={saving}
            style={{ background: C.copper, color: '#0B0D10', border: 'none', borderRadius: 10, padding: '12px', fontSize: 14, fontWeight: 700, cursor: 'pointer', marginTop: 4 }}
          >
            {saving ? 'Adding…' : 'Add Lead'}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function LeadsPage() {
  const [leads, setLeads] = useState<LeadWithActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/leads?limit=200&sortBy=createdAt&sortOrder=desc');
      if (res.status === 401) {
        window.location.href = '/auth/login?callbackUrl=/dashboard/leads';
        return;
      }
      const data = (await res.json()) as { leads: LeadWithActivity[] };
      setLeads(data.leads ?? []);
    } catch {
      setLeads([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadLeads(); }, [loadLeads]);

  async function moveStage(leadId: string, newStage: string) {
    setLeads((prev) =>
      prev.map((l) => (l.id === leadId ? { ...l, stage: newStage as LeadWithActivity['stage'] } : l)),
    );
    try {
      await fetch(`/api/leads/${leadId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage: newStage }),
      });
    } catch {
      // revert on failure
      void loadLeads();
    }
  }

  const byStage = STAGES.reduce<Record<string, LeadWithActivity[]>>((acc, s) => {
    acc[s] = leads.filter((l) => l.stage === s);
    return acc;
  }, {});

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 300 }}>
        <div style={{ width: 24, height: 24, border: `2px solid ${C.copper}`, borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

      {showAdd && <AddLeadModal onClose={() => setShowAdd(false)} onAdd={() => void loadLeads()} />}

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800, margin: 0 }}>Leads Pipeline</h1>
          <p style={{ color: C.muted, margin: '4px 0 0', fontSize: 14 }}>
            {leads.length} total leads — drag cards between stages to update
          </p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          style={{ background: C.copper, color: '#0B0D10', border: 'none', borderRadius: 12, padding: '10px 20px', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}
        >
          + Add Lead
        </button>
      </div>

      {/* Kanban board */}
      {leads.length === 0 ? (
        <div
          style={{
            background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: '48px 24px', textAlign: 'center',
          }}
        >
          <div style={{ fontSize: 40, marginBottom: 12 }}>📋</div>
          <p style={{ color: C.text, fontWeight: 600, margin: 0 }}>No leads yet</p>
          <p style={{ color: C.muted, fontSize: 14, margin: '8px 0 16px' }}>
            Leads appear here after missed calls or manual entry.
          </p>
          <button
            onClick={() => setShowAdd(true)}
            style={{ background: C.copper, color: '#0B0D10', border: 'none', borderRadius: 12, padding: '10px 20px', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}
          >
            Add First Lead
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 16, overflowX: 'auto', paddingBottom: 16, alignItems: 'flex-start' }}>
          {STAGES.map((stage) => {
            const stageLeads = byStage[stage] ?? [];
            return (
              <div
                key={stage}
                style={{ minWidth: 240, flex: '0 0 240px', display: 'flex', flexDirection: 'column', gap: 12 }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = e.dataTransfer.getData('leadId');
                  if (id && id !== stage) void moveStage(id, stage);
                  setDragging(null);
                }}
              >
                {/* Column header */}
                <div
                  style={{
                    background: C.surface,
                    border: `1px solid ${C.border}`,
                    borderRadius: 12,
                    padding: '10px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: STAGE_COLORS[stage], flexShrink: 0 }} />
                  <span style={{ fontWeight: 700, fontSize: 13 }}>{STAGE_LABELS[stage]}</span>
                  <span style={{ marginLeft: 'auto', background: '#1E2229', borderRadius: 10, padding: '1px 8px', fontSize: 11, color: C.muted }}>
                    {stageLeads.length}
                  </span>
                </div>

                {/* Lead cards */}
                {stageLeads.map((lead) => (
                  <div
                    key={lead.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('leadId', lead.id);
                      setDragging(lead.id);
                    }}
                    onDragEnd={() => setDragging(null)}
                    style={{
                      background: C.surface,
                      border: `1px solid ${dragging === lead.id ? C.copper : C.border}`,
                      borderRadius: 14,
                      padding: '14px 16px',
                      cursor: 'grab',
                      opacity: dragging === lead.id ? 0.5 : 1,
                      transition: 'border-color 0.15s, opacity 0.15s',
                    }}
                  >
                    {/* Primary: name · need */}
                    <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 2, lineHeight: 1.3 }}>
                      {lead.name
                        ? <>{lead.name}{lead.jobType ? <span style={{ color: C.copper, fontWeight: 400 }}> · {lead.jobType}</span> : null}</>
                        : lead.jobType
                          ? <span style={{ color: C.text }}>{lead.jobType}</span>
                          : <span style={{ color: C.muted, fontWeight: 400 }}>Unknown caller</span>
                      }
                    </div>
                    {/* Secondary: phone */}
                    <div style={{ fontSize: 12, color: C.muted, marginBottom: 6, fontFamily: 'monospace' }}>
                      {lead.phone}
                    </div>
                    {lead.estimatedValue && (
                      <div style={{ fontSize: 15, fontWeight: 700, color: C.copper, marginBottom: 8 }}>
                        {fmt$(lead.estimatedValue)}
                      </div>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <span
                        style={{
                          fontSize: 11,
                          color: C.muted,
                          background: '#1E2229',
                          borderRadius: 8,
                          padding: '2px 8px',
                        }}
                      >
                        {lead.source.replace('_', ' ')}
                      </span>
                      <span style={{ fontSize: 11, color: C.muted }}>{timeAgo(lead.createdAt)}</span>
                    </div>

                    {/* Quick stage dropdown */}
                    <select
                      value={lead.stage}
                      onChange={(e) => void moveStage(lead.id, e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      style={{
                        marginTop: 10,
                        width: '100%',
                        background: '#0B0D10',
                        border: `1px solid ${C.border}`,
                        borderRadius: 8,
                        padding: '5px 8px',
                        color: C.muted,
                        fontSize: 12,
                      }}
                    >
                      {STAGES.map((s) => (
                        <option key={s} value={s}>{STAGE_LABELS[s]}</option>
                      ))}
                    </select>
                  </div>
                ))}

                {/* Drop zone (if column empty) */}
                {stageLeads.length === 0 && (
                  <div
                    style={{
                      border: `1px dashed ${C.border}`,
                      borderRadius: 14,
                      padding: '20px 16px',
                      textAlign: 'center',
                      color: C.muted,
                      fontSize: 12,
                    }}
                  >
                    Drop leads here
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
