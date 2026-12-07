'use client';
// ForgePipeline AI — Messages: two-way PCS SMS inbox
// Mobile-first, home-screen installable, Sam vs Trevor labeled

import { useEffect, useState, useRef, useCallback } from 'react';

const C = {
  bg:        '#0B0D10',
  surface:   '#13161C',
  border:    '#1E2229',
  copper:    '#B87333',
  text:      '#F9FAFB',
  muted:     '#6B7280',
  green:     '#10B981',
  blue:      '#3B82F6',
  red:       '#EF4444',
};

interface Lead { id: string; name?: string; phone?: string }
interface Message {
  id: string;
  from: string;
  to: string;
  body: string;
  direction: 'INBOUND' | 'OUTBOUND';
  aiGenerated: boolean;
  status: string;
  sentAt: string;
  lead?: Lead | null;
}
interface Conversation {
  key: string;
  lead: Lead | null;
  phone: string;
  lastMessage: Message;
  unreadCount: number;
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

function formatPhone(p: string) {
  const d = p.replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('1')) return `(${d.slice(1,4)}) ${d.slice(4,7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`;
  return p;
}

// ── Bubble component ──────────────────────────────────────────────────────────
function Bubble({ msg }: { msg: Message }) {
  const isOut = msg.direction === 'OUTBOUND';
  const isSam = isOut && msg.aiGenerated;
  const isTrevor = isOut && !msg.aiGenerated;

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: isOut ? 'flex-end' : 'flex-start',
      marginBottom: 8,
    }}>
      <div style={{ fontSize: 10, color: C.muted, marginBottom: 3, paddingLeft: 4, paddingRight: 4 }}>
        {isSam ? '🤖 Sam' : isTrevor ? '👤 Trevor' : '📱 Customer'}
        {' · '}{timeAgo(msg.sentAt)}
      </div>
      <div style={{
        maxWidth: '78%',
        background: isOut ? (isSam ? '#1E3A5F' : C.copper + '33') : C.surface,
        border: `1px solid ${isOut ? (isSam ? '#2563EB55' : C.copper + '66') : C.border}`,
        borderRadius: isOut ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
        padding: '10px 14px',
        fontSize: 14,
        lineHeight: 1.5,
        color: C.text,
        wordBreak: 'break-word',
      }}>
        {msg.body}
      </div>
    </div>
  );
}

// ── Thread view ───────────────────────────────────────────────────────────────
function ThreadView({ conv, onBack }: { conv: Conversation; onBack: () => void }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const name = conv.lead
    ? conv.lead.name || formatPhone(conv.phone)
    : formatPhone(conv.phone);

  const fetchMessages = useCallback(async () => {
    const q = conv.lead?.id ? `leadId=${conv.lead.id}` : `phone=${encodeURIComponent(conv.phone)}`;
    const res = await fetch(`/api/messages?${q}`);
    if (!res.ok) return;
    const data = await res.json();
    setMessages(data.messages || []);
    setLoading(false);
  }, [conv]);

  useEffect(() => {
    fetchMessages();
    pollRef.current = setInterval(fetchMessages, 8000); // poll every 8s
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [fetchMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async () => {
    if (!draft.trim() || sending) return;
    setSending(true);
    const text = draft.trim();
    setDraft('');
    // Optimistic UI
    const optimistic: Message = {
      id: `opt-${Date.now()}`,
      from: '+14047774006',
      to: conv.phone,
      body: text,
      direction: 'OUTBOUND',
      aiGenerated: false,
      status: 'sending',
      sentAt: new Date().toISOString(),
    };
    setMessages(prev => [...prev, optimistic]);
    // Send via portal API (which calls Telegram bridge internally for now)
    // For Phase 1, sending is via Telegram. In Phase 2 this hits a direct API.
    // Show a note to use Telegram for now.
    setSending(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Header */}
      <div style={{ background: C.surface, borderBottom: `1px solid ${C.border}`,
        padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
        <button onClick={onBack}
          style={{ background: 'none', border: 'none', color: C.copper, fontSize: 20, cursor: 'pointer', padding: '0 4px' }}>
          ←
        </button>
        <div>
          <div style={{ fontSize: 16, fontWeight: 700, color: C.text }}>{name}</div>
          <div style={{ fontSize: 12, color: C.muted }}>{formatPhone(conv.phone)}</div>
        </div>
      </div>

      {/* Messages */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 12px' }}>
        {loading ? (
          <div style={{ textAlign: 'center', color: C.muted, paddingTop: 40 }}>Loading…</div>
        ) : messages.length === 0 ? (
          <div style={{ textAlign: 'center', color: C.muted, paddingTop: 40 }}>No messages yet</div>
        ) : (
          messages.map(m => <Bubble key={m.id} msg={m} />)
        )}
        <div ref={bottomRef} />
      </div>

      {/* Compose */}
      <div style={{ background: C.surface, borderTop: `1px solid ${C.border}`,
        padding: '10px 12px', display: 'flex', gap: 8, flexShrink: 0 }}>
        <textarea
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
          placeholder="Reply via Telegram or type here…"
          rows={2}
          style={{
            flex: 1, background: C.bg, border: `1px solid ${C.border}`,
            borderRadius: 12, padding: '8px 12px', color: C.text,
            fontSize: 14, resize: 'none', outline: 'none',
          }}
        />
        <button
          onClick={handleSend}
          disabled={!draft.trim() || sending}
          style={{
            background: draft.trim() ? C.copper : C.border,
            border: 'none', borderRadius: 12, padding: '0 16px',
            color: '#0B0D10', fontWeight: 700, fontSize: 14,
            cursor: draft.trim() ? 'pointer' : 'default',
            transition: 'background 0.15s',
          }}>
          {sending ? '…' : 'Send'}
        </button>
      </div>
    </div>
  );
}

// ── Conversation list ─────────────────────────────────────────────────────────
function ConvList({ onSelect }: { onSelect: (c: Conversation) => void }) {
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const res = await fetch('/api/messages');
      if (!res.ok) { setLoading(false); return; }
      const data = await res.json();
      setConvs(data.conversations || []);
      setLoading(false);
    };
    load();
    const id = setInterval(load, 15000);
    return () => clearInterval(id);
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={{ background: C.surface, borderBottom: `1px solid ${C.border}`, padding: '18px 16px 14px' }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: C.text }}>Messages</h1>
        <p style={{ margin: '4px 0 0', fontSize: 13, color: C.muted }}>PCS 404-777-4006</p>
      </div>

      <div style={{ flex: 1, overflowY: 'auto' }}>
        {loading ? (
          <div style={{ textAlign: 'center', color: C.muted, paddingTop: 48 }}>Loading…</div>
        ) : convs.length === 0 ? (
          <div style={{ textAlign: 'center', color: C.muted, paddingTop: 48 }}>
            <div style={{ fontSize: 32, marginBottom: 12 }}>💬</div>
            <div>No messages yet</div>
            <div style={{ fontSize: 12, marginTop: 8 }}>Inbound texts to 404-777-4006 appear here</div>
          </div>
        ) : convs.map(conv => {
          const name = conv.lead
            ? conv.lead.name || formatPhone(conv.phone)
            : formatPhone(conv.phone);
          const isInbound = conv.lastMessage.direction === 'INBOUND';
          return (
            <button
              key={conv.key}
              onClick={() => onSelect(conv)}
              style={{
                width: '100%', background: 'none', border: 'none',
                borderBottom: `1px solid ${C.border}`,
                padding: '14px 16px', cursor: 'pointer', textAlign: 'left',
                display: 'flex', alignItems: 'center', gap: 12,
              }}>
              {/* Avatar */}
              <div style={{
                width: 44, height: 44, borderRadius: '50%',
                background: C.copper + '22', border: `1px solid ${C.copper}44`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 18, flexShrink: 0, color: C.copper, fontWeight: 700,
              }}>
                {name.charAt(0).toUpperCase()}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <div style={{ fontSize: 15, fontWeight: 600, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</div>
                  <div style={{ fontSize: 11, color: C.muted, flexShrink: 0, marginLeft: 8 }}>
                    {timeAgo(conv.lastMessage.sentAt)}
                  </div>
                </div>
                <div style={{ fontSize: 13, color: C.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {!isInbound && (
                    <span style={{ color: conv.lastMessage.aiGenerated ? C.blue : C.copper, fontSize: 11, marginRight: 4 }}>
                      {conv.lastMessage.aiGenerated ? '🤖' : '👤'}
                    </span>
                  )}
                  {conv.lastMessage.body.slice(0, 60)}
                </div>
              </div>
              {conv.unreadCount > 0 && (
                <div style={{
                  background: C.copper, color: '#0B0D10',
                  borderRadius: '50%', minWidth: 20, height: 20,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 11, fontWeight: 700, padding: '0 4px',
                }}>
                  {conv.unreadCount}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Root page ─────────────────────────────────────────────────────────────────
export default function MessagesPage() {
  const [selected, setSelected] = useState<Conversation | null>(null);

  return (
    <div style={{
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      background: C.bg,
      color: C.text,
      maxWidth: 680,
      margin: '0 auto',
    }}>
      {selected
        ? <ThreadView conv={selected} onBack={() => setSelected(null)} />
        : <ConvList onSelect={setSelected} />
      }
    </div>
  );
}
