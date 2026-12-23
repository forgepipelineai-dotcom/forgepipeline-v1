'use client';
// ForgePipeline AI — TourManager
// Custom action-based guided tour. 6 steps across pages with highlight overlay + popover.
// No Driver.js overlay — uses direct DOM style injection so it survives client-side navigation.

import {
  useEffect,
  useState,
  useCallback,
  useRef,
  createContext,
  useContext,
} from 'react';
import { createPortal } from 'react-dom';
import { usePathname, useRouter } from 'next/navigation';
import {
  isTourSeen,
  markTourSeen,
  isTourActive,
  setTourActive,
  getTourStep,
  setTourStep,
  resetTour,
} from '@/lib/tour-state';

// ─── Color palette ─────────────────────────────────────────────────────────────
const C = {
  bg: '#0B0D10',
  surface: '#13161C',
  border: '#1E2229',
  copper: '#B87333',
  text: '#F9FAFB',
  muted: '#9CA3AF',
};

// ─── Step definitions ──────────────────────────────────────────────────────────
interface TourStepDef {
  path: string;
  selector: string;
  title: string;
  more: string;
  /** 'manual' = no action gate, Next/Finish moves forward */
  actionKind: 'click' | 'change' | 'save' | 'manual';
  navigateTo?: string; // path to navigate to on advance (if different from next step's path)
}

const STEPS: TourStepDef[] = [
  {
    path: '/dashboard/calls',
    selector: '[data-tour="tour-sample-row"]',
    title: 'Here are your missed calls',
    more: "Tara logs every caller she handled — name, what they needed, and when. Tap Maria Lopez to open her lead.",
    actionKind: 'click',
    navigateTo: '/dashboard/calls/tour-sample',
  },
  {
    path: '/dashboard/calls/tour-sample',
    selector: '[data-tour="btn-callback"]',
    title: 'Call back with one tap',
    more: "In tour mode no real call is placed — you'll see how the button works.",
    actionKind: 'click',
  },
  {
    path: '/dashboard/calls/tour-sample',
    selector: '[data-tour="status-selector"]',
    title: 'Move her through your pipeline',
    more: "Change status as you work the lead: Needs Callback → Contacted → Quoted → Won.",
    actionKind: 'change',
    navigateTo: '/dashboard/approvals',
  },
  {
    path: '/dashboard/approvals',
    selector: '[data-tour="approval-sample"]',
    title: 'One-tap decisions',
    more: "Maria Lopez (555-555-0101) asked if her auto policy includes rental car reimbursement. Tap Approve or Deny.",
    actionKind: 'click',
    navigateTo: '/dashboard/settings',
  },
  {
    path: '/dashboard/settings',
    selector: '[data-tour="business-name"]',
    title: 'Confirm your business name',
    more: "This is what Tara says to every caller. Make sure it's right, then tap Save.",
    actionKind: 'save',
    navigateTo: '/dashboard/help',
  },
  {
    path: '/dashboard/help',
    selector: '[data-tour="call-forwarding"]',
    title: 'Forward your calls to Tara',
    more: "Pick your carrier and follow the exact steps. Calls start landing here within minutes.",
    actionKind: 'manual',
  },
];

const TOTAL = STEPS.length;

// ─── Context ───────────────────────────────────────────────────────────────────
interface TourCtx {
  advance: () => void;
  currentStep: number | null;
}
const TourContext = createContext<TourCtx>({ advance: () => {}, currentStep: null });
export function useTour() { return useContext(TourContext); }

// ─── Popover ───────────────────────────────────────────────────────────────────
interface PopoverProps {
  step: number;
  def: TourStepDef;
  rect: DOMRect | null;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
}

function Popover({ step, def, rect, onBack, onNext, onSkip }: PopoverProps) {
  const [expanded, setExpanded] = useState(false);
  const isLast = step === TOTAL - 1;

  // Position the popover relative to the highlighted element
  const popoverStyle: React.CSSProperties = {
    position: 'fixed',
    zIndex: 10001,
    background: C.surface,
    border: `1px solid ${C.copper}`,
    borderRadius: 14,
    padding: '18px 20px',
    maxWidth: 340,
    width: '90vw',
    boxShadow: '0 8px 40px rgba(0,0,0,0.7)',
    fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
  };

  // Compute popover position
  if (rect) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // Last step has the "You're set" card — renders taller than other steps.
    const popH = isLast
      ? (expanded ? 320 : 240)
      : (expanded ? 220 : 160);
    const popW = Math.min(340, vw * 0.9);

    let top: number;
    let left: number;

    if (vw < 500) {
      // Mobile: pin to bottom with enough margin so buttons are never clipped
      top = Math.max(12, vh - popH - 48);
      left = (vw - popW) / 2;
    } else if (rect.height > vh * 0.4) {
      // Tall target element (fills most of viewport) — center popover vertically
      top = Math.max(12, Math.round((vh - popH) / 2));
      left = Math.max(12, Math.min(rect.left, vw - popW - 12));
    } else {
      // Try below element first
      top = rect.bottom + 12;
      left = Math.max(12, Math.min(rect.left, vw - popW - 12));
      // If it overflows bottom, flip above
      if (top + popH > vh - 12) {
        top = Math.max(12, rect.top - popH - 12);
      }
    }

    // Final clamp: never let the popover overflow the viewport
    top = Math.min(top, vh - popH - 12);
    top = Math.max(top, 12);

    popoverStyle.top = top;
    popoverStyle.left = left;
    // Safety net: cap height so it can never overflow even if popH estimate is off
    popoverStyle.maxHeight = `${vh - top - 12}px`;
    popoverStyle.overflowY = 'auto';
  } else {
    // Fallback: center
    popoverStyle.top = '50%';
    popoverStyle.left = '50%';
    popoverStyle.transform = 'translate(-50%, -50%)';
  }

  const isFirstStep = step === 0;

  return (
    <div style={popoverStyle}>
      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <span style={{ fontSize: 11, color: C.muted, fontWeight: 600 }}>
          Step {step + 1} of {TOTAL}
        </span>
        <button
          onClick={onSkip}
          style={{ background: 'none', border: 'none', color: C.muted, fontSize: 11, cursor: 'pointer', padding: '2px 4px' }}
        >
          Skip
        </button>
      </div>

      {/* Divider */}
      <div style={{ height: 1, background: C.border, marginBottom: 12 }} />

      {/* Title */}
      <div style={{ fontSize: 15, fontWeight: 700, color: C.text, marginBottom: 8 }}>
        {def.title}
      </div>

      {/* More toggle */}
      <button
        onClick={() => setExpanded(!expanded)}
        style={{ background: 'none', border: 'none', color: C.copper, fontSize: 12, cursor: 'pointer', padding: 0, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4, marginBottom: expanded ? 8 : 0 }}
      >
        {expanded ? 'Less ▴' : 'More ▾'}
      </button>
      {expanded && (
        <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.6, marginBottom: 8 }}>
          {def.more}
        </div>
      )}

      {/* Final step extra content */}
      {isLast && (
        <div style={{ marginTop: 10, padding: '10px 12px', background: '#0B0D10', borderRadius: 8, border: `1px solid ${C.border}`, fontSize: 12, color: C.muted }}>
          You&apos;re set. Tap <span style={{ color: C.copper }}>Feedback</span> with any questions.
        </div>
      )}

      {/* Divider */}
      <div style={{ height: 1, background: C.border, margin: '12px 0' }} />

      {/* Nav buttons */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button
          onClick={onBack}
          disabled={isFirstStep}
          style={{
            background: 'none',
            border: `1px solid ${C.border}`,
            borderRadius: 8,
            padding: '7px 14px',
            color: isFirstStep ? '#374151' : C.muted,
            fontSize: 13,
            fontWeight: 600,
            cursor: isFirstStep ? 'not-allowed' : 'pointer',
          }}
        >
          ← Back
        </button>

        {/* Action hint for non-manual steps */}
        {def.actionKind !== 'manual' && (
          <span style={{ fontSize: 11, color: C.muted, fontStyle: 'italic' }}>
            {def.actionKind === 'click' ? 'Tap to advance' : def.actionKind === 'change' ? 'Change to advance' : 'Save to advance'}
          </span>
        )}

        <button
          onClick={onNext}
          style={{
            background: C.copper,
            border: 'none',
            borderRadius: 8,
            padding: '7px 14px',
            color: '#0B0D10',
            fontSize: 13,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          {isLast ? 'Finish ✓' : 'Next →'}
        </button>
      </div>
    </div>
  );
}

// ─── Overlay ───────────────────────────────────────────────────────────────────
function Overlay({ onSkip }: { onSkip: () => void }) {
  return (
    <div
      onClick={(e) => { if (e.target === e.currentTarget) onSkip(); }}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.65)',
        zIndex: 9998,
        pointerEvents: 'none', // let clicks through to highlighted element
      }}
    />
  );
}

// ─── TourManager ───────────────────────────────────────────────────────────────
export function TourManager({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [active, setActive] = useState(false);
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [mounted, setMounted] = useState(false);
  const highlightedEl = useRef<HTMLElement | null>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => { setMounted(true); }, []);

  // Sync state from localStorage on mount + pathname changes + custom events
  const syncFromStorage = useCallback(() => {
    const isAct = isTourActive();
    const s = getTourStep();
    setActive(isAct);
    setStep(s);
  }, []);

  useEffect(() => {
    syncFromStorage();
  }, [pathname, syncFromStorage]);

  // Listen for manual step changes (e.g., from tour-sample page same-page advance)
  useEffect(() => {
    window.addEventListener('fp-tour-step-change', syncFromStorage);
    return () => window.removeEventListener('fp-tour-step-change', syncFromStorage);
  }, [syncFromStorage]);

  // Find target element and apply highlight styles
  const applyHighlight = useCallback((selector: string) => {
    // Remove previous highlight
    if (highlightedEl.current) {
      const el = highlightedEl.current;
      el.style.removeProperty('position');
      el.style.removeProperty('z-index');
      el.style.removeProperty('box-shadow');
      el.style.removeProperty('border-radius');
      el.style.removeProperty('outline');
      highlightedEl.current = null;
    }

    const el = document.querySelector<HTMLElement>(selector);
    if (!el) {
      setRect(null);
      return;
    }

    // Scroll into view
    el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });

    // Wait for scroll, then capture rect
    setTimeout(() => {
      const r = el.getBoundingClientRect();
      setRect(r);

      // Apply highlight via box-shadow
      el.style.position = 'relative';
      el.style.zIndex = '10000';
      el.style.boxShadow = `0 0 0 9999px rgba(0,0,0,0.65), 0 0 0 3px ${C.copper}`;
      el.style.borderRadius = '8px';
      el.style.outline = `2px solid ${C.copper}`;
      highlightedEl.current = el;
    }, 350);
  }, []);

  // Remove all highlights
  const removeHighlight = useCallback(() => {
    if (highlightedEl.current) {
      const el = highlightedEl.current;
      el.style.removeProperty('position');
      el.style.removeProperty('z-index');
      el.style.removeProperty('box-shadow');
      el.style.removeProperty('border-radius');
      el.style.removeProperty('outline');
      highlightedEl.current = null;
    }
    setRect(null);
    cancelAnimationFrame(rafRef.current);
  }, []);

  // Activate step highlight when active + path matches
  useEffect(() => {
    if (!active || !mounted) return;

    const def = STEPS[step];
    if (!def) return;

    // Normalize pathname for matching (strip trailing slash)
    const norm = pathname?.replace(/\/$/, '') ?? '';
    if (norm !== def.path) return;

    // Small delay to let the page render
    const timer = setTimeout(() => {
      applyHighlight(def.selector);
    }, 500);

    return () => {
      clearTimeout(timer);
      removeHighlight();
    };
  }, [active, step, pathname, applyHighlight, removeHighlight, mounted]);

  // Update rect on scroll/resize
  useEffect(() => {
    if (!active || !highlightedEl.current) return;

    function update() {
      if (highlightedEl.current) {
        setRect(highlightedEl.current.getBoundingClientRect());
      }
      rafRef.current = requestAnimationFrame(update);
    }
    rafRef.current = requestAnimationFrame(update);
    return () => cancelAnimationFrame(rafRef.current);
  }, [active, rect]);

  // Advance tour to next step
  const advance = useCallback(() => {
    removeHighlight();
    const nextStep = step + 1;
    if (nextStep >= TOTAL) {
      // Tour complete
      setTourActive(false);
      markTourSeen();
      setActive(false);
      return;
    }

    const currentDef = STEPS[step];
    setTourStep(nextStep);
    setStep(nextStep);

    const nextDef = STEPS[nextStep];
    // Navigate if the next step is on a different page
    if (currentDef.navigateTo || nextDef.path !== currentDef.path) {
      const target = currentDef.navigateTo ?? nextDef.path;
      router.push(target);
    } else {
      // Same page — dispatch event so TourManager re-reads localStorage
      window.dispatchEvent(new Event('fp-tour-step-change'));
    }
  }, [step, removeHighlight, router]);

  // Go back
  const back = useCallback(() => {
    if (step === 0) return;
    removeHighlight();
    const prevStep = step - 1;
    setTourStep(prevStep);
    setStep(prevStep);
    const prevDef = STEPS[prevStep];
    router.push(prevDef.path);
  }, [step, removeHighlight, router]);

  // Skip / end tour
  const skip = useCallback(() => {
    removeHighlight();
    setTourActive(false);
    markTourSeen();
    setActive(false);
  }, [removeHighlight]);

  // Start tour from scratch
  const startTour = useCallback(() => {
    removeHighlight();
    resetTour();
    setActive(true);
    setStep(0);
    // Notify page-level components (e.g. calls page tourMode state)
    window.dispatchEvent(new Event('fp-tour-start'));
    router.push('/dashboard/calls');
  }, [removeHighlight, router]);

  // Expose globals
  useEffect(() => {
    (window as Window & { fpStartTour?: () => void }).fpStartTour = startTour;
    (window as Window & { fpAdvanceTour?: () => void }).fpAdvanceTour = advance;
    return () => {
      delete (window as Window & { fpStartTour?: () => void }).fpStartTour;
      delete (window as Window & { fpAdvanceTour?: () => void }).fpAdvanceTour;
    };
  }, [startTour, advance]);

  // Auto-start on first login
  useEffect(() => {
    if (!mounted) return;
    if (!isTourSeen() && !isTourActive() && pathname?.startsWith('/dashboard')) {
      const timer = setTimeout(() => {
        resetTour();
        setActive(true);
        setStep(0);
        if (!pathname.startsWith('/dashboard/calls')) {
          router.push('/dashboard/calls');
        }
      }, 1200);
      return () => clearTimeout(timer);
    }
  }, [mounted]); // eslint-disable-line react-hooks/exhaustive-deps

  // Determine if we should show tour UI on this page
  const def = STEPS[step];
  const norm = pathname?.replace(/\/$/, '') ?? '';
  const showTourUI = active && def && norm === def.path && mounted;

  const ctx: TourCtx = { advance, currentStep: showTourUI ? step : null };

  return (
    <TourContext.Provider value={ctx}>
      {children}
      {showTourUI && mounted && createPortal(
        <>
          <Overlay onSkip={skip} />
          <Popover
            step={step}
            def={def}
            rect={rect}
            onBack={back}
            onNext={advance}
            onSkip={skip}
          />
        </>,
        document.body,
      )}
    </TourContext.Provider>
  );
}

// ─── Completion card (standalone, used by old TourProvider compat) ──────────
export function TourCompletionCard({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <div style={{ background: C.surface, border: `1px solid ${C.copper}`, borderRadius: 20, padding: '40px 36px', maxWidth: 420, width: '100%', textAlign: 'center', boxShadow: '0 20px 60px rgba(0,0,0,0.6)' }}>

        <h2 style={{ margin: '0 0 12px', fontSize: 22, fontWeight: 800, color: C.text }}>You&apos;re all set.</h2>
        <p style={{ margin: '0 0 28px', fontSize: 15, color: C.muted, lineHeight: 1.6 }}>Tara&apos;s ready to answer. Every missed call will land right here.</p>
        <button onClick={() => { onClose(); router.push('/dashboard/calls'); }} style={{ background: C.copper, color: '#0B0D10', border: 'none', borderRadius: 10, padding: '12px 28px', fontSize: 15, fontWeight: 700, cursor: 'pointer', width: '100%', marginBottom: 12 }}>
          Go to Calls →
        </button>
        <button onClick={onClose} style={{ background: 'none', color: '#6B7280', border: 'none', fontSize: 13, cursor: 'pointer', padding: 4 }}>Dismiss</button>
      </div>
    </div>
  );
}

// ─── InfoBubble (kept for backward compat) ─────────────────────────────────────
interface InfoBubbleProps { content: string }
export function InfoBubble({ content }: InfoBubbleProps) {
  const [open, setOpen] = useState(false);
  return (
    <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', marginLeft: 6 }}>
      <button onClick={(e) => { e.stopPropagation(); setOpen(!open); }} onBlur={() => setOpen(false)} style={{ width: 16, height: 16, borderRadius: '50%', background: '#1E2229', border: '1px solid #374151', color: '#9CA3AF', fontSize: 10, fontWeight: 700, lineHeight: 1, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, padding: 0 }} aria-label="More info" title={content}>?</button>
      {open && <div style={{ position: 'absolute', bottom: '120%', left: '50%', transform: 'translateX(-50%)', background: '#1E2229', border: '1px solid #374151', borderRadius: 8, padding: '8px 12px', fontSize: 12, color: '#D1D5DB', lineHeight: 1.5, whiteSpace: 'normal', width: 220, zIndex: 9999, boxShadow: '0 4px 20px rgba(0,0,0,0.5)', pointerEvents: 'none' }}>{content}</div>}
    </span>
  );
}

// Backward compat: TourProvider re-exports TourManager
export { TourManager as TourProvider };
