// ForgePipeline AI — Tour State (v2)
// Manages localStorage keys for the new action-based guided tour.

export const TOUR_KEY = 'fp_tour_v2_seen';
export const TOUR_ACTIVE_KEY = 'fp_tour_v2_active';
export const TOUR_STEP_KEY = 'fp_tour_v2_step';

function ls(): Storage | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage;
}

export function isTourSeen(): boolean {
  return ls()?.getItem(TOUR_KEY) === 'true';
}

export function markTourSeen(): void {
  ls()?.setItem(TOUR_KEY, 'true');
}

export function isTourActive(): boolean {
  return ls()?.getItem(TOUR_ACTIVE_KEY) === 'true';
}

export function setTourActive(v: boolean): void {
  ls()?.setItem(TOUR_ACTIVE_KEY, v ? 'true' : 'false');
}

export function getTourStep(): number {
  return parseInt(ls()?.getItem(TOUR_STEP_KEY) ?? '0', 10);
}

export function setTourStep(n: number): void {
  ls()?.setItem(TOUR_STEP_KEY, String(n));
}

/** Clear seen flag + reset step, mark tour active — used by "replay" */
export function resetTour(): void {
  ls()?.removeItem(TOUR_KEY);
  ls()?.setItem(TOUR_STEP_KEY, '0');
  ls()?.setItem(TOUR_ACTIVE_KEY, 'true');
}
