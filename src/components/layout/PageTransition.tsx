'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

// Position of each screen in the bottom-nav order. Moving to a higher number
// slides the new screen in from the right; lower slides it in from the left.
const ROUTE_ORDER: [string, number][] = [
  ['/dashboard',         0],
  ['/saude',             1],
  ['/diary',             1.1],
  ['/marmitas',          1.2],
  ['/nina',              2],
  ['/body-metrics',      3],
  ['/body-measurements', 3.1],
  ['/treinos',           3.2],
  ['/history',           4],
  ['/conquistas',        4.1],
  ['/ranking',           4.2],
  ['/coach',             4.3],
  // Profile is in the header, to the right of everything.
  ['/profile',           5],
  ['/notifications',     5.1],
  ['/admin',             5.2],
];

function routeIndex(pathname: string): number | null {
  const hit = ROUTE_ORDER.find(([p]) => pathname === p || pathname.startsWith(p + '/'));
  return hit ? hit[1] : null;
}

// Survives template remounts (module scope), reset on full page loads.
let lastIndex: number | null = null;

type Direction = 'initial' | 'forward' | 'back' | 'fade';

function directionFor(pathname: string): Direction {
  const next = routeIndex(pathname);
  if (lastIndex === null) return 'initial';
  if (next === null || next === lastIndex) return 'fade';
  return next > lastIndex ? 'forward' : 'back';
}

export default function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [direction] = useState<Direction>(() => directionFor(pathname));

  useEffect(() => {
    lastIndex = routeIndex(pathname);
  }, [pathname]);

  return (
    <div className={`page-transition page-enter-${direction}`}>
      {children}
    </div>
  );
}
