'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageCircle, UtensilsCrossed, Dumbbell, X } from 'lucide-react';
import { cn } from '@/lib/utils';

// Radial menu opened by the Nina button in the bottom bar: three actions on an
// arc over a blurred page, with the center button turned into a close (X).

export type NinaAction = 'chat' | 'meal' | 'workout';

const ACTIONS: Array<{ key: NinaAction; label: string; icon: typeof X; angle: number; tone: string }> = [
  { key: 'chat',    label: 'Conversar', icon: MessageCircle,   angle: 150, tone: 'text-emerald-500' },
  { key: 'meal',    label: 'Refeição',  icon: UtensilsCrossed, angle: 90,  tone: 'text-emerald-500' },
  { key: 'workout', label: 'Treino',    icon: Dumbbell,        angle: 30,  tone: 'text-orange-500' },
];

/** Distance from the center button to each action, in px. */
const RADIUS = 112;
const CLOSE_MS = 180;

/** Same spot as the Nina button: 60 px circle, 22 px above a 60 px bar. */
const CENTER_BOTTOM = 'calc(env(safe-area-inset-bottom) + 52px)';

interface NinaActionMenuProps {
  open: boolean;
  onClose: () => void;
  onSelect: (action: NinaAction) => void;
}

export default function NinaActionMenu({ open, onClose, onSelect }: NinaActionMenuProps) {
  const [rendered, setRendered] = useState(open);
  if (open && !rendered) setRendered(true);
  const closing = !open && rendered;
  const firstItem = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!closing) return;
    const t = setTimeout(() => setRendered(false), CLOSE_MS);
    return () => clearTimeout(t);
  }, [closing]);

  useEffect(() => {
    if (!open) return;
    firstItem.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!rendered) return null;

  // The bar's backdrop-filter would trap a fixed overlay inside it, so the
  // menu is rendered on <body>.
  return createPortal(
    // Fade the backdrop and the buttons separately: an opacity animation on a
    // common parent would switch off the backdrop blur.
    <div className="fixed inset-0 z-[60]">
      <div
        aria-hidden
        onClick={onClose}
        className={cn(
          'absolute inset-0 bg-zinc-900/40 dark:bg-black/55 backdrop-blur-md',
          closing ? 'animate-fade-out' : 'animate-fade-in',
        )}
      />

      {/* Center: everything is positioned around the Nina button */}
      <div
        className={cn('absolute left-1/2 h-0 w-0 transition-opacity duration-150', closing && 'opacity-0')}
        style={{ bottom: CENTER_BOTTOM }}
      >
        {/* Arc guide */}
        <span
          aria-hidden
          className="radial-ring absolute rounded-full border border-white/25 dark:border-white/15"
          style={{ width: RADIUS * 2 + 24, height: RADIUS * 2 + 24, left: -(RADIUS + 12), top: -(RADIUS + 12) }}
        />

        <div role="menu" aria-label="Ações da Nina">
          {ACTIONS.map(({ key, label, icon: Icon, angle, tone }, i) => {
            const rad = (angle * Math.PI) / 180;
            const x = Math.round(Math.cos(rad) * RADIUS);
            const y = Math.round(-Math.sin(rad) * RADIUS);
            return (
              <div
                key={key}
                className="radial-item absolute"
                style={{ '--x': `${x}px`, '--y': `${y}px`, animationDelay: `${i * 40}ms` } as React.CSSProperties}
              >
                <span className="absolute left-1/2 bottom-[38px] -translate-x-1/2 whitespace-nowrap rounded-full bg-zinc-900/85 dark:bg-zinc-800/95 px-3 py-1 text-[12px] font-semibold text-white shadow-lg">
                  {label}
                </span>
                <button
                  ref={i === 0 ? firstItem : undefined}
                  role="menuitem"
                  onClick={() => onSelect(key)}
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-14 w-14 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-700/80 shadow-xl shadow-black/20 flex items-center justify-center transition-transform active:scale-90 hover:scale-105 outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <Icon className={cn('w-6 h-6', tone)} strokeWidth={2} />
                  <span className="sr-only">{label}</span>
                </button>
              </div>
            );
          })}
        </div>

        {/* Close, over the Nina button */}
        <button
          onClick={onClose}
          aria-label="Fechar"
          className="absolute -left-[30px] -top-[30px] h-[60px] w-[60px] rounded-full bg-zinc-500 dark:bg-zinc-600 text-white flex items-center justify-center shadow-xl active:scale-90 transition-transform outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          <X className={cn('w-7 h-7', !closing && 'radial-close-spin')} strokeWidth={2.5} />
        </button>
      </div>
    </div>,
    document.body,
  );
}
