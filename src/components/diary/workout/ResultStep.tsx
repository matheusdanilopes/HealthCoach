'use client';

import { Flame, RotateCcw } from 'lucide-react';
import Button from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { ErrorText, StepHeader } from './ui';

export interface WorkoutAnalysis {
  source?: 'ai' | 'smartwatch';
  // measured = smartwatch kcal or average heart rate; it has its own credit in the day's target.
  exerciseSource?: 'measured' | 'estimated';
  estimatedCalories: number;
  grossCalories?: number;
  restingCalories?: number;
  caloriesMin: number | null;
  caloriesMax: number | null;
  intensity: string;
  trainingLoad: string;
  confidence: 'alta' | 'média' | 'baixa';
  metValue: number;
  summary: string;
}

export interface StepsResult {
  steps: number;
  countedSteps: number;
  baselineSteps: number;
  calories: number;
  distanceKm: number;
  strideCm: number;
  weightKg: number;
}

const CONFIDENCE_STYLE: Record<string, string> = {
  alta:  'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/40',
  média: 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/40',
  baixa: 'bg-zinc-100 dark:bg-zinc-800/60 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700/40',
};

const INTENSITY_BADGE: Record<string, string> = {
  baixa:        'text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800/40',
  moderada:     'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/40',
  alta:         'text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/30 border-orange-200 dark:border-orange-800/40',
  'muito alta': 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800/40',
};

const NEUTRAL_BADGE = 'bg-zinc-50 dark:bg-zinc-800/60 border-zinc-200 dark:border-zinc-700/40';

function Badge({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={cn('rounded-xl border px-2 py-2.5 flex flex-col items-center gap-0.5', className ?? NEUTRAL_BADGE)}>
      <span className={cn('text-[9px] font-bold uppercase tracking-wider', className ? 'opacity-60' : 'text-zinc-400 dark:text-zinc-500')}>
        {label}
      </span>
      <span className={cn('text-[12px] font-bold tabular-nums capitalize', !className && 'text-zinc-700 dark:text-zinc-300')}>
        {value}
      </span>
    </div>
  );
}

function CaloriesCard({ title, kcal, children }: { title: string; kcal: number; children?: React.ReactNode }) {
  return (
    <div className="bg-gradient-to-br from-emerald-50 via-green-50 to-teal-50 dark:from-emerald-950/40 dark:via-green-950/30 dark:to-teal-950/20 rounded-2xl px-5 py-5 border border-emerald-100 dark:border-emerald-900/40">
      <div className="flex items-center gap-1.5 mb-2">
        <Flame size={12} className="text-emerald-600 dark:text-emerald-400" />
        <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">{title}</span>
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className="text-[48px] font-bold tabular-nums text-emerald-800 dark:text-emerald-200 leading-none tracking-tight">
          {kcal.toLocaleString('pt-BR')}
        </span>
        <span className="text-[16px] font-medium text-emerald-500 dark:text-emerald-400">kcal</span>
      </div>
      {children}
    </div>
  );
}

function Actions({
  onRedo,
  onConfirm,
  saving,
  disabled,
  label,
  error,
}: {
  onRedo: () => void;
  onConfirm: () => void;
  saving: boolean;
  disabled?: boolean;
  label: string;
  error: string | null;
}) {
  return (
    <>
      <div className="flex gap-2 pt-1">
        <button
          type="button"
          onClick={onRedo}
          className="flex items-center gap-1.5 px-4 h-11 rounded-xl border border-zinc-200 dark:border-zinc-700/60 text-[13px] font-medium text-zinc-500 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-600 transition-colors active:scale-95"
        >
          <RotateCcw size={12} />
          Refazer
        </button>
        <Button onClick={onConfirm} loading={saving} disabled={disabled} variant="primary" className="flex-1">
          {label}
        </Button>
      </div>
      {error && <ErrorText className="text-center -mt-1">{error}</ErrorText>}
    </>
  );
}

export function WorkoutResult({
  result,
  title,
  onRedo,
  onConfirm,
  saving,
  error,
}: {
  result: WorkoutAnalysis;
  title: string;
  onRedo: () => void;
  onConfirm: () => void;
  saving: boolean;
  error: string | null;
}) {
  const fromWatch = result.source === 'smartwatch';
  return (
    <>
      <StepHeader
        title={fromWatch ? 'Gasto calculado' : 'Análise concluída'}
        subtitle={title}
      />

      <CaloriesCard title="Gasto do treino" kcal={result.estimatedCalories}>
        {result.caloriesMin && result.caloriesMax ? (
          <p className="text-[12px] text-emerald-600/80 dark:text-emerald-400/70 mt-2 tabular-nums">
            Faixa provável: {result.caloriesMin.toLocaleString('pt-BR')}–{result.caloriesMax.toLocaleString('pt-BR')} kcal
          </p>
        ) : null}
        {result.restingCalories ? (
          <p className="text-[11px] text-emerald-700/70 dark:text-emerald-300/60 mt-1.5 leading-snug">
            Gasto líquido: já descontadas {result.restingCalories.toLocaleString('pt-BR')} kcal de repouso,
            que a sua TMB já conta.
          </p>
        ) : null}
        <p className="text-[11px] text-emerald-700/70 dark:text-emerald-300/60 mt-1.5 leading-snug">
          {result.exerciseSource === 'measured'
            ? 'Gasto medido (relógio ou FC): volta para a meta com o % de treinos medidos do Perfil.'
            : 'Gasto estimado: volta para a meta com o % de treinos estimados do Perfil.'}
        </p>
      </CaloriesCard>

      <div className="grid grid-cols-3 gap-2">
        {fromWatch ? (
          <Badge label="Origem" value="Relógio" />
        ) : (
          <Badge
            label="Intensidade"
            value={result.intensity}
            className={INTENSITY_BADGE[result.intensity.toLowerCase()] ?? INTENSITY_BADGE.moderada}
          />
        )}
        <Badge label="MET" value={typeof result.metValue === 'number' && result.metValue > 0 ? result.metValue.toFixed(1) : '–'} />
        <Badge
          label="Confiança"
          value={result.confidence ?? 'média'}
          className={CONFIDENCE_STYLE[result.confidence] ?? CONFIDENCE_STYLE.média}
        />
      </div>

      {result.summary && (
        <div className="bg-zinc-50 dark:bg-zinc-800/60 rounded-xl px-4 py-3 border border-zinc-100 dark:border-zinc-700/40">
          <p className="text-[13px] text-zinc-600 dark:text-zinc-300 leading-relaxed">{result.summary}</p>
        </div>
      )}

      <Actions onRedo={onRedo} onConfirm={onConfirm} saving={saving} label="Confirmar treino" error={error} />
    </>
  );
}

export function StepsResultView({
  result,
  onRedo,
  onConfirm,
  saving,
  error,
}: {
  result: StepsResult;
  onRedo: () => void;
  onConfirm: () => void;
  saving: boolean;
  error: string | null;
}) {
  return (
    <>
      <StepHeader title="Cálculo concluído" subtitle="Gasto calórico dos passos do dia" />

      <CaloriesCard title="Gasto dos passos" kcal={result.calories} />

      <div className="grid grid-cols-3 gap-2">
        <Badge label="Passos" value={result.steps.toLocaleString('pt-BR')} />
        <Badge label="Distância" value={`${result.distanceKm.toLocaleString('pt-BR')} km`} />
        <Badge label="Passada" value={`${result.strideCm} cm`} />
      </div>

      <div className="bg-zinc-50 dark:bg-zinc-800/60 rounded-xl px-4 py-3 border border-zinc-100 dark:border-zinc-700/40">
        <p className="text-[13px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
          Contam só os passos acima de {result.baselineSteps.toLocaleString('pt-BR')} por dia
          ({result.countedSteps.toLocaleString('pt-BR')} passos) — a caminhada do dia a dia já está no
          seu nível de atividade. Passada estimada pela sua altura e gasto de 0,5 kcal por kg a cada km
          ({result.weightKg} kg).
        </p>
      </div>

      <Actions
        onRedo={onRedo}
        onConfirm={onConfirm}
        saving={saving}
        disabled={result.calories <= 0}
        label="Confirmar passos"
        error={error}
      />
    </>
  );
}
