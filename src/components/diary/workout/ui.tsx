import { ChevronLeft } from 'lucide-react';
import { cn } from '@/lib/utils';

export const INPUT_CLS = cn(
  'w-full rounded-xl border bg-zinc-50 dark:bg-zinc-800/60 px-3 py-2.5',
  'border-zinc-200 dark:border-zinc-700/60 text-[13px] text-zinc-800 dark:text-zinc-100',
  'focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400/60 transition-all',
  'placeholder:text-zinc-300 dark:placeholder:text-zinc-600'
);

export const BIG_INPUT_CLS = cn(
  'flex-1 min-w-0 rounded-xl border bg-zinc-50 dark:bg-zinc-800/60 px-3 py-2.5',
  'border-zinc-200 dark:border-zinc-700/60 text-[20px] font-bold tabular-nums text-zinc-800 dark:text-zinc-100',
  'focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400/60 transition-all text-center',
  'placeholder:text-zinc-300 dark:placeholder:text-zinc-600'
);

export function StepHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div>
      <h2 className="text-[18px] font-bold text-zinc-900 dark:text-zinc-100 tracking-tight leading-snug">{title}</h2>
      {subtitle && <p className="text-[13px] text-zinc-400 dark:text-zinc-500 mt-0.5">{subtitle}</p>}
    </div>
  );
}

export function SectionLabel({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <p className="text-[11px] font-semibold uppercase tracking-widest text-zinc-400 dark:text-zinc-500 mb-2">
      {children}
      {hint && <span className="ml-1.5 normal-case tracking-normal font-medium text-zinc-300 dark:text-zinc-600">{hint}</span>}
    </p>
  );
}

export function Chip({
  active,
  onClick,
  children,
  className,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'h-8 px-3 rounded-lg text-[12px] font-semibold transition-all duration-150 border active:scale-95',
        active
          ? 'bg-emerald-500 border-emerald-500 text-white shadow-sm'
          : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-600',
        className
      )}
    >
      {children}
    </button>
  );
}

export function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Voltar"
      className="h-11 w-11 flex-shrink-0 rounded-xl border border-zinc-200 dark:border-zinc-700/60 flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-600 transition-colors active:scale-95"
    >
      <ChevronLeft size={16} />
    </button>
  );
}

export function ErrorText({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn('text-[12px] text-red-500 dark:text-red-400', className)}>{children}</p>;
}
