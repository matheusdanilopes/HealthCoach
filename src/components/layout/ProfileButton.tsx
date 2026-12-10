'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const PROFILE_PATHS = ['/profile', '/notifications', '/admin'];

function initials(name: string | null | undefined) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
}

/** Avatar in the header that opens the profile (and its settings screens). */
export default function ProfileButton({ name }: { name: string | null | undefined }) {
  const pathname = usePathname();
  const active = PROFILE_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'));

  return (
    <Link
      href="/profile"
      aria-label="Perfil e configurações"
      aria-current={pathname === '/profile' ? 'page' : undefined}
      className={cn(
        'h-8 w-8 rounded-full flex items-center justify-center text-[11px] font-bold transition-all duration-150 active:scale-95',
        active
          ? 'bg-emerald-600 text-white ring-2 ring-emerald-500/30'
          : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-800/60 dark:hover:bg-emerald-900/40',
      )}
    >
      {initials(name)}
    </Link>
  );
}
