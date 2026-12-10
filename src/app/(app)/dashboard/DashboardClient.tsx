'use client';

import { useState, useCallback, useEffect, useEffectEvent, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Scale, Plus, Sparkles, Dumbbell } from 'lucide-react';
import DailySummaryCard from '@/components/dashboard/DailySummaryCard';
import MealsOverview from '@/components/dashboard/MealsOverview';
import WeekStrip from '@/components/dashboard/WeekStrip';
import WaterTracker from '@/components/dashboard/WaterTracker';
import WeightProjectionCard from '@/components/dashboard/WeightProjectionCard';
import RewardsBar from '@/components/rewards/RewardsBar';
import DailyMissions from '@/components/rewards/DailyMissions';
import NextStepCard from '@/components/rewards/NextStepCard';
import RewardsCelebration from '@/components/rewards/RewardsCelebration';
import { dayRecordFromLogs, emptyState, rewardTargets, summarize, type RewardsState } from '@/lib/rewards';
import type { GuideAction } from '@/lib/daily-guide';
import { QUICK_ADD_EVENT, parseQuickAdd, type QuickAddKind } from '@/lib/quick-add';
import type { WeightProjection } from '@/lib/weight-projection';
import { cn, todayISO, suggestMealType } from '@/lib/utils';
import { defaultProteinTarget, exerciseBurnFromLogs, exerciseCreditSettings, waterTargetForDay } from '@/lib/calculations';
import type { FoodLog, MealType, Profile, WaterLogEntry } from '@/types';

// The modals are large (camera, voice, AI flows) and are never visible on the
// first paint, so they are split out of the initial bundle and fetched right
// after hydration instead of delaying the opening of the app.
const AIFoodLogger    = dynamic(() => import('@/components/diary/AIFoodLogger'),    { ssr: false });
const AddWorkoutModal = dynamic(() => import('@/components/diary/AddWorkoutModal'), { ssr: false });
const WeightLogModal  = dynamic(() => import('./WeightLogModal'),                   { ssr: false });

interface DashboardClientProps {
  profile: Profile | null;
  serverDate: string;
  latestWeight: number;
  userId: string;
  initialFoodLogs: FoodLog[];
  initialWaterLogs: WaterLogEntry[];
  weightProjection: WeightProjection | null;
  projectionDays: number;
  /** Rewards state up to yesterday (null if it failed to load). */
  rewardsBase: RewardsState | null;
  todayWeight: number | null;
  /** Opened from the Nina menu on another page (?add=meal|workout). */
  quickAdd?: QuickAddKind | null;
}

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

export default function DashboardClient({
  profile,
  serverDate,
  latestWeight,
  userId,
  initialFoodLogs,
  initialWaterLogs,
  weightProjection,
  projectionDays,
  rewardsBase,
  todayWeight,
  quickAdd = null,
}: DashboardClientProps) {
  const router = useRouter();
  const [foodLogs, setFoodLogs] = useState<FoodLog[]>(initialFoodLogs);
  const [waterLogs, setWaterLogs] = useState<WaterLogEntry[]>(initialWaterLogs);
  const [addFoodOpen, setAddFoodOpen] = useState(quickAdd === 'meal');
  const [defaultMeal, setDefaultMeal] = useState<MealType | null>(
    quickAdd === 'meal' ? suggestMealType(new Date().getHours()) : null
  );
  const [addWorkoutOpen, setAddWorkoutOpen] = useState(quickAdd === 'workout');
  const [weightModalOpen, setWeightModalOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState(serverDate);
  const [loadingDate, setLoadingDate] = useState(false);

  const greetingText = useMemo(() => getGreeting(), []);

  const mealHydrationMl = useMemo(
    () => foodLogs.reduce((s, l) => s + (l.hydration_ml ?? 0), 0),
    [foodLogs]
  );

  useEffect(() => {
    const today = todayISO();
    if (today !== serverDate) {
      // The server date was computed at request time; the client's clock/timezone
      // can disagree (or a day may have rolled over while the page sat cached).
      // Correcting this can only happen after mount, to avoid a hydration mismatch.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedDate(today);
      setLoadingDate(true);
      fetch(`/api/logs?date=${today}`)
        .then((r) => r.json())
        .then((data) => {
          setFoodLogs(data.foodLogs ?? []);
          setWaterLogs(data.waterLogs ?? []);
        })
        .catch(() => { setFoodLogs([]); setWaterLogs([]); })
        .finally(() => setLoadingDate(false));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isToday = selectedDate === todayISO();
  const targetCalories = profile?.target_calories ?? 2000;
  const creditSettings = useMemo(
    () => exerciseCreditSettings(profile),
    [profile],
  );
  const proteinTarget = profile?.target_protein_g ?? defaultProteinTarget({
    weight: profile?.current_weight, heightCm: profile?.height_cm, targetCalories,
  });
  // Base water target plus ~500 ml per hour of the day's workouts.
  const waterTarget = useMemo(
    () => waterTargetForDay(profile?.target_water_ml ?? 2500, foodLogs),
    [profile?.target_water_ml, foodLogs]
  );

  async function navigateTo(date: string) {
    if (date > todayISO()) return;
    setSelectedDate(date);
    setLoadingDate(true);
    try {
      const res = await fetch(`/api/logs?date=${date}`);
      const data = await res.json();
      setFoodLogs(data.foodLogs ?? []);
      setWaterLogs(data.waterLogs ?? []);
    } finally {
      setLoadingDate(false);
    }
  }

  const { workoutBurned, stats } = useMemo(() => {
    const positiveLogs = foodLogs.filter((l) => l.calories > 0);
    const workoutBurned = exerciseBurnFromLogs(foodLogs);
    return {
      workoutBurned,
      stats: {
        calories: positiveLogs.reduce((s, l) => s + l.calories, 0),
        protein:  positiveLogs.reduce((s, l) => s + (l.protein ?? 0), 0),
        carbs:    positiveLogs.reduce((s, l) => s + (l.carbs ?? 0), 0),
        fat:      positiveLogs.reduce((s, l) => s + (l.fat ?? 0), 0),
      },
    };
  }, [foodLogs]);

  const handleFoodAdded = useCallback((log: FoodLog) => {
    setFoodLogs((prev) => [...prev, log]);
  }, []);

  const handleWaterAdded = useCallback((ml: number, createdAt: string) => {
    setWaterLogs((prev) => [...prev, { amount_ml: ml, created_at: createdAt }]);
  }, []);

  const handleAddMeal = useCallback((meal: MealType | null) => {
    setDefaultMeal(meal);
    setAddFoodOpen(true);
  }, []);

  // ── Rewards ──
  // Today's record follows the live logs; while another day is open the last
  // today's record is kept, so level and streak don't jump around.
  const targets = useMemo(() => rewardTargets(profile), [profile]);
  const liveRecord = useMemo(
    () => (isToday ? dayRecordFromLogs(selectedDate, foodLogs, waterLogs, todayWeight) : null),
    [isToday, selectedDate, foodLogs, waterLogs, todayWeight]
  );
  const [todayRecord, setTodayRecord] = useState(
    () => liveRecord ?? dayRecordFromLogs(serverDate, initialFoodLogs, initialWaterLogs, todayWeight)
  );
  if (liveRecord && liveRecord !== todayRecord) setTodayRecord(liveRecord);
  const rewards = useMemo(
    () => summarize(rewardsBase ?? emptyState(), todayRecord, targets),
    [rewardsBase, todayRecord, targets]
  );

  const addWater = useCallback(async (ml: number) => {
    const createdAt = new Date().toISOString();
    const res = await fetch('/api/water', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ amount_ml: ml, log_date: selectedDate }),
    }).catch(() => null);
    if (res?.ok) handleWaterAdded(ml, createdAt);
  }, [selectedDate, handleWaterAdded]);

  const handleGuideAction = useCallback((action: GuideAction) => {
    if (action.kind === 'meal') handleAddMeal(action.meal);
    else if (action.kind === 'workout') setAddWorkoutOpen(true);
    else void addWater(action.ml);
  }, [handleAddMeal, addWater]);

  // ── Nina menu (bottom bar) ──
  // From another page it arrives as ?add=…, already opened by the initial
  // state; drop the parameter without a new server render.
  useEffect(() => {
    if (quickAdd) window.history.replaceState(null, '', window.location.pathname);
  }, [quickAdd]);

  // On this page the bar fires an event instead. Quick adds go to today.
  const openQuickAdd = useEffectEvent((kind: QuickAddKind) => {
    if (!isToday) void navigateTo(todayISO());
    if (kind === 'meal') handleAddMeal(suggestMealType(new Date().getHours()));
    else setAddWorkoutOpen(true);
  });
  useEffect(() => {
    const onQuickAdd = (e: Event) => {
      const kind = parseQuickAdd((e as CustomEvent).detail);
      if (kind) openQuickAdd(kind);
    };
    window.addEventListener(QUICK_ADD_EVENT, onQuickAdd);
    return () => window.removeEventListener(QUICK_ADD_EVENT, onQuickAdd);
  }, []);

  const firstName = profile?.full_name?.split(' ')[0];
  const displayDate = format(new Date(selectedDate + 'T12:00:00'), "EEEE, d 'de' MMMM", { locale: ptBR });
  const suggestedMeal = isToday ? suggestMealType(new Date().getHours()) : null;

  return (
    <div className="flex flex-col gap-4 pt-4 pb-6">

      {/* ── Day picker (first, to switch days quickly) ── */}
      <WeekStrip
        selectedDate={selectedDate}
        today={todayISO()}
        disabled={loadingDate}
        onSelect={navigateTo}
      />

      {/* ── Header ── */}
      <header className="flex items-center justify-between gap-3 px-1">
        <div className="min-w-0">
          <p className="text-[12px] font-medium text-zinc-400 dark:text-zinc-500 first-letter:uppercase">
            {isToday ? displayDate : 'Visualizando histórico'}
          </p>
          <h1 className={cn('font-bold text-zinc-900 dark:text-zinc-50 leading-tight tracking-tight', isToday ? 'text-[22px]' : 'text-[18px]')}>
            {isToday
              ? `${greetingText}${firstName ? `, ${firstName}` : ''}`
              : <span className="inline-block first-letter:uppercase">{displayDate}</span>}
          </h1>
        </div>

        {isToday ? (
          <button
            onClick={() => setWeightModalOpen(true)}
            className="flex-shrink-0 flex items-center gap-2 h-11 pl-2 pr-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800/70 shadow-[0_1px_2px_0_rgb(0,0,0,0.04)] dark:shadow-none hover:border-zinc-300 dark:hover:border-zinc-700 transition-all duration-200 active:scale-95"
            aria-label="Registrar peso"
          >
            <span className="h-7 w-7 rounded-xl bg-violet-50 dark:bg-violet-950/40 flex items-center justify-center">
              <Scale className="w-3.5 h-3.5 text-violet-500" />
            </span>
            <span className="text-left leading-none">
              <span className="block text-[10px] font-medium text-zinc-400 dark:text-zinc-500">Peso</span>
              <span className="block text-[14px] font-bold tabular-nums text-zinc-800 dark:text-zinc-100 mt-0.5">
                {latestWeight.toLocaleString('pt-BR')} kg
              </span>
            </span>
          </button>
        ) : (
          <button
            onClick={() => navigateTo(todayISO())}
            disabled={loadingDate}
            aria-label="Voltar para hoje"
            className="flex-shrink-0 h-11 px-4 rounded-2xl text-[13px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-colors active:scale-95 disabled:opacity-60"
          >
            Hoje
          </button>
        )}
      </header>

      {rewardsBase && <RewardsBar summary={rewards} />}

      <div
        className={cn('stagger flex flex-col gap-4 transition-opacity duration-200', loadingDate && 'opacity-50')}
        style={{ '--stagger-offset': '0.1s' } as React.CSSProperties}
      >
        <DailySummaryCard
          consumed={stats.calories}
          burned={workoutBurned}
          creditSettings={creditSettings}
          target={targetCalories}
          protein={stats.protein}
          carbs={stats.carbs}
          fat={stats.fat}
          tdee={profile?.tdee}
          proteinTarget={proteinTarget}
          isToday={isToday}
        />

        <WaterTracker
          logs={waterLogs}
          target={waterTarget}
          baseTarget={profile?.target_water_ml ?? 2500}
          date={selectedDate}
          onAdded={handleWaterAdded}
          mealHydrationMl={mealHydrationMl}
        />

        {/* Quick actions */}
        <div className="flex gap-2.5">
          <button
            onClick={() => handleAddMeal(suggestedMeal)}
            className="group flex-1 min-w-0 flex items-center gap-3 h-14 pl-2 pr-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/25 transition-all duration-200 active:scale-[0.98]"
          >
            <span className="h-10 w-10 flex-shrink-0 rounded-xl bg-white/15 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </span>
            <span className="flex-1 min-w-0 text-left leading-tight">
              <span className="block text-[14px] font-semibold">Registrar refeição</span>
              <span className="block text-[11px] text-emerald-100/90 truncate">Texto, foto ou voz</span>
            </span>
            <Plus className="w-5 h-5 flex-shrink-0 transition-transform duration-200 group-hover:rotate-90" strokeWidth={2.5} />
          </button>
          <button
            onClick={() => setAddWorkoutOpen(true)}
            className="flex-shrink-0 flex flex-col items-center justify-center gap-0.5 h-14 w-[72px] rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800/70 text-orange-500 shadow-[0_1px_2px_0_rgb(0,0,0,0.04)] dark:shadow-none hover:border-zinc-300 dark:hover:border-zinc-700 transition-all duration-200 active:scale-95"
            aria-label="Registrar treino"
          >
            <Dumbbell className="w-5 h-5" />
            <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-200">Treino</span>
          </button>
        </div>

        {isToday && (
          <NextStepCard userId={userId} record={todayRecord} targets={targets} onAction={handleGuideAction} />
        )}

        {isToday && <DailyMissions summary={rewards} />}

        {isToday && (
          <WeightProjectionCard projection={weightProjection} windowDays={projectionDays} />
        )}

        <MealsOverview
          logs={foodLogs}
          targetCalories={targetCalories}
          suggestedMeal={suggestedMeal}
          onAddMeal={handleAddMeal}
          onAddWorkout={() => setAddWorkoutOpen(true)}
        />

      </div>

      {rewardsBase && <RewardsCelebration userId={userId} summary={rewards} />}

      {/* ── Modals ── */}
      <AIFoodLogger
        open={addFoodOpen}
        onClose={() => setAddFoodOpen(false)}
        userId={userId}
        defaultMeal={defaultMeal}
        date={selectedDate}
        onAdded={handleFoodAdded}
      />
      <AddWorkoutModal
        open={addWorkoutOpen}
        onClose={() => setAddWorkoutOpen(false)}
        userId={userId}
        date={selectedDate}
        onAdded={(log, replacedIds = []) =>
          setFoodLogs((prev) => [...prev.filter((l) => !replacedIds.includes(l.id)), log])
        }
      />
      {isToday && (
        <WeightLogModal
          open={weightModalOpen}
          onClose={() => setWeightModalOpen(false)}
          userId={userId}
          currentWeight={latestWeight}
          onLogged={() => router.refresh()}
        />
      )}
    </div>
  );
}
