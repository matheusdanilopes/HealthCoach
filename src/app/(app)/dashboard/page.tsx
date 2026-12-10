import { redirect } from 'next/navigation';
import { getSession, getUserRow } from '@/lib/session';
import { sql } from '@/lib/db';
import { brazilToday } from '@/lib/timezone';
import { getLatestWeight } from '@/lib/weight';
import { getWeightProjection } from '@/lib/weight-projection-data';
import { normalizeProjectionDays } from '@/lib/weight-projection';
import { exerciseCreditSettings } from '@/lib/calculations';
import { rewardTargets } from '@/lib/rewards';
import { getRewardsData } from '@/lib/rewards-data';
import { getRankingEntries, isRankingOptIn, rankingAvailable } from '@/lib/ranking-data';
import { parseQuickAdd } from '@/lib/quick-add';
import DashboardClient from './DashboardClient';
import type { FoodLog, WaterLogEntry } from '@/types';

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const session = await getSession();
  if (!session?.user) redirect('/login');

  const today = brazilToday();
  // ?add=meal|workout comes from the Nina menu in the bottom bar.
  const quickAdd = parseQuickAdd((await searchParams).add);
  const userId = session.user.id;

  const [
    profile,
    lastWeight,
    waterData,
    foodData,
  ] = await Promise.all([
    getUserRow(userId),
    getLatestWeight(userId),
    sql`
      SELECT amount_ml, created_at FROM water_logs
      WHERE user_id = ${userId} AND log_date = ${today}
      ORDER BY created_at
    `,
    sql`
      SELECT id, user_id, food_name, meal_type, calories, protein, carbs, fat,
             hydration_ml, hydration_source, hydration_confidence, exercise_source, created_at
      FROM food_logs
      WHERE user_id = ${userId} AND log_date = ${today}
      ORDER BY created_at
    `,
  ]);

  const latestWeight = lastWeight ?? (parseFloat(String(profile?.current_weight ?? 0)) || 0);

  const initialWaterLogs = waterData as WaterLogEntry[];

  const projectionDays = normalizeProjectionDays(profile?.projection_days);
  // These cards are a bonus: a failure here must not take the dashboard down.
  const [weightProjection, rewards, ranking] = await Promise.all([
    getWeightProjection(userId, {
      today,
      windowDays: projectionDays,
      tdee: profile?.tdee ?? null,
      currentWeight: latestWeight || null,
      credit: exerciseCreditSettings(profile),
    }).catch((err) => {
      console.error('[dashboard] weight projection failed:', err instanceof Error ? err.message : err);
      return null;
    }),
    getRewardsData(userId, today, rewardTargets(profile)).catch((err) => {
      console.error('[dashboard] rewards failed:', err instanceof Error ? err.message : err);
      return null;
    }),
    rankingAvailable(profile)
      ? getRankingEntries(today).catch((err) => {
          console.error('[dashboard] ranking failed:', err instanceof Error ? err.message : err);
          return null;
        })
      : null,
  ]);

  return (
    <DashboardClient
      profile={profile}
      serverDate={today}
      latestWeight={latestWeight}
      userId={userId}
      initialFoodLogs={foodData as FoodLog[]}
      initialWaterLogs={initialWaterLogs}
      weightProjection={weightProjection}
      projectionDays={projectionDays}
      rewardsBase={rewards?.base ?? null}
      todayWeight={rewards?.today.weight ?? null}
      ranking={ranking}
      rankingOptIn={isRankingOptIn(profile)}
      quickAdd={quickAdd}
    />
  );
}
