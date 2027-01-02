'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard, Scale, Ruler, BookOpen, TrendingUp, ChefHat, Brain, GraduationCap, Dumbbell, Trophy, Medal,
  UtensilsCrossed, Activity, ChartNoAxesCombined, type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { COACH_NAME } from '@/lib/coach-persona';
import CoachAvatar from '@/components/chat/CoachAvatar';
import NinaActionMenu, { type NinaAction } from '@/components/layout/NinaActionMenu';
import { QUICK_ADD_EVENT, type QuickAddKind } from '@/lib/quick-add';

const NINA_PATH = '/nina';

type SubItem = { href: string; icon: LucideIcon; label: string; desc: string };
type MenuKey = 'food' | 'body' | 'progress';
type MenuDef = {
  key: MenuKey;
  label: string;
  icon: LucideIcon;
  items: SubItem[];
  /** Also active on these routes (not in the menu). */
  extraPaths?: string[];
  /** Where the submenu opens: centred on the tab, or flush with its right edge. */
  align: 'center' | 'end';
};

// The profile lives in the header (avatar), so the bar is: Início, Nutrição,
// Nina, Corpo and Progresso — each menu with a few screens on one theme.
const MENUS: Record<MenuKey, MenuDef> = {
  food: {
    key: 'food',
    label: 'Nutrição',
    icon: UtensilsCrossed,
    align: 'center',
    extraPaths: ['/saude'],
    items: [
      { href: '/diary',    icon: BookOpen, label: 'Diário',      desc: 'Refeições, água e treinos' },
      { href: '/marmitas', icon: ChefHat,  label: 'Marmitas IA', desc: 'Planejamento semanal' },
    ],
  },
  body: {
    key: 'body',
    label: 'Corpo',
    icon: Activity,
    align: 'center',
    items: [
      { href: '/body-metrics',      icon: Scale,    label: 'Pesagem',    desc: 'Peso e composição' },
      { href: '/body-measurements', icon: Ruler,    label: 'Medidas',    desc: 'Circunferências' },
      { href: '/treinos',           icon: Dumbbell, label: 'Treinos IA', desc: 'Plano semanal' },
    ],
  },
  progress: {
    key: 'progress',
    label: 'Progresso',
    icon: ChartNoAxesCombined,
    align: 'end',
    items: [
      { href: '/history',    icon: TrendingUp, label: 'Evolução',          desc: 'Gráficos e tendências' },
      { href: '/conquistas', icon: Trophy,     label: 'Conquistas',        desc: 'Nível, sequência e medalhas' },
      { href: '/ranking',    icon: Medal,      label: 'Ranking',           desc: 'Sua posição por XP' },
      { href: '/aprender',   icon: GraduationCap, label: 'Aprender',       desc: 'Lições de 1 minuto' },
      { href: '/coach',      icon: Brain,      label: `Análise ${COACH_NAME}`, desc: 'Análise comportamental' },
    ],
  },
};

const matches = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + '/');

function menuActive(menu: MenuDef, pathname: string) {
  return [...menu.items.map((i) => i.href), ...(menu.extraPaths ?? [])].some((h) => matches(pathname, h));
}

function SubMenu({
  items,
  pathname,
  align,
  onClose,
}: {
  items: SubItem[];
  pathname: string;
  align: MenuDef['align'];
  onClose: () => void;
}) {
  return (
    <div
      role="menu"
      className={cn(
        'absolute bottom-full mb-3 z-50 animate-slide-up',
        align === 'end' ? 'right-0' : 'left-1/2 -translate-x-1/2',
      )}
    >
      <div className="submenu-stagger bg-white dark:bg-zinc-900 border border-zinc-200/60 dark:border-zinc-800/60 rounded-2xl shadow-xl shadow-black/10 dark:shadow-black/50 overflow-hidden min-w-[210px]">
        {items.map(({ href, icon: Icon, label, desc }) => {
          const active = matches(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              role="menuitem"
              onClick={onClose}
              className={cn(
                'flex items-center gap-3 px-4 py-3 transition-[background-color,transform] duration-150 active:scale-[0.98]',
                active
                  ? 'bg-emerald-50 dark:bg-emerald-950/20'
                  : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
              )}
            >
              <div className={cn(
                'h-8 w-8 rounded-[10px] flex items-center justify-center flex-shrink-0',
                active
                  ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
              )}>
                <Icon size={14} />
              </div>
              <div>
                <p className={cn(
                  'text-[13px] font-semibold leading-none',
                  active ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-800 dark:text-zinc-200'
                )}>
                  {label}
                </p>
                <p className="text-[10px] text-zinc-400 dark:text-zinc-500 mt-0.5">{desc}</p>
              </div>
            </Link>
          );
        })}
      </div>
      {/* Arrow pointer (under the tab) */}
      <div className={cn('flex', align === 'end' ? 'justify-end pr-[30px]' : 'justify-center')}>
        <div className="w-2.5 h-2.5 bg-white dark:bg-zinc-900 border-b border-r border-zinc-200/60 dark:border-zinc-800/60 rotate-45 -mt-[5px]" />
      </div>
    </div>
  );
}

/** Conteúdo de uma aba comum: indicador, ícone e rótulo. */
function TabContent({ icon: Icon, label, active }: { icon: LucideIcon; label: string; active: boolean }) {
  return (
    <>
      {active && (
        <span className="nav-indicator absolute top-1.5 left-1/2 -translate-x-1/2 h-[3px] w-5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
      )}
      <Icon size={20} strokeWidth={active ? 2.25 : 1.75} className={cn('transition-all duration-200', active && 'nav-icon-active')} />
      <span className={cn('text-[10px] font-semibold tracking-tight transition-all duration-200', active ? 'opacity-100' : 'opacity-55')}>
        {label}
      </span>
    </>
  );
}

const tabClass = (active: boolean) => cn(
  'relative flex flex-col items-center justify-center gap-1 w-full h-full transition-all duration-200 rounded-xl active:scale-90',
  active
    ? 'text-emerald-600 dark:text-emerald-400'
    : 'text-zinc-400 hover:text-zinc-600 dark:text-zinc-500 dark:hover:text-zinc-300'
);

/** Botão central, elevado acima da barra, que abre o menu da Nina (conversar, refeição, treino). */
function NinaTab({ active, open, onToggle }: { active: boolean; open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={`Ações da ${COACH_NAME}: conversar, registrar refeição ou treino`}
      aria-haspopup="menu"
      aria-expanded={open}
      className="group relative flex flex-col items-center justify-end w-full h-full pb-[7px] outline-none"
    >
      <span className="absolute left-1/2 -translate-x-1/2 -top-[22px] h-[60px] w-[60px]">
        {/* Halo que "respira" — chama atenção sem pedir */}
        <span
          aria-hidden
          className={cn(
            'nina-nav-halo absolute inset-0 rounded-full bg-emerald-400/35 dark:bg-emerald-400/25',
            active && 'opacity-0'
          )}
        />
        {/* Anel em gradiente: gira quando a Nina está aberta */}
        <span
          aria-hidden
          className={cn(
            'absolute inset-0 rounded-full p-[3px] transition-[box-shadow,transform] duration-300',
            'bg-[conic-gradient(from_0deg,#34d399,#059669,#a7f3d0,#10b981,#34d399)]',
            'shadow-lg shadow-emerald-600/30 dark:shadow-emerald-500/20',
            'group-hover:-translate-y-0.5 group-active:scale-90',
            active ? 'nina-ring shadow-emerald-500/50' : ''
          )}
        />
        <span
          className={cn(
            'absolute inset-[3px] rounded-full bg-white dark:bg-zinc-950 p-[2px] transition-transform duration-300',
            'group-hover:-translate-y-0.5 group-active:scale-90',
            active && 'nina-nav-pop'
          )}
        >
          <CoachAvatar size={50} className="h-full w-full" />
        </span>
      </span>
      <span
        className={cn(
          'text-[10px] font-semibold tracking-tight transition-all duration-200',
          active ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-500 dark:text-zinc-400'
        )}
      >
        {COACH_NAME}
      </span>
    </button>
  );
}

/** Tab that opens a submenu of screens. */
function MenuTab({
  menu,
  pathname,
  open,
  onToggle,
  onClose,
}: {
  menu: MenuDef;
  pathname: string;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
}) {
  const active = menuActive(menu, pathname) || open;
  return (
    <div data-nav-menu className="relative flex-1 flex items-center justify-center h-full px-0.5">
      {open && <SubMenu items={menu.items} pathname={pathname} align={menu.align} onClose={onClose} />}
      <button
        type="button"
        onClick={onToggle}
        aria-haspopup="menu"
        aria-expanded={open}
        className={tabClass(active)}
      >
        <TabContent icon={menu.icon} label={menu.label} active={active} />
      </button>
    </div>
  );
}

export default function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [ninaOpen, setNinaOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<MenuKey | null>(null);
  const navRef = useRef<HTMLElement>(null);

  const isNinaActive = pathname === NINA_PATH;

  // Close every menu whenever the route changes
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    setOpenMenu(null);
    setNinaOpen(false);
  }

  const closeNina = useCallback(() => setNinaOpen(false), []);
  const closeMenu = useCallback(() => setOpenMenu(null), []);
  const toggleMenu = (key: MenuKey) => {
    setOpenMenu((v) => (v === key ? null : key));
    setNinaOpen(false);
  };

  // Meal and workout are logged on the dashboard, so missions and XP update
  // right away: there it opens the modal; elsewhere it goes to the dashboard.
  const handleNinaAction = useCallback((action: NinaAction) => {
    setNinaOpen(false);
    if (action === 'chat') {
      router.push(NINA_PATH);
      return;
    }
    const kind: QuickAddKind = action;
    if (pathname === '/dashboard') {
      window.dispatchEvent(new CustomEvent<QuickAddKind>(QUICK_ADD_EVENT, { detail: kind }));
    } else {
      router.push(`/dashboard?add=${kind}`);
    }
  }, [pathname, router]);

  // A tap outside the open submenu (and its tab) closes it; Escape too.
  useEffect(() => {
    if (!openMenu) return;
    function onPointerDown(e: PointerEvent) {
      // Tapping another menu tab is left to its own toggle.
      const target = e.target as Element | null;
      if (!target?.closest?.('[data-nav-menu]') || !navRef.current?.contains(target)) setOpenMenu(null);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpenMenu(null);
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

  const menuTab = (key: MenuKey) => (
    <MenuTab
      menu={MENUS[key]}
      pathname={pathname}
      open={openMenu === key}
      onToggle={() => toggleMenu(key)}
      onClose={closeMenu}
    />
  );

  return (
    <nav
      ref={navRef}
      aria-label="Navegação principal"
      className="fixed bottom-0 left-0 right-0 z-40 bg-white/92 dark:bg-zinc-950/97 backdrop-blur-xl border-t border-zinc-200/50 dark:border-zinc-800/40"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="flex items-center max-w-2xl mx-auto h-[60px] px-2">

        {/* Início */}
        <div className="flex-1 h-full px-0.5">
          <Link href="/dashboard" className={tabClass(pathname === '/dashboard')}>
            <TabContent icon={LayoutDashboard} label="Início" active={pathname === '/dashboard'} />
          </Link>
        </div>

        {menuTab('food')}

        {/* Nina (centro) */}
        <div className="relative flex-1 h-full">
          <NinaTab
            active={isNinaActive}
            open={ninaOpen}
            onToggle={() => { setNinaOpen((v) => !v); setOpenMenu(null); }}
          />
          <NinaActionMenu open={ninaOpen} onClose={closeNina} onSelect={handleNinaAction} />
        </div>

        {menuTab('body')}
        {menuTab('progress')}

      </div>
    </nav>
  );
}
