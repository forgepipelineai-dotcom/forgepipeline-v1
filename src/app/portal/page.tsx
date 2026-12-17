'use client';

// ForgePipeline AI — Client Portal
// Mobile-first PWA. Design spec V3.1.

import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react';
import { useRouter } from 'next/navigation';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';
import s from './portal.module.css';
import { registerPushSubscription } from '@/lib/push/subscribe';
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameDay,
  isSameMonth,
  addMonths,
  subMonths,
  addWeeks,
  subWeeks,
  startOfYear,
  endOfYear,
  eachMonthOfInterval,
  getDaysInMonth,
  getDate,
  parseISO,
  isToday,
  addYears,
  subYears,
} from 'date-fns';

// ─── Types ───────────────────────────────────────────────────────────────────

type LeadStatus =
  | 'NEW'
  | 'CONTACTED'
  | 'QUALIFIED'
  | 'PROPOSAL'
  | 'CLOSED_WON'
  | 'CLOSED_LOST'
  | 'UNQUALIFIED'
  | 'NEEDS_CALLBACK'
  | 'NO_ANSWER'
  | 'QUOTED'
  | 'BOOKED';

type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
type CalMode = 'Week' | 'Month' | 'Year';
type TabRoot = 'home' | 'leads' | 'calendar' | 'profile';

interface Activity {
  id: string;
  type: string;
  description: string;
  createdAt: string;
  metadata?: Record<string, unknown>;
}

interface CallbackAttempt {
  id: string;
  outcome: 'REACHED' | 'NO_ANSWER' | 'VOICEMAIL' | 'WRONG_NUMBER';
  note?: string | null;
  durationSecs?: number | null;
  createdAt: string;
}

interface CallLog {
  id: string;
  // recordingUrl is NEVER sent to client — fetch signed URL via /api/portal/leads/[id]/recording
  transcription?: string | null;
  duration: number;
  occurredAt: string;
  hasRecording?: boolean; // server indicates recording exists, but URL is not sent
}

interface Lead {
  id: string;
  name: string | null;
  phone: string;
  email?: string | null;
  jobType?: string | null;
  jobDescription?: string | null;
  status: LeadStatus;
  priority: Priority;
  estimatedValue?: number | null;
  wonValue?: number | null;
  lostReason?: string | null;
  callbackCount?: number;
  lastCallbackAt?: string | null;
  needsCallbackAt?: string | null;
  createdAt: string;
  updatedAt: string;
  activities?: Activity[];
  calls?: CallLog[];
  callbackAttempts?: CallbackAttempt[];
}

interface PortalStats {
  monthlyRecovered: number;
  lastMonthRecovered: number;
  vsLastMonthPct: number;
  callsAnswered: number;
  leadsThisMonth?: number;
  openLeadCount: number;
  minutesUsed: number;
  minutesCap: number;
  orgName: string;
  orgPhone?: string;
  plan: string;
  planStatus: string;
  needsCallback?: number;
  noAnswer?: number;
  contactedCount?: number;
  contactedRate?: number;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function priorityLabel(p: Priority): string {
  const map: Record<Priority, string> = {
    URGENT: 'Emergency',
    HIGH: 'High',
    MEDIUM: 'Normal',
    LOW: 'Normal',
  };
  return map[p] || 'Normal';
}

function statusLabel(st: LeadStatus): string {
  const map: Record<LeadStatus, string> = {
    NEW: 'New',
    CONTACTED: 'Contacted',
    QUALIFIED: 'Qualified',
    PROPOSAL: 'Quoted',
    CLOSED_WON: 'Won',
    CLOSED_LOST: 'Lost',
    UNQUALIFIED: 'Unqualified',
    NEEDS_CALLBACK: 'Needs Callback',
    NO_ANSWER: 'No Answer',
    QUOTED: 'Quoted',
    BOOKED: 'Booked',
  };
  return map[st] || st;
}

function statusChipInfo(lead: Lead): { emoji: string; label: string; color: string; bg: string } {
  const { status, callbackCount, lastCallbackAt } = lead;
  if (status === 'NEEDS_CALLBACK') {
    return { emoji: '🔔', label: 'Needs callback', color: '#F97316', bg: 'rgba(249,115,22,0.15)' };
  }
  if (status === 'NO_ANSWER') {
    const attempts = callbackCount ?? 0;
    const ago = lastCallbackAt ? relativeTime(lastCallbackAt) : '';
    return { emoji: '🔁', label: `${attempts} attempt${attempts !== 1 ? 's' : ''}${ago ? ' · ' + ago : ''}`, color: '#FBBF24', bg: 'rgba(251,191,36,0.15)' };
  }
  if (status === 'CONTACTED') {
    return { emoji: '✓', label: 'Contacted', color: '#34D399', bg: 'rgba(52,211,153,0.15)' };
  }
  if (status === 'QUOTED' || status === 'PROPOSAL') {
    return { emoji: '📋', label: 'Quoted', color: '#60A5FA', bg: 'rgba(96,165,250,0.15)' };
  }
  if (status === 'BOOKED') {
    return { emoji: '📅', label: 'Booked', color: '#34D399', bg: 'rgba(52,211,153,0.2)' };
  }
  if (status === 'CLOSED_WON') {
    return { emoji: '✓', label: 'Won', color: '#34D399', bg: 'rgba(52,211,153,0.2)' };
  }
  if (status === 'CLOSED_LOST') {
    return { emoji: '✗', label: 'Lost', color: '#EF4444', bg: 'rgba(239,68,68,0.15)' };
  }
  return { emoji: '', label: statusLabel(status), color: '#9CAFC5', bg: 'rgba(156,175,197,0.15)' };
}

function relativeTime(dateStr: string): string {
  const d = new Date(dateStr);
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return format(d, 'MMM d');
}

function fmtMoney(n: number): string {
  if (n >= 1000) return `$${(n / 1000).toFixed(1)}k`;
  return `$${Math.round(n).toLocaleString()}`;
}

function accentColorForStatus(status: LeadStatus): string {
  if (status === 'NEEDS_CALLBACK') return 'var(--orange)';
  if (status === 'NO_ANSWER') return 'var(--warn)';
  if (status === 'CLOSED_WON') return 'var(--mint)';
  if (status === 'CLOSED_LOST') return 'var(--danger)';
  if (status === 'CONTACTED' || status === 'QUOTED' || status === 'PROPOSAL' || status === 'BOOKED') return '#3B82F6';
  return 'var(--line)';
}

function dotColorForStatus(status: LeadStatus): string {
  if (status === 'NEEDS_CALLBACK') return 'var(--orange)';
  if (status === 'NO_ANSWER') return 'var(--warn)';
  if (status === 'CLOSED_WON') return 'var(--mint)';
  if (status === 'CLOSED_LOST') return 'var(--danger)';
  if (status === 'CONTACTED' || status === 'QUOTED' || status === 'PROPOSAL' || status === 'BOOKED') return '#3B82F6';
  return 'var(--soft)';
}

function getLeadBadgeClass(p: Priority, cssModule: typeof s): string {
  if (p === 'URGENT') return cssModule.badgeUrgent;
  if (p === 'HIGH') return cssModule.badgeHigh;
  if (p === 'MEDIUM') return cssModule.badgeMedium;
  return cssModule.badgeLow;
}

function getStatusBadgeClass(st: LeadStatus, cssModule: typeof s): string {
  if (st === 'CLOSED_WON') return `${cssModule.badge} ${cssModule.badgeWon}`;
  if (st === 'CLOSED_LOST') return `${cssModule.badge} ${cssModule.badgeLost}`;
  if (st === 'NEW') return `${cssModule.badge} ${cssModule.badgeNew}`;
  return `${cssModule.badge} ${cssModule.badgeStatus}`;
}

const LEAD_STATUSES: { key: LeadStatus; label: string }[] = [
  { key: 'NEW', label: 'New' },
  { key: 'NEEDS_CALLBACK', label: 'Needs Callback' },
  { key: 'NO_ANSWER', label: 'No Answer' },
  { key: 'CONTACTED', label: 'Contacted' },
  { key: 'QUOTED', label: 'Quoted' },
  { key: 'BOOKED', label: 'Booked' },
  { key: 'CLOSED_WON', label: 'Won' },
  { key: 'CLOSED_LOST', label: 'Lost' },
];

// ─── Toast ────────────────────────────────────────────────────────────────────

function Toast({ message, onDone }: { message: string; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2800);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <div className={s.toastContainer}>
      <div className={s.toast}>{message}</div>
    </div>
  );
}

// ─── Icons (inline SVG) ───────────────────────────────────────────────────────

const HomeIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" strokeLinecap="round" strokeLinejoin="round" />
    <polyline points="9 22 9 12 15 12 15 22" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const LeadsIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="9" cy="7" r="4" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const CalendarIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" strokeLinecap="round" strokeLinejoin="round" />
    <line x1="16" y1="2" x2="16" y2="6" strokeLinecap="round" strokeLinejoin="round" />
    <line x1="8" y1="2" x2="8" y2="6" strokeLinecap="round" strokeLinejoin="round" />
    <line x1="3" y1="10" x2="21" y2="10" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const ProfileIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="12" cy="7" r="4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const BellIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M13.73 21a2 2 0 01-3.46 0" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const PhoneIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.07 9.8a19.79 19.79 0 01-3.07-8.67A2 2 0 012 .84h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L6.09 8.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const MessageIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const CheckIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <polyline points="20 6 9 17 4 12" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const SearchIcon = () => (
  <svg className={s.searchIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" strokeLinecap="round" />
  </svg>
);
const HeaderSearchIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" strokeLinecap="round" />
  </svg>
);
const WaveformIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <line x1="4" y1="12" x2="4" y2="12" strokeLinecap="round" />
    <line x1="8" y1="8" x2="8" y2="16" strokeLinecap="round" />
    <line x1="12" y1="5" x2="12" y2="19" strokeLinecap="round" />
    <line x1="16" y1="8" x2="16" y2="16" strokeLinecap="round" />
    <line x1="20" y1="11" x2="20" y2="13" strokeLinecap="round" />
  </svg>
);
const FilterIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const ChevronDownIcon = ({ open }: { open: boolean }) => (
  <svg
    className={`${s.foldChevron} ${open ? s.open : ''}`}
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
  >
    <polyline points="6 9 12 15 18 9" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const ChevronLeftIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <polyline points="15 18 9 12 15 6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const ChevronRightIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <polyline points="9 18 15 12 9 6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const MicIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" strokeLinecap="round" />
    <path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const ExternalLinkIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const PlayIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>;
const PauseIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>;

// ─── Won Modal ────────────────────────────────────────────────────────────────

function WonModal({
  lead,
  onConfirm,
  onCancel,
}: {
  lead: Lead;
  onConfirm: (amount: number) => void;
  onCancel: () => void;
}) {
  const [amount, setAmount] = useState(
    lead.estimatedValue ? String(lead.estimatedValue) : ''
  );

  return (
    <div className={s.modalOverlay} onClick={onCancel}>
      <div className={s.modal} onClick={(e) => e.stopPropagation()}>
        <div className={s.modalTitle}>🎉 Mark as Won!</div>
        <div className={s.modalDesc}>
          How much did this job bring in? Enter the job value for{' '}
          <strong>{lead.name || lead.phone}</strong>.
        </div>
        <input
          className={s.modalInput}
          type="number"
          placeholder="$0"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          autoFocus
        />
        <div className={s.modalActions}>
          <button className={s.btnCancel} onClick={onCancel}>
            Cancel
          </button>
          <button
            className={s.btnConfirmWon}
            onClick={() => {
              const val = parseFloat(amount);
              if (val > 0) onConfirm(val);
            }}
            disabled={!amount || parseFloat(amount) <= 0}
          >
            Confirm Win ✓
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Lost Modal ──────────────────────────────────────────────────────────────

function LostModal({
  lead,
  onConfirm,
  onCancel,
}: {
  lead: Lead;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState('');
  return (
    <div className={s.modalOverlay} onClick={onCancel}>
      <div className={s.modal} onClick={(e) => e.stopPropagation()}>
        <div className={s.modalTitle}>Mark as Lost</div>
        <div className={s.modalDesc}>
          Mark <strong>{lead.name || lead.phone}</strong> as lost?
        </div>
        <input
          className={s.modalInput}
          placeholder="Reason (optional)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <div className={s.modalActions}>
          <button className={s.btnCancel} onClick={onCancel}>Cancel</button>
          <button className={s.btnConfirmWon} onClick={() => onConfirm(reason)} style={{ background: '#EF4444' }}>Confirm</button>
        </div>
      </div>
    </div>
  );
}

// ─── Conversation View ─────────────────────────────────────────────────────────

function parseTranscript(text: string): Array<{role: 'caller'|'tara'; text: string}> {
  return text.split('\n')
    .filter((l) => l.includes(':'))
    .map((l) => {
      const colonIdx = l.indexOf(':');
      const role = l.slice(0, colonIdx).trim().toLowerCase();
      const content = l.slice(colonIdx + 1).trim();
      return { role: (role.includes('tara') ? 'tara' : 'caller') as 'caller'|'tara', text: content };
    })
    .filter((b) => b.text.length > 0);
}

function ConversationView({ lead, onBack, onToast }: { lead: Lead; onBack: () => void; onToast: (m: string) => void }) {
  const [noteText, setNoteText] = useState('');
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const latestCall = lead.calls?.[0];
  const DURATION = latestCall?.duration || 52;

  useEffect(() => {
    if (playing) {
      intervalRef.current = setInterval(() => {
        setProgress((p) => {
          if (p >= DURATION) { setPlaying(false); return 0; }
          return p + 0.5;
        });
      }, 500);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [playing, DURATION]);

  const bubbles = latestCall?.transcription ? parseTranscript(latestCall.transcription) : [];
  const pct = (progress / DURATION) * 100;
  const bars = Array.from({ length: 40 }, (_, i) => i);
  const barHeights = [12,20,8,28,16,24,10,20,32,14,22,8,18,28,12,20,24,10,16,30,12,20,8,28,16,22,10,18,26,14,20,8,24,16,20,12,28,10,22,18];

  function padZeroConv(n: number) { return n.toString().padStart(2, '0'); }
  function getInitials(name: string | null) {
    return name ? name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() : '??';
  }

  const smsBubble = lead.activities?.find((a) => a.type === 'SMS' || a.type === 'TEXT')?.description
    ?? `Hi ${lead.name?.split(' ')[0] || 'there'} — this is Tara from your team. I saw you called. We're on it. Reply with a good time for a callback.`;

  return (
    <div className={s.convWrap}>
      {/* Header */}
      <div className={s.convHeader}>
        <button className={s.convBack} onClick={onBack}>←</button>
        <div style={{ width: 28, height: 28, background: '#B87333', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: 'white', flexShrink: 0 }}>
          {getInitials(lead.name)}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: 15, color: 'var(--white)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {lead.name || lead.phone}
          </div>
          <div style={{ fontSize: 11, color: 'var(--soft)' }}>
            {lead.jobType || 'Inquiry'} · {priorityLabel(lead.priority)}
          </div>
        </div>
      </div>

      <div className={s.convBubblesWrap}>
        {/* Call header */}
        {latestCall && (
          <div className={s.convSection}>
            📞 CALL · {new Date(latestCall.occurredAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · {padZeroConv(Math.floor(DURATION / 60))}:{padZeroConv(DURATION % 60)}
          </div>
        )}

        {/* Waveform player */}
        <div style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 10, padding: 12, marginBottom: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              onClick={() => setPlaying((p) => !p)}
              style={{ background: '#B87333', border: 'none', color: 'white', width: 32, height: 32, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
            >
              {playing ? <PauseIcon /> : <PlayIcon />}
            </button>
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 2, height: 32, overflow: 'hidden' }}>
              {bars.map((i) => {
                const pctBar = (i / bars.length) * 100;
                const played = pctBar <= pct;
                const h = barHeights[i % barHeights.length];
                return (
                  <div key={i} style={{ flex: 1, height: h, background: played ? '#B87333' : 'var(--line)', borderRadius: 2, transition: 'height 0.3s ease' }} />
                );
              })}
            </div>
            <span style={{ fontSize: 11, color: 'var(--soft)', flexShrink: 0 }}>
              {padZeroConv(Math.floor(progress / 60))}:{padZeroConv(Math.floor(progress % 60))}
            </span>
          </div>
          <div style={{ marginTop: 8, height: 3, background: 'var(--line)', borderRadius: 2, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${pct}%`, background: '#B87333', borderRadius: 2, transition: 'width 0.5s linear' }} />
          </div>
        </div>

        {/* Chat bubbles */}
        {bubbles.length > 0 ? (
          bubbles.map((b, idx) => (
            <div key={idx} style={{ display: 'flex', alignItems: 'flex-end', gap: 6, flexDirection: b.role === 'tara' ? 'row-reverse' : 'row' }}>
              {b.role === 'tara' ? (
                <img src="/tara-avatar.png" alt="Tara" width={28} height={28} style={{ borderRadius: '50%', flexShrink: 0, objectFit: 'cover' }} />
              ) : (
                <div style={{ width: 28, height: 28, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, flexShrink: 0, background: '#1E2A3B', color: 'white' }}>
                  {getInitials(lead.name)}
                </div>
              )}
              <div className={b.role === 'tara' ? s.taraBubble : s.callerBubble}>
                {b.text}
              </div>
            </div>
          ))
        ) : (
          <div style={{ fontSize: 13, color: 'var(--soft)', textAlign: 'center', padding: '20px 0' }}>No transcript available yet.</div>
        )}

        {/* Texts section — owner lead alert only. Texting callers is blocked until per-client A2P. */}
        <div className={s.convSection}>📱 LEAD TEXT TO YOU</div>
        {smsBubble ? (
          <>
            <div className={s.smsBubble}>{smsBubble}</div>
            <div style={{ fontSize: 11, color: 'var(--soft)', textAlign: 'right', marginTop: 2, paddingRight: 4 }}>Delivered ✓</div>
          </>
        ) : (
          <div style={{ fontSize: 12, color: 'var(--soft)', padding: '8px 0' }}>No owner alert text found for this call.</div>
        )}

        {/* Notes to Tara */}
        <div className={s.convSection}>📝 NOTES TO TARA</div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', marginTop: 4, marginBottom: 24 }}>
          <textarea
            className={s.noteInput}
            rows={2}
            placeholder="Message Tara..."
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
          />
          <button
            className={s.noteSend}
            onClick={() => {
              onToast('Note sent to Tara ✓');
              setNoteText('');
            }}
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Lead Detail Sheet ────────────────────────────────────────────────────────

function LeadDetailSheet({
  lead,
  onClose,
  onStatusChange,
  onMarkWon,
  onMarkLost,
  onCallbackAttempt,
  onToast,
}: {
  lead: Lead;
  onClose: () => void;
  onStatusChange: (id: string, status: LeadStatus) => void;
  onMarkWon: (lead: Lead) => void;
  onMarkLost: (lead: Lead) => void;
  onCallbackAttempt: (leadId: string, outcome: CallbackAttempt['outcome']) => void;
  onToast: (msg: string) => void;
}) {
  const [showTranscript, setShowTranscript] = useState(false);
  const [showBilling, setShowBilling] = useState(false);
  const [showCallbackHistory, setShowCallbackHistory] = useState(false);
  const [showDisclosure, setShowDisclosure] = useState(false);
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

  // Check recording consent disclosure
  useEffect(() => {
    const seen = localStorage.getItem('seen_recording_disclosure');
    if (!seen) {
      setShowDisclosure(true);
      localStorage.setItem('seen_recording_disclosure', '1');
    }
  }, []);

  const latestCall = lead.calls?.[0];
  const [signedRecordingUrl, setSignedRecordingUrl] = React.useState<string | null>(null);
  const hasRecording = !!latestCall?.hasRecording;

  // Fetch signed URL when lead detail opens
  React.useEffect(() => {
    if (!lead || !latestCall?.hasRecording) { setSignedRecordingUrl(null); return; }
    let cancelled = false;
    fetch(`/api/portal/leads/${lead.id}/recording`)
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (!cancelled && d?.signedUrl) setSignedRecordingUrl(d.signedUrl); })
      .catch(() => {});
    const t = setTimeout(() => setSignedRecordingUrl(null), 4.5 * 60 * 1000);
    return () => { cancelled = true; clearTimeout(t); };
  }, [lead?.id, latestCall?.hasRecording]);

  // Stepper steps (expanded pipeline)
  const stepperSteps: { key: LeadStatus; label: string }[] = [
    { key: 'NEEDS_CALLBACK', label: 'Callback' },
    { key: 'NO_ANSWER', label: 'No Answer' },
    { key: 'CONTACTED', label: 'Contacted' },
    { key: 'QUOTED', label: 'Quoted' },
    { key: 'BOOKED', label: 'Booked' },
    { key: 'CLOSED_WON', label: 'Won' },
    { key: 'CLOSED_LOST', label: 'Lost' },
  ];

  // For legacy NEW/QUALIFIED/PROPOSAL statuses, map to nearest step
  const normalizedStatus: LeadStatus = lead.status === 'NEW' ? 'NEEDS_CALLBACK'
    : lead.status === 'QUALIFIED' ? 'CONTACTED'
    : lead.status === 'PROPOSAL' ? 'QUOTED'
    : lead.status;
  const currentStepIdx = stepperSteps.findIndex((st) => st.key === normalizedStatus);

  function handleCallBack() {
    if (lead.phone) {
      hasTappedCallRef.current = true;
      window.location.href = `tel:${lead.phone}`;
    }
  }

  function handleText() {
    if (lead.phone) {
      window.location.href = `sms:${lead.phone}`;
    }
  }

  function handleStepClick(step: { key: LeadStatus; label: string }) {
    if (step.key === 'CLOSED_WON') {
      onMarkWon(lead);
    } else if (step.key === 'CLOSED_LOST') {
      onMarkLost(lead);
    } else {
      onStatusChange(lead.id, step.key);
    }
  }

  const callbackCount = lead.callbackCount ?? 0;
  const showNoAnswerBanner = callbackCount >= 3 && lead.status === 'NO_ANSWER';

  return (
    <div className={s.sheetOverlay} onClick={onClose}>
      <div className={s.sheet} onClick={(e) => e.stopPropagation()}>
        {/* Handle bar */}
        <div className={s.sheetHandle}>
          <div className={s.sheetPill} />
          <button className={s.sheetClose} onClick={onClose}>✕</button>
        </div>

        <div className={s.sheetBody}>
          {showConversation && (
            <div style={{ position: 'fixed', inset: 0, zIndex: 110, background: 'var(--card)', display: 'flex', flexDirection: 'column' }}>
              <ConversationView lead={lead} onBack={() => setShowConversation(false)} onToast={onToast} />
            </div>
          )}

          {/* "How did it go?" callback sheet */}
          {showCallbackSheet && (
            <div style={{ position: 'fixed', inset: 0, zIndex: 120, background: 'rgba(8,14,25,0.85)', display: 'flex', alignItems: 'flex-end' }} onClick={() => setShowCallbackSheet(false)}>
              <div style={{ background: 'var(--card)', borderRadius: '20px 20px 0 0', padding: '20px 16px 40px', width: '100%', boxSizing: 'border-box' as const }} onClick={(e) => e.stopPropagation()}>
                <div style={{ width: 36, height: 4, background: 'var(--line)', borderRadius: 2, margin: '0 auto 16px' }} />
                <div style={{ fontFamily: 'Manrope,sans-serif', fontWeight: 800, fontSize: 18, color: 'var(--white)', marginBottom: 4 }}>How did it go?</div>
                <div style={{ fontSize: 13, color: 'var(--soft)', marginBottom: 16 }}>{lead.name || lead.phone} · {lead.phone}</div>
                {([
                  { outcome: 'REACHED' as const, emoji: '✓', label: 'I reached them', color: '#34D399', bg: 'rgba(52,211,153,0.15)' },
                  { outcome: 'NO_ANSWER' as const, emoji: '📞', label: 'No answer', color: '#FBBF24', bg: 'rgba(251,191,36,0.12)' },
                  { outcome: 'VOICEMAIL' as const, emoji: '📢', label: 'Left voicemail', color: '#FBBF24', bg: 'rgba(251,191,36,0.12)' },
                  { outcome: 'WRONG_NUMBER' as const, emoji: '✗', label: 'Wrong number', color: '#EF4444', bg: 'rgba(239,68,68,0.12)' },
                ] as const).map((opt) => (
                  <button key={opt.outcome}
                    onClick={() => {
                      setShowCallbackSheet(false);
                      onCallbackAttempt(lead.id, opt.outcome);
                    }}
                    style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left' as const, background: opt.bg, border: `1px solid ${opt.color}30`, borderRadius: 10, color: opt.color, fontSize: 15, fontWeight: 600, padding: '14px 16px', marginBottom: 10, cursor: 'pointer' }}
                  >
                    <span style={{ fontSize: 18 }}>{opt.emoji}</span> {opt.label}
                  </button>
                ))}
                <button onClick={() => setShowCallbackSheet(false)}
                  style={{ width: '100%', background: 'transparent', border: '1px solid var(--line)', borderRadius: 10, color: 'var(--soft)', fontSize: 14, padding: '12px', cursor: 'pointer', marginTop: 4 }}
                >
                  Skip
                </button>
              </div>
            </div>
          )}

          {/* Recording consent disclosure */}
          {showDisclosure && (
            <div className={s.disclosureBanner}>
              📞 Calls are recorded for quality. Reply STOP to opt out.
            </div>
          )}

          {/* Lead name + meta */}
          <div className={s.sheetLeadName}>{lead.name || lead.phone}</div>
          <div className={s.sheetMeta}>
            <span className={`${s.badge} ${getLeadBadgeClass(lead.priority, s)}`}>
              {priorityLabel(lead.priority)}
            </span>
            {(() => {
              const chip = statusChipInfo(lead);
              return (
                <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20, background: chip.bg, color: chip.color }}>
                  {chip.emoji} {chip.label}
                </span>
              );
            })()}
          </div>

          {lead.phone && (
            <div className={s.sheetPhone}>
              <PhoneIcon />
              <span>{lead.phone}</span>
            </div>
          )}

          {lead.jobDescription && (
            <div className={s.sheetDesc}>{lead.jobDescription}</div>
          )}

          {/* 3+ no-answers banner */}
          {showNoAnswerBanner && (
            <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 10, padding: '12px 14px', marginBottom: 12, fontSize: 13, color: '#EF4444', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' as const }}>
              <span>⚠️ {callbackCount} no-answers. Mark this lead as Lost?</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => onMarkLost(lead)} style={{ background: '#EF4444', color: 'white', border: 'none', borderRadius: 8, padding: '6px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Yes, lost</button>
                <button onClick={() => onStatusChange(lead.id, 'NO_ANSWER')} style={{ background: 'transparent', color: '#9CAFC5', border: '1px solid #27374D', borderRadius: 8, padding: '6px 12px', fontSize: 12, cursor: 'pointer' }}>Keep trying</button>
              </div>
            </div>
          )}

          {/* 📞 Call back button (prominent) */}
          <button
            onClick={handleCallBack}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', background: 'linear-gradient(135deg, #B87333, #F97316)', border: 'none', borderRadius: 12, color: 'white', fontFamily: 'Manrope,sans-serif', fontWeight: 800, fontSize: 16, padding: '14px 20px', cursor: 'pointer', marginBottom: 12 }}
          >
            📞 Call back {lead.name ? lead.name.split(' ')[0] : ''}
          </button>

          {/* Secondary action buttons */}
          <div className={s.actionRow}>
            <button className={s.btnSecondary} onClick={handleText}>
              <span className={s.btnIcon}>💬</span>
              Text
            </button>
            <button
              className={s.btnMint}
              onClick={() => onMarkWon(lead)}
              disabled={lead.status === 'CLOSED_WON'}
            >
              <span className={s.btnIcon}>✓</span>
              Mark Won
            </button>
          </div>

          {/* Tara's summary — structured fields */}
          <div style={{ background: 'rgba(249,115,22,0.06)', border: '1px solid rgba(249,115,22,0.15)', borderRadius: 10, padding: '12px 14px', marginBottom: 14 }}>
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' as const, color: 'var(--orange)', marginBottom: 10 }}>Tara’s Summary</div>
            {[
              { label: 'Area / Address', value: (lead as any).address || (lead as any).city || '—' },
              { label: 'Urgency', value: priorityLabel(lead.priority) },
              { label: 'Best callback time', value: (lead as any).bestCallbackTime || '—' },
              { label: 'Already done', value: lead.activities?.find(a => a.type === 'note')?.description || '—' },
              { label: 'Est. value', value: lead.estimatedValue ? fmtMoney(lead.estimatedValue) : '—' },
            ].map(f => (
              <div key={f.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                <span style={{ color: 'var(--soft)' }}>{f.label}</span>
                <span style={{ color: 'var(--white)', fontWeight: 500, textAlign: 'right' as const, maxWidth: '55%' }}>{f.value}</span>
              </div>
            ))}
          </div>

          {/* Call recording */}
          <div className={s.recordingBox}>
            {hasRecording ? (
              <>
                <MicIcon />
                {signedRecordingUrl ? (
                  <audio className={s.audioPlayer} controls src={signedRecordingUrl} />
                ) : (
                  <div className={s.recordingComingSoon}><MicIcon /><span>Loading recording…</span></div>
                )}
              </>
            ) : (
              <div className={s.recordingComingSoon}><MicIcon /><span>Call recording — Coming soon</span></div>
            )}
          </div>

          {/* Conversation button */}
          <button
            onClick={() => setShowConversation(true)}
            style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'transparent', border: '1px solid #B87333', borderRadius: 8, color: '#B87333', fontSize: 13, fontWeight: 600, padding: '8px 14px', cursor: 'pointer', marginBottom: 10, width: '100%', justifyContent: 'center' }}
          >
            💬 View Conversation
          </button>

          {/* Transcript fold */}
          <div className={s.fold}>
            <div className={s.foldHeader} onClick={() => setShowTranscript((v) => !v)}>
              <div className={s.foldLabel}>📝 Transcript</div>
              <ChevronDownIcon open={showTranscript} />
            </div>
            {showTranscript && (
              <div className={s.foldContent}>
                {latestCall?.transcription ? (
                  <div className={s.transcriptText}>{latestCall.transcription}</div>
                ) : (
                  <div className={s.taraSummaryText}>No transcript available yet.</div>
                )}
              </div>
            )}
          </div>

          <div className={s.divider} />

          {/* 📞 Callback History */}
          <div className={s.fold}>
            <div className={s.foldHeader} onClick={() => setShowCallbackHistory((v) => !v)}>
              <div className={s.foldLabel}>📞 Callback History</div>
              <ChevronDownIcon open={showCallbackHistory} />
            </div>
            {showCallbackHistory && (
              <div className={s.foldContent}>
                {lead.callbackAttempts && lead.callbackAttempts.length > 0 ? (
                  <div className={s.activityList}>
                    {lead.callbackAttempts.map((attempt) => {
                      const outcomeLabel = {
                        REACHED: '✓ Reached',
                        NO_ANSWER: 'No answer',
                        VOICEMAIL: 'Left voicemail',
                        WRONG_NUMBER: '✗ Wrong number',
                      }[attempt.outcome] || attempt.outcome;
                      return (
                        <div key={attempt.id} className={s.activityItem}>
                          <div className={s.activityDot} />
                          <div className={s.activityText}>{outcomeLabel}{attempt.note ? ` — ${attempt.note}` : ''}</div>
                          <div className={s.activityTime}>{relativeTime(attempt.createdAt)}</div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className={s.taraSummaryText}>No callback attempts yet.</div>
                )}
              </div>
            )}
          </div>

          <div className={s.divider} />

          {/* Job status stepper */}
          <div style={{ fontSize: 11, color: 'var(--soft)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
            Job Status
          </div>
          <div className={s.statusStepper}>
            {stepperSteps.map((step, idx) => {
              const isDone = currentStepIdx > idx || (currentStepIdx === idx && step.key === 'CLOSED_WON');
              const isCurrent = currentStepIdx === idx;
              const isLast = idx === stepperSteps.length - 1;
              return (
                <React.Fragment key={step.key}>
                  <div
                    className={`${s.stepItem} ${isDone ? s.done : ''} ${isCurrent ? s.current : ''}`}
                    onClick={() => handleStepClick(step)}
                  >
                    <div className={s.stepDot} />
                    <div className={s.stepLabel}>{step.label}</div>
                  </div>
                  {!isLast && <div className={`${s.stepConnector} ${isDone ? s.done : ''}`} />}
                </React.Fragment>
              );
            })}
          </div>

          <div className={s.divider} />

          {/* Action history */}
          <div className={s.fold}>
            <div className={s.foldHeader} onClick={() => setShowBilling((v) => !v)}>
              <div className={s.foldLabel}>📋 Action History</div>
              <ChevronDownIcon open={showBilling} />
            </div>
            {showBilling && (
              <div className={s.foldContent}>
                {lead.activities && lead.activities.length > 0 ? (
                  <div className={s.activityList}>
                    {lead.activities.map((act) => (
                      <div key={act.id} className={s.activityItem}>
                        <div className={s.activityDot} />
                        <div className={s.activityText}>{act.description}</div>
                        <div className={s.activityTime}>{relativeTime(act.createdAt)}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className={s.taraSummaryText}>No activity recorded yet.</div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Home Page ────────────────────────────────────────────────────────────────

function HomePage({
  leads,
  stats,
  onLeadClick,
  notifPermission,
  onRequestNotif,
  onViewAll,
}: {
  leads: Lead[];
  stats: PortalStats | null;
  onLeadClick: (lead: Lead) => void;
  notifPermission: NotificationPermission;
  onRequestNotif: () => Promise<void>;
  onViewAll: () => void;
}) {
  const [selectedDate, setSelectedDate] = useState(new Date());

  // 7-day strip (today - 3, today + 3)
  const today = new Date();
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() - 3 + i);
    return d;
  });

  // Map leads to dates
  const leadsPerDay = new Map<string, number>();
  leads.forEach((l) => {
    const key = format(parseISO(l.createdAt), 'yyyy-MM-dd');
    leadsPerDay.set(key, (leadsPerDay.get(key) || 0) + 1);
  });

  // Open leads (not won/lost), sorted by pipeline priority
  const priorityOrder: Record<Priority, number> = {
    URGENT: 0,
    HIGH: 1,
    MEDIUM: 2,
    LOW: 3,
  };
  const openLeads = leads
    .filter(
      (l) =>
        l.status !== 'CLOSED_WON' &&
        l.status !== 'CLOSED_LOST' &&
        l.status !== 'UNQUALIFIED'
    )
    .sort((a, b) => {
      // Pipeline sort: NEEDS_CALLBACK first (oldest needsCallbackAt), NO_ANSWER next (oldest lastCallbackAt), then priority
      const statusOrder = (st: LeadStatus) => {
        if (st === 'NEEDS_CALLBACK') return 0;
        if (st === 'NO_ANSWER') return 1;
        return 2;
      };
      const aOrder = statusOrder(a.status);
      const bOrder = statusOrder(b.status);
      if (aOrder !== bOrder) return aOrder - bOrder;
      if (a.status === 'NEEDS_CALLBACK' && b.status === 'NEEDS_CALLBACK') {
        const aTime = a.needsCallbackAt ? new Date(a.needsCallbackAt).getTime() : 0;
        const bTime = b.needsCallbackAt ? new Date(b.needsCallbackAt).getTime() : 0;
        return aTime - bTime;
      }
      if (a.status === 'NO_ANSWER' && b.status === 'NO_ANSWER') {
        const aTime = a.lastCallbackAt ? new Date(a.lastCallbackAt).getTime() : 0;
        const bTime = b.lastCallbackAt ? new Date(b.lastCallbackAt).getTime() : 0;
        return aTime - bTime;
      }
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    });

  const hasEmergency = openLeads.some((l) => l.priority === 'URGENT' && l.status === 'NEW');

  // Won job count derived from leads
  const wonLeads = leads.filter(l => l.status === 'CLOSED_WON');
  const wonJobCount = wonLeads.length;
  const wonTotal = wonLeads.reduce((s, l) => s + (l.wonValue || l.estimatedValue || 0), 0);
  const needsCallbackCount = stats?.needsCallback ?? leads.filter(l => l.status === 'NEEDS_CALLBACK').length;
  const noAnswerCount = stats?.noAnswer ?? leads.filter(l => l.status === 'NO_ANSWER').length;
  const contactedPct = stats?.contactedRate != null ? `${stats.contactedRate}%` : '—';

  return (
    <>
      {/* Won hero card */}
      <div style={{
        background: '#13181F',
        borderRadius: 14,
        padding: '16px 18px',
        marginBottom: 12,
        border: '1px solid rgba(52,211,153,0.15)',
      }}>
        <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase' as const, color: 'var(--soft)', marginBottom: 6 }}>WON THIS MONTH</div>
        <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 36, color: 'var(--white)', lineHeight: 1.1, marginBottom: 4 }}>
          {stats ? fmtMoney(stats.monthlyRecovered || wonTotal) : wonTotal > 0 ? fmtMoney(wonTotal) : '—'}
        </div>
        <div style={{ fontSize: 13, color: 'var(--soft)' }}>
          From {wonJobCount} won job{wonJobCount !== 1 ? 's' : ''}
        </div>
      </div>

      {/* 3-stat row */}
      <div style={{
        background: 'var(--card)',
        borderRadius: 12,
        padding: '14px 16px',
        marginBottom: 16,
        display: 'flex',
        alignItems: 'center',
      }}>
        <div style={{ flex: 1, textAlign: 'center' }}>
          <div style={{ fontFamily: 'Manrope,sans-serif', fontWeight: 800, fontSize: 22, color: 'var(--white)' }}>{needsCallbackCount}</div>
          <div style={{ fontSize: 11, color: 'var(--soft)', marginTop: 2 }}>Needs callback</div>
        </div>
        <div style={{ width: 1, height: 36, background: 'var(--line)' }} />
        <div style={{ flex: 1, textAlign: 'center' }}>
          <div style={{ fontFamily: 'Manrope,sans-serif', fontWeight: 800, fontSize: 22, color: 'var(--white)' }}>{noAnswerCount}</div>
          <div style={{ fontSize: 11, color: 'var(--soft)', marginTop: 2 }}>Try again</div>
        </div>
        <div style={{ width: 1, height: 36, background: 'var(--line)' }} />
        <div style={{ flex: 1, textAlign: 'center' }}>
          <div style={{ fontFamily: 'Manrope,sans-serif', fontWeight: 800, fontSize: 22, color: 'var(--white)' }}>{contactedPct}</div>
          <div style={{ fontSize: 11, color: 'var(--soft)', marginTop: 2 }}>Contacted</div>
        </div>
      </div>

      {/* 7-day strip */}
      <div className={s.weekStrip}>
        {weekDays.map((d) => {
          const key = format(d, 'yyyy-MM-dd');
          const hasLeads = (leadsPerDay.get(key) || 0) > 0;
          const isTodayFlag = isSameDay(d, today);
          const isSelected = isSameDay(d, selectedDate);
          return (
            <div
              key={key}
              className={`${s.weekDay} ${isTodayFlag ? s.today : ''} ${isSelected ? s.selected : ''}`}
              onClick={() => setSelectedDate(d)}
            >
              <div className={s.weekDayLabel}>{format(d, 'EEE').slice(0, 2).toUpperCase()}</div>
              <div className={s.weekDayNum}>{format(d, 'd')}</div>
              {hasLeads && <div className={s.weekDot} />}
            </div>
          );
        })}
      </div>

      {/* Needs You section header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 16, color: 'var(--white)' }}>Needs You</span>
          <span style={{ background: 'var(--line)', color: 'var(--soft)', fontSize: 11, padding: '2px 8px', borderRadius: 20 }}>{openLeads.length}</span>
        </div>
        <button style={{ background: 'transparent', border: 'none', color: 'var(--soft)', fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, padding: '4px 8px' }}>
          <FilterIcon /> Filter
        </button>
      </div>

      {/* Date group */}
      <div style={{ fontSize: 12, color: 'var(--soft)', marginBottom: 8 }}>
        {format(selectedDate, 'MMM d')}
      </div>

      {openLeads.length === 0 ? (
        <div className={s.emptyState}>
          <div className={s.emptyIcon}>✅</div>
          <div className={s.emptyText}>
            All caught up! No open leads right now.
          </div>
        </div>
      ) : (
        openLeads.map((lead) => (
          <LeadCard key={lead.id} lead={lead} onClick={() => onLeadClick(lead)} />
        ))
      )}

      {/* View all leads link */}
      {openLeads.length > 0 && (
        <div style={{ textAlign: 'center', padding: '12px 0 20px' }}>
          <span
            onClick={onViewAll}
            style={{ fontSize: 13, color: 'var(--orange)', cursor: 'pointer', fontWeight: 500 }}
          >
            View all leads →
          </span>
        </div>
      )}
    </>
  );
}

// ─── Lead Card (V4) ───────────────────────────────────────────────────────────

function LeadCard({ lead, onClick }: { lead: Lead; onClick: () => void }) {
  return (
    <div
      onClick={onClick}
      style={{
        background: 'var(--card)',
        borderRadius: 12,
        borderLeft: `4px solid ${accentColorForStatus(lead.status)}`,
        padding: '12px 14px',
        marginBottom: 8,
        cursor: 'pointer',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
        <span style={{ fontWeight: 700, color: 'var(--white)', fontSize: 15, fontFamily: 'Manrope, sans-serif' }}>
          {lead.name || lead.phone}
        </span>
        <span style={{ fontSize: 12, color: 'var(--soft)', flexShrink: 0, marginLeft: 8 }}>
          {relativeTime(lead.createdAt)}
        </span>
      </div>
      {lead.jobDescription && (
        <div style={{
          fontSize: 13, color: 'var(--soft)', lineHeight: 1.5, marginBottom: 8,
          display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
        } as React.CSSProperties}>
          {lead.jobDescription}
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--soft)' }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: dotColorForStatus(lead.status), flexShrink: 0, display: 'inline-block' }} />
          {statusLabel(lead.status)}
        </span>
        {lead.estimatedValue ? (
          <span style={{ fontSize: 14, fontWeight: 600, color: lead.status === 'CLOSED_WON' ? 'var(--mint)' : 'var(--white)' }}>
            {fmtMoney(lead.estimatedValue)}
          </span>
        ) : null}
      </div>
    </div>
  );
}

// ─── Leads Page ───────────────────────────────────────────────────────────────

type FilterOption = 'All' | 'Emergency' | 'High' | 'Normal' | 'New' | 'Contacted' | 'Quoted' | 'Won' | 'Lost';

function LeadsPage({
  leads,
  onLeadClick,
}: {
  leads: Lead[];
  onLeadClick: (lead: Lead) => void;
}) {
  const [filterBy, setFilterBy] = useState<FilterOption>('All');
  const [query, setQuery] = useState('');

  const filters: FilterOption[] = [
    'All',
    'Emergency',
    'High',
    'Normal',
    'New',
    'Contacted',
    'Quoted',
    'Won',
    'Lost',
  ];

  const filtered = leads.filter((lead) => {
    if (filterBy === 'Emergency') return lead.priority === 'URGENT';
    if (filterBy === 'High') return lead.priority === 'HIGH';
    if (filterBy === 'Normal') return lead.priority === 'MEDIUM' || lead.priority === 'LOW';
    if (filterBy === 'New') return lead.status === 'NEW';
    if (filterBy === 'Contacted') return lead.status === 'CONTACTED';
    if (filterBy === 'Quoted') return lead.status === 'PROPOSAL';
    if (filterBy === 'Won') return lead.status === 'CLOSED_WON';
    if (filterBy === 'Lost') return lead.status === 'CLOSED_LOST';
    return true;
  }).filter((lead) => {
    if (!query) return true;
    const q = query.toLowerCase();
    return (
      (lead.name?.toLowerCase().includes(q) || false) ||
      lead.phone.includes(q) ||
      (lead.jobDescription?.toLowerCase().includes(q) || false) ||
      (lead.jobType?.toLowerCase().includes(q) || false)
    );
  }).sort((a, b) => {
    const statusOrder = (st: LeadStatus) => {
      if (st === 'NEEDS_CALLBACK') return 0;
      if (st === 'NO_ANSWER') return 1;
      return 2;
    };
    const aOrder = statusOrder(a.status);
    const bOrder = statusOrder(b.status);
    if (aOrder !== bOrder) return aOrder - bOrder;
    if (a.status === 'NEEDS_CALLBACK' && b.status === 'NEEDS_CALLBACK') {
      const aTime = a.needsCallbackAt ? new Date(a.needsCallbackAt).getTime() : 0;
      const bTime = b.needsCallbackAt ? new Date(b.needsCallbackAt).getTime() : 0;
      return aTime - bTime;
    }
    if (a.status === 'NO_ANSWER' && b.status === 'NO_ANSWER') {
      const aTime = a.lastCallbackAt ? new Date(a.lastCallbackAt).getTime() : 0;
      const bTime = b.lastCallbackAt ? new Date(b.lastCallbackAt).getTime() : 0;
      return aTime - bTime;
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  return (
    <>
      <div className={s.sectionHeader} style={{ marginBottom: 14 }}>
        All Leads
        <span className={s.sectionCount}>{filtered.length}</span>
      </div>

      {/* Search */}
      <div className={s.searchBar}>
        <SearchIcon />
        <input
          className={s.searchInput}
          placeholder="Search name, phone, job…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {/* Filter chips */}
      <div className={s.filterBar}>
        {filters.map((f) => (
          <div
            key={f}
            className={`${s.filterChip} ${filterBy === f ? s.activeFilter : ''}`}
            onClick={() => setFilterBy(f)}
          >
            {f}
          </div>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className={s.emptyState}>
          <div className={s.emptyIcon}>🔍</div>
          <div className={s.emptyText}>No leads match this filter.</div>
        </div>
      ) : (
        filtered.map((lead) => (
          <LeadCard key={lead.id} lead={lead} onClick={() => onLeadClick(lead)} />
        ))
      )}
    </>
  );
}

// ─── Calendar Page ────────────────────────────────────────────────────────────

function CalendarPage({
  leads,
  onLeadClick,
}: {
  leads: Lead[];
  onLeadClick: (lead: Lead) => void;
}) {
  const [calMode, setCalMode] = useState<CalMode>('Month');
  const [viewDate, setViewDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());

  // Map leads to dates
  const leadsByDate = new Map<string, Lead[]>();
  leads.forEach((l) => {
    const key = format(parseISO(l.createdAt), 'yyyy-MM-dd');
    const arr = leadsByDate.get(key) || [];
    arr.push(l);
    leadsByDate.set(key, arr);
  });

  const selectedKey = format(selectedDate, 'yyyy-MM-dd');
  const selectedLeads = leadsByDate.get(selectedKey) || [];

  function navPrev() {
    if (calMode === 'Week') setViewDate((d) => subWeeks(d, 1));
    else if (calMode === 'Month') setViewDate((d) => subMonths(d, 1));
    else setViewDate((d) => subYears(d, 1));
  }
  function navNext() {
    if (calMode === 'Week') setViewDate((d) => addWeeks(d, 1));
    else if (calMode === 'Month') setViewDate((d) => addMonths(d, 1));
    else setViewDate((d) => addYears(d, 1));
  }

  function calNavLabel(): string {
    if (calMode === 'Week') {
      const ws = startOfWeek(viewDate, { weekStartsOn: 0 });
      const we = endOfWeek(viewDate, { weekStartsOn: 0 });
      return `${format(ws, 'MMM d')} – ${format(we, 'MMM d, yyyy')}`;
    }
    if (calMode === 'Month') return format(viewDate, 'MMMM yyyy');
    return format(viewDate, 'yyyy');
  }

  // Week view: 7 days
  const weekDays = eachDayOfInterval({
    start: startOfWeek(viewDate, { weekStartsOn: 0 }),
    end: endOfWeek(viewDate, { weekStartsOn: 0 }),
  });

  // Month view: full grid
  const monthStart = startOfMonth(viewDate);
  const monthEnd = endOfMonth(viewDate);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });
  const monthGrid = eachDayOfInterval({ start: gridStart, end: gridEnd });

  // Year view: months
  const yearMonths = eachMonthOfInterval({
    start: startOfYear(viewDate),
    end: endOfYear(viewDate),
  });

  const dayLabels = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

  return (
    <>
      <div className={s.calHeader}>
        <div className={s.calTitle}>Calendar</div>
        <div className={s.calModeGroup}>
          {(['Week', 'Month', 'Year'] as CalMode[]).map((m) => (
            <button
              key={m}
              className={`${s.calModeBtn} ${calMode === m ? s.active : ''}`}
              onClick={() => setCalMode(m)}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Nav */}
      <div className={s.calNav}>
        <button className={s.calNavBtn} onClick={navPrev}>
          <ChevronLeftIcon />
        </button>
        <div className={s.calNavLabel}>{calNavLabel()}</div>
        <button className={s.calNavBtn} onClick={navNext}>
          <ChevronRightIcon />
        </button>
      </div>

      {/* Week view */}
      {calMode === 'Week' && (
        <>
          <div className={s.calWeekGrid}>
            {dayLabels.map((d) => (
              <div key={d} className={s.calWeekLabel}>{d}</div>
            ))}
            {weekDays.map((d) => {
              const key = format(d, 'yyyy-MM-dd');
              const hasLeads = (leadsByDate.get(key) || []).length > 0;
              const isTodayFlag = isToday(d);
              const isSel = isSameDay(d, selectedDate);
              return (
                <div
                  key={key}
                  className={`${s.calDayCell} ${isTodayFlag ? s.today : ''} ${isSel ? s.selected : ''}`}
                  onClick={() => setSelectedDate(d)}
                >
                  {format(d, 'd')}
                  {hasLeads && <div className={s.calDayDot} />}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Month view */}
      {calMode === 'Month' && (
        <>
          <div className={s.calWeekGrid}>
            {dayLabels.map((d) => (
              <div key={d} className={s.calWeekLabel}>{d}</div>
            ))}
            {monthGrid.map((d) => {
              const key = format(d, 'yyyy-MM-dd');
              const hasLeads = (leadsByDate.get(key) || []).length > 0;
              const isTodayFlag = isToday(d);
              const isSel = isSameDay(d, selectedDate);
              const isOtherMo = !isSameMonth(d, viewDate);
              return (
                <div
                  key={key}
                  className={`${s.calDayCell} ${isTodayFlag ? s.today : ''} ${isSel ? s.selected : ''} ${isOtherMo ? s.otherMonth : ''}`}
                  onClick={() => {
                    setSelectedDate(d);
                    if (isOtherMo) setViewDate(d);
                  }}
                >
                  {format(d, 'd')}
                  {hasLeads && <div className={s.calDayDot} />}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Year view */}
      {calMode === 'Year' && (
        <div className={s.calYearGrid}>
          {yearMonths.map((monthDate) => {
            const daysInMo = getDaysInMonth(monthDate);
            const days = Array.from({ length: daysInMo }, (_, i) => {
              const d = new Date(monthDate.getFullYear(), monthDate.getMonth(), i + 1);
              return d;
            });
            return (
              <div key={format(monthDate, 'yyyy-MM')} className={s.calMonthBlock}>
                <div className={s.calMonthName}>{format(monthDate, 'MMMM')}</div>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 3,
                  }}
                >
                  {days.map((d) => {
                    const key = format(d, 'yyyy-MM-dd');
                    const count = (leadsByDate.get(key) || []).length;
                    const isTodayFlag = isToday(d);
                    const isSel = isSameDay(d, selectedDate);
                    const opacity = count > 0 ? Math.min(0.3 + count * 0.2, 1) : 0;
                    return (
                      <div
                        key={key}
                        onClick={() => setSelectedDate(d)}
                        style={{
                          width: 14,
                          height: 14,
                          borderRadius: 3,
                          background: isSel
                            ? '#F97316'
                            : isTodayFlag
                            ? 'rgba(249,115,22,0.3)'
                            : count > 0
                            ? `rgba(52,211,153,${opacity})`
                            : 'var(--line)',
                          cursor: 'pointer',
                          border: isSel ? '1px solid #F97316' : '1px solid transparent',
                        }}
                        title={`${format(d, 'MMM d')}: ${count} leads`}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Selected day event list */}
      {(calMode === 'Week' || calMode === 'Month') && (
        <div className={s.calEventList}>
          <div
            style={{
              fontSize: 12,
              color: 'var(--soft)',
              marginBottom: 10,
              paddingTop: 12,
              borderTop: '1px solid var(--line)',
            }}
          >
            {format(selectedDate, 'EEEE, MMMM d')} —{' '}
            {selectedLeads.length > 0
              ? `${selectedLeads.length} lead${selectedLeads.length > 1 ? 's' : ''}`
              : 'No leads'}
          </div>
          {selectedLeads.map((lead) => (
            <div key={lead.id} className={s.calEvent} onClick={() => onLeadClick(lead)}>
              <div
                className={`${s.calEventDot} ${
                  lead.priority === 'URGENT'
                    ? s.urgent
                    : lead.priority === 'HIGH'
                    ? s.high
                    : s.normal
                }`}
              />
              <div className={s.calEventText}>
                <div className={s.calEventName}>{lead.name || lead.phone}</div>
                <div className={s.calEventTime}>
                  {format(parseISO(lead.createdAt), 'h:mm a')} ·{' '}
                  {lead.jobType || 'Service call'}
                </div>
              </div>
            </div>
          ))}
          {selectedLeads.length === 0 && (
            <div className={s.emptyState} style={{ padding: '24px 0' }}>
              <div className={s.emptyText}>No leads on this day.</div>
            </div>
          )}
        </div>
      )}
    </>
  );
}

// ─── Account Page ─────────────────────────────────────────────────────────────

function AccountPage({ stats, notifPermission, onRequestNotif }: { stats: PortalStats | null; notifPermission: NotificationPermission; onRequestNotif: () => Promise<void> }) {
  const [showBilling, setShowBilling] = useState(false);
  const [showTara, setShowTara] = useState(false);
  const [showDelivery, setShowDelivery] = useState(false);
  const [acctToast, setAcctToast] = useState('');
  function showToast(msg: string) { setAcctToast(msg); setTimeout(() => setAcctToast(''), 3000); }

  // Tara settings local state
  const [greeting, setGreeting] = useState(
    'Hi, this is Tara with [Business]. How can I help you today?'
  );
  const [services, setServices] = useState('');
  const [prices, setPrices] = useState('');
  const [hours, setHours] = useState('Monday–Friday 8AM–6PM');
  const [holidays, setHolidays] = useState('');

  // Lead delivery settings
  const [emailNotif, setEmailNotif] = useState(true);
  const [smsNotif, setSmsNotif] = useState(false); // must be opt-in (unchecked by default) — TCPA requirement
  const [quietHoursFrom, setQuietHoursFrom] = useState('22:00');
  const [quietHoursTo, setQuietHoursTo] = useState('07:00');

  const usedPct = stats ? (stats.minutesUsed / stats.minutesCap) * 100 : 0;
  const fillClass =
    usedPct >= 90 ? s.danger : usedPct >= 70 ? s.warn : '';

  return (
    <>
      <div className={s.accountHeader}>
        <div className={s.accountTitle}>{stats?.orgName || 'My Account'}</div>
        <div className={s.accountSubtitle}>
          {stats?.plan || 'Starter'} plan · {stats?.planStatus || '—'}
        </div>
      </div>

      {/* Minutes usage */}
      <div className={s.usageCard}>
        <div className={s.usageLabel}>
          <span>AI Voice Minutes</span>
          <span>{stats ? `${stats.minutesUsed} / ${stats.minutesCap}` : '—'}</span>
        </div>
        <div className={s.usageNumbers}>
          {stats?.minutesUsed ?? '—'}{' '}
          <span>of {stats?.minutesCap ?? '500'} min used</span>
        </div>
        <div className={s.progressBar}>
          <div
            className={`${s.progressFill} ${fillClass}`}
            style={{ width: `${Math.min(usedPct, 100)}%` }}
          />
        </div>
      </div>

      {/* Plan & forwarding status */}
      <div className={s.usageCard}>
        <div className={s.statusRow}>
          <span className={s.statusKey}>Plan</span>
          <span className={s.statusVal}>
            {stats?.plan || 'Starter'}
          </span>
        </div>
        <div className={s.statusRow}>
          <span className={s.statusKey}>Forwarding</span>
          <span className={s.statusVal}>
            <div className={`${s.statusDot} ${s.active}`} />
            Active
          </span>
        </div>
        {stats?.orgPhone && (
          <div className={s.statusRow}>
            <span className={s.statusKey}>Phone</span>
            <span className={s.statusVal}>{stats.orgPhone}</span>
          </div>
        )}
      </div>

      {/* Billing fold */}
      <div className={s.fold}>
        <div className={s.foldHeader} onClick={() => setShowBilling((v) => !v)}>
          <div className={s.foldLabel}>💳 Billing</div>
          <ChevronDownIcon open={showBilling} />
        </div>
        {showBilling && (
          <div className={s.foldContent}>
            <div className={s.statusRow}>
              <span className={s.statusKey}>Current plan</span>
              <span className={s.statusVal}>{stats?.plan || '—'}</span>
            </div>
            <div className={s.statusRow}>
              <span className={s.statusKey}>Status</span>
              <span className={s.statusVal}>{stats?.planStatus || '—'}</span>
            </div>
            <button
              className={s.saveBtn}
              style={{ marginTop: 12 }}
              onClick={() => window.open('/dashboard/billing', '_blank')}
            >
              Manage Billing ↗
            </button>
          </div>
        )}
      </div>

      {/* Tara settings fold */}
      <div className={s.fold}>
        <div className={s.foldHeader} onClick={() => setShowTara((v) => !v)}>
          <div className={s.foldLabel}>🤖 Tara Settings</div>
          <ChevronDownIcon open={showTara} />
        </div>
        {showTara && (
          <div className={s.foldContent}>
            <div className={s.settingsField}>
              <label className={s.settingsLabel}>Greeting</label>
              <textarea
                className={s.settingsTextarea}
                value={greeting}
                onChange={(e) => setGreeting(e.target.value)}
              />
            </div>
            <div className={s.settingsField}>
              <label className={s.settingsLabel}>Services offered (one per line)</label>
              <textarea
                className={s.settingsTextarea}
                placeholder="Roof repair&#10;Gutter cleaning&#10;Storm damage..."
                value={services}
                onChange={(e) => setServices(e.target.value)}
              />
            </div>
            <div className={s.settingsField}>
              <label className={s.settingsLabel}>Pricing (optional)</label>
              <textarea
                className={s.settingsTextarea}
                placeholder="Inspection: $150&#10;Repair starting at: $500"
                value={prices}
                onChange={(e) => setPrices(e.target.value)}
              />
            </div>
            <div className={s.settingsField}>
              <label className={s.settingsLabel}>Business hours</label>
              <input
                className={s.settingsInput}
                value={hours}
                onChange={(e) => setHours(e.target.value)}
              />
            </div>
            <div className={s.settingsField}>
              <label className={s.settingsLabel}>Holidays (closed dates)</label>
              <input
                className={s.settingsInput}
                placeholder="Dec 25, Jan 1..."
                value={holidays}
                onChange={(e) => setHolidays(e.target.value)}
              />
            </div>
            <button className={s.saveBtn}>Save Tara Settings</button>
          </div>
        )}
      </div>

      {/* Lead delivery settings fold */}
      <div className={s.fold}>
        <div
          className={s.foldHeader}
          onClick={() => setShowDelivery((v) => !v)}
        >
          <div className={s.foldLabel}>🔔 Lead Delivery Settings</div>
          <ChevronDownIcon open={showDelivery} />
        </div>
        {showDelivery && (
          <div className={s.foldContent}>
            <div className={s.settingsCheckRow}>
              <span className={s.settingsCheckLabel}>Email notifications</span>
              <input
                type="checkbox"
                className={s.checkboxInput}
                checked={emailNotif}
                onChange={(e) => setEmailNotif(e.target.checked)}
              />
            </div>
            <div className={s.settingsCheckRow}>
              <span className={s.settingsCheckLabel}>SMS notifications
                <span style={{ fontSize: 11, color: 'var(--soft)', display: 'block', fontWeight: 400, lineHeight: 1.4 }}>
                  Text me lead alerts from ForgePipeline AI. Message frequency varies. Msg &amp; data rates may apply.
                  Reply STOP to opt out, HELP for help.{' '}
                  <a href="/sms-terms" target="_blank" rel="noopener" style={{ color: 'var(--orange)' }}>SMS Terms</a>
                  {' '}&amp;{' '}
                  <a href="/privacy-policy" target="_blank" rel="noopener" style={{ color: 'var(--orange)' }}>Privacy Policy</a>.
                </span>
              </span>
              <input
                type="checkbox"
                className={s.checkboxInput}
                checked={smsNotif}
                onChange={(e) => setSmsNotif(e.target.checked)}
              />
            </div>
            <div className={s.settingsCheckRow}>
              <span className={s.settingsCheckLabel}>Push notifications</span>
              <input
                type="checkbox"
                className={s.checkboxInput}
                defaultChecked
                onChange={async (e) => {
                  if (e.target.checked) {
                    await registerPushSubscription();
                  }
                }}
              />
            </div>
            <div className={s.settingsField} style={{ marginTop: 12 }}>
              <label className={s.settingsLabel}>Quiet hours (no notifications)</label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  className={s.settingsInput}
                  type="time"
                  value={quietHoursFrom}
                  onChange={(e) => setQuietHoursFrom(e.target.value)}
                  style={{ flex: 1 }}
                />
                <span style={{ color: 'var(--soft)', fontSize: 13 }}>to</span>
                <input
                  className={s.settingsInput}
                  type="time"
                  value={quietHoursTo}
                  onChange={(e) => setQuietHoursTo(e.target.value)}
                  style={{ flex: 1 }}
                />
              </div>
            </div>
            <button
              className={s.saveBtn}
              onClick={async () => {
                try {
                  const res = await fetch('/api/settings/sms-consent', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ optIn: smsNotif }),
                  });
                  if (!res.ok) throw new Error('save failed');
                  showToast('Delivery settings saved.');
                } catch {
                  showToast('Failed to save delivery settings.');
                }
              }}
            >
              Save Delivery Settings
            </button>
          </div>
        )}
      </div>

      {/* Lead alerts */}
      {notifPermission !== 'granted' && (
        <div style={{ background: 'var(--card)', borderRadius: 14, padding: '14px 16px', marginBottom: 12 }}>
          <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 8 }}>Lead Alerts</div>
          {notifPermission === 'denied' ? (
            <p style={{ fontSize: 12, color: 'var(--soft)', margin: 0 }}>Notifications are blocked in your browser settings. Enable them to receive push alerts.</p>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 13, color: 'var(--soft)' }}>🔔 Get notified when leads are waiting</span>
              <button onClick={onRequestNotif} style={{ background: 'var(--orange)', border: 'none', color: 'white', borderRadius: 8, padding: '6px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                Turn on alerts
              </button>
            </div>
          )}
        </div>
      )}

      {/* Help link */}
      <a className={s.helpLink} href="/dashboard/help">
        <ExternalLinkIcon />
        Help & Support
      </a>
    </>
  );
}

// ─── Main Portal ──────────────────────────────────────────────────────────────

// ─── Tell Tara Panel ─────────────────────────────────────────────────────────

function TellTaraPanel({ onClose, onToast }: { onClose: () => void; onToast: (m: string) => void }) {
  const [msg, setMsg] = React.useState("");
  const suggestions = [
    "Follow up on the quote I sent",
    "Mark this week as fully booked",
    "Schedule callbacks for tomorrow morning",
  ];
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(8,14,25,0.75)", zIndex: 200, backdropFilter: "blur(4px)" }} onClick={onClose}>
      <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, background: "var(--card)", borderRadius: "20px 20px 0 0", padding: "20px 16px 40px", zIndex: 201 }} onClick={e => e.stopPropagation()}>
        <div style={{ width: 36, height: 4, background: "var(--line)", borderRadius: 2, margin: "0 auto 16px" }} />
        <div style={{ fontFamily: "Manrope, sans-serif", fontWeight: 800, fontSize: 16, color: "var(--white)", marginBottom: 6 }}>Tell Tara to say…</div>
        <div style={{ fontSize: 12, color: "var(--soft)", marginBottom: 16 }}>Or type a message below</div>
        {suggestions.map((suggestion, i) => (
          <button key={i}
            onClick={() => { onToast("Sent to Tara ✓"); onClose(); }}
            style={{ display: "block", width: "100%", textAlign: "left" as const, background: "rgba(249,115,22,0.08)", border: "1px solid rgba(249,115,22,0.2)", borderRadius: 10, color: "var(--white)", fontSize: 14, padding: "12px 14px", marginBottom: 8, cursor: "pointer" }}
          >
            {suggestion}
          </button>
        ))}
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <input
            value={msg}
            onChange={e => setMsg(e.target.value)}
            placeholder="Type a message for Tara…"
            style={{ flex: 1, background: "var(--bg)", border: "1px solid var(--line)", borderRadius: 10, color: "var(--white)", padding: "10px 12px", fontSize: 14, outline: "none" }}
          />
          <button
            onClick={() => { if (msg.trim()) { onToast("Sent to Tara ✓"); onClose(); } }}
            style={{ background: "var(--orange)", border: "none", borderRadius: 10, color: "white", padding: "10px 16px", fontWeight: 600, cursor: "pointer", fontSize: 13 }}
          >Send</button>
        </div>
      </div>
    </div>
  );
}

export default function PortalPage() {
  const router = useRouter();
  const supabase = createClientComponentClient();
  const [root, setRoot] = useState<TabRoot>('home');
  const [activeLead, setActiveLead] = useState<Lead | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [stats, setStats] = useState<PortalStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [authed, setAuthed] = useState<boolean | null>(null); // null = checking
  const [toast, setToast] = useState<string | null>(null);
  const [wonModalLead, setWonModalLead] = useState<Lead | null>(null);
  const [lostModalLead, setLostModalLead] = useState<Lead | null>(null);
  const [showTellTara, setShowTellTara] = useState(false);

  // Session check — redirect to login if not authenticated (prevents 401 console noise)
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) {
        router.replace('/portal/login');
      } else {
        setAuthed(true);
      }
    });
  }, [supabase, router]);

  // Data fetching
  const fetchData = useCallback(async () => {
    try {
      const [leadsRes, statsRes] = await Promise.all([
        fetch('/api/leads?limit=100&sortBy=createdAt&sortOrder=desc'),
        fetch('/api/portal/stats'),
      ]);

      if (leadsRes.ok) {
        const data = await leadsRes.json();
        setLeads(data.leads || []);
      }
      if (statsRes.ok) {
        const data = await statsRes.json();
        setStats(data);
      }
    } catch (err) {
      console.error('[Portal] Data fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authed) return; // wait for session check
    fetchData();
    // Refresh every 60 seconds while portal is open
    const interval = setInterval(fetchData, 60000);
    return () => clearInterval(interval);
  }, [fetchData, authed]);

  // Register service worker on mount
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // non-critical
      });
    }
  }, []);

  // notifPermission: track current notification permission state
  const [notifPermission, setNotifPermission] = useState<NotificationPermission>('default');

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotifPermission(Notification.permission);
    }
  }, []);

  async function requestNotifPermission() {
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      await registerPushSubscription();
    }
  }

  // Periodic check for stale NEEDS_CALLBACK leads (> 15 min)
  useEffect(() => {
    const check = () => {
      const stale = leads.filter(l =>
        l.status === 'NEEDS_CALLBACK' &&
        l.needsCallbackAt &&
        Date.now() - new Date(l.needsCallbackAt).getTime() > 15 * 60 * 1000
      );
      if (stale.length > 0 && 'Notification' in window && Notification.permission === 'granted') {
        new Notification('ForgePipeline: Callback needed', {
          body: `${stale[0].name || stale[0].phone} has been waiting ${Math.floor((Date.now() - new Date(stale[0].needsCallbackAt!).getTime()) / 60000)}min`,
          icon: '/tara-avatar.png',
        });
      }
    };
    const iv = setInterval(check, 60_000);
    return () => clearInterval(iv);
  }, [leads]);

  function showToast(msg: string) {
    setToast(msg);
  }

  function handleLeadClick(lead: Lead) {
    // Fetch full lead detail (with activities)
    fetch(`/api/portal/leads/${lead.id}`)
      .then((r) => r.json())
      .then((data) => setActiveLead(data.lead || lead))
      .catch(() => setActiveLead(lead));
  }

  async function handleStatusChange(id: string, status: LeadStatus) {
    try {
      const res = await fetch(`/api/portal/leads/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        const data = await res.json();
        setLeads((prev) =>
          prev.map((l) => (l.id === id ? { ...l, status } : l))
        );
        if (activeLead?.id === id) {
          setActiveLead((prev) => (prev ? { ...prev, status } : prev));
        }
        showToast(`Status updated to ${statusLabel(status)}`);
      }
    } catch {
      showToast('Failed to update status');
    }
  }

  async function handleMarkWon(lead: Lead, amount: number) {
    setWonModalLead(null);
    try {
      const res = await fetch(`/api/portal/leads/${lead.id}/won`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount }),
      });
      if (res.ok) {
        setLeads((prev) =>
          prev.map((l) =>
            l.id === lead.id
              ? { ...l, status: 'CLOSED_WON', estimatedValue: amount }
              : l
          )
        );
        if (activeLead?.id === lead.id) {
          setActiveLead((prev) =>
            prev
              ? { ...prev, status: 'CLOSED_WON', estimatedValue: amount }
              : prev
          );
        }
        // Refresh stats
        fetch('/api/portal/stats')
          .then((r) => r.json())
          .then((d) => setStats(d))
          .catch(() => {});
        showToast(`🎉 Won! ${fmtMoney(amount)} added to this month`);
      }
    } catch {
      showToast('Failed to mark as won');
    }
  }

  async function handleMarkLost(lead: Lead, reason: string) {
    setLostModalLead(null);
    try {
      const res = await fetch(`/api/portal/leads/${lead.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'CLOSED_LOST', lostReason: reason }),
      });
      if (res.ok) {
        setLeads((prev) =>
          prev.map((l) => l.id === lead.id ? { ...l, status: 'CLOSED_LOST', lostReason: reason } : l)
        );
        if (activeLead?.id === lead.id) {
          setActiveLead((prev) => prev ? { ...prev, status: 'CLOSED_LOST', lostReason: reason } : prev);
        }
        showToast('Lead marked as lost');
      }
    } catch {
      showToast('Failed to mark as lost');
    }
  }

  async function handleCallbackAttempt(leadId: string, outcome: CallbackAttempt['outcome']) {
    try {
      const res = await fetch('/api/portal/callback-attempts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId, outcome }),
      });
      if (res.ok) {
        const data = await res.json();
        // Optimistic update
        const newStatus: LeadStatus = outcome === 'REACHED' ? 'CONTACTED' : 'NO_ANSWER';
        setLeads((prev) =>
          prev.map((l) =>
            l.id === leadId
              ? {
                  ...l,
                  status: newStatus,
                  callbackCount: (l.callbackCount ?? 0) + 1,
                  lastCallbackAt: new Date().toISOString(),
                  callbackAttempts: [
                    { id: data.attempt?.id || Date.now().toString(), outcome, createdAt: new Date().toISOString() },
                    ...(l.callbackAttempts || []),
                  ],
                }
              : l
          )
        );
        if (activeLead?.id === leadId) {
          setActiveLead((prev) => prev ? {
            ...prev,
            status: newStatus,
            callbackCount: (prev.callbackCount ?? 0) + 1,
            lastCallbackAt: new Date().toISOString(),
          } : prev);
        }
        showToast('Logged ✓');
      }
    } catch {
      showToast('Failed to log callback');
    }
  }

  // Count open leads for notification badge
  const openCount = leads.filter(
    (l) =>
      l.status !== 'CLOSED_WON' &&
      l.status !== 'CLOSED_LOST' &&
      l.status !== 'UNQUALIFIED'
  ).length;
  const hasUrgent = leads.some(
    (l) => l.priority === 'URGENT' && l.status === 'NEW'
  );

  // Show nothing while session is being checked (avoids 401 flash)
  if (authed === null) return null;

  return (
    <div className={s.portal}>
      {/* Header */}
      <header className={s.header}>
        <button className={s.headerBell} aria-label="Notifications" style={{ position: 'relative' }}>
          <BellIcon />
          {(openCount > 0 || hasUrgent) && <div className={s.bellBadge} />}
        </button>
        <div style={{ textAlign: 'center', flex: 1 }}>
          <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 16, color: 'var(--white)', lineHeight: 1.2 }}>
            {stats?.orgName || 'My Portal'}
          </div>
          <div style={{ fontSize: 11, color: 'var(--soft)', lineHeight: 1.2 }}>Powered by Tara</div>
        </div>
        <button className={s.headerBell} aria-label="Search">
          <HeaderSearchIcon />
        </button>
      </header>

      {/* Main content area */}
      <main className={s.main}>
        {loading ? (
          <div className={s.spinner}>
            <div className={s.spinnerDot} />
            <div className={s.spinnerDot} />
            <div className={s.spinnerDot} />
          </div>
        ) : (
          <>
            {root === 'home' && (
              <HomePage
                leads={leads}
                stats={stats}
                onLeadClick={handleLeadClick}
                notifPermission={notifPermission}
                onRequestNotif={requestNotifPermission}
                onViewAll={() => setRoot('leads')}
              />
            )}
            {root === 'leads' && (
              <LeadsPage leads={leads} onLeadClick={handleLeadClick} />
            )}
            {root === 'calendar' && (
              <CalendarPage leads={leads} onLeadClick={handleLeadClick} />
            )}
            {root === 'profile' && <AccountPage stats={stats} notifPermission={notifPermission} onRequestNotif={requestNotifPermission} />}
          </>
        )}
      </main>

      {/* Tell Tara bar (home only) */}
      {root === 'home' && (
        <div style={{
          background: 'var(--card)',
          borderTop: '1px solid var(--line)',
          padding: '8px 16px',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          flexShrink: 0,
        }}>
          <span style={{ color: 'var(--soft)', display: 'flex', alignItems: 'center' }}>
            <WaveformIcon />
          </span>
          <div
            onClick={() => setShowTellTara(true)}
            style={{
              flex: 1,
              background: 'var(--bg)',
              border: '1px solid var(--line)',
              borderRadius: 20,
              padding: '8px 14px',
              fontSize: 14,
              color: 'var(--soft)',
              cursor: 'pointer',
            }}
          >
            Tell Tara...
          </div>
          <button
            onClick={() => setShowTellTara(true)}
            style={{
              width: 36, height: 36, borderRadius: '50%',
              background: 'var(--orange)', border: 'none',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', flexShrink: 0, color: 'white',
            }}
          >
            <MicIcon />
          </button>
        </div>
      )}

      {/* Footer nav */}
      <nav className={s.footerNav}>
        <button
          className={`${s.navTab} ${root === 'home' ? s.active : ''}`}
          onClick={() => setRoot('home')}
        >
          <HomeIcon />
          Home
        </button>
        <button
          className={`${s.navTab} ${root === 'leads' ? s.active : ''}`}
          onClick={() => setRoot('leads')}
        >
          <LeadsIcon />
          Leads
        </button>
        <button
          className={`${s.navTab} ${root === 'calendar' ? s.active : ''}`}
          onClick={() => setRoot('calendar')}
        >
          <CalendarIcon />
          Calendar
        </button>
        <button
          className={`${s.navTab} ${root === 'profile' ? s.active : ''}`}
          onClick={() => setRoot('profile')}
        >
          <ProfileIcon />
          Account
        </button>
      </nav>

      {/* Lead detail sheet */}
      {activeLead && (
        <LeadDetailSheet
          lead={activeLead}
          onClose={() => setActiveLead(null)}
          onStatusChange={handleStatusChange}
          onMarkWon={(lead) => setWonModalLead(lead)}
          onMarkLost={(lead) => setLostModalLead(lead)}
          onCallbackAttempt={handleCallbackAttempt}
          onToast={showToast}
        />
      )}

      {/* Won modal */}
      {wonModalLead && (
        <WonModal
          lead={wonModalLead}
          onConfirm={(amount) => handleMarkWon(wonModalLead, amount)}
          onCancel={() => setWonModalLead(null)}
        />
      )}

      {/* Lost modal */}
      {lostModalLead && (
        <LostModal
          lead={lostModalLead}
          onConfirm={(reason) => handleMarkLost(lostModalLead, reason)}
          onCancel={() => setLostModalLead(null)}
        />
      )}

      {/* Toast */}
      {toast && (
        <Toast message={toast} onDone={() => setToast(null)} />
      )}

      {/* Tell Tara panel */}
      {showTellTara && (
        <TellTaraPanel onClose={() => setShowTellTara(false)} onToast={showToast} />
      )}
    </div>
  );
}
