// ForgePipeline AI - Tara Settings Page
// Real org settings + knowledge items from DB.
'use client';

import { useEffect, useState, useRef } from 'react';
import { isTourActive, getTourStep } from '@/lib/tour-state';

interface OrgSettings {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  website: string | null;
  avgJobValue: number;
  aiPersona: string | null;
  businessHours: unknown;
  afterHoursMsg: string | null;
  ownerPhone: string | null;
  elevenLabsAgentId: string | null;
}

interface AlertSettings {
  ownerAlertPhone: string | null;
  smsAlertOptIn: boolean;
  smsAlertOptInAt: string | null;
}

interface KnowledgeItem {
  id: string;
  type: string;
  scope: string;
  body: string;
  status: string;
  createdAt: string;
}

const C = {
  surface: '#13161C',
  border: '#1E2229',
  copper: '#B87333',
  text: '#F9FAFB',
  muted: '#6B7280',
  green: '#10B981',
  amber: '#F59E0B',
};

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
  };
}

function ToggleSwitch({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      style={{
        width: 44,
        height: 24,
        borderRadius: 12,
        background: checked ? C.green : '#374151',
        border: 'none',
        cursor: disabled ? 'not-allowed' : 'pointer',
        position: 'relative',
        transition: 'background 0.2s',
        padding: 0,
        opacity: disabled ? 0.6 : 1,
      }}
    >
      <span
        style={{
          position: 'absolute',
          top: 3,
          left: checked ? 23 : 3,
          width: 18,
          height: 18,
          borderRadius: '50%',
          background: '#fff',
          transition: 'left 0.2s',
        }}
      />
    </button>
  );
}

function useIsMobile() {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)');
    setMobile(mq.matches);
    const handler = (e: MediaQueryListEvent) => setMobile(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);
  return mobile;
}

export default function SettingsPage() {
  const isMobile = useIsMobile();
  const [settings, setSettings] = useState<OrgSettings | null>(null);
  const [knowledge, setKnowledge] = useState<KnowledgeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [taraLive, setTaraLive] = useState(false); // false until go-live
  const [togglingTara, setTogglingTara] = useState(false);
  const [newKbBody, setNewKbBody] = useState('');
  const [addingKb, setAddingKb] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState('');
  const [alertSettings, setAlertSettings] = useState<AlertSettings>({ ownerAlertPhone: null, smsAlertOptIn: false, smsAlertOptInAt: null });
  const [alertPhone, setAlertPhone] = useState('');
  const [alertOptIn, setAlertOptIn] = useState(false);
  const [savingAlert, setSavingAlert] = useState(false);
  const [savedAlert, setSavedAlert] = useState(false);
  const [alertError, setAlertError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/settings');
        if (res.status === 401) {
          window.location.href = '/auth/login?callbackUrl=/dashboard/settings';
          return;
        }
        const data = (await res.json()) as { org: OrgSettings; knowledgeItems: KnowledgeItem[] };
        setSettings(data.org);
        setKnowledge(data.knowledgeItems);
        // Load alert settings
        const alertRes = await fetch('/api/settings/alert');
        if (alertRes.ok) {
          const alertData = (await alertRes.json()) as AlertSettings;
          setAlertSettings(alertData);
          setAlertPhone(alertData.ownerAlertPhone ?? '');
          setAlertOptIn(alertData.smsAlertOptIn);
        }
      } catch {
        // silent
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setSaved(false);
    try {
      await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
      // Tour step 4: advance on successful save
      if (isTourActive() && getTourStep() === 4) {
        setTimeout(() => {
          (window as Window & { fpAdvanceTour?: () => void }).fpAdvanceTour?.();
        }, 600);
      }
    } catch {
      // silent
    } finally {
      setSaving(false);
    }
  }

  async function handleTaraToggle(live: boolean) {
    setTaraLive(live);
    setTogglingTara(true);
    try {
      await fetch('/api/tara/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ live }),
      });
    } catch {
      setTaraLive(!live);
    } finally {
      setTogglingTara(false);
    }
  }

  async function handleAlertSave() {
    setSavingAlert(true);
    setSavedAlert(false);
    setAlertError(null);
    try {
      const res = await fetch('/api/settings/alert', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ownerAlertPhone: alertPhone || null, smsAlertOptIn: alertOptIn }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        setAlertError(err.error ?? 'Save failed');
        return;
      }
      const data = (await res.json()) as AlertSettings;
      setAlertSettings(data);
      setSavedAlert(true);
      setTimeout(() => setSavedAlert(false), 3000);
    } catch {
      setAlertError('Network error — try again');
    } finally {
      setSavingAlert(false);
    }
  }

  async function addKbItem() {
    if (!newKbBody.trim()) return;
    setAddingKb(true);
    try {
      const res = await fetch('/api/settings/knowledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'add', itemBody: newKbBody, type: 'FACT' }),
      });
      const data = (await res.json()) as { item: KnowledgeItem };
      setKnowledge((prev) => [...prev, data.item]);
      setNewKbBody('');
    } catch {
      // silent
    } finally {
      setAddingKb(false);
    }
  }

  async function deleteKbItem(id: string) {
    try {
      await fetch('/api/settings/knowledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id }),
      });
      setKnowledge((prev) => prev.filter((k) => k.id !== id));
    } catch {
      // silent
    }
  }

  async function saveKbEdit(id: string) {
    try {
      await fetch('/api/settings/knowledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'edit', id, itemBody: editBody }),
      });
      setKnowledge((prev) => prev.map((k) => (k.id === id ? { ...k, body: editBody } : k)));
      setEditingId(null);
    } catch {
      // silent
    }
  }

  if (loading || !settings) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 300 }}>
        <div style={{ width: 24, height: 24, border: `2px solid ${C.copper}`, borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      </div>
    );
  }

  const s = settings;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, maxWidth: 900 }}>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: isMobile ? 'flex-start' : 'center', flexDirection: isMobile ? 'column' : 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800, margin: 0 }}>Tara Settings</h1>
          <p style={{ color: C.muted, margin: '4px 0 0', fontSize: 14 }}>Configure your business info, knowledge base, and Tara behavior</p>
        </div>

        {/* Tara Live Toggle */}
        <div
          style={{
            background: C.surface,
            border: `1px solid ${C.border}`,
            borderRadius: 12,
            padding: '10px 16px',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <span
            style={{ width: 8, height: 8, borderRadius: '50%', background: taraLive ? C.green : C.amber }}
          />
          <span style={{ fontSize: 14, fontWeight: 600, color: taraLive ? C.green : C.amber }}>
            {taraLive ? 'Tara Live' : 'Not live yet'}
          </span>
          <ToggleSwitch checked={taraLive} onChange={(v) => void handleTaraToggle(v)} disabled={togglingTara} />
          {togglingTara && <span style={{ fontSize: 11, color: C.muted }}>Updating...</span>}
        </div>
      </div>

      {/* Business info form */}
      <form onSubmit={(e) => void handleSave(e)}>
        <div
          style={{
            background: C.surface,
            border: `1px solid ${C.border}`,
            borderRadius: 16,
            padding: isMobile ? '20px 16px' : '24px 28px',
          }}
        >
          <h2 style={{ margin: '0 0 20px', fontSize: 16, fontWeight: 700 }}>Business Information</h2>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16 }}>
            {[
              { label: 'Business Name', key: 'name' },
              { label: 'Business Phone', key: 'phone' },
              { label: 'Address', key: 'address' },
              { label: 'City', key: 'city' },
              { label: 'State', key: 'state' },
              { label: 'Website', key: 'website' },
              { label: 'Owner Cell (for Tara escalation)', key: 'ownerPhone' },
              { label: "Tara's AI Persona Name", key: 'aiPersona' },
            ].map(({ label, key }) => (
              <label key={key} data-tour={key === 'name' ? 'business-name' : undefined} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 12, color: C.muted, fontWeight: 500 }}>{label}</span>
                <input
                  type="text"
                  value={((s as unknown) as Record<string, string | null>)[key] ?? ''}  
                  onChange={(e) => setSettings((prev) => prev ? { ...prev, [key]: e.target.value } : prev)}
                  style={inputStyle()}
                />
              </label>
            ))}

            {/* Avg job value */}
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, color: C.muted, fontWeight: 500 }}>Avg Job Value ($)</span>
              <input
                type="number"
                min={0}
                value={s.avgJobValue}
                onChange={(e) => setSettings((prev) => prev ? { ...prev, avgJobValue: Number(e.target.value) } : prev)}
                style={inputStyle()}
              />
              <span style={{ fontSize: 11, color: C.muted }}>Used to estimate revenue on the dashboard</span>
            </label>

            {/* After hours message - full width */}
            <label style={{ gridColumn: isMobile ? undefined : '1 / -1', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, color: C.muted, fontWeight: 500 }}>After-Hours Message</span>
              <textarea
                value={s.afterHoursMsg ?? ''}
                onChange={(e) => setSettings((prev) => prev ? { ...prev, afterHoursMsg: e.target.value } : prev)}
                rows={3}
                style={{ ...inputStyle(), resize: 'vertical' }}
              />
            </label>
          </div>

          <div style={{ marginTop: 20, display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              type="submit"
              disabled={saving}
              style={{
                background: C.copper, color: '#0B0D10', border: 'none', borderRadius: 10,
                padding: '11px 24px', fontSize: 14, fontWeight: 700, cursor: 'pointer',
              }}
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
            {saved && <span style={{ color: C.green, fontSize: 13, fontWeight: 600 }}>✓ Saved</span>}
          </div>
        </div>
      </form>

      {/* Lead Alert Number */}
      <div
        style={{
          background: C.surface,
          border: `1px solid ${C.border}`,
          borderRadius: 16,
          padding: isMobile ? '20px 16px' : '24px 28px',
        }}
      >
        <h2 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700 }}>Lead Alert Number</h2>
        <p style={{ color: C.muted, fontSize: 13, margin: '0 0 20px' }}>
          When Tara completes a call, we&apos;ll text you the lead details. Enter your E.164 number and opt in below.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 480 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 12, color: C.muted, fontWeight: 500 }}>Alert Phone Number (E.164)</span>
            <input
              type="tel"
              placeholder="+14041234567"
              value={alertPhone}
              onChange={(e) => setAlertPhone(e.target.value)}
              style={inputStyle()}
            />
            <span style={{ fontSize: 11, color: C.muted }}>Format: +1 followed by 10 digits, e.g. +14041234567</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}>
            <ToggleSwitch checked={alertOptIn} onChange={setAlertOptIn} />
            <div>
              <span style={{ fontSize: 14, fontWeight: 500, color: C.text }}>Receive SMS alerts for new leads</span>
              {alertSettings.smsAlertOptInAt && (
                <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>
                  Opted in {new Date(alertSettings.smsAlertOptInAt).toLocaleDateString()}
                </div>
              )}
            </div>
          </label>
          {alertError && <span style={{ color: '#EF4444', fontSize: 13 }}>{alertError}</span>}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              onClick={() => void handleAlertSave()}
              disabled={savingAlert}
              style={{
                background: C.copper, color: '#0B0D10', border: 'none', borderRadius: 10,
                padding: '11px 24px', fontSize: 14, fontWeight: 700, cursor: 'pointer',
                opacity: savingAlert ? 0.7 : 1,
              }}
            >
              {savingAlert ? 'Saving...' : 'Save Alert Settings'}
            </button>
            {savedAlert && <span style={{ color: C.green, fontSize: 13, fontWeight: 600 }}>✓ Saved</span>}
          </div>
        </div>
      </div>

      {/* Knowledge base */}
      <div
        style={{
          background: C.surface,
          border: `1px solid ${C.border}`,
          borderRadius: 16,
          padding: isMobile ? '20px 16px' : '24px 28px',
        }}
      >
        <h2 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700 }}>Knowledge Base</h2>
        <p style={{ color: C.muted, fontSize: 13, margin: '0 0 20px' }}>
          Facts, rules, and policies Tara uses when answering calls
        </p>

        {/* Add new */}
        <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: 10, marginBottom: 20 }}>
          <input
            type="text"
            placeholder="Add a fact or rule for Tara (e.g. 'We offer free consultations on Tuesdays')"
            value={newKbBody}
            onChange={(e) => setNewKbBody(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') void addKbItem(); }}
            style={{ ...inputStyle(), flex: isMobile ? undefined : 1 }}
          />
          <button
            onClick={() => void addKbItem()}
            disabled={addingKb || !newKbBody.trim()}
            style={{
              background: C.copper, color: '#0B0D10', border: 'none', borderRadius: 10,
              padding: '10px 20px', fontSize: 14, fontWeight: 700, cursor: 'pointer',
              opacity: addingKb || !newKbBody.trim() ? 0.6 : 1,
              width: isMobile ? '100%' : undefined,
            }}
          >
            {addingKb ? '...' : 'Add'}
          </button>
        </div>

        {/* List */}
        {knowledge.length === 0 ? (
          <p style={{ color: C.muted, fontSize: 14 }}>
            No knowledge items yet. Add facts, pricing rules, or FAQs above.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {knowledge.map((item) => (
              <div
                key={item.id}
                style={{
                  background: '#0B0D10',
                  border: `1px solid ${C.border}`,
                  borderRadius: 12,
                  padding: '14px 16px',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 12,
                }}
              >
                <span
                  style={{
                    padding: '2px 8px', borderRadius: 8, fontSize: 11, fontWeight: 600,
                    background: '#1E2229', color: C.muted, whiteSpace: 'nowrap', marginTop: 2,
                  }}
                >
                  {item.type}
                </span>
                {editingId === item.id ? (
                  <div style={{ flex: 1, display: 'flex', gap: 8 }}>
                    <input
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                      style={{ ...inputStyle(), flex: 1 }}
                      autoFocus
                    />
                    <button
                      onClick={() => void saveKbEdit(item.id)}
                      style={{ background: C.green, color: '#0B0D10', border: 'none', borderRadius: 8, padding: '6px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
                    >
                      Save
                    </button>
                    <button
                      onClick={() => setEditingId(null)}
                      style={{ background: '#1E2229', color: C.muted, border: 'none', borderRadius: 8, padding: '6px 10px', fontSize: 13, cursor: 'pointer' }}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <span style={{ flex: 1, fontSize: 14, lineHeight: 1.5, color: C.text }}>{item.body}</span>
                )}
                {editingId !== item.id && (
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    <button
                      onClick={() => { setEditingId(item.id); setEditBody(item.body); }}
                      style={{ background: '#1E2229', color: C.muted, border: 'none', borderRadius: 8, padding: '5px 10px', fontSize: 12, cursor: 'pointer' }}
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => void deleteKbItem(item.id)}
                      style={{ background: '#1E2229', color: '#EF4444', border: 'none', borderRadius: 8, padding: '5px 10px', fontSize: 12, cursor: 'pointer' }}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Agent info */}
      {s.elevenLabsAgentId && (
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: isMobile ? '20px 16px' : '20px 24px' }}>
          <h2 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 700 }}>ElevenLabs Agent</h2>
          <div style={{ display: 'flex', gap: 24 }}>
            <div>
              <span style={{ fontSize: 12, color: C.muted }}>Agent ID</span>
              <div style={{ fontSize: 13, fontFamily: 'monospace', color: C.text, marginTop: 4 }}>{s.elevenLabsAgentId}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
