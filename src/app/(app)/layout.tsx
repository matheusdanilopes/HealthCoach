import { redirect } from 'next/navigation';
import { getSession, getUserRow } from '@/lib/session';
import BottomNav from '@/components/layout/BottomNav';
import ThemeToggle from '@/components/ui/ThemeToggle';
import ProfileButton from '@/components/layout/ProfileButton';
import { LogoIcon } from '@/components/ui/Logo';
import { syncTargets } from '@/lib/energy-targets';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session?.user) redirect('/login');

  // Layout and page render in parallel, and getUserRow is memoized per
  // request, so pages that need the user row reuse this same query.
  const user = await getUserRow(session.user.id);
  if (user?.target_calories == null) redirect('/register');
  // Keeps TDEE, calorie and water targets in step with the current formulas
  // (saved values from older versions are updated on the next visit).
  await syncTargets(user);

  return (
    <div className="min-h-dvh bg-[#f4f4f6] dark:bg-[#0c0c0e]">
      {/* Header */}
      <header className="sticky top-0 z-30 h-[56px] bg-white/90 dark:bg-[#141416]/95 backdrop-blur-xl border-b border-zinc-200/50 dark:border-zinc-800/40">
        <div className="max-w-2xl mx-auto px-5 h-full flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 rounded-[10px] bg-gradient-to-br from-emerald-500 to-emerald-700 flex items-center justify-center shadow-sm shadow-emerald-600/30">
              <LogoIcon size={14} />
            </div>
            <span className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
              HealthCoach
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <ProfileButton name={user?.full_name} />
          </div>
        </div>
      </header>

      <main
        className="max-w-2xl mx-auto px-4 sm:px-5 overflow-x-clip"
        style={{ paddingBottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }}
      >
        {children}
      </main>

      <BottomNav />
    </div>
  );
}
