'use client';

// ForgePipeline AI — /tara demo page
// Interactive portal demo with fixture data only. Zero backend calls.

import React, { useState, useEffect, useRef, useCallback } from 'react';

// ─── Design tokens (matches portal.module.css V3.1) ──────────────────────────
const C = {
  bg: '#080E19',
  card: '#121D2E',
  line: '#27374D',
  soft: '#9CAFC5',
  orange: '#F97316',
  mint: '#34D399',
  white: '#F8FAFC',
  danger: '#EF4444',
  warn: '#FBBF24',
};

// ─── Types ────────────────────────────────────────────────────────────────────
type LeadStatus = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'PROPOSAL' | 'CLOSED_WON' | 'CLOSED_LOST' | 'NEEDS_CALLBACK' | 'NO_ANSWER' | 'QUOTED' | 'BOOKED';
type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
type TabRoot = 'home' | 'leads' | 'calendar' | 'profile';
type CalMode = 'Week' | 'Month';

interface CallbackAttemptDemo {
  id: string;
  outcome: 'REACHED' | 'NO_ANSWER' | 'VOICEMAIL' | 'WRONG_NUMBER';
  createdAt: string;
}

interface DemoLead {
  id: string;
  name: string;
  phone: string;
  jobType: string;
  jobDescription: string;
  status: LeadStatus;
  priority: Priority;
  estimatedValue: number;
  wonValue?: number;
  lostReason?: string;
  callbackCount?: number;
  lastCallbackAt?: string;
  needsCallbackAt?: string;
  createdAt: string;
  transcript: string;
  callbackAttempts?: CallbackAttemptDemo[];
  address?: string;
  city?: string;
  bestCallbackTime?: string;
}

interface DemoCalEvent {
  id: string;
  title: string;
  date: Date;
  time: string;
  duration: number;
  type: 'job' | 'estimate';
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function fmtMoney(n: number): string {
  if (n >= 1000) return `$${(n / 1000).toFixed(1)}k`;
  return `$${Math.round(n).toLocaleString()}`;
}

function relativeTime(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function priorityLabel(p: Priority): string {
  return { URGENT: 'Emergency', HIGH: 'High', MEDIUM: 'Normal', LOW: 'Normal' }[p];
}

function statusLabel(s: LeadStatus): string {
  const map: Record<LeadStatus, string> = { NEW: 'New', CONTACTED: 'Contacted', QUALIFIED: 'Qualified', PROPOSAL: 'Quoted', CLOSED_WON: 'Won', CLOSED_LOST: 'Lost', NEEDS_CALLBACK: 'Needs Callback', NO_ANSWER: 'No Answer', QUOTED: 'Quoted', BOOKED: 'Booked' };
  return map[s] || s;
}

function padZero(n: number) { return n.toString().padStart(2, '0'); }

function fmtDate(d: Date): string {
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function isToday(d: Date): boolean { return isSameDay(d, new Date()); }

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function getMonthGrid(year: number, month: number): (Date | null)[] {
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMo = getDaysInMonth(year, month);
  const grid: (Date | null)[] = [];
  for (let i = 0; i < firstDay; i++) grid.push(null);
  for (let d = 1; d <= daysInMo; d++) grid.push(new Date(year, month, d));
  while (grid.length % 7 !== 0) grid.push(null);
  return grid;
}

function getWeekDays(ref: Date): Date[] {
  const start = new Date(ref);
  start.setDate(ref.getDate() - ref.getDay());
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
}

// ─── Icons ────────────────────────────────────────────────────────────────────
const HomeIcon = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" strokeLinecap="round" strokeLinejoin="round"/><polyline points="9 22 9 12 15 12 15 22" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const LeadsIcon = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" strokeLinecap="round" strokeLinejoin="round"/><circle cx="9" cy="7" r="4" strokeLinecap="round" strokeLinejoin="round"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const CalIcon = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="4" width="18" height="18" rx="2" ry="2" strokeLinecap="round" strokeLinejoin="round"/><line x1="16" y1="2" x2="16" y2="6" strokeLinecap="round" strokeLinejoin="round"/><line x1="8" y1="2" x2="8" y2="6" strokeLinecap="round" strokeLinejoin="round"/><line x1="3" y1="10" x2="21" y2="10" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const ProfileIcon = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" strokeLinecap="round" strokeLinejoin="round"/><circle cx="12" cy="7" r="4" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const BellIcon = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9" strokeLinecap="round" strokeLinejoin="round"/><path d="M13.73 21a2 2 0 01-3.46 0" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const PhoneIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.07 9.8a19.79 19.79 0 01-3.07-8.67A2 2 0 012 .84h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L6.09 8.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const MicIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" strokeLinecap="round"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const ChevronDown = ({ open }: { open: boolean }) => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}><polyline points="6 9 12 15 18 9" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const ChevronLeft = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="15 18 9 12 15 6" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const ChevronRight = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 18 15 12 9 6" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const SearchIcon = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65" strokeLinecap="round"/></svg>;
const SearchIconSmall = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: C.soft, pointerEvents: 'none' }}><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65" strokeLinecap="round"/></svg>;
const PlayIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>;
const PauseIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>;

// ─── Badge styles ─────────────────────────────────────────────────────────────
function priorityBadgeStyle(p: Priority): React.CSSProperties {
  if (p === 'URGENT') return { background: 'rgba(249,115,22,0.2)', color: C.orange, border: '1px solid rgba(249,115,22,0.4)', fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20, textTransform: 'uppercase' as const, letterSpacing: '0.04em', display: 'inline-block' };
  if (p === 'HIGH') return { background: 'rgba(251,191,36,0.15)', color: C.warn, border: '1px solid rgba(251,191,36,0.3)', fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20, textTransform: 'uppercase' as const, letterSpacing: '0.04em', display: 'inline-block' };
  return { background: 'rgba(156,175,197,0.15)', color: C.soft, border: '1px solid rgba(156,175,197,0.3)', fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20, textTransform: 'uppercase' as const, letterSpacing: '0.04em', display: 'inline-block' };
}

function statusBadgeStyle(st: LeadStatus): React.CSSProperties {
  const base = { fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20, display: 'inline-block' } as React.CSSProperties;
  if (st === 'CLOSED_WON') return { ...base, background: 'rgba(52,211,153,0.2)', color: C.mint };
  if (st === 'CLOSED_LOST') return { ...base, background: 'rgba(239,68,68,0.15)', color: C.danger };
  if (st === 'NEW') return { ...base, background: 'rgba(249,115,22,0.15)', color: C.orange };
  if (st === 'NEEDS_CALLBACK') return { ...base, background: 'rgba(249,115,22,0.15)', color: C.orange, border: '1px solid rgba(249,115,22,0.4)' };
  if (st === 'NO_ANSWER') return { ...base, background: 'rgba(251,191,36,0.15)', color: C.warn };
  if (st === 'QUOTED' || st === 'PROPOSAL') return { ...base, background: 'rgba(96,165,250,0.15)', color: '#60A5FA' };
  if (st === 'BOOKED') return { ...base, background: 'rgba(52,211,153,0.2)', color: C.mint, fontWeight: 700 };
  return { ...base, background: 'rgba(52,211,153,0.15)', color: C.mint, border: '1px solid rgba(52,211,153,0.3)' };
}

function statusChipText(lead: DemoLead): string {
  if (lead.status === 'NEEDS_CALLBACK') return '🔔 Needs callback';
  if (lead.status === 'NO_ANSWER') {
    const attempts = lead.callbackCount ?? 0;
    const ago = lead.lastCallbackAt ? relativeTime(lead.lastCallbackAt) : '';
    return `🔁 ${attempts} attempt${attempts !== 1 ? 's' : ''}${ago ? ' · ' + ago : ''}`;
  }
  if (lead.status === 'CONTACTED') return '✓ Contacted';
  if (lead.status === 'QUOTED' || lead.status === 'PROPOSAL') return '📋 Quoted';
  if (lead.status === 'BOOKED') return '📅 Booked';
  if (lead.status === 'CLOSED_WON') return '✓ Won';
  if (lead.status === 'CLOSED_LOST') return '✗ Lost';
  return statusLabel(lead.status);
}

// ─── Toast ────────────────────────────────────────────────────────────────────
function Toast({ message, onDone }: { message: string; onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, 2800); return () => clearTimeout(t); }, [onDone]);
  return (
    <div style={{ position: 'fixed', bottom: 80, left: '50%', transform: 'translateX(-50%)', zIndex: 300, pointerEvents: 'none', whiteSpace: 'nowrap' }}>
      <div style={{ background: C.card, border: `1px solid ${C.line}`, color: C.white, fontSize: 13, padding: '10px 20px', borderRadius: 24, boxShadow: '0 8px 24px rgba(0,0,0,0.5)' }}>
        {message}
      </div>
    </div>
  );
}

// ─── Waveform Player ──────────────────────────────────────────────────────────
function WaveformPlayer() {
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0); // 0–90 seconds
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const DURATION = 90;

  useEffect(() => {
    if (playing) {
      intervalRef.current = setInterval(() => {
        setProgress(p => {
          if (p >= DURATION) { setPlaying(false); return 0; }
          return p + 0.5;
        });
      }, 500);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [playing]);

  const pct = (progress / DURATION) * 100;
  const bars = Array.from({ length: 40 }, (_, i) => i);

  return (
    <div style={{ background: C.bg, border: `1px solid ${C.line}`, borderRadius: 10, padding: 12, marginBottom: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <button
          onClick={() => setPlaying(p => !p)}
          style={{ background: C.orange, border: 'none', color: 'white', width: 32, height: 32, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
        </button>
        {/* Waveform bars */}
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 2, height: 32, overflow: 'hidden' }}>
          {bars.map(i => {
            const pctBar = (i / bars.length) * 100;
            const played = pctBar <= pct;
            const heights = [12, 20, 8, 28, 16, 24, 10, 20, 32, 14, 22, 8, 18, 28, 12, 20, 24, 10, 16, 30, 12, 20, 8, 28, 16, 22, 10, 18, 26, 14, 20, 8, 24, 16, 20, 12, 28, 10, 22, 18];
            const h = heights[i % heights.length];
            return (
              <div
                key={i}
                style={{
                  flex: 1,
                  height: playing && played ? h * (0.7 + Math.sin(Date.now() / 200 + i) * 0.3) : h,
                  background: played ? C.orange : C.line,
                  borderRadius: 2,
                  transition: playing ? 'height 0.3s ease' : 'none',
                  animation: playing && played ? `waveAnim${i % 5} ${0.3 + (i % 7) * 0.05}s ease-in-out infinite alternate` : 'none',
                }}
              />
            );
          })}
        </div>
        <span style={{ fontSize: 11, color: C.soft, flexShrink: 0 }}>
          {padZero(Math.floor(progress / 60))}:{padZero(Math.floor(progress % 60))} / 1:30
        </span>
      </div>
      <div style={{ marginTop: 8, height: 3, background: C.line, borderRadius: 2, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: C.orange, borderRadius: 2, transition: 'width 0.5s linear' }} />
      </div>
    </div>
  );
}

// ─── Tell Tara Panel ──────────────────────────────────────────────────────────
function TellTaraPanel({ onClose, onToast }: { onClose: () => void; onToast: (m: string) => void }) {
  const messages = [
    'Following up on your plumbing emergency quote',
    'Sending estimate now',
    'Scheduling your appointment',
  ];
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(8,14,25,0.75)', zIndex: 200, backdropFilter: 'blur(4px)' }} onClick={onClose}>
      <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, background: C.card, borderRadius: '20px 20px 0 0', padding: '20px 16px 40px', zIndex: 201 }} onClick={e => e.stopPropagation()}>
        <div style={{ width: 36, height: 4, background: C.line, borderRadius: 2, margin: '0 auto 16px' }} />
        <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 16, color: C.white, marginBottom: 6 }}>Tell Tara to say…</div>
        <div style={{ fontSize: 12, color: C.soft, marginBottom: 16 }}>⚡ Sample data — tap a message to send</div>
        {messages.map((msg, i) => (
          <button key={i}
            onClick={() => { onToast('Demo — this works in your real portal.'); onClose(); }}
            style={{ display: 'block', width: '100%', textAlign: 'left', background: 'rgba(249,115,22,0.08)', border: `1px solid rgba(249,115,22,0.2)`, borderRadius: 10, color: C.white, fontSize: 14, padding: '12px 14px', marginBottom: 8, cursor: 'pointer', fontFamily: 'Inter, sans-serif' }}
          >
            {msg}
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── Conversation View (Demo) ───────────────────────────────────────────────
function parseDemoTranscript(text: string): Array<{ role: 'caller' | 'tara'; text: string }> {
  return text.split('\n')
    .filter(l => l.includes(':'))
    .map(l => {
      const ci = l.indexOf(':');
      const role = l.slice(0, ci).trim().toLowerCase();
      const content = l.slice(ci + 1).trim();
      return { role: role.includes('tara') ? 'tara' as const : 'caller' as const, text: content };
    })
    .filter(b => b.text.length > 0);
}

function DemoConversationView({
  lead, onBack, onToast,
}: {
  lead: DemoLead; onBack: () => void; onToast: (m: string) => void;
}) {
  const [noteText, setNoteText] = useState('');
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const totalSecs = 52;

  useEffect(() => {
    if (!playing) return;
    const iv = setInterval(() => {
      setProgress(p => {
        if (p >= totalSecs) { setPlaying(false); return 0; }
        return p + 1;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [playing]);

  const pct = (progress / totalSecs) * 100;
  const bubbles = lead.transcript ? parseDemoTranscript(lead.transcript) : [];
  const initials = (lead.name || 'C').split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase();
  const orgInitials = 'GP'; // Green Plumbing
  const bars = Array.from({ length: 40 }, (_, i) => i);
  const barHeights = [12,20,8,28,16,24,10,20,32,14,22,8,18,28,12,20,24,10,16,30,12,20,8,28,16,22,10,18,26,14,20,8,24,16,20,12,28,10,22,18];

  // SMS that Tara sent
  // Owner alert text (what Tara texts the BUSINESS OWNER when a lead calls)
  // Not the caller — texting callers blocked until per-client A2P
  const timeAgo = (() => {
    const diff = Date.now() - new Date(lead.createdAt).getTime();
    const h = Math.floor(diff / 3600000);
    return h < 1 ? 'just now' : `${h}h ago`;
  })();
  const smsText = `📱 New lead from Tara call\nName: ${lead.name}\nPhone: ${lead.phone}\nNeed: ${lead.jobDescription}\nReceived: ${timeAgo}`;

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1010, background: C.bg, display: 'flex', flexDirection: 'column', overflowY: 'hidden' }}>
      {/* Header */}
      <div style={{ background: C.card, borderBottom: `1px solid ${C.line}`, padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0, paddingTop: 'max(14px, env(safe-area-inset-top))' }}>
        <button onClick={onBack} style={{ background: 'none', border: 'none', color: C.soft, cursor: 'pointer', fontSize: 20, padding: '0 4px', display: 'flex', alignItems: 'center' }}>←</button>
        <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#B87333', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: 'white', flexShrink: 0 }}>{initials}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: 'Manrope,sans-serif', fontWeight: 800, fontSize: 16, color: C.white, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{lead.name}</div>
          <div style={{ fontSize: 11, color: C.soft }}>{lead.jobType}</div>
        </div>
        <span style={{ fontSize: 10, background: 'rgba(249,115,22,0.15)', color: '#F97316', padding: '3px 8px', borderRadius: 20, fontWeight: 600, flexShrink: 0 }}>⚡ Demo</span>
      </div>

      {/* Scrollable body */}
      <div style={{ flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch' as unknown as undefined, paddingBottom: 100 }}>
        {/* Call section */}
        <div style={{ padding: '12px 16px 4px', fontSize: 10, color: C.soft, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' as const }}>📞 CALL · {new Date(lead.createdAt).toLocaleDateString('en-US',{month:'short',day:'numeric'})} · 0:52</div>
        {/* Waveform player */}
        <div style={{ margin: '0 16px 4px', background: C.card, border: `1px solid ${C.line}`, borderRadius: 10, padding: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button onClick={() => setPlaying(p => !p)} style={{ background: '#B87333', border: 'none', color: 'white', width: 32, height: 32, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, fontSize: 14 }}>
              {playing ? '⏸' : '▶'}
            </button>
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 2, height: 28, overflow: 'hidden' }}>
              {bars.map(i => (
                <div key={i} style={{ flex: 1, height: pct > (i/bars.length)*100 ? barHeights[i%barHeights.length] : barHeights[i%barHeights.length] * 0.5, background: pct > (i/bars.length)*100 ? '#B87333' : C.line, borderRadius: 2, transition: 'height 0.3s' }} />
              ))}
            </div>
            <span style={{ fontSize: 11, color: C.soft, flexShrink: 0 }}>0:{String(Math.floor(progress)).padStart(2,'0')} / 0:52</span>
          </div>
          <div style={{ marginTop: 6, height: 3, background: C.line, borderRadius: 2 }}>
            <div style={{ height: '100%', width: `${pct}%`, background: '#B87333', borderRadius: 2, transition: 'width 1s linear' }} />
          </div>
        </div>

        {/* Chat bubbles */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '12px 16px' }}>
          {bubbles.map((b, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'flex-end', gap: 6, flexDirection: b.role === 'tara' ? 'row-reverse' : 'row' }}>
              {/* Avatar */}
              <div style={{ width: 26, height: 26, borderRadius: '50%', flexShrink: 0, background: b.role === 'tara' ? '#B87333' : '#1E2A3B', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, fontWeight: 700, color: 'white' }}>
                {b.role === 'tara' ? (
                  <img src="/tara-avatar.png" alt="Tara" width={26} height={26} style={{ borderRadius: '50%', objectFit: 'cover', display: 'block' }} />
                ) : initials[0]}
              </div>
              {/* Bubble */}
              <div style={{ maxWidth: '75%', padding: '10px 13px', fontSize: 13, lineHeight: 1.5, color: b.role === 'tara' ? 'white' : C.white, background: b.role === 'tara' ? '#B87333' : '#1E2A3B', borderRadius: b.role === 'tara' ? '16px 16px 4px 16px' : '16px 16px 16px 4px' }}>
                {b.text}
              </div>
            </div>
          ))}
        </div>

        {/* Texts section */}
        <div style={{ padding: '4px 16px 4px', fontSize: 10, color: C.soft, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' as const }}>📱 LEAD TEXT TO YOU</div>
        <div style={{ margin: '8px 16px 16px', display: 'flex', justifyContent: 'flex-end' }}>
          <div style={{ maxWidth: '82%', padding: '10px 13px', fontSize: 13, lineHeight: 1.5, color: 'white', background: '#10B981', borderRadius: '16px 16px 4px 16px' }}>
            <span style={{ whiteSpace: 'pre-line' as const }}>{smsText}</span>
            <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.7)', marginTop: 4, textAlign: 'right' as const }}>✓ Delivered to you</div>
          </div>
        </div>
      </div>

      {/* Notes to Tara — sticky bottom */}
      <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, background: C.card, borderTop: `1px solid ${C.line}`, padding: '12px 16px', paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
        <div style={{ fontSize: 10, color: C.soft, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' as const, marginBottom: 8 }}>📝 NOTES TO TARA</div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#1E2A3B', border: '1px solid #B87333', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, color: '#B87333', flexShrink: 0 }}>{orgInitials}</div>
          <input
            value={noteText}
            onChange={e => setNoteText(e.target.value)}
            placeholder="Message Tara…"
            style={{ flex: 1, background: C.bg, border: `1px solid ${C.line}`, borderRadius: 10, color: C.white, padding: '10px 12px', fontSize: 13, outline: 'none' }}
          />
          <button
            onClick={() => { setNoteText(''); onToast('Demo — this works in your real portal.'); }}
            style={{ background: '#B87333', border: 'none', borderRadius: 10, color: 'white', padding: '10px 16px', fontWeight: 600, cursor: 'pointer', fontSize: 13, flexShrink: 0 }}
          >Send</button>
        </div>
      </div>
    </div>
  );
}

// ─── Lead Detail Sheet ────────────────────────────────────────────────────────
function LeadDetailSheet({
  lead,
  leads,
  setLeads,
  onClose,
  onToast,
}: {
  lead: DemoLead;
  leads: DemoLead[];
  setLeads: React.Dispatch<React.SetStateAction<DemoLead[]>>;
  onClose: () => void;
  onToast: (msg: string) => void;
}) {
  const [showTranscript, setShowTranscript] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showCallbackHistory, setShowCallbackHistory] = useState(false);
  const [showTellTara, setShowTellTara] = useState(false);
  const [showConversation, setShowConversation] = useState(false);
  const [showCallbackSheet, setShowCallbackSheet] = useState(false);
  const hasTappedCallRef = useRef<boolean>(false);

  // visibilitychange: when user returns to app after tapping Call
  useEffect(() => {
    const handler = () => {
      if (document.visibilityState === 'visible' && hasTappedCallRef.current) {
        hasTappedCallRef.current = false;
        setShowCallbackSheet(true);
      }
    };
    document.addEventListener('visibilitychange', handler);
    return () => document.removeEventListener('visibilitychange', handler);
  }, []);

  const stepperSteps: { key: LeadStatus; label: string }[] = [
    { key: 'NEEDS_CALLBACK', label: 'Callback' },
    { key: 'NO_ANSWER', label: 'No Answer' },
    { key: 'CONTACTED', label: 'Contacted' },
    { key: 'QUOTED', label: 'Quoted' },
    { key: 'BOOKED', label: 'Booked' },
    { key: 'CLOSED_WON', label: 'Won' },
    { key: 'CLOSED_LOST', label: 'Lost' },
  ];

  const normalizedStatus: LeadStatus = lead.status === 'NEW' ? 'NEEDS_CALLBACK'
    : lead.status === 'QUALIFIED' ? 'CONTACTED'
    : lead.status === 'PROPOSAL' ? 'QUOTED'
    : lead.status;
  const currentStepIdx = stepperSteps.findIndex(s => s.key === normalizedStatus);

  function handleStatusChange(newStatus: LeadStatus) {
    setLeads(prev => prev.map(l => l.id === lead.id ? { ...l, status: newStatus } : l));
    onToast('Demo — this works in your real portal.');
  }

  if (showConversation) {
    return <DemoConversationView lead={lead} onBack={() => setShowConversation(false)} onToast={onToast} />;
  }

  return (
    <>
      <div style={{ position: 'fixed', inset: 0, background: 'rgba(8,14,25,0.75)', zIndex: 100, backdropFilter: 'blur(4px)' }} onClick={onClose} />
      <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 101, background: C.card, borderRadius: '20px 20px 0 0', maxHeight: '92dvh', display: 'flex', flexDirection: 'column', animation: 'slideUp 0.3s cubic-bezier(0.16,1,0.3,1)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px 8px', flexShrink: 0, position: 'relative' }}>
          <div style={{ width: 36, height: 4, background: C.line, borderRadius: 2, margin: '0 auto' }} />
          <button onClick={onClose} style={{ position: 'absolute', right: 12, top: 10, background: C.line, border: 'none', color: C.soft, width: 30, height: 30, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', fontSize: 16 }}>✕</button>
        </div>

        {/* "How did it go?" demo sheet */}
        {showCallbackSheet && (
          <div style={{ position: 'fixed', inset: 0, zIndex: 120, background: 'rgba(8,14,25,0.85)', display: 'flex', alignItems: 'flex-end' }} onClick={() => setShowCallbackSheet(false)}>
            <div style={{ background: C.card, borderRadius: '20px 20px 0 0', padding: '20px 16px 40px', width: '100%', boxSizing: 'border-box' as const }} onClick={e => e.stopPropagation()}>
              <div style={{ width: 36, height: 4, background: C.line, borderRadius: 2, margin: '0 auto 16px' }} />
              <div style={{ fontFamily: 'Manrope,sans-serif', fontWeight: 800, fontSize: 18, color: C.white, marginBottom: 4 }}>How did it go?</div>
              <div style={{ fontSize: 13, color: C.soft, marginBottom: 16 }}>{lead.name} · {lead.phone}</div>
              {([
                { outcome: 'REACHED', emoji: '✓', label: 'I reached them', color: '#34D399', bg: 'rgba(52,211,153,0.15)' },
                { outcome: 'NO_ANSWER', emoji: '📞', label: 'No answer', color: '#FBBF24', bg: 'rgba(251,191,36,0.12)' },
                { outcome: 'VOICEMAIL', emoji: '📢', label: 'Left voicemail', color: '#FBBF24', bg: 'rgba(251,191,36,0.12)' },
                { outcome: 'WRONG_NUMBER', emoji: '✗', label: 'Wrong number', color: '#EF4444', bg: 'rgba(239,68,68,0.12)' },
              ]).map((opt) => (
                <button key={opt.outcome}
                  onClick={() => { setShowCallbackSheet(false); onToast('Demo — this works in your real portal.'); }}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left' as const, background: opt.bg, border: `1px solid ${opt.color}30`, borderRadius: 10, color: opt.color, fontSize: 15, fontWeight: 600, padding: '14px 16px', marginBottom: 10, cursor: 'pointer' }}
                >
                  <span style={{ fontSize: 18 }}>{opt.emoji}</span> {opt.label}
                </button>
              ))}
              <button onClick={() => setShowCallbackSheet(false)}
                style={{ width: '100%', background: 'transparent', border: `1px solid ${C.line}`, borderRadius: 10, color: C.soft, fontSize: 14, padding: '12px', cursor: 'pointer', marginTop: 4 }}
              >
                Skip
              </button>
            </div>
          </div>
        )}

        <div style={{ overflowY: 'auto', flex: 1, padding: '0 16px 32px', WebkitOverflowScrolling: 'touch' as unknown as undefined }}>
          {/* Demo disclosure */}
          <div style={{ background: 'rgba(249,115,22,0.1)', border: '1px solid rgba(249,115,22,0.25)', borderRadius: 10, padding: '10px 14px', fontSize: 12, color: C.soft, marginBottom: 14 }}>
            ⚡ Sample data — interactions here show demo toasts
          </div>

          {/* Lead name + meta */}
          <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 22, color: C.white, marginBottom: 4 }}>{lead.name}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' as const, marginBottom: 10 }}>
            <span style={priorityBadgeStyle(lead.priority)}>{priorityLabel(lead.priority)}</span>
            <span style={statusBadgeStyle(lead.status)}>{statusChipText(lead)}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, color: C.soft, marginBottom: 4 }}>
            <PhoneIcon /><span>{lead.phone}</span>
          </div>
          <div style={{ fontSize: 14, color: C.soft, marginBottom: 16, lineHeight: 1.5 }}>{lead.jobDescription}</div>

          {/* 📞 Call back button (prominent) */}
          <button
            onClick={() => { hasTappedCallRef.current = true; onToast('Demo — this works in your real portal.'); }}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', background: 'linear-gradient(135deg, #B87333, #F97316)', border: 'none', borderRadius: 12, color: 'white', fontFamily: 'Manrope,sans-serif', fontWeight: 800, fontSize: 16, padding: '14px 20px', cursor: 'pointer', marginBottom: 12 }}
          >
            📞 Call back {lead.name.split(' ')[0]}
          </button>

          {/* Action buttons */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 20 }}>
            <a href={`sms:${lead.phone}`}
              style={{ background: C.line, color: C.white, border: `1px solid ${C.line}`, borderRadius: 10, fontSize: 13, fontWeight: 500, padding: '12px 8px', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, textDecoration: 'none' }}>
              <span style={{ fontSize: 16 }}>💬</span>Text
            </a>
            <button onClick={() => setShowTellTara(true)}
              style={{ background: 'rgba(52,211,153,0.15)', color: C.mint, border: '1px solid rgba(52,211,153,0.3)', borderRadius: 10, fontSize: 13, fontWeight: 500, padding: '12px 8px', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <span style={{ fontSize: 16 }}>🤖</span>Tell Tara
            </button>
          </div>

          {/* Tara's summary — structured fields */}
          <div style={{ background: 'rgba(249,115,22,0.06)', border: '1px solid rgba(249,115,22,0.15)', borderRadius: 10, padding: '12px 14px', marginBottom: 16 }}>
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' as const, color: C.orange, marginBottom: 10 }}>Tara’s Summary</div>
            {[
              { label: 'Area / Address', value: lead.address || lead.city || '—' },
              { label: 'Urgency', value: { URGENT: 'Emergency', HIGH: 'High', MEDIUM: 'Normal', LOW: 'Normal' }[lead.priority] },
              { label: 'Best callback time', value: lead.bestCallbackTime || '—' },
              { label: 'Already done', value: '—' },
              { label: 'Est. value', value: fmtMoney(lead.estimatedValue) },
            ].map(f => (
              <div key={f.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                <span style={{ color: C.soft }}>{f.label}</span>
                <span style={{ color: C.white, fontWeight: 500, textAlign: 'right' as const, maxWidth: '55%' }}>{f.value}</span>
              </div>
            ))}
          </div>

          {/* Recording */}
          <WaveformPlayer />

          {/* View Conversation button */}
          <button
            onClick={() => setShowConversation(true)}
            style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', background: 'rgba(184,115,51,0.1)', border: '1px solid rgba(184,115,51,0.3)', borderRadius: 10, color: '#B87333', padding: '11px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer', marginBottom: 12 }}
          >
            💬 View Conversation
            <span style={{ marginLeft: 'auto', fontSize: 11, color: '#9CAFC5' }}>transcript · texts · notes →</span>
          </button>

          {/* Transcript fold */}
          <div style={{ marginBottom: 10 }}>
            <div onClick={() => setShowTranscript(v => !v)}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', padding: '10px 0', borderBottom: `1px solid ${C.line}`, userSelect: 'none' as const }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: C.soft, display: 'flex', alignItems: 'center', gap: 8 }}>📝 Transcript</div>
              <ChevronDown open={showTranscript} />
            </div>
            {showTranscript && (
              <div style={{ padding: '12px 0 4px' }}>
                <div style={{ fontSize: 12, color: C.soft, lineHeight: 1.7, whiteSpace: 'pre-wrap' as const, background: C.bg, borderRadius: 8, padding: 12, fontFamily: 'monospace' }}>
                  {lead.transcript}
                </div>
              </div>
            )}
          </div>

          <div style={{ height: 1, background: C.line, margin: '16px 0' }} />

          {/* Callback history */}
          <div style={{ marginBottom: 10 }}>
            <div onClick={() => setShowCallbackHistory(v => !v)}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', padding: '10px 0', borderBottom: `1px solid ${C.line}`, userSelect: 'none' as const }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: C.soft }}>📞 Callback History</div>
              <ChevronDown open={showCallbackHistory} />
            </div>
            {showCallbackHistory && (
              <div style={{ padding: '12px 0 4px' }}>
                {lead.callbackAttempts && lead.callbackAttempts.length > 0 ? lead.callbackAttempts.map((attempt, i) => {
                  const labels: Record<string, string> = { REACHED: '✓ Reached', NO_ANSWER: 'No answer', VOICEMAIL: 'Left voicemail', WRONG_NUMBER: '✗ Wrong number' };
                  return (
                    <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 10 }}>
                      <div style={{ width: 8, height: 8, borderRadius: '50%', background: C.mint, marginTop: 5, flexShrink: 0 }} />
                      <div style={{ fontSize: 13, color: C.soft, flex: 1 }}>{labels[attempt.outcome] || attempt.outcome}</div>
                      <div style={{ fontSize: 11, color: C.line }}>{relativeTime(attempt.createdAt)}</div>
                    </div>
                  );
                }) : (
                  <div style={{ fontSize: 13, color: C.soft, padding: '8px 0' }}>No callback attempts yet. ⚡ Sample data</div>
                )}
              </div>
            )}
          </div>

          <div style={{ height: 1, background: C.line, margin: '16px 0' }} />

          {/* Status stepper */}
          <div style={{ fontSize: 11, color: C.soft, marginBottom: 8, textTransform: 'uppercase' as const, letterSpacing: '0.07em' }}>Job Status</div>
          <div style={{ display: 'flex', alignItems: 'center', overflowX: 'auto', scrollbarWidth: 'none' as const, marginBottom: 16 }}>
            {stepperSteps.map((step, idx) => {
              const isDone = currentStepIdx > idx || (currentStepIdx === idx && step.key === 'CLOSED_WON');
              const isCurrent = currentStepIdx === idx;
              const isLast = idx === stepperSteps.length - 1;
              return (
                <React.Fragment key={step.key}>
                  <div
                    onClick={() => handleStatusChange(step.key)}
                    style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
                    <div style={{
                      width: 10, height: 10, borderRadius: '50%',
                      background: isDone ? C.mint : isCurrent ? C.orange : C.line,
                      border: `2px solid ${isDone ? C.mint : isCurrent ? C.orange : C.line}`,
                      boxShadow: isCurrent ? `0 0 0 3px rgba(249,115,22,0.25)` : 'none',
                      transition: 'all 0.2s',
                    }} />
                    <div style={{ fontSize: 9, color: isDone ? C.mint : isCurrent ? C.orange : C.soft, fontWeight: isCurrent ? 600 : 400, whiteSpace: 'nowrap' }}>{step.label}</div>
                  </div>
                  {!isLast && <div style={{ flex: 1, minWidth: 12, height: 2, background: isDone ? C.mint : C.line, marginBottom: 14 }} />}
                </React.Fragment>
              );
            })}
          </div>

          <div style={{ height: 1, background: C.line, margin: '16px 0' }} />

          {/* Action history */}
          <div>
            <div onClick={() => setShowHistory(v => !v)}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', padding: '10px 0', borderBottom: `1px solid ${C.line}`, userSelect: 'none' as const }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: C.soft }}>📋 Action History</div>
              <ChevronDown open={showHistory} />
            </div>
            {showHistory && (
              <div style={{ padding: '12px 0 4px' }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 10 }}>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: C.line, marginTop: 5, flexShrink: 0 }} />
                  <div style={{ fontSize: 13, color: C.soft, flex: 1 }}>Tara answered call and captured lead</div>
                  <div style={{ fontSize: 11, color: C.line }}>1h ago</div>
                </div>
                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: C.mint, marginTop: 5, flexShrink: 0 }} />
                  <div style={{ fontSize: 13, color: C.soft, flex: 1 }}>Lead created · ⚡ Sample data</div>
                  <div style={{ fontSize: 11, color: C.line }}>{relativeTime(lead.createdAt)}</div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {showTellTara && <TellTaraPanel onClose={() => setShowTellTara(false)} onToast={onToast} />}
    </>
  );
}

// ─── Lead Card ────────────────────────────────────────────────────────────────
function accentColorDemo(status: LeadStatus): string {
  if (status === 'NEEDS_CALLBACK') return C.orange;
  if (status === 'NO_ANSWER') return C.warn;
  if (status === 'CLOSED_WON') return C.mint;
  if (status === 'CLOSED_LOST') return C.danger;
  if (status === 'CONTACTED' || status === 'QUOTED' || status === 'PROPOSAL' || status === 'BOOKED') return '#3B82F6';
  return C.line;
}

function dotColorDemo(status: LeadStatus): string {
  if (status === 'NEEDS_CALLBACK') return C.orange;
  if (status === 'NO_ANSWER') return C.warn;
  if (status === 'CLOSED_WON') return C.mint;
  if (status === 'CLOSED_LOST') return C.danger;
  if (status === 'CONTACTED' || status === 'QUOTED' || status === 'PROPOSAL' || status === 'BOOKED') return '#3B82F6';
  return C.soft;
}

function LeadCard({ lead, onClick }: { lead: DemoLead; onClick: () => void }) {
  return (
    <div
      onClick={onClick}
      style={{
        background: C.card,
        borderRadius: 12,
        borderLeft: `4px solid ${accentColorDemo(lead.status)}`,
        padding: '12px 14px',
        marginBottom: 8,
        cursor: 'pointer',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
        <span style={{ fontWeight: 700, color: C.white, fontSize: 15, fontFamily: 'Manrope, sans-serif' }}>{lead.name}</span>
        <span style={{ fontSize: 12, color: C.soft, flexShrink: 0, marginLeft: 8 }}>{relativeTime(lead.createdAt)}</span>
      </div>
      <div style={{
        fontSize: 13, color: C.soft, lineHeight: 1.5, marginBottom: 8,
        display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
      } as React.CSSProperties}>
        {lead.jobDescription}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: C.soft }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: dotColorDemo(lead.status), flexShrink: 0, display: 'inline-block' }} />
          {statusLabel(lead.status)}
        </span>
        <span style={{ fontSize: 14, fontWeight: 600, color: lead.status === 'CLOSED_WON' ? C.mint : C.white }}>
          {fmtMoney(lead.estimatedValue)}
        </span>
      </div>
    </div>
  );
}

// ─── Home Tab ─────────────────────────────────────────────────────────────────
function HomeTab({ leads, org, onLeadClick, calEvents = [] }: { leads: DemoLead[]; org: typeof DEMO_ORG_STATIC; onLeadClick: (l: DemoLead) => void; calEvents?: DemoCalEvent[] }) {
  const [selectedDate, setSelectedDate] = useState(new Date());
  const today = new Date();
  const weekDays = Array.from({ length: 7 }, (_, i) => { const d = new Date(today); d.setDate(today.getDate() - 3 + i); return d; });

  const openLeads = leads.filter(l => l.status !== 'CLOSED_WON' && l.status !== 'CLOSED_LOST').sort((a, b) => {
    const statusOrder = (st: LeadStatus) => { if (st === 'NEEDS_CALLBACK') return 0; if (st === 'NO_ANSWER') return 1; return 2; };
    const aO = statusOrder(a.status); const bO = statusOrder(b.status);
    if (aO !== bO) return aO - bO;
    if (a.status === 'NEEDS_CALLBACK' && b.status === 'NEEDS_CALLBACK') {
      return (a.needsCallbackAt ? new Date(a.needsCallbackAt).getTime() : 0) - (b.needsCallbackAt ? new Date(b.needsCallbackAt).getTime() : 0);
    }
    if (a.status === 'NO_ANSWER' && b.status === 'NO_ANSWER') {
      return (a.lastCallbackAt ? new Date(a.lastCallbackAt).getTime() : 0) - (b.lastCallbackAt ? new Date(b.lastCallbackAt).getTime() : 0);
    }
    const order: Record<Priority, number> = { URGENT: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
    return order[a.priority] - order[b.priority];
  });

  const wonJobCount = (org as any).wonJobCount ?? 2;
  const needsCallbackCount = leads.filter(l => l.status === 'NEEDS_CALLBACK').length;
  const noAnswerCount = leads.filter(l => l.status === 'NO_ANSWER').length;
  const contactedCount = leads.filter(l => l.status === 'CONTACTED').length;
  const totalOpen = openLeads.length;
  const contactedPct = totalOpen > 0 ? Math.round((contactedCount / leads.length) * 100) : 0;

  return (
    <>
      {/* Won hero card */}
      <div style={{ background: '#13181F', borderRadius: 14, padding: '16px 18px', marginBottom: 12, border: `1px solid rgba(52,211,153,0.15)` }}>
        <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase' as const, color: C.soft, marginBottom: 6 }}>WON THIS MONTH</div>
        <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 36, color: C.white, lineHeight: 1.1, marginBottom: 4 }}>{fmtMoney(org.monthlyRecovered)}</div>
        <div style={{ fontSize: 13, color: C.soft }}>From {wonJobCount} won jobs</div>
      </div>

      {/* 3-stat row */}
      <div style={{ background: C.card, borderRadius: 12, padding: '14px 16px', marginBottom: 16, display: 'flex', alignItems: 'center' }}>
        <div style={{ flex: 1, textAlign: 'center' }}>
          <div style={{ fontFamily: 'Manrope,sans-serif', fontWeight: 800, fontSize: 22, color: C.white }}>{needsCallbackCount}</div>
          <div style={{ fontSize: 11, color: C.soft, marginTop: 2 }}>Needs callback</div>
        </div>
        <div style={{ width: 1, height: 36, background: C.line }} />
        <div style={{ flex: 1, textAlign: 'center' }}>
          <div style={{ fontFamily: 'Manrope,sans-serif', fontWeight: 800, fontSize: 22, color: C.white }}>{noAnswerCount}</div>
          <div style={{ fontSize: 11, color: C.soft, marginTop: 2 }}>Try again</div>
        </div>
        <div style={{ width: 1, height: 36, background: C.line }} />
        <div style={{ flex: 1, textAlign: 'center' }}>
          <div style={{ fontFamily: 'Manrope,sans-serif', fontWeight: 800, fontSize: 22, color: C.white }}>{contactedPct}%</div>
          <div style={{ fontSize: 11, color: C.soft, marginTop: 2 }}>Contacted</div>
        </div>
      </div>

      {/* 7-day strip */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 20, overflowX: 'auto', scrollbarWidth: 'none' }}>
        {weekDays.map((d, i) => {
          const isTodayFlag = isSameDay(d, today);
          const isSel = isSameDay(d, selectedDate);
          return (
            <div key={i} onClick={() => setSelectedDate(d)}
              style={{
                flex: 1, minWidth: 40, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '8px 4px', borderRadius: 10, cursor: 'pointer',
                background: isSel ? C.orange : C.card,
                border: `1px solid ${isTodayFlag && !isSel ? C.orange : 'transparent'}`,
              }}>
              <div style={{ fontSize: 10, color: isSel ? 'white' : isTodayFlag ? C.orange : C.soft, textTransform: 'uppercase' as const, letterSpacing: '0.05em' }}>
                {d.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2).toUpperCase()}
              </div>
              <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: 15, color: isSel ? 'white' : isTodayFlag ? C.orange : C.white }}>
                {d.getDate()}
              </div>
              {(isTodayFlag || calEvents.some(e => isSameDay(e.date, d))) && (
                <div style={{ width: 5, height: 5, background: isSel ? 'white' : C.mint, borderRadius: '50%' }} />
              )}
            </div>
          );
        })}
      </div>

      {/* Needs You section header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 16, color: C.white }}>Needs You</span>
          <span style={{ background: C.line, color: C.soft, fontSize: 11, padding: '2px 8px', borderRadius: 20 }}>{openLeads.length}</span>
        </div>
        <button style={{ background: 'transparent', border: 'none', color: C.soft, fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, padding: '4px 8px' }}>
          Filter
        </button>
      </div>

      {/* Date group */}
      <div style={{ fontSize: 12, color: C.soft, marginBottom: 8 }}>
        {selectedDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
      </div>

      {openLeads.map(lead => <LeadCard key={lead.id} lead={lead} onClick={() => onLeadClick(lead)} />)}

      {/* View all leads link */}
      {openLeads.length > 0 && (
        <div style={{ textAlign: 'center', padding: '12px 0 20px' }}>
          <span style={{ fontSize: 13, color: C.orange, cursor: 'pointer', fontWeight: 500 }}>
            View all leads →
          </span>
        </div>
      )}
    </>
  );
}

// ─── Leads Tab ────────────────────────────────────────────────────────────────
function LeadsTab({ leads, onLeadClick }: { leads: DemoLead[]; onLeadClick: (l: DemoLead) => void }) {
  const [filter, setFilter] = useState('All');
  const [query, setQuery] = useState('');
  const filters = ['All', 'Emergency', 'High', 'Normal', 'New', 'Contacted', 'Quoted', 'Won', 'Lost'];

  const filtered = leads.filter(l => {
    if (filter === 'Emergency') return l.priority === 'URGENT';
    if (filter === 'High') return l.priority === 'HIGH';
    if (filter === 'Normal') return l.priority === 'MEDIUM' || l.priority === 'LOW';
    if (filter === 'New') return l.status === 'NEW';
    if (filter === 'Contacted') return l.status === 'CONTACTED';
    if (filter === 'Quoted') return l.status === 'PROPOSAL';
    if (filter === 'Won') return l.status === 'CLOSED_WON';
    if (filter === 'Lost') return l.status === 'CLOSED_LOST';
    return true;
  }).filter(l => !query || l.name.toLowerCase().includes(query.toLowerCase()) || l.phone.includes(query) || l.jobDescription.toLowerCase().includes(query.toLowerCase())).sort((a, b) => {
    const statusOrder = (st: LeadStatus) => { if (st === 'NEEDS_CALLBACK') return 0; if (st === 'NO_ANSWER') return 1; return 2; };
    const aO = statusOrder(a.status); const bO = statusOrder(b.status);
    if (aO !== bO) return aO - bO;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  return (
    <>
      <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 16, color: C.white, marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        All Leads
        <span style={{ fontSize: 12, fontWeight: 400, fontFamily: 'Inter, sans-serif', color: C.soft, background: C.line, padding: '2px 8px', borderRadius: 20 }}>{filtered.length}</span>
      </div>
      <div style={{ position: 'relative', marginBottom: 14 }}>
        <SearchIconSmall />
        <input
          value={query} onChange={e => setQuery(e.target.value)}
          placeholder="Search name, phone, job…"
          style={{ width: '100%', background: C.card, border: `1px solid ${C.line}`, color: C.white, fontFamily: 'Inter, sans-serif', fontSize: 14, padding: '10px 12px 10px 38px', borderRadius: 10, outline: 'none', boxSizing: 'border-box' }}
        />
      </div>
      <div style={{ display: 'flex', gap: 8, overflowX: 'auto', scrollbarWidth: 'none', marginBottom: 14, paddingBottom: 2 }}>
        {filters.map(f => (
          <div key={f} onClick={() => setFilter(f)}
            style={{ flexShrink: 0, background: filter === f ? C.orange : C.card, border: `1px solid ${filter === f ? C.orange : C.line}`, color: filter === f ? 'white' : C.soft, fontSize: 12, fontWeight: 500, padding: '6px 14px', borderRadius: 20, cursor: 'pointer', whiteSpace: 'nowrap' }}>
            {f}
          </div>
        ))}
      </div>
      {filtered.map(lead => <LeadCard key={lead.id} lead={lead} onClick={() => onLeadClick(lead)} />)}
    </>
  );
}

// ─── Calendar Tab ─────────────────────────────────────────────────────────────
function CalendarTab({ calEvents, onEventClick }: { calEvents: DemoCalEvent[]; onEventClick: (e: DemoCalEvent) => void }) {
  const [calMode, setCalMode] = useState<CalMode>('Month');
  const [viewDate, setViewDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const dayLabels = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

  function navPrev() {
    const d = new Date(viewDate);
    if (calMode === 'Week') d.setDate(d.getDate() - 7);
    else d.setMonth(d.getMonth() - 1);
    setViewDate(d);
  }
  function navNext() {
    const d = new Date(viewDate);
    if (calMode === 'Week') d.setDate(d.getDate() + 7);
    else d.setMonth(d.getMonth() + 1);
    setViewDate(d);
  }

  function navLabel(): string {
    if (calMode === 'Week') {
      const ws = getWeekDays(viewDate);
      return `${ws[0].toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${ws[6].toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
    }
    return viewDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }

  function hasEvent(d: Date): boolean {
    return calEvents.some(e => isSameDay(e.date, d));
  }

  const monthGrid = calMode === 'Month' ? getMonthGrid(viewDate.getFullYear(), viewDate.getMonth()) : [];
  const weekGrid = calMode === 'Week' ? getWeekDays(viewDate) : [];
  const selectedEvents = calEvents.filter(e => isSameDay(e.date, selectedDate));

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 20, color: C.white }}>Calendar</div>
        <div style={{ display: 'flex', background: C.card, border: `1px solid ${C.line}`, borderRadius: 8, overflow: 'hidden' }}>
          {(['Week', 'Month'] as CalMode[]).map(m => (
            <button key={m} onClick={() => setCalMode(m)}
              style={{ background: calMode === m ? C.orange : 'none', border: 'none', color: calMode === m ? 'white' : C.soft, fontSize: 12, fontFamily: 'Inter, sans-serif', fontWeight: 500, padding: '6px 12px', cursor: 'pointer' }}>
              {m}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
        <button onClick={navPrev} style={{ background: C.card, border: `1px solid ${C.line}`, color: C.soft, width: 32, height: 32, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}><ChevronLeft /></button>
        <div style={{ fontWeight: 600, fontSize: 14, color: C.white, flex: 1, textAlign: 'center' }}>{navLabel()}</div>
        <button onClick={navNext} style={{ background: C.card, border: `1px solid ${C.line}`, color: C.soft, width: 32, height: 32, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}><ChevronRight /></button>
      </div>

      {/* Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, marginBottom: 16 }}>
        {dayLabels.map(d => <div key={d} style={{ textAlign: 'center', fontSize: 10, color: C.soft, textTransform: 'uppercase', letterSpacing: '0.05em', paddingBottom: 6 }}>{d}</div>)}
        {calMode === 'Week' ? weekGrid.map((d, i) => {
          const isSel = isSameDay(d, selectedDate);
          const isTod = isToday(d);
          return (
            <div key={i} onClick={() => setSelectedDate(d)}
              style={{ aspectRatio: '1', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 8, cursor: 'pointer', border: `1px solid ${isTod && !isSel ? C.orange : 'transparent'}`, background: isSel ? C.orange : 'transparent', fontSize: 13, color: isSel ? 'white' : isTod ? C.orange : C.white, fontWeight: isTod ? 700 : 400 }}>
              {d.getDate()}
              {hasEvent(d) && <div style={{ width: 4, height: 4, background: isSel ? 'white' : C.mint, borderRadius: '50%' }} />}
            </div>
          );
        }) : monthGrid.map((d, i) => {
          if (!d) return <div key={i} style={{ aspectRatio: '1' }} />;
          const isSel = isSameDay(d, selectedDate);
          const isTod = isToday(d);
          const isOther = d.getMonth() !== viewDate.getMonth();
          return (
            <div key={i} onClick={() => setSelectedDate(d)}
              style={{ aspectRatio: '1', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 8, cursor: 'pointer', border: `1px solid ${isTod && !isSel ? C.orange : 'transparent'}`, background: isSel ? C.orange : 'transparent', fontSize: 13, color: isSel ? 'white' : isTod ? C.orange : C.white, fontWeight: isTod ? 700 : 400, opacity: isOther ? 0.3 : 1 }}>
              {d.getDate()}
              {hasEvent(d) && <div style={{ width: 4, height: 4, background: isSel ? 'white' : C.mint, borderRadius: '50%' }} />}
            </div>
          );
        })}
      </div>

      {/* Events for selected day */}
      <div style={{ marginTop: 12 }}>
        <div style={{ fontSize: 12, color: C.soft, marginBottom: 10, paddingTop: 12, borderTop: `1px solid ${C.line}` }}>
          {fmtDate(selectedDate)} — {selectedEvents.length > 0 ? `${selectedEvents.length} event${selectedEvents.length > 1 ? 's' : ''}` : 'No events'}
        </div>
        {selectedEvents.length === 0 && calEvents.length > 0 && (
          <div style={{ fontSize: 13, color: C.soft, padding: '12px 0', textAlign: 'center' }}>
            No events on this day. Upcoming:
          </div>
        )}
        {(selectedEvents.length > 0 ? selectedEvents : calEvents.slice(0, 3)).map(evt => (
          <div key={evt.id} onClick={() => onEventClick(evt)}
            style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 10, padding: 12, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}>
            <div style={{ width: 10, height: 10, borderRadius: '50%', background: evt.type === 'job' ? C.orange : C.warn, flexShrink: 0 }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 500, color: C.white }}>{evt.title}</div>
              <div style={{ fontSize: 12, color: C.soft, marginTop: 2 }}>{evt.time} · {evt.duration}min · ⚡ Sample data</div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

// ─── Profile Tab ──────────────────────────────────────────────────────────────
function ProfileTab({ org, onToast }: { org: typeof DEMO_ORG_STATIC; onToast: (m: string) => void }) {
  const [showBilling, setShowBilling] = useState(false);
  const [showTara, setShowTara] = useState(false);
  const pct = (org.minutesUsed / org.minutesCap) * 100;

  return (
    <>
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 22, color: C.white, marginBottom: 4 }}>{org.name}</div>
        <div style={{ fontSize: 13, color: C.soft }}>{org.plan} plan · Active · ⚡ Sample data</div>
      </div>

      {/* Minutes */}
      <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, padding: 18, marginBottom: 14 }}>
        <div style={{ fontSize: 12, color: C.soft, marginBottom: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span>AI Voice Minutes</span><span>{org.minutesUsed} / {org.minutesCap}</span>
        </div>
        <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 24, color: C.white, marginBottom: 10 }}>
          {org.minutesUsed} <span style={{ fontSize: 14, fontWeight: 400, color: C.soft }}>of {org.minutesCap} min used</span>
        </div>
        <div style={{ height: 8, background: C.line, borderRadius: 4, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${Math.min(pct, 100)}%`, background: `linear-gradient(90deg, ${C.orange}, #fb923c)`, borderRadius: 4 }} />
        </div>
      </div>

      {/* Plan & forwarding */}
      <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, padding: 18, marginBottom: 14 }}>
        {[['Plan', org.plan], ['Forwarding', '✅ Active'], ['Phone', org.phone]].map(([k, v]) => (
          <div key={k} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 0', borderBottom: `1px solid ${C.line}` }}>
            <span style={{ fontSize: 13, color: C.soft }}>{k}</span>
            <span style={{ fontSize: 13, fontWeight: 500, color: C.white }}>{v}</span>
          </div>
        ))}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 0' }}>
          <span style={{ fontSize: 13, color: C.soft }}>Status</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 500, color: C.white }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: C.mint, boxShadow: `0 0 0 2px rgba(52,211,153,0.3)` }} />Active
          </span>
        </div>
      </div>

      {/* Billing fold */}
      <div style={{ marginBottom: 10 }}>
        <div onClick={() => setShowBilling(v => !v)}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', padding: '10px 0', borderBottom: `1px solid ${C.line}`, userSelect: 'none' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: C.soft }}>💳 Billing</div>
          <ChevronDown open={showBilling} />
        </div>
        {showBilling && (
          <div style={{ padding: '12px 0 4px' }}>
            <div style={{ fontSize: 13, color: C.soft, marginBottom: 12 }}>Current plan: {org.plan} · ⚡ Sample data</div>
            <button onClick={() => onToast('Demo — this works in your real portal.')}
              style={{ width: '100%', background: C.orange, color: 'white', border: 'none', borderRadius: 10, fontSize: 15, fontWeight: 600, padding: 14, cursor: 'pointer' }}>
              Manage Billing ↗
            </button>
          </div>
        )}
      </div>

      {/* Tara settings fold */}
      <div style={{ marginBottom: 10 }}>
        <div onClick={() => setShowTara(v => !v)}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', padding: '10px 0', borderBottom: `1px solid ${C.line}`, userSelect: 'none' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: C.soft }}>🤖 Tara Settings</div>
          <ChevronDown open={showTara} />
        </div>
        {showTara && (
          <div style={{ padding: '12px 0 4px' }}>
            <div style={{ marginBottom: 14 }}>
              <label style={{ fontSize: 12, color: C.soft, marginBottom: 6, display: 'block' }}>Greeting</label>
              <textarea readOnly value="Hi, this is Tara with Green Plumbing. How can I help you today?"
                style={{ width: '100%', background: C.bg, border: `1px solid ${C.line}`, color: C.white, fontFamily: 'Inter, sans-serif', fontSize: 14, padding: '10px 12px', borderRadius: 8, outline: 'none', boxSizing: 'border-box', resize: 'vertical', minHeight: 60 }} />
            </div>
            <button onClick={() => onToast('Demo — this works in your real portal.')}
              style={{ width: '100%', background: C.orange, color: 'white', border: 'none', borderRadius: 10, fontSize: 15, fontWeight: 600, padding: 14, cursor: 'pointer' }}>
              Save Tara Settings
            </button>
          </div>
        )}
      </div>

      <a href="https://cal.com/forgepipeline/30min" target="_blank" rel="noopener noreferrer"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, color: C.orange, fontSize: 14, fontWeight: 500, padding: 14, border: '1px solid rgba(249,115,22,0.3)', borderRadius: 10, cursor: 'pointer', marginTop: 16, textDecoration: 'none', background: 'rgba(249,115,22,0.08)' }}>
        🚀 Get Tara for your business ↗
      </a>
    </>
  );
}

// ─── Constant org data (not date-dependent) ───────────────────────────────────
const DEMO_ORG_STATIC = {
  name: 'Green Plumbing',
  plan: 'Starter',
  phone: '(404) 555-0192',
  minutesUsed: 312,
  minutesCap: 500,
  monthlyRecovered: 8400,
  callsAnswered: 47,
  openLeadCount: 6,
  wonJobCount: 2,
};

// ─── Demo Shell (the actual portal UI) ───────────────────────────────────────
function DemoShell() {
  const [root, setRoot] = useState<TabRoot>('home');
  const [activeLead, setActiveLead] = useState<DemoLead | null>(null);
  const [activeCalEvent, setActiveCalEvent] = useState<DemoCalEvent | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Leads with mutable status
  const [leads, setLeads] = useState<DemoLead[]>(() => {
    const now = Date.now();
    return [
      { id: 'L1', name: 'Marcus Webb', phone: '(404) 555-0183', jobType: 'Emergency Leak', jobDescription: 'Water heater burst in basement, flooding', address: '142 Oakwood Drive', city: 'Atlanta, GA', bestCallbackTime: 'ASAP', status: 'NEEDS_CALLBACK', priority: 'URGENT', estimatedValue: 1800, needsCallbackAt: new Date(now - 20*60000).toISOString(), createdAt: new Date(now - 3600000).toISOString(), transcript: 'Caller: Hi, my water heater just burst...\nTara: I\'m so sorry to hear that! This sounds like an emergency. Let me connect you with the team right away. Can I get your address?\nCaller: 142 Oakwood Drive...\nTara: Got it. Someone will call you back within 15 minutes. I\'ve marked this as urgent.', callbackAttempts: [] },
      { id: 'L2', name: 'Sandra Kim', phone: '(770) 555-0247', jobType: 'Drain Cleaning', jobDescription: 'Kitchen sink slow drain, needs snaking', address: '88 Peachtree Ln', city: 'Marietta, GA', bestCallbackTime: 'Afternoons preferred', status: 'NO_ANSWER', priority: 'MEDIUM', estimatedValue: 275, callbackCount: 2, lastCallbackAt: new Date(now - 180*60000).toISOString(), createdAt: new Date(now - 86400000).toISOString(), transcript: 'Caller: Hi, my kitchen sink is draining really slowly...\nTara: I can definitely help with that! Is this a residential or commercial property?\nCaller: Residential, single family home.\nTara: Perfect. We can typically get someone out within 24-48 hours for a drain cleaning. What time works best?', callbackAttempts: [{ id: 'CA1', outcome: 'NO_ANSWER', createdAt: new Date(now - 180*60000).toISOString() }, { id: 'CA2', outcome: 'VOICEMAIL', createdAt: new Date(now - 360*60000).toISOString() }] },
      { id: 'L3', name: 'David Osei', phone: '(404) 555-0319', jobType: 'Water Heater Install', jobDescription: 'Replace 15-yr old water heater, tankless preferred', address: '310 Maple Ave', city: 'Decatur, GA', bestCallbackTime: 'Weekday mornings', status: 'QUOTED', priority: 'HIGH', estimatedValue: 3200, createdAt: new Date(now - 172800000).toISOString(), transcript: 'Caller: Looking to replace my old water heater...\nTara: Great timing! Tankless water heaters are very popular right now. What\'s the size of your home?\nCaller: About 2,400 square feet, 3 bathrooms.\nTara: For that size, I\'d recommend a 199,000 BTU unit. We can have someone come out for a free estimate.', callbackAttempts: [] },
      { id: 'L4', name: 'Rachel Torres', phone: '(678) 555-0088', jobType: 'Pipe Repair', jobDescription: 'Burst pipe under slab, water damage visible', address: '55 Riverside Dr', city: 'Smyrna, GA', bestCallbackTime: 'ASAP', status: 'BOOKED', priority: 'URGENT', estimatedValue: 4500, createdAt: new Date(now - 259200000).toISOString(), transcript: 'Caller: We have water coming up through the floor...\nTara: That sounds like a slab leak — that\'s serious and I want to make sure we get someone out to you today. Are you home right now?\nCaller: Yes, I\'m here.\nTara: I\'m alerting the team right now. You should receive a callback in under 10 minutes.', callbackAttempts: [] },
      { id: 'L5', name: 'James Holley', phone: '(404) 555-0552', jobType: 'Toilet Repair', jobDescription: 'Running toilet, flapper replacement', status: 'CLOSED_WON', priority: 'LOW', estimatedValue: 125, wonValue: 125, createdAt: new Date(now - 432000000).toISOString(), transcript: 'Caller: My toilet keeps running...\nTara: That\'s usually a quick fix! Is it running constantly or intermittently?\nCaller: Constantly.\nTara: Sounds like a flapper. We can get someone out same-day if you\'re flexible. Does 2pm or 4pm work?', callbackAttempts: [] },
      { id: 'L6', name: 'Angela Price', phone: '(770) 555-0731', jobType: 'Faucet Install', jobDescription: 'Replace kitchen faucet, customer has new faucet', address: '217 Birchwood Ct', city: 'Tucker, GA', bestCallbackTime: 'Evenings after 5pm', status: 'CONTACTED', priority: 'MEDIUM', estimatedValue: 150, createdAt: new Date(now - 7200000).toISOString(), transcript: 'Caller: Hi, I bought a new kitchen faucet and need someone to install it...\nTara: That\'s a quick job, usually under an hour. Do you have the faucet already?\nCaller: Yes, it\'s a Moen pull-down sprayer.\nTara: Perfect. When are you available? We have openings this week.', callbackAttempts: [] },
      { id: 'L7', name: 'Kevin Park', phone: '(404) 555-0801', jobType: 'HVAC', jobDescription: 'AC not cooling, needs service call', status: 'CLOSED_LOST', priority: 'MEDIUM', estimatedValue: 350, lostReason: 'Went with another company', createdAt: new Date(now - 7*86400000).toISOString(), transcript: 'Caller: Hi my AC is not cooling...\nTara: Sorry to hear that! What\'s the brand and approximate age of your unit?\nCaller: It\'s a Carrier, about 8 years old.\nTara: Got it. We can have a technician out to diagnose it. Would tomorrow work for you?', callbackAttempts: [] },
    ];
  });

  const [calEvents] = useState<DemoCalEvent[]>(() => {
    const now = Date.now();
    return [
      { id: 'C1', title: 'Water Heater Install — David Osei', date: new Date(now + 86400000), time: '9:00 AM', duration: 240, type: 'job' },
      { id: 'C2', title: 'Estimate — Rachel Torres (Slab Leak)', date: new Date(now + 3600000 * 3), time: '2:00 PM', duration: 60, type: 'estimate' },
      { id: 'C3', title: 'Drain Cleaning — Sandra Kim', date: new Date(now + 86400000 * 2), time: '10:30 AM', duration: 90, type: 'job' },
      { id: 'C4', title: 'Faucet Install — Angela Price', date: new Date(now + 86400000 * 3), time: '1:00 PM', duration: 60, type: 'job' },
      { id: 'C5', title: 'Free Estimate — New Lead', date: new Date(now + 86400000 * 4), time: '3:30 PM', duration: 30, type: 'estimate' },
    ];
  });

  function showToast(msg: string) {
    setToast(msg);
  }

  const openCount = leads.filter(l => l.status !== 'CLOSED_WON' && l.status !== 'CLOSED_LOST').length;

  return (
    <div style={{ background: C.bg, color: C.white, fontFamily: 'Inter, system-ui, -apple-system, sans-serif', fontSize: 15, lineHeight: 1.45, minHeight: '100%', display: 'flex', flexDirection: 'column', overscrollBehavior: 'none', position: 'relative' }}>
      {/* Demo CTA Banner — slim strip */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'rgba(8,14,25,0.9)', borderBottom: `1px solid ${C.line}`, padding: '6px 14px', flexShrink: 0 }}>
        <span style={{ fontSize: 11, color: C.soft }}>Interactive demo · Sample data</span>
        <a href="https://cal.com/forgepipeline/30min" target="_blank" rel="noopener noreferrer"
          style={{ background: '#B87333', color: 'white', fontSize: 11, fontWeight: 700, padding: '5px 12px', borderRadius: 20, textDecoration: 'none', flexShrink: 0 }}>
          Book a call
        </a>
      </div>

      {/* Header */}
      <header style={{ position: 'sticky', top: 0, zIndex: 50, background: C.card, borderBottom: `1px solid ${C.line}`, display: 'flex', alignItems: 'center', padding: '0 16px', height: 56, flexShrink: 0 }}>
        <button style={{ background: 'none', border: 'none', color: C.soft, cursor: 'pointer', padding: 8, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}
          onClick={() => showToast('Demo — this works in your real portal.')}>
          <BellIcon />
          {openCount > 0 && <div style={{ position: 'absolute', top: 6, right: 6, width: 8, height: 8, background: C.orange, borderRadius: '50%', border: `2px solid ${C.card}` }} />}
        </button>
        <div style={{ flex: 1, textAlign: 'center' }}>
          <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 16, color: C.white, lineHeight: 1.2 }}>Green Plumbing</div>
          <div style={{ fontSize: 11, color: C.soft, lineHeight: 1.2 }}>Powered by Tara</div>
        </div>
        <button style={{ background: 'none', border: 'none', color: C.soft, cursor: 'pointer', padding: 8, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          onClick={() => showToast('Demo — this works in your real portal.')}>
          <SearchIcon />
        </button>
      </header>

      {/* Main scroll area */}
      <main style={{ flex: 1, overflowY: 'auto', padding: 16, paddingBottom: 80, WebkitOverflowScrolling: 'touch' as unknown as undefined }}>
        {root === 'home' && <HomeTab leads={leads} org={DEMO_ORG_STATIC} onLeadClick={setActiveLead} calEvents={calEvents} />}
        {root === 'leads' && <LeadsTab leads={leads} onLeadClick={setActiveLead} />}
        {root === 'calendar' && <CalendarTab calEvents={calEvents} onEventClick={setActiveCalEvent} />}
        {root === 'profile' && <ProfileTab org={DEMO_ORG_STATIC} onToast={showToast} />}
      </main>

      {/* Tell Tara bar (home only) */}
      {root === 'home' && (
        <div style={{ background: C.card, borderTop: `1px solid ${C.line}`, padding: '8px 16px', display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
          <span style={{ color: C.soft, display: 'flex', alignItems: 'center' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <line x1="4" y1="12" x2="4" y2="12" strokeLinecap="round" />
              <line x1="8" y1="8" x2="8" y2="16" strokeLinecap="round" />
              <line x1="12" y1="5" x2="12" y2="19" strokeLinecap="round" />
              <line x1="16" y1="8" x2="16" y2="16" strokeLinecap="round" />
              <line x1="20" y1="11" x2="20" y2="13" strokeLinecap="round" />
            </svg>
          </span>
          <div onClick={() => showToast('Demo — this works in your real portal.')}
            style={{ flex: 1, background: C.bg, border: `1px solid ${C.line}`, borderRadius: 20, padding: '8px 14px', fontSize: 14, color: C.soft, cursor: 'pointer' }}>
            Tell Tara...
          </div>
          <button onClick={() => showToast('Demo — this works in your real portal.')}
            style={{ width: 36, height: 36, borderRadius: '50%', background: C.orange, border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, color: 'white' }}>
            <MicIcon />
          </button>
        </div>
      )}

      {/* Footer nav */}
      <nav style={{ position: 'sticky', bottom: 0, left: 0, right: 0, zIndex: 50, background: C.card, borderTop: `1px solid ${C.line}`, display: 'flex', height: 64, flexShrink: 0 }}>
        {([
          { id: 'home', label: 'Home', Icon: HomeIcon },
          { id: 'leads', label: 'Leads', Icon: LeadsIcon },
          { id: 'calendar', label: 'Calendar', Icon: CalIcon },
          { id: 'profile', label: 'Account', Icon: ProfileIcon },
        ] as const).map(({ id, label, Icon }) => (
          <button key={id} onClick={() => setRoot(id as TabRoot)}
            style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, background: 'none', border: 'none', color: root === id ? C.orange : C.soft, cursor: 'pointer', fontSize: 11, fontFamily: 'Inter, sans-serif', padding: '8px 4px' }}>
            <Icon />
            {label}
          </button>
        ))}
      </nav>

      {/* Lead detail sheet */}
      {activeLead && (
        <LeadDetailSheet
          lead={activeLead}
          leads={leads}
          setLeads={setLeads}
          onClose={() => setActiveLead(null)}
          onToast={showToast}
        />
      )}

      {/* Calendar event detail modal */}
      {activeCalEvent && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(8,14,25,0.75)', zIndex: 100, backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'flex-end' }} onClick={() => setActiveCalEvent(null)}>
          <div style={{ background: C.card, borderRadius: '20px 20px 0 0', padding: '20px 20px 40px', width: '100%', boxSizing: 'border-box' }} onClick={e => e.stopPropagation()}>
            <div style={{ width: 36, height: 4, background: C.line, borderRadius: 2, margin: '0 auto 16px' }} />
            <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 18, color: C.white, marginBottom: 8 }}>{activeCalEvent.title}</div>
            <div style={{ fontSize: 14, color: C.soft, marginBottom: 4 }}>{fmtDate(activeCalEvent.date)} · {activeCalEvent.time}</div>
            <div style={{ fontSize: 13, color: C.soft, marginBottom: 4 }}>Duration: {activeCalEvent.duration} min</div>
            <div style={{ fontSize: 13, color: C.soft, marginBottom: 16 }}>Type: {activeCalEvent.type === 'job' ? '🔧 Job' : '📋 Estimate'} · ⚡ Sample data</div>
            <button onClick={() => setActiveCalEvent(null)}
              style={{ width: '100%', background: C.line, color: C.white, border: 'none', borderRadius: 10, fontSize: 15, fontWeight: 600, padding: 14, cursor: 'pointer' }}>
              Close
            </button>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && <Toast message={toast} onDone={() => setToast(null)} />}
    </div>
  );
}

// ─── Keyframe injection ───────────────────────────────────────────────────────
const KEYFRAME_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Manrope:wght@700;800&display=swap');
@keyframes slideUp { from { transform: translateY(100%); } to { transform: translateY(0); } }
@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes waveAnim0 { from { height: 60%; } to { height: 100%; } }
@keyframes waveAnim1 { from { height: 40%; } to { height: 90%; } }
@keyframes waveAnim2 { from { height: 70%; } to { height: 100%; } }
@keyframes waveAnim3 { from { height: 30%; } to { height: 85%; } }
@keyframes waveAnim4 { from { height: 50%; } to { height: 95%; } }
* { box-sizing: border-box; }
input::placeholder { color: #9CAFC5; }
::-webkit-scrollbar { display: none; }
scrollbar-width: none;
`;

// ─── Tara Marketing Page (desktop wrapper) ────────────────────────────────────
export default function TaraPage() {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    function check() { setIsMobile(window.innerWidth < 768); }
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const features = [
    '📞 Answers the calls you miss, day or night — never lose a lead',
    '🧠 Qualifies leads and captures job details automatically',
    '📋 Sends you instant summaries with transcripts',
    '📅 Books appointments directly into your calendar',
    '💰 Tracks revenue recovered from missed calls',
    '📱 This exact portal — your command center',
  ];

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: KEYFRAME_CSS }} />

      {isMobile ? (
        // Mobile: full-screen demo with sticky CTA at bottom
        <div style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: C.bg }}>
          <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <DemoShell />
          </div>
          {/* Demo footer strip — slim, non-intrusive */}
          <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 1000, background: C.card, borderTop: `1px solid ${C.line}`, padding: '8px 16px', paddingBottom: 'max(8px, env(safe-area-inset-bottom))', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 12, color: C.soft }}>Interactive demo</span>
            <a href="https://cal.com/forgepipeline/30min" target="_blank" rel="noopener noreferrer"
              style={{ background: '#B87333', color: 'white', textDecoration: 'none', fontWeight: 700, fontSize: 12, padding: '6px 14px', borderRadius: 20 }}>
              Book a call
            </a>
          </div>
        </div>
      ) : (
        // Desktop: marketing copy left + phone frame right
        <div style={{ minHeight: '100vh', background: '#050B14', display: 'flex', alignItems: 'stretch' }}>
          {/* Left: marketing copy */}
          <div style={{ flex: '0 0 42%', maxWidth: 520, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '60px 48px', position: 'sticky', top: 0, height: '100vh', overflowY: 'auto' }}>
            {/* Logo */}
            <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 20, color: C.white, marginBottom: 40, display: 'flex', alignItems: 'center', gap: 8 }}>
              Forge<span style={{ color: C.orange }}>Pipeline</span> AI
            </div>

            <div style={{ fontSize: 13, fontWeight: 700, color: C.orange, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 16 }}>
              Live Demo →
            </div>

            <h1 style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 'clamp(28px, 3vw, 42px)', color: C.white, lineHeight: 1.2, margin: '0 0 20px' }}>
              See Tara in action.
            </h1>

            <p style={{ fontSize: 17, color: C.soft, lineHeight: 1.65, margin: '0 0 32px' }}>
              This is the exact portal your customers see when Tara answers their calls. Tap around — it&apos;s fully interactive.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 40 }}>
              {features.map((f, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, fontSize: 15, color: C.white, lineHeight: 1.5 }}>
                  {f}
                </div>
              ))}
            </div>

            <a href="https://cal.com/forgepipeline/30min" target="_blank" rel="noopener noreferrer"
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 10, background: C.orange, color: 'white', textDecoration: 'none', fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 16, padding: '16px 28px', borderRadius: 12, marginBottom: 16 }}>
              🚀 Get Tara for your plumbing business
              <span style={{ fontSize: 14, opacity: 0.85 }}>→ Book a Free Demo Call</span>
            </a>

            <div style={{ fontSize: 13, color: C.soft }}>
              No commitment · Setup in 24 hours · Cancel anytime
            </div>
          </div>

          {/* Right: phone frame */}
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 60px 40px 20px', background: 'linear-gradient(135deg, #080E19 0%, #0d1829 100%)' }}>
            {/* Phone frame */}
            <div style={{
              width: '100%',
              maxWidth: 390,
              height: '100%',
              maxHeight: 844,
              background: '#000',
              borderRadius: 50,
              border: '2px solid #333',
              boxShadow: '0 0 0 1px #1a1a1a, 0 40px 80px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(255,255,255,0.05)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              position: 'relative',
            }}>
              {/* Notch */}
              <div style={{ position: 'absolute', top: 0, left: '50%', transform: 'translateX(-50%)', width: 120, height: 32, background: '#000', borderRadius: '0 0 20px 20px', zIndex: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#1a1a1a', border: '1px solid #333' }} />
                <div style={{ width: 50, height: 6, borderRadius: 3, background: '#1a1a1a' }} />
              </div>
              {/* Status bar */}
              <div style={{ height: 44, background: C.card, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', padding: '0 20px 6px', flexShrink: 0, zIndex: 1 }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: C.white }}>9:41</span>
                <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                  <div style={{ display: 'flex', gap: 1 }}>
                    {[3, 5, 7, 9].map((h, i) => <div key={i} style={{ width: 3, height: h, background: C.white, borderRadius: 1 }} />)}
                  </div>
                  <svg width="14" height="10" viewBox="0 0 14 10" fill={C.white}><rect x="0" y="3" width="12" height="7" rx="1.5" fill="none" stroke={C.white} strokeWidth="1.2"/><rect x="12.3" y="4.5" width="1.5" height="3" rx="0.5" fill={C.white}/><rect x="1" y="4.5" width="8" height="4" rx="0.5" fill={C.white}/></svg>
                </div>
              </div>
              {/* Demo content */}
              <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', borderRadius: '0 0 48px 48px' }}>
                <DemoShell />
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
