'use client';

import { useState, useEffect, type ReactNode, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { signOut } from 'next-auth/react';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import {
  LogOut,
  Save,
  Zap,
  Target,
  ShieldCheck,
  ChevronRight,
  Check,
  Download,
  Pencil,
  Calculator,
  RotateCcw,
  Send,
  TrendingDown,
  Flame,
  Watch,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  calculateTMB,
  calculateTDEE,
  calculateTargetCalories,
  calculateAge,
  calculateProteinTarget,
  isFormulaTarget,
  normalizeActivityLevel,
  ACTIVITY_MULTIPLIERS,
  EXERCISE_CREDIT_OPTIONS,
  exerciseCreditSettings,
  type ActivityLevel,
} from '@/lib/calculations';
import {
  DEFAULT_PROJECTION_DAYS,
  MAX_PROJECTION_DAYS,
  MIN_PROJECTION_DAYS,
  normalizeProjectionDays,
} from '@/lib/weight-projection';
import type { Profile } from '@/types';
import HealthSyncCard from '@/components/profile/HealthSyncCard';
import { MAX_MOTIVATION_CHARS } from '@/lib/goal-weight';
import RankingOptInToggle from '@/components/rewards/RankingOptInToggle';

const PROJECTION_PRESETS = [7, 14, 21, 30];

interface ProfileClientProps {
  profile: Profile | null;
  userId: string;
  email: string;
}

const ACTIVITY_OPTIONS = [
  { value: 'sedentary', label: 'Sedentário', desc: 'Trabalho sentado', icon: '🛋️' },
  { value: 'moderate', label: 'Moderado', desc: 'Em pé ou andando', icon: '🚶' },
  { value: 'active', label: 'Ativo', desc: 'Trabalho físico', icon: '🏃' },
];

const MULTIPLIERS: Record<string, number> = ACTIVITY_MULTIPLIERS;

function formulaTmbFor(weight: string, height: string, birthDate: string, sex: 'male' | 'female') {
  const w = parseFloat(weight);
  const h = parseFloat(height);
  if (!w || !h || !birthDate) return null;
  return calculateTMB(w, h, calculateAge(birthDate), sex);
}

// TMB and calorie target each start as automatic or manual, matching how the
// API saves them: custom_tmb holds a manual TMB and a target equal to the
// formula for the TDEE (see calculateTargetCalories) is the automatic one.
function deriveInitialCalcState(profile: Profile | null) {
  const formulaTmb = profile?.sex
    ? formulaTmbFor(String(profile.current_weight ?? ''), String(profile.height_cm ?? ''), profile.birth_date ?? '', profile.sex)
    : null;
  const level = profile?.activity_level;

  let tmb = '';
  let isTmbManual = false;
  if (profile?.custom_tmb != null) {
    tmb = String(profile.custom_tmb);
    isTmbManual = true;
  } else if (profile?.tdee && level && MULTIPLIERS[level]) {
    // Profiles saved before custom_tmb existed: recover the TMB from the TDEE.
    // Threshold > 3 avoids false positives from rounding.
    const reversed = Math.round(profile.tdee / MULTIPLIERS[level]);
    tmb = String(reversed);
    isTmbManual = formulaTmb != null && Math.abs(reversed - formulaTmb) > 3;
  } else if (formulaTmb != null) {
    tmb = String(formulaTmb);
  }

  const target = profile?.target_calories;
  const isMetaManual =
    target != null && !isFormulaTarget(target, profile?.tdee, profile?.sex);

  return { tmb, isTmbManual, meta: target != null ? String(target) : '', isMetaManual };
}

function ModeControls({ manual, onReset }: { manual: boolean; onReset: () => void }) {
  if (!manual) {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/40">
        <Calculator size={8} />
        Automático
      </span>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400 border border-amber-100 dark:border-amber-900/40">
        <Pencil size={8} />
        Manual
      </span>
      <button
        type="button"
        onClick={onReset}
        className="flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors"
      >
        <RotateCcw size={9} />
        Usar automático
      </button>
    </div>
  );
}

function calcInputClass(manual: boolean) {
  return cn(
    'h-11 w-full rounded-xl px-3.5 text-sm tabular-nums transition-all duration-150',
    'focus:outline-none focus:ring-2',
    manual
      ? 'bg-amber-50/50 dark:bg-amber-950/10 border border-amber-200/80 dark:border-amber-800/30 text-zinc-900 dark:text-zinc-100 focus:ring-amber-400/25 focus:border-amber-400/80'
      : 'bg-zinc-50/80 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-700/50 text-zinc-900 dark:text-zinc-100 focus:ring-emerald-500/25 focus:border-emerald-400/80'
  );
}

function SectionCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="bg-white dark:bg-zinc-900/80 border border-zinc-200/60 dark:border-zinc-800/60 rounded-2xl overflow-hidden shadow-[0_2px_8px_0_rgb(0,0,0,0.06)] dark:shadow-none">
      <div className="px-5 py-3.5 border-b border-zinc-50 dark:border-zinc-800/60">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
          {title}
        </p>
      </div>
      <div className="p-5 flex flex-col gap-4">{children}</div>
    </div>
  );
}

export default function ProfileClient({ profile, userId, email }: ProfileClientProps) {
  const router = useRouter();

  // Personal data
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [birthDate, setBirthDate] = useState(profile?.birth_date ?? '');
  const [sex, setSex] = useState<'male' | 'female'>(profile?.sex ?? 'male');

  // Physical metrics
  const [weight, setWeight] = useState(String(profile?.current_weight ?? ''));
  const [height, setHeight] = useState(String(profile?.height_cm ?? ''));
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(
    normalizeActivityLevel(profile?.activity_level)
  );

  // Caloric goals — each value is either automatic (follows the inputs above
  // it) or manual (kept as typed); a manual TMB still drives TDEE and an
  // automatic target, and a manual target doesn't block an automatic TMB.
  const [initialCalc] = useState(() => deriveInitialCalcState(profile));
  const [customTmb, setCustomTmb] = useState(initialCalc.tmb);
  const [isTmbManual, setIsTmbManual] = useState(initialCalc.isTmbManual);
  const [customMeta, setCustomMeta] = useState(initialCalc.meta);
  const [isMetaManual, setIsMetaManual] = useState(initialCalc.isMetaManual);
  const [targetProtein, setTargetProtein] = useState(
    profile?.target_protein_g != null ? String(Math.round(Number(profile.target_protein_g))) : ''
  );

  // Dashboard weight projection window
  const [projectionDays, setProjectionDays] = useState(
    String(normalizeProjectionDays(profile?.projection_days ?? DEFAULT_PROJECTION_DAYS))
  );

  // Share of the workout burn credited back to the day's target, by source
  const [creditEstimated, setCreditEstimated] = useState(() => exerciseCreditSettings(profile).estimatedPct);
  const [creditMeasured, setCreditMeasured] = useState(() => exerciseCreditSettings(profile).measuredPct);

  // UI states
  // Goal weight and reason (only once db/migrations/006 added the columns).
  const hasGoal = !!profile && 'target_weight' in profile;
  const [targetWeight, setTargetWeight] = useState(String(profile?.target_weight ?? ''));
  const [motivation, setMotivation] = useState(profile?.motivation ?? '');
  const [saveError, setSaveError] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<{
    prompt(): Promise<void>;
    userChoice: Promise<{ outcome: string }>;
  } | null>(null);
  const [swStatus, setSwStatus] = useState<string>('');
  const [telegram, setTelegram] = useState<{ connected: boolean; username: string | null } | null>(null);

  useEffect(() => {
    const checkSW = () => {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker
          .getRegistration()
          .then((reg) => setSwStatus(reg ? 'ativo' : 'não registrado'))
          .catch(() => setSwStatus('erro'));
      } else {
        setSwStatus('não suportado');
      }
    };
    checkSW();
    window.addEventListener('sw-registered', checkSW);
    return () => window.removeEventListener('sw-registered', checkSW);
  }, []);

  useEffect(() => {
    fetch('/api/telegram/link')
      .then((r) => r.ok ? r.json() : null)
      .then((d: { connected: boolean; username: string | null } | null) => { if (d) setTelegram(d); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    // window.__pwaInstallEvent is set by a client-only init script; only
    // readable after mount, so it can't be part of the initial render state.
    const stored = (window as { __pwaInstallEvent?: typeof installPrompt }).__pwaInstallEvent;
    if (stored) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setInstallPrompt(stored);
      return;
    }
    function onReady() {
      const e = (window as { __pwaInstallEvent?: typeof installPrompt }).__pwaInstallEvent;
      if (e) setInstallPrompt(e);
    }
    window.addEventListener('pwa-install-ready', onReady);
    return () => window.removeEventListener('pwa-install-ready', onReady);
  }, []);

  // Without the formula inputs, an automatic TMB keeps the last known value.
  const formulaTmb = formulaTmbFor(weight, height, birthDate, sex);
  const tmbValue = isTmbManual ? customTmb : formulaTmb != null ? String(formulaTmb) : initialCalc.tmb;
  const tmbNum = Number(tmbValue);
  const tdeePreview = tmbNum > 0 ? calculateTDEE(tmbNum, activityLevel) : null;
  const formulaMeta = tdeePreview ? calculateTargetCalories(tdeePreview, sex) : null;
  const metaValue = isMetaManual ? customMeta : formulaMeta != null ? String(formulaMeta) : customMeta;
  const metaNum = Number(metaValue);

  function handleTmbChange(value: string) {
    setCustomTmb(value);
    setIsTmbManual(true);
  }

  function handleMetaChange(value: string) {
    setCustomMeta(value);
    setIsMetaManual(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setSaveError(null);
    const res = await fetch('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName,
        birthDate,
        weight,
        height,
        sex,
        activityLevel,
        customTmb: tmbNum > 0 ? tmbNum : null,
        tmbManual: isTmbManual,
        // null lets the API use the automatic target for the TDEE it computes.
        customTargetCalories: isMetaManual && metaNum > 0 ? metaNum : null,
        targetProtein: targetProtein ? Number(targetProtein) : null,
        projectionDays: normalizeProjectionDays(projectionDays),
        exerciseCreditEstimated: creditEstimated,
        exerciseCreditMeasured: creditMeasured,
        ...(hasGoal ? { targetWeight, motivation } : {}),
      }),
    }).catch(() => null);
    setLoading(false);
    if (!res?.ok) {
      const data = await res?.json().catch(() => null);
      setSaveError(data?.error ?? 'Não foi possível salvar. Tente novamente.');
      return;
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
    router.refresh();
  }

  async function handleSignOut() {
    await signOut({ callbackUrl: '/login' });
  }

  const initials = (profile?.full_name ?? email)
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  const weightNum = parseFloat(weight);
  const proteinSuggestion = weightNum > 0 ? calculateProteinTarget(weightNum, parseFloat(height) || null) : null;

  return (
    <div className="flex flex-col gap-4 pt-6 pb-8 animate-fade-in">
      {/* Identity header */}
      <div className="flex items-center gap-4 px-1">
        <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 flex items-center justify-center flex-shrink-0 shadow-md shadow-emerald-600/20">
          <span className="text-lg font-bold text-white tracking-tight">{initials}</span>
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-[18px] font-semibold text-zinc-900 dark:text-zinc-100 leading-tight truncate tracking-tight">
            {profile?.full_name || 'Meu perfil'}
          </h1>
          <p className="text-[13px] text-zinc-400 dark:text-zinc-500 truncate mt-0.5">{email}</p>
        </div>
      </div>

      {/* Stats bar */}
      {(tdeePreview || metaNum || profile?.tdee || profile?.target_calories) ? (
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-100/80 dark:border-amber-900/30 rounded-2xl p-4 shadow-[0_1px_4px_0_rgb(0,0,0,0.04)]">
            <div className="flex items-center gap-1.5 mb-2.5">
              <Zap size={12} className="text-amber-500" />
              <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
                TDEE
              </p>
            </div>
            <p className="text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-100 leading-none tracking-tight">
              {(tdeePreview ?? profile?.tdee ?? 0).toLocaleString('pt-BR')}
            </p>
            <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-1">kcal/dia</p>
          </div>
          <div className="bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100/80 dark:border-emerald-900/30 rounded-2xl p-4 shadow-[0_1px_4px_0_rgb(0,0,0,0.04)]">
            <div className="flex items-center gap-1.5 mb-2.5">
              <Target size={12} className="text-emerald-600 dark:text-emerald-400" />
              <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
                Meta
              </p>
            </div>
            <p className="text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 leading-none tracking-tight">
              {(metaNum || profile?.target_calories || 0).toLocaleString('pt-BR')}
            </p>
            <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-1">kcal/dia</p>
          </div>
        </div>
      ) : null}

      {/* Form */}
      <form onSubmit={handleSave} className="flex flex-col gap-3">
        {/* Dados pessoais */}
        <SectionCard title="Dados pessoais">
          <Input
            label="Nome completo"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
          <Input
            label="Data de nascimento"
            type="date"
            value={birthDate}
            onChange={(e) => setBirthDate(e.target.value)}
          />

          <div className="flex flex-col gap-2.5">
            <label className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-widest">
              Sexo biológico
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { value: 'male', label: 'Masculino', icon: '♂' },
                  { value: 'female', label: 'Feminino', icon: '♀' },
                ] as const
              ).map((opt) => {
                const isSelected = sex === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSex(opt.value)}
                    className={cn(
                      'flex items-center gap-2.5 px-3.5 h-11 rounded-xl border transition-all duration-150 active:scale-[0.97]',
                      isSelected
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-400'
                        : 'bg-zinc-50/80 dark:bg-zinc-800/40 border-zinc-200/80 dark:border-zinc-700/40 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-600'
                    )}
                  >
                    <span className="text-base leading-none">{opt.icon}</span>
                    <span className="text-[13px] font-medium flex-1 text-left">{opt.label}</span>
                    {isSelected && (
                      <Check size={13} className="text-emerald-600 dark:text-emerald-400" strokeWidth={2.5} />
                    )}
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] text-zinc-400 dark:text-zinc-500">Usado no cálculo da TMB (fórmula de Harris-Benedict).</p>
          </div>
        </SectionCard>

        {/* Métricas físicas */}
        <SectionCard title="Métricas físicas">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Peso (kg)"
              type="number"
              step="0.1"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
            />
            <Input
              label="Altura (cm)"
              type="number"
              value={height}
              onChange={(e) => setHeight(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-2.5">
            <label className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-widest">
              Nível de atividade
            </label>
            <div className="grid grid-cols-3 gap-2">
              {ACTIVITY_OPTIONS.map((opt) => {
                const isSelected = activityLevel === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setActivityLevel(opt.value as typeof activityLevel)}
                    className={cn(
                      'flex flex-col items-center gap-2 px-2 py-3 rounded-xl border text-center transition-all duration-150 active:scale-[0.97]',
                      isSelected
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60'
                        : 'bg-zinc-50/80 dark:bg-zinc-800/40 border-zinc-200/80 dark:border-zinc-700/40 hover:border-zinc-300 dark:hover:border-zinc-600'
                    )}
                  >
                    <span className="text-xl leading-none">{opt.icon}</span>
                    <div>
                      <p
                        className={cn(
                          'text-[11px] font-semibold leading-none',
                          isSelected
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-zinc-700 dark:text-zinc-300'
                        )}
                      >
                        {opt.label}
                      </p>
                      <p className="text-[10px] text-zinc-400 dark:text-zinc-500 mt-0.5">{opt.desc}</p>
                    </div>
                    {isSelected && (
                      <div className="h-3.5 w-3.5 rounded-full bg-emerald-600 dark:bg-emerald-500 flex items-center justify-center">
                        <Check size={7} className="text-white" strokeWidth={3} />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] text-zinc-400 dark:text-zinc-500">
              Considere só a rotina, sem os treinos: eles entram no dia pelo registro de treino.
            </p>
          </div>
        </SectionCard>

        {/* Metas calóricas */}
        <SectionCard title="Metas calóricas">
          {/* TMB field */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-widest">
                TMB (kcal/dia)
              </label>
              <ModeControls manual={isTmbManual} onReset={() => setIsTmbManual(false)} />
            </div>

            <input
              type="number"
              value={tmbValue}
              onChange={(e) => handleTmbChange(e.target.value)}
              min={500}
              max={5000}
              className={calcInputClass(isTmbManual)}
            />

            <p className="text-[10px] text-zinc-400 dark:text-zinc-500">
              {isTmbManual
                ? 'Valor manual — não muda com peso, altura ou idade. TDEE e meta continuam sendo calculados a partir dele.'
                : 'Calculado pela fórmula de Harris-Benedict. Edite o campo para definir um valor manual.'}
            </p>
          </div>

          {/* TDEE preview — read-only */}
          {tdeePreview ? (
            <div className="flex items-center justify-between bg-zinc-50/80 dark:bg-zinc-800/40 rounded-xl px-3.5 py-3 border border-zinc-100 dark:border-zinc-700/40">
              <div className="flex items-center gap-2">
                <Zap size={13} className="text-amber-500" />
                <span className="text-[13px] text-zinc-500 dark:text-zinc-400">
                  TDEE calculado
                </span>
              </div>
              <span className="text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                {tdeePreview.toLocaleString('pt-BR')} kcal
              </span>
            </div>
          ) : null}

          {/* Meta calórica */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-widest">
                Meta calórica (kcal/dia)
              </span>
              <ModeControls manual={isMetaManual} onReset={() => setIsMetaManual(false)} />
            </div>
            <input
              type="number"
              value={metaValue}
              onChange={(e) => handleMetaChange(e.target.value)}
              min={1200}
              max={9999}
              className={calcInputClass(isMetaManual)}
            />
            <p className="text-[10px] text-zinc-400 dark:text-zinc-500">
              {isMetaManual
                ? 'Valor manual — não acompanha mudanças no TDEE. Mínimo de 1.200 kcal/dia.'
                : 'TDEE − 500 kcal (mínimo de 1.200). Edite o campo para definir um valor manual.'}
            </p>
          </div>

          {/* Meta de proteína */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-widest">
                Meta de proteína (g/dia)
              </span>
              {proteinSuggestion && String(proteinSuggestion) !== targetProtein && (
                <button
                  type="button"
                  onClick={() => setTargetProtein(String(proteinSuggestion))}
                  className="flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors"
                >
                  <Calculator size={9} />
                  Usar sugestão ({proteinSuggestion} g)
                </button>
              )}
            </div>
            <input
              type="number"
              value={targetProtein}
              onChange={(e) => setTargetProtein(e.target.value)}
              min={20}
              max={400}
              placeholder={proteinSuggestion ? `Sugestão: ${proteinSuggestion}` : 'Ex.: 140'}
              className="h-11 w-full rounded-xl px-3.5 text-sm tabular-nums bg-zinc-50/80 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-700/50 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-400/80 transition-all duration-150"
            />
            <p className="text-[10px] text-zinc-400 dark:text-zinc-500">
              Sugestão de 1,8 g por kg de peso (acima do IMC 25, pelo peso de IMC 25 para a sua altura). Deixe em branco para não acompanhar proteína.
            </p>
          </div>
        </SectionCard>

        {/* Treinos na meta */}
        <SectionCard title="Treinos na meta">
          <div className="flex flex-col gap-4">
            <CreditPicker
              icon={<Flame size={13} className="text-orange-500 dark:text-orange-400" />}
              label="Gasto estimado"
              help="IA, tabela de MET, passos e Treinos IA."
              value={creditEstimated}
              onChange={setCreditEstimated}
            />
            <CreditPicker
              icon={<Watch size={13} className="text-sky-500 dark:text-sky-400" />}
              label="Gasto medido"
              help="Kcal do relógio ou frequência cardíaca média informada."
              value={creditMeasured}
              onChange={setCreditMeasured}
            />
            <p className="text-[10px] text-zinc-400 dark:text-zinc-500">
              Quanto do gasto do treino volta para a meta de calorias do dia. Relógios e estimativas costumam
              exagerar e parte do gasto é compensada no resto do dia; se o peso cair mais devagar que o
              esperado, reduza o percentual.
            </p>
          </div>
        </SectionCard>

        {/* Meta de peso */}
        {hasGoal && (
          <div id="meta" className="scroll-mt-20">
            <SectionCard title="Meta de peso">
              <div className="flex flex-col gap-4">
                <Input
                  label="Peso que você quer alcançar (kg)"
                  type="number"
                  step="0.1"
                  placeholder="Opcional"
                  value={targetWeight}
                  onChange={(e) => setTargetWeight(e.target.value)}
                />
                <Input
                  label="Seu motivo"
                  placeholder="Ex.: brincar com meus filhos sem cansar"
                  value={motivation}
                  onChange={(e) => setMotivation(e.target.value)}
                  maxLength={MAX_MOTIVATION_CHARS}
                />
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Aparece só para você, no início, com a data estimada. A Nina também usa para te apoiar. Não muda a sua meta de calorias.
                </p>
              </div>
            </SectionCard>
          </div>
        )}

        {/* Projeção de peso */}
        <SectionCard title="Projeção de peso">
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center gap-2">
              <TrendingDown size={13} className="text-emerald-600 dark:text-emerald-400" />
              <label
                htmlFor="projection-days"
                className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-widest"
              >
                Analisar os últimos (dias)
              </label>
            </div>
            <div className="grid grid-cols-[repeat(4,minmax(0,1fr))_5rem] gap-2">
              {PROJECTION_PRESETS.map((d) => {
                const isSelected = Number(projectionDays) === d;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setProjectionDays(String(d))}
                    className={cn(
                      'h-11 rounded-xl border text-[13px] font-semibold tabular-nums transition-all duration-150 active:scale-[0.97]',
                      isSelected
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-400'
                        : 'bg-zinc-50/80 dark:bg-zinc-800/40 border-zinc-200/80 dark:border-zinc-700/40 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-600'
                    )}
                  >
                    {d}
                  </button>
                );
              })}
              <input
                id="projection-days"
                type="number"
                inputMode="numeric"
                value={projectionDays}
                onChange={(e) => setProjectionDays(e.target.value)}
                onBlur={() => setProjectionDays(String(normalizeProjectionDays(projectionDays)))}
                min={MIN_PROJECTION_DAYS}
                max={MAX_PROJECTION_DAYS}
                aria-label="Número de dias personalizado"
                className="h-11 w-full rounded-xl px-2 text-center text-sm tabular-nums bg-zinc-50/80 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-700/50 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-400/80 transition-all duration-150"
              />
            </div>
            <p className="text-[10px] text-zinc-400 dark:text-zinc-500">
              O card do início usa as calorias e as pesagens desse período para estimar quanto você deve ganhar
              ou perder na próxima semana. Entre {MIN_PROJECTION_DAYS} e {MAX_PROJECTION_DAYS} dias; períodos maiores
              são mais estáveis, menores reagem mais rápido a mudanças.
            </p>
          </div>
        </SectionCard>

        <Button
          type="submit"
          loading={loading}
          variant={saved ? 'secondary' : 'primary'}
          className="w-full rounded-2xl"
        >
          {saved ? <Check size={14} /> : <Save size={14} />}
          {saved ? 'Salvo com sucesso!' : 'Salvar alterações'}
        </Button>
        {saveError && <p role="alert" className="text-[13px] text-center text-red-600 dark:text-red-400">{saveError}</p>}
      </form>

      {/* Ranking (only once db/migrations/005 added the column) */}
      {profile && 'ranking_opt_in' in profile && (
        <div className="bg-white dark:bg-zinc-900/80 border border-zinc-200/60 dark:border-zinc-800/60 rounded-2xl overflow-hidden shadow-[0_2px_8px_0_rgb(0,0,0,0.06)] dark:shadow-none">
          <div className="px-5 py-3.5 border-b border-zinc-50 dark:border-zinc-800/60 flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
              Ranking
            </p>
            <Link
              href="/ranking"
              className="flex items-center gap-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors"
            >
              Ver ranking
              <ChevronRight size={12} />
            </Link>
          </div>
          <div className="p-5">
            <RankingOptInToggle optIn={profile.ranking_opt_in === true} />
          </div>
        </div>
      )}

      {/* Notificações */}
      <div className="bg-white dark:bg-zinc-900/80 border border-zinc-200/60 dark:border-zinc-800/60 rounded-2xl overflow-hidden shadow-[0_2px_8px_0_rgb(0,0,0,0.06)] dark:shadow-none">
        <div className="px-5 py-3.5 border-b border-zinc-50 dark:border-zinc-800/60 flex items-center justify-between">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
            Notificações
          </p>
          {telegram && (
            <span className={cn(
              'text-[10px] font-medium px-2 py-0.5 rounded-full',
              telegram.connected
                ? 'bg-teal-50 text-teal-600 dark:bg-teal-950/30 dark:text-teal-400'
                : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'
            )}>
              {telegram.connected ? 'Telegram conectado' : 'Desconectado'}
            </span>
          )}
        </div>
        <div className="p-3">
          <Link
            href="/notifications"
            className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors group"
          >
            <div className="h-8 w-8 rounded-lg bg-sky-50 dark:bg-sky-950/30 flex items-center justify-center flex-shrink-0">
              <Send size={14} className="text-sky-500" />
            </div>
            <div className="flex-1 text-left">
              <p className="text-[13px] font-medium text-zinc-700 dark:text-zinc-300">
                {telegram?.connected ? 'Notificações no Telegram' : 'Conectar Telegram'}
              </p>
              <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5">
                {telegram?.connected && telegram.username
                  ? `@${telegram.username} · preferências e histórico`
                  : 'Lembretes, resumos diários e registro de água pelo bot'}
              </p>
            </div>
            <ChevronRight size={13} className="text-zinc-300 dark:text-zinc-600 group-hover:text-zinc-400 transition-colors flex-shrink-0" />
          </Link>
        </div>
      </div>

      <HealthSyncCard />

      {/* Conta */}
      <div className="bg-white dark:bg-zinc-900/80 border border-zinc-200/60 dark:border-zinc-800/60 rounded-2xl overflow-hidden shadow-[0_2px_8px_0_rgb(0,0,0,0.06)] dark:shadow-none">
        <div className="px-5 py-3.5 border-b border-zinc-50 dark:border-zinc-800/60 flex items-center justify-between">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
            Conta
          </p>
          {swStatus && (
            <span
              className={cn(
                'text-[10px] font-medium px-2 py-0.5 rounded-full',
                swStatus === 'ativo'
                  ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400'
                  : 'bg-red-50 text-red-500 dark:bg-red-950/30 dark:text-red-400'
              )}
            >
              SW: {swStatus}
            </span>
          )}
        </div>
        <div className="p-3">
          {installPrompt && (
            <button
              onClick={async () => {
                await installPrompt.prompt();
                const { outcome } = await installPrompt.userChoice;
                if (outcome === 'accepted') {
                  setInstallPrompt(null);
                  (window as { __pwaInstallEvent?: null }).__pwaInstallEvent = null;
                }
              }}
              className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-950/20 transition-colors group"
            >
              <div className="h-8 w-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 flex items-center justify-center flex-shrink-0">
                <Download size={14} className="text-emerald-600 dark:text-emerald-400" />
              </div>
              <span className="text-[13px] font-medium text-emerald-700 dark:text-emerald-400 flex-1 text-left">
                Instalar app
              </span>
              <ChevronRight
                size={13}
                className="text-zinc-300 dark:text-zinc-600 group-hover:text-zinc-400 transition-colors"
              />
            </button>
          )}
          <Link
            href="/admin"
            className="flex items-center gap-3 px-4 py-3.5 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors group"
          >
            <div className="h-8 w-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center flex-shrink-0">
              <ShieldCheck size={14} className="text-zinc-500 dark:text-zinc-400" />
            </div>
            <span className="text-[13px] font-medium text-zinc-700 dark:text-zinc-300 flex-1">
              Gerenciar usuários
            </span>
            <ChevronRight
              size={13}
              className="text-zinc-300 dark:text-zinc-600 group-hover:text-zinc-400 transition-colors"
            />
          </Link>
          <button
            onClick={handleSignOut}
            className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors group"
          >
            <div className="h-8 w-8 rounded-lg bg-red-50 dark:bg-red-950/30 flex items-center justify-center flex-shrink-0">
              <LogOut size={14} className="text-red-500" />
            </div>
            <span className="text-[13px] font-medium text-red-500 dark:text-red-400">
              Sair da conta
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

function CreditPicker({
  icon,
  label,
  help,
  value,
  onChange,
}: {
  icon: ReactNode;
  label: string;
  help: string;
  value: number;
  onChange: (pct: number) => void;
}) {
  return (
    <div className="flex flex-col gap-2" role="radiogroup" aria-label={`${label}: % que volta para a meta`}>
      <div className="flex items-center gap-2">
        {icon}
        <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-widest">
          {label}
        </span>
      </div>
      <div className="grid grid-cols-5 gap-2">
        {EXERCISE_CREDIT_OPTIONS.map((pct) => {
          const isSelected = value === pct;
          return (
            <button
              key={pct}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onChange(pct)}
              className={cn(
                'h-11 rounded-xl border text-[13px] font-semibold tabular-nums transition-all duration-150 active:scale-[0.97]',
                isSelected
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-400'
                  : 'bg-zinc-50/80 dark:bg-zinc-800/40 border-zinc-200/80 dark:border-zinc-700/40 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-600'
              )}
            >
              {pct}%
            </button>
          );
        })}
      </div>
      <p className="text-[10px] text-zinc-400 dark:text-zinc-500">{help}</p>
    </div>
  );
}
