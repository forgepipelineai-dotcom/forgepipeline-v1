'use client';
// ForgePipeline AI — Driver.js Onboarding Tour Provider

import { useEffect, useRef, useCallback, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { isTourSeen, markTourSeen } from '@/lib/onboarding-tour';

// ─── Tour Completion Card ───────────────────────────────────────────────────

function TourCompletionCard({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.75)',
        zIndex: 10000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
    >
      <div
        style={{
          background: '#13161C',
          border: '1px solid #B87333',
          borderRadius: 20,
          padding: '40px 36px',
          maxWidth: 420,
          width: '100%',
          textAlign: 'center',
          boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
        }}
      >
        <div style={{ fontSize: 48, marginBottom: 16 }}>🎉</div>
        <h2 style={{ margin: '0 0 12px', fontSize: 22, fontWeight: 800, color: '#F9FAFB' }}>
          You&apos;re all set.
        </h2>
        <p style={{ margin: '0 0 28px', fontSize: 15, color: '#9CA3AF', lineHeight: 1.6 }}>
          Tara&apos;s ready to answer. Every missed call will land right here in your dashboard.
        </p>
        <button
          onClick={() => {
            onClose();
            router.push('/dashboard/calls');
          }}
          style={{
            background: '#B87333',
            color: '#0B0D10',
            border: 'none',
            borderRadius: 10,
            padding: '12px 28px',
            fontSize: 15,
            fontWeight: 700,
            cursor: 'pointer',
            width: '100%',
            marginBottom: 12,
          }}
        >
          Go to Calls →
        </button>
        <button
          onClick={onClose}
          style={{
            background: 'none',
            color: '#6B7280',
            border: 'none',
            fontSize: 13,
            cursor: 'pointer',
            padding: 4,
          }}
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}

// ─── Info Bubble (?) ────────────────────────────────────────────────────────

interface InfoBubbleProps {
  content: string;
}

export function InfoBubble({ content }: InfoBubbleProps) {
  const [open, setOpen] = useState(false);

  return (
    <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', marginLeft: 6 }}>
      <button
        onClick={(e) => { e.stopPropagation(); setOpen(!open); }}
        onBlur={() => setOpen(false)}
        style={{
          width: 16,
          height: 16,
          borderRadius: '50%',
          background: '#1E2229',
          border: '1px solid #374151',
          color: '#9CA3AF',
          fontSize: 10,
          fontWeight: 700,
          lineHeight: 1,
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          padding: 0,
        }}
        aria-label="More info"
        title={content}
      >
        ?
      </button>
      {open && (
        <div
          style={{
            position: 'absolute',
            bottom: '120%',
            left: '50%',
            transform: 'translateX(-50%)',
            background: '#1E2229',
            border: '1px solid #374151',
            borderRadius: 8,
            padding: '8px 12px',
            fontSize: 12,
            color: '#D1D5DB',
            lineHeight: 1.5,
            whiteSpace: 'normal',
            width: 220,
            zIndex: 9999,
            boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
            pointerEvents: 'none',
          }}
        >
          {content}
        </div>
      )}
    </span>
  );
}

// ─── Tour Provider ──────────────────────────────────────────────────────────

interface TourProviderProps {
  children: React.ReactNode;
}

export function TourProvider({ children }: TourProviderProps) {
  const [showCompletion, setShowCompletion] = useState(false);
  const driverRef = useRef<{ destroy: () => void } | null>(null);
  const pathname = usePathname();

  const startTour = useCallback(async () => {
    // Dynamically import driver.js (client-only)
    const { driver } = await import('driver.js');

    // Destroy any existing tour
    if (driverRef.current) {
      driverRef.current.destroy();
    }

    const driverObj = driver({
      showProgress: true,
      animate: true,
      overlayColor: 'rgba(0,0,0,0.75)',
      stagePadding: 6,
      stageRadius: 10,
      allowClose: true,
      nextBtnText: 'Next →',
      prevBtnText: '← Back',
      doneBtnText: 'Finish',
      popoverClass: 'fp-tour-popover',
      steps: [
        {
          element: '#main-content',
          popover: {
            title: '👋 Welcome to ForgePipeline',
            description: "This is where every missed call lands.",
            side: 'bottom',
            align: 'center',
          },
        },
        {
          element: '[data-tour="nav-calls"]',
          popover: {
            title: '📞 Missed Calls',
            description: "Each row is a caller Tara answered for you — name, reason, time.",
            side: 'right',
          },
        },
        {
          element: '[data-tour="calls-first-row"]',
          popover: {
            title: '📋 A Lead',
            description: "Tap a row: caller name, number, Tara's summary, and the recording.",
            side: 'bottom',
          },
        },
        {
          element: '[data-tour="btn-callback"]',
          popover: {
            title: '📲 Call Back',
            description: "Tap to call. Status: Needs Callback → Contacted → Quoted → Won/Lost.",
            side: 'bottom',
          },
        },
        {
          element: '[data-tour="status-selector"]',
          popover: {
            title: '🔁 No Answer',
            description: "Missed them? Mark it; your callback reminder repeats until done.",
            side: 'bottom',
          },
        },
        {
          element: '[data-tour="nav-approvals"]',
          popover: {
            title: '✅ Approvals',
            description: "Anything Tara wasn't sure about waits here for your OK.",
            side: 'right',
          },
        },
        {
          element: '[data-tour="nav-settings"]',
          popover: {
            title: '🔔 Alerts',
            description: "Choose how Tara notifies you: email, browser push, or both.",
            side: 'right',
          },
        },
        {
          element: '[data-tour="nav-settings"]',
          popover: {
            title: '⚙️ Settings',
            description: "Set your hours, what Tara says, and what she asks callers.",
            side: 'right',
          },
        },
        {
          element: '[data-tour="nav-help"]',
          popover: {
            title: '❓ Help',
            description: "Questions? Hit Help or tap the feedback button anytime.",
            side: 'right',
          },
        },
      ],
      onDestroyStarted: () => {
        markTourSeen();
        driverObj.destroy();
      },
      onDestroyed: () => {
        driverRef.current = null;
      },
    });

    // Intercept "done" on last step to show completion card
    const origDone = driverObj.destroy.bind(driverObj);
    driverObj.destroy = () => {
      origDone();
      // Show completion card if tour was actually finished (not skipped mid-way)
      setShowCompletion(true);
    };

    driverRef.current = driverObj;
    driverObj.drive();
    markTourSeen();
  }, []);

  // Auto-start on first visit
  useEffect(() => {
    if (!isTourSeen() && pathname?.startsWith('/dashboard')) {
      // Small delay to let the page render
      const timer = setTimeout(() => {
        startTour();
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Expose startTour globally so the header button can call it
  useEffect(() => {
    (window as Window & { fpStartTour?: () => void }).fpStartTour = startTour;
    return () => {
      delete (window as Window & { fpStartTour?: () => void }).fpStartTour;
    };
  }, [startTour]);

  return (
    <>
      {children}
      {showCompletion && (
        <TourCompletionCard onClose={() => setShowCompletion(false)} />
      )}
      <style>{`
        .fp-tour-popover {
          font-family: 'Inter', system-ui, -apple-system, sans-serif !important;
        }
        .fp-tour-popover .driver-popover-title {
          font-size: 15px !important;
          font-weight: 700 !important;
          color: #F9FAFB !important;
        }
        .fp-tour-popover .driver-popover-description {
          font-size: 13px !important;
          color: #9CA3AF !important;
          line-height: 1.6 !important;
        }
        .driver-popover-next-btn {
          background: #B87333 !important;
          color: #0B0D10 !important;
          border: none !important;
          font-weight: 700 !important;
        }
        .driver-popover-prev-btn {
          color: #9CA3AF !important;
          border-color: #374151 !important;
        }
      `}</style>
    </>
  );
}
