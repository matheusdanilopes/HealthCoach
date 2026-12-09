'use client';

import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import NinaAnalyzing from '@/components/chat/NinaAnalyzing';
import { workoutLogName, type WorkoutTypeDef } from '@/lib/workout-types';
import type { FoodLog } from '@/types';
import TypePicker from './workout/TypePicker';
import DetailsStep from './workout/DetailsStep';
import StepsStep from './workout/StepsStep';
import { StepsResultView, WorkoutResult, type StepsResult, type WorkoutAnalysis } from './workout/ResultStep';
import { EMPTY_FORM, analyzeBody, pushRecentType, resetForType, toNumber, type WorkoutForm } from './workout/form';

const ANALYZE_TIMEOUT_MS = 45_000;

type Step = 'type' | 'details' | 'result';

interface AddWorkoutModalProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  date?: string;
  // replacedIds: entries this save superseded (e.g. the day's earlier steps log).
  onAdded: (log: FoodLog, replacedIds?: string[]) => void;
}

export default function AddWorkoutModal(props: AddWorkoutModalProps) {
  const { open } = props;
  // Remount the modal's internal state fresh every time it opens, instead of
  // resetting every state variable by hand inside an effect.
  const [wasOpen, setWasOpen] = useState(open);
  const [epoch, setEpoch] = useState(0);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setEpoch(epoch + 1);
  }
  return <AddWorkoutModalBody key={epoch} {...props} />;
}

async function postJSON(url: string, body: unknown, method = 'POST', signal?: AbortSignal) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error ?? `Erro no servidor (HTTP ${res.status}).`);
  if (!json) throw new Error('Resposta inválida do servidor. Tente novamente.');
  return json;
}

function friendlyError(e: unknown, fallback: string): string {
  if (e instanceof DOMException && e.name === 'AbortError') {
    return 'A análise demorou demais e foi cancelada. Verifique sua conexão e tente novamente.';
  }
  if (e instanceof TypeError) return 'Sem conexão com o servidor. Verifique sua internet e tente novamente.';
  return e instanceof Error ? e.message : fallback;
}

function AddWorkoutModalBody({ open, onClose, date, onAdded }: AddWorkoutModalProps) {
  const [step, setStep] = useState<Step>('type');
  const [type, setType] = useState<WorkoutTypeDef | null>(null);
  const [form, setForm] = useState<WorkoutForm>(EMPTY_FORM);
  const [steps, setSteps] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<WorkoutAnalysis | null>(null);
  const [stepsResult, setStepsResult] = useState<StepsResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);

  const isSteps = type?.value === 'passos';
  const updateForm = (patch: Partial<WorkoutForm>) => setForm((f) => ({ ...f, ...patch }));

  function handleClose() {
    if ((result || stepsResult) && !saving) setConfirmClose(true);
    else onClose();
  }

  function selectType(next: WorkoutTypeDef) {
    if (next.value !== type?.value) setForm((f) => resetForType(f));
    setType(next);
    setError(null);
    setStep('details');
  }

  function backToDetails() {
    setResult(null);
    setStepsResult(null);
    setError(null);
    setStep('details');
  }

  async function handleAnalyze() {
    setAnalyzing(true);
    setError(null);
    setStep('result');
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), ANALYZE_TIMEOUT_MS);
    try {
      const json = await postJSON('/api/workout/analyze', analyzeBody(form, type ?? undefined), 'POST', controller.signal);
      setResult(json as WorkoutAnalysis);
    } catch (e) {
      setError(friendlyError(e, 'Não foi possível analisar. Tente novamente.'));
      setStep('details');
    } finally {
      clearTimeout(timeoutId);
      setAnalyzing(false);
    }
  }

  async function handleCalculateSteps() {
    setAnalyzing(true);
    setError(null);
    setStep('result');
    try {
      const json = await postJSON('/api/workout/steps', { steps: parseInt(steps) });
      setStepsResult(json as StepsResult);
    } catch (e) {
      setError(friendlyError(e, 'Não foi possível calcular. Tente novamente.'));
      setStep('details');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleConfirm() {
    const calories = stepsResult ? stepsResult.calories : result?.estimatedCalories;
    if (!calories || !type) return;
    setSaving(true);
    setError(null);
    try {
      if (stepsResult) {
        // One steps entry per day: the server replaces the day's earlier one.
        const data = await postJSON('/api/workout/steps', { steps: stepsResult.steps, log_date: date }, 'PUT');
        if (!data.log) throw new Error('Resposta inválida do servidor ao salvar.');
        const log = data.log as FoodLog;
        pushRecentType(type.value);
        onAdded(log, [log.id, ...(data.removedIds ?? [])]);
        onClose();
        return;
      }

      const data = await postJSON('/api/food', {
        food_name: workoutLogName({
          type,
          format: form.format,
          description: form.description,
          minutes: Math.round(toNumber(form.duration) ?? 0),
        }),
        meal_type: 'snack',
        calories: -calories,
        exercise_source: result?.exerciseSource ?? 'estimated',
        log_date: date,
      });
      pushRecentType(type.value);
      onAdded(data as FoodLog);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar o treino. Tente novamente.');
    } finally {
      setSaving(false);
    }
  }

  const resultTitle = workoutLogName({
    type: type ?? undefined,
    format: form.format,
    description: form.description,
    minutes: Math.round(toNumber(form.duration) ?? 0),
  });

  return (
    <Modal open={open} onClose={handleClose} title="Registrar treino">
      {confirmClose ? (
        <div className="flex flex-col items-center gap-5 py-3">
          <div className="flex flex-col items-center gap-2 text-center">
            <div className="h-10 w-10 rounded-full bg-amber-50 dark:bg-amber-950/30 flex items-center justify-center">
              <AlertTriangle size={18} className="text-amber-500" />
            </div>
            <p className="text-[14px] font-semibold text-zinc-800 dark:text-zinc-200">Sair sem salvar?</p>
            <p className="text-[13px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
              O treino analisado ainda não foi salvo e será descartado.
            </p>
          </div>
          <div className="flex gap-2 w-full">
            <button
              type="button"
              onClick={() => setConfirmClose(false)}
              className="flex-1 h-10 rounded-xl border border-zinc-200 dark:border-zinc-700 text-[13px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 transition-all"
            >
              Continuar
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-10 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/60 text-[13px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/50 transition-all"
            >
              Sair mesmo assim
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col">
          {step !== 'result' && (
            <div className="h-1 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden mb-5">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-500 ease-out"
                style={{ width: step === 'type' ? '50%' : '100%' }}
              />
            </div>
          )}

          {step === 'type' && <TypePicker selected={type?.value ?? null} onSelect={selectType} />}

          {step === 'details' && type && isSteps && (
            <StepsStep
              steps={steps}
              onChange={setSteps}
              onBack={() => { setStep('type'); setError(null); }}
              onSubmit={handleCalculateSteps}
              error={error}
            />
          )}

          {step === 'details' && type && !isSteps && (
            <DetailsStep
              type={type}
              form={form}
              onChange={updateForm}
              onChangeType={() => { setStep('type'); setError(null); }}
              onSubmit={handleAnalyze}
              error={error}
            />
          )}

          {step === 'result' && (
            <div className="animate-fade-in flex flex-col gap-3">
              {analyzing ? (
                <NinaAnalyzing variant={isSteps ? 'steps' : 'workout'} />
              ) : stepsResult ? (
                <StepsResultView
                  result={stepsResult}
                  onRedo={backToDetails}
                  onConfirm={handleConfirm}
                  saving={saving}
                  error={error}
                />
              ) : result ? (
                <WorkoutResult
                  result={result}
                  title={resultTitle}
                  onRedo={backToDetails}
                  onConfirm={handleConfirm}
                  saving={saving}
                  error={error}
                />
              ) : null}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
