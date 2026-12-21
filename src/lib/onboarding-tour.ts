// ForgePipeline AI — Onboarding Tour Configuration
// Driver.js v1 guided tour for insurance agents

export interface TourStep {
  element: string;
  popover: {
    title: string;
    description: string;
    side?: 'top' | 'bottom' | 'left' | 'right';
  };
}

export const TOUR_STEPS: TourStep[] = [
  {
    element: '#main-content',
    popover: {
      title: '👋 Welcome to ForgePipeline',
      description: "This is where every missed call lands.",
      side: 'bottom',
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
      description: "Tap to call. Status updates: Needs Callback → Contacted → Quoted → Won/Lost.",
      side: 'bottom',
    },
  },
  {
    element: '[data-tour="status-selector"]',
    popover: {
      title: '🔁 No Answer',
      description: "Missed them? Mark it; your callback reminder repeats until it's done.",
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
];

export const TOUR_STORAGE_KEY = 'fp_tour_seen';

export function isTourSeen(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(TOUR_STORAGE_KEY) === 'true';
}

export function markTourSeen(): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(TOUR_STORAGE_KEY, 'true');
}
