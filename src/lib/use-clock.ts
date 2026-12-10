'use client';

import { useSyncExternalStore } from 'react';

// The client's current time, refreshed every minute, and null during server
// rendering and hydration, so time-of-day UI never causes a hydration mismatch.

const STEP_MS = 60_000;

function subscribe(onChange: () => void) {
  const id = setInterval(onChange, STEP_MS);
  const onVisible = () => { if (document.visibilityState === 'visible') onChange(); };
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    clearInterval(id);
    document.removeEventListener('visibilitychange', onVisible);
  };
}

const getSnapshot = () => Math.floor(Date.now() / STEP_MS);
const getServerSnapshot = () => null;

/** Current minute as { hour, minute }, or null before hydration. */
export function useClock(): { hour: number; minute: number } | null {
  const tick = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  if (tick == null) return null;
  const d = new Date(tick * STEP_MS);
  return { hour: d.getHours(), minute: d.getMinutes() };
}
