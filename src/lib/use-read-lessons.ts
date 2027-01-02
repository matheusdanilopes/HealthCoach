'use client';

import { useMemo, useSyncExternalStore } from 'react';

// Lessons already read, kept on the device.

const EVENT = 'hc:lessons';
const keyOf = (userId: string) => `hc:lessons:${userId}`;

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

function parse(raw: string | null): string[] {
  try {
    const list = JSON.parse(raw ?? '[]');
    return Array.isArray(list) ? list.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

const readRaw = (userId: string) => {
  try { return localStorage.getItem(keyOf(userId)) ?? '[]'; } catch { return '[]'; }
};

/** Ids read so far (null before hydration) and a function to mark one. */
export function useReadLessons(userId: string) {
  const raw = useSyncExternalStore(subscribe, () => readRaw(userId), () => null);
  const read = useMemo(() => (raw == null ? null : parse(raw)), [raw]);
  const markRead = (id: string) => {
    const list = parse(readRaw(userId));
    if (!list.includes(id)) {
      try { localStorage.setItem(keyOf(userId), JSON.stringify([...list, id])); } catch { /* storage blocked */ }
      window.dispatchEvent(new Event(EVENT));
    }
  };
  return { read, markRead };
}
