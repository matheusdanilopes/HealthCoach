'use client';

import { useState } from 'react';
import { Minus, Plus, Sparkles, Watch } from 'lucide-react';
import Button from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { paceLabel, visibleFields, type WorkoutTypeDef } from '@/lib/workout-types';
import {
  INTENSITIES,
  blockingReason,
  distanceKm,
  hasMeasurement,
  toNumber,
  type WorkoutForm,
} from './form';
import { BIG_INPUT_CLS, BackButton, Chip, ErrorText, INPUT_CLS, SectionLabel } from './ui';

const DURATION_PRESETS = [15, 30, 45, 60, 90, 120];

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn('flex flex-col gap-1', className)}>
      <span className="text-[10px] text-zinc-400 dark:text-zinc-500 font-semibold uppercase tracking-wider">{label}</span>
      {children}
    </label>
  );
}

const decimalOnly = (v: string, max = 7) => v.replace(/[^\d,.]/g, '').slice(0, max);
const digitsOnly = (v: string, max = 4) => v.replace(/\D/g, '').slice(0, max);

export default function DetailsStep({
  type,
  form,
  onChange,
  onChangeType,
  onSubmit,
  error,
}: {
  type: WorkoutTypeDef;
  form: WorkoutForm;
  onChange: (patch: Partial<WorkoutForm>) => void;
  onChangeType: () => void;
  onSubmit: () => void;
  error: string | null;
}) {
  const [showMeasures, setShowMeasures] = useState(hasMeasurement(form));
  const fields = visibleFields(type, form.format);
  const isWatch = form.mode === 'watch';
  const measured = hasMeasurement(form);
  const blocked = blockingReason(form, type);
  const minutes = toNumber(form.duration) ?? 0;
  const pace = fields.includes('distance') ? paceLabel(type.value, distanceKm(form, type) ?? 0, minutes) : null;

  function adjustDuration(delta: number) {
    const cur = parseInt(form.duration || '0');
    onChange({ duration: String(Math.max(1, Math.min(600, cur + delta))) });
  }

  const watchKcalField = (
    <div className="flex flex-col gap-1.5">
      <Field label="Kcal do relógio">
        <input
          inputMode="numeric"
          value={form.watchKcal}
          onChange={(e) => onChange({ watchKcal: digitsOnly(e.target.value) })}
          placeholder="420"
          className={INPUT_CLS}
        />
      </Field>
      <div className="flex items-center gap-1.5">
        <span className="text-[11px] text-zinc-400 dark:text-zinc-500 mr-0.5">O valor é:</span>
        <Chip active={form.watchKind === 'total'} onClick={() => onChange({ watchKind: 'total' })} className="h-7 px-2.5 text-[11px]">
          Total
        </Chip>
        <Chip active={form.watchKind === 'active'} onClick={() => onChange({ watchKind: 'active' })} className="h-7 px-2.5 text-[11px]">
          Só ativas
        </Chip>
      </div>
    </div>
  );

  return (
    <div className="animate-fade-in flex flex-col gap-4">
      {/* Modalidade escolhida */}
      <div className="flex items-center gap-3 bg-zinc-50 dark:bg-zinc-800/60 rounded-2xl px-4 py-3 border border-zinc-100 dark:border-zinc-700/40">
        <span className="text-[24px] leading-none">{type.emoji}</span>
        <p className="flex-1 min-w-0 text-[15px] font-semibold text-zinc-800 dark:text-zinc-200 truncate">{type.label}</p>
        <button
          type="button"
          onClick={onChangeType}
          className="text-[12px] font-medium text-emerald-600 dark:text-emerald-400 hover:underline flex-shrink-0"
        >
          Trocar
        </button>
      </div>

      {/* Como calcular */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800/80">
        {([
          { value: 'ai', label: 'Estimar com IA', icon: Sparkles },
          { value: 'watch', label: 'Kcal do relógio', icon: Watch },
        ] as const).map((m) => (
          <button
            key={m.value}
            type="button"
            onClick={() => onChange({ mode: m.value })}
            aria-pressed={form.mode === m.value}
            className={cn(
              'h-9 rounded-lg flex items-center justify-center gap-1.5 text-[12.5px] font-semibold transition-all',
              form.mode === m.value
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                : 'text-zinc-500 dark:text-zinc-400'
            )}
          >
            <m.icon size={13} />
            {m.label}
          </button>
        ))}
      </div>

      {/* Formato */}
      {type.formats && (
        <div>
          <SectionLabel hint="opcional, deixa a estimativa mais precisa">Formato</SectionLabel>
          <div className="flex gap-1.5 flex-wrap">
            {type.formats.map((f) => (
              <Chip
                key={f.value}
                active={form.format === f.value}
                onClick={() => onChange({ format: form.format === f.value ? null : f.value })}
              >
                {f.label}
              </Chip>
            ))}
          </div>
        </div>
      )}

      {/* Duração */}
      <div>
        <SectionLabel>Duração</SectionLabel>
        <div className="flex gap-1.5 mb-3 flex-wrap">
          {DURATION_PRESETS.map((min) => (
            <Chip key={min} active={form.duration === String(min)} onClick={() => onChange({ duration: String(min) })}>
              {min}min
            </Chip>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => adjustDuration(-5)}
            aria-label="Menos 5 minutos"
            className="h-10 w-10 flex-shrink-0 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors active:scale-95 border border-zinc-200 dark:border-zinc-700"
          >
            <Minus size={14} />
          </button>
          <div className="flex-1 min-w-0 flex items-center gap-2">
            <input
              inputMode="numeric"
              value={form.duration}
              onChange={(e) => onChange({ duration: digitsOnly(e.target.value, 3) })}
              placeholder="45"
              aria-label="Duração em minutos"
              className={BIG_INPUT_CLS}
            />
            <span className="text-[13px] text-zinc-400 dark:text-zinc-500 font-medium flex-shrink-0">min</span>
          </div>
          <button
            type="button"
            onClick={() => adjustDuration(5)}
            aria-label="Mais 5 minutos"
            className="h-10 w-10 flex-shrink-0 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors active:scale-95 border border-zinc-200 dark:border-zinc-700"
          >
            <Plus size={14} />
          </button>
        </div>
      </div>

      {isWatch ? (
        <div className="flex flex-col gap-2">
          {watchKcalField}
          <p className="text-[11px] text-zinc-400 dark:text-zinc-500 leading-relaxed">
            Usa direto o valor do relógio, sem a IA. Do total é descontado o gasto de repouso, que a sua TMB já conta;
            as kcal ativas entram como estão.
          </p>
        </div>
      ) : (
        <>
          {/* Intensidade */}
          <div>
            <SectionLabel hint={measured ? 'opcional — já há dado medido' : undefined}>Intensidade</SectionLabel>
            <div className="grid grid-cols-2 gap-2">
              {INTENSITIES.map((i) => (
                <button
                  key={i.value}
                  type="button"
                  onClick={() => onChange({ intensity: form.intensity === i.value ? null : i.value })}
                  aria-pressed={form.intensity === i.value}
                  className={cn(
                    'flex items-center gap-2.5 py-2.5 px-3 rounded-2xl border text-left transition-all duration-150 active:scale-[0.98]',
                    form.intensity === i.value
                      ? i.selected
                      : 'bg-zinc-50 dark:bg-zinc-800/40 border-zinc-200 dark:border-zinc-700/40 hover:border-zinc-300 dark:hover:border-zinc-600 hover:bg-white dark:hover:bg-zinc-800/60'
                  )}
                >
                  <span className="text-[18px] leading-none">{i.emoji}</span>
                  <span className="flex flex-col">
                    <span className={cn('text-[13px] font-semibold', form.intensity !== i.value && 'text-zinc-700 dark:text-zinc-300')}>
                      {i.label}
                    </span>
                    <span className={cn('text-[10px]', form.intensity === i.value ? 'opacity-70' : 'text-zinc-400 dark:text-zinc-500')}>
                      {i.desc}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Campos da modalidade */}
          {fields.length > 0 && (
            <div>
              <SectionLabel hint="opcional">Detalhes de {type.label.toLowerCase()}</SectionLabel>
              <div className="grid grid-cols-2 gap-2">
                {fields.includes('distance') && (
                  <Field label={`Distância (${type.distanceUnit ?? 'km'})`}>
                    <input
                      inputMode={type.distanceUnit === 'm' ? 'numeric' : 'decimal'}
                      value={form.distance}
                      onChange={(e) => onChange({
                        distance: type.distanceUnit === 'm' ? digitsOnly(e.target.value, 5) : decimalOnly(e.target.value, 6),
                      })}
                      placeholder={type.distanceUnit === 'm' ? '1500' : '5,0'}
                      className={INPUT_CLS}
                    />
                  </Field>
                )}
                {fields.includes('incline') && (
                  <Field label="Inclinação (%)">
                    <input
                      inputMode="decimal"
                      value={form.incline}
                      onChange={(e) => onChange({ incline: decimalOnly(e.target.value, 4) })}
                      placeholder="0"
                      className={INPUT_CLS}
                    />
                  </Field>
                )}
                {fields.includes('exercises') && (
                  <Field label="Exercícios">
                    <input
                      inputMode="numeric"
                      value={form.exercises}
                      onChange={(e) => onChange({ exercises: digitsOnly(e.target.value, 2) })}
                      placeholder="6"
                      className={INPUT_CLS}
                    />
                  </Field>
                )}
                {fields.includes('sets') && (
                  <Field label="Séries no total">
                    <input
                      inputMode="numeric"
                      value={form.sets}
                      onChange={(e) => onChange({ sets: digitsOnly(e.target.value, 3) })}
                      placeholder="18"
                      className={INPUT_CLS}
                    />
                  </Field>
                )}
                {fields.includes('rest') && (
                  <div className="col-span-2 flex flex-col gap-1">
                    <span className="text-[10px] text-zinc-400 dark:text-zinc-500 font-semibold uppercase tracking-wider">
                      Descanso entre séries
                    </span>
                    <div className="flex gap-1.5">
                      <Chip active={form.rest === 'curto'} onClick={() => onChange({ rest: form.rest === 'curto' ? null : 'curto' })}>
                        Curto (até 1 min)
                      </Chip>
                      <Chip active={form.rest === 'longo'} onClick={() => onChange({ rest: form.rest === 'longo' ? null : 'longo' })}>
                        Longo (mais de 1 min)
                      </Chip>
                    </div>
                  </div>
                )}
              </div>
              {pace && (
                <p className="mt-2 text-[11.5px] font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
                  Ritmo: {pace}
                </p>
              )}
            </div>
          )}

          {/* Medições */}
          <div>
            <button
              type="button"
              onClick={() => setShowMeasures(!showMeasures)}
              aria-expanded={showMeasures}
              className="flex items-center justify-between w-full text-left py-0.5"
            >
              <span className="text-[13px] font-semibold text-zinc-600 dark:text-zinc-400">
                {showMeasures ? '— Ocultar medições' : '+ Medições'}
              </span>
              <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                {showMeasures ? '' : 'FC, esforço, kcal do relógio'}
              </span>
            </button>
            {showMeasures && (
              <div className="mt-3 flex flex-col gap-3 animate-fade-in">
                <Field label="FC média (bpm)">
                  <input
                    inputMode="numeric"
                    value={form.heartRate}
                    onChange={(e) => onChange({ heartRate: digitsOnly(e.target.value, 3) })}
                    placeholder="150"
                    className={INPUT_CLS}
                  />
                </Field>
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-zinc-400 dark:text-zinc-500 font-semibold uppercase tracking-wider">
                    Esforço percebido <span className="normal-case tracking-normal font-medium">(1 = muito leve, 10 = máximo)</span>
                  </span>
                  <div className="grid grid-cols-10 gap-1">
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => onChange({ rpe: form.rpe === n ? null : n })}
                        aria-pressed={form.rpe === n}
                        className={cn(
                          'h-8 rounded-lg text-[12px] font-bold tabular-nums transition-all active:scale-95',
                          form.rpe === n ? 'bg-emerald-500 text-white' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                        )}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
                {watchKcalField}
              </div>
            )}
          </div>
        </>
      )}

      {/* Descrição */}
      <Field label={type.requiresDescription ? 'Descreva o treino' : 'Observações (opcional)'}>
        <textarea
          value={form.description}
          onChange={(e) => onChange({ description: e.target.value.slice(0, 300) })}
          placeholder={type.descriptionPlaceholder ?? 'Algo que ajude na estimativa (ex.: muitas subidas, treino em circuito)'}
          rows={2}
          className={cn(INPUT_CLS, 'resize-none leading-relaxed')}
        />
      </Field>

      {error && <ErrorText>{error}</ErrorText>}

      <div className="flex flex-col gap-1.5 pt-1">
        <div className="flex gap-2">
          <BackButton onClick={onChangeType} />
          <Button onClick={onSubmit} disabled={!!blocked} variant="primary" className="flex-1 gap-2">
            {isWatch ? <Watch size={14} /> : <Sparkles size={14} />}
            {isWatch ? 'Calcular gasto' : 'Analisar com IA'}
          </Button>
        </div>
        {blocked && <p className="text-[11px] text-zinc-400 dark:text-zinc-500 text-center">{blocked}</p>}
      </div>
    </div>
  );
}
