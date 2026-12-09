import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { sql } from '@/lib/db';
import { subDays } from 'date-fns';
import { formatDate } from '@/lib/utils';
import { calorieBalance, exerciseBurnFromLogs, exerciseCreditSettings, waterTargetForDay } from '@/lib/calculations';
import HistoryClient from './HistoryClient';

export default async function HistoryPage() {
  const session = await getSession();
  if (!session?.user) redirect('/login');

  const userId = session.user.id;
  const ninetyDaysAgo = formatDate(subDays(new Date(), 90));

  const [
    [profileData],
    foodData,
    workoutData,
    waterData,
    bodyMetricsData,
    bodyMeasurementsData,
  ] = await Promise.all([
    sql`
      SELECT * FROM users WHERE id = ${userId}
    `,
    sql`
      SELECT log_date, calories, protein, hydration_ml FROM food_logs
      WHERE user_id = ${userId} AND log_date >= ${ninetyDaysAgo} AND calories >= 0
    `,
    sql`
      SELECT log_date, food_name, calories, exercise_source FROM food_logs
      WHERE user_id = ${userId} AND log_date >= ${ninetyDaysAgo} AND calories < 0
    `,
    sql`
      SELECT log_date, amount_ml FROM water_logs
      WHERE user_id = ${userId} AND log_date >= ${ninetyDaysAgo}
    `,
    sql`
      SELECT date, weight, muscle_mass, body_fat, visceral_fat FROM body_metrics
      WHERE user_id = ${userId} ORDER BY date
    `,
    sql`
      SELECT date, waist, neck, hips, chest, right_arm, left_arm, right_thigh, left_thigh
      FROM body_measurements WHERE user_id = ${userId} ORDER BY date
    `,
  ]);

  const profile = {
    targetCalories: profileData?.target_calories ?? 2000,
    targetProtein:  Number(profileData?.target_protein_g ?? 0),
    targetWater:    profileData?.target_water_ml ?? 2500,
    currentWeight:  profileData?.current_weight ? Number(profileData.current_weight) : null,
  };

  // Weight series, last 90 days (ascending by date)
  const weightLogs = bodyMetricsData
    .filter((r) => String(r.date) >= ninetyDaysAgo)
    .map((r) => ({ date: r.date, weight: Number(r.weight) }));

  // Aggregate food by date
  const foodByDate: Record<string, { calories: number; protein: number }> = {};
  const mealWaterByDate: Record<string, number> = {};
  for (const log of foodData) {
    mealWaterByDate[log.log_date] = (mealWaterByDate[log.log_date] ?? 0) + Number(log.hydration_ml ?? 0);
    if (log.calories <= 0) continue;
    if (!foodByDate[log.log_date]) foodByDate[log.log_date] = { calories: 0, protein: 0 };
    foodByDate[log.log_date].calories += log.calories;
    foodByDate[log.log_date].protein  += log.protein ?? 0;
  }

  // Workouts by date (burn and entries, for the balance and the water extra)
  const workoutsByDate: Record<string, Array<{ food_name: string; calories: number; exercise_source: string | null }>> = {};
  for (const w of workoutData) {
    (workoutsByDate[w.log_date] ??= []).push({
      food_name: w.food_name,
      calories: Number(w.calories),
      exercise_source: w.exercise_source ?? null,
    });
  }
  const burnedOn = (date: string) => exerciseBurnFromLogs(workoutsByDate[date] ?? []);
  const creditSettings = exerciseCreditSettings(profileData);

  // calories = eaten; net = eaten − the credited part of the workouts (same as the diary)
  const dailyNutrition = Object.entries(foodByDate)
    .map(([date, d]) => ({
      date,
      calories: Math.round(d.calories),
      net: Math.round(calorieBalance(d.calories, burnedOn(date), null, creditSettings).net),
      protein: Math.round(d.protein),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  // Workout days (unique dates with calorie-burning entries)
  const workoutDays = Object.keys(workoutsByDate).sort();

  // Aggregate water by date: water logs + beverages from meals, against the
  // day's target (base + workout extra)
  const waterByDate: Record<string, number> = {};
  for (const log of waterData) {
    waterByDate[log.log_date] = (waterByDate[log.log_date] ?? 0) + log.amount_ml;
  }
  for (const [date, ml] of Object.entries(mealWaterByDate)) {
    if (ml > 0) waterByDate[date] = (waterByDate[date] ?? 0) + ml;
  }
  const dailyWater = Object.entries(waterByDate)
    .map(([date, total]) => ({
      date,
      total,
      target: waterTargetForDay(profile.targetWater, workoutsByDate[date] ?? []),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  // Body metrics (ascending — first = oldest, last = newest)
  const bodyMetrics = bodyMetricsData.map((r) => ({
    date:         r.date,
    weight:       r.weight       != null ? Number(r.weight)       : null,
    muscle_mass:  r.muscle_mass  != null ? Number(r.muscle_mass)  : null,
    body_fat:     r.body_fat     != null ? Number(r.body_fat)     : null,
    visceral_fat: r.visceral_fat != null ? Number(r.visceral_fat) : null,
  }));

  // Body measurements (ascending — first = oldest, last = newest)
  const bodyMeasurements = bodyMeasurementsData.map((r) => {
    const rArm = r.right_arm != null ? Number(r.right_arm) : null;
    const lArm = r.left_arm  != null ? Number(r.left_arm)  : null;
    const rThigh = r.right_thigh != null ? Number(r.right_thigh) : null;
    const lThigh = r.left_thigh  != null ? Number(r.left_thigh)  : null;
    return {
      date:     r.date,
      waist:    r.waist   != null ? Number(r.waist)   : null,
      neck:     r.neck    != null ? Number(r.neck)    : null,
      hips:     r.hips    != null ? Number(r.hips)    : null,
      chest:    r.chest   != null ? Number(r.chest)   : null,
      avgArm:   rArm != null && lArm != null ? (rArm + lArm) / 2 : (rArm ?? lArm),
      avgThigh: rThigh != null && lThigh != null ? (rThigh + lThigh) / 2 : (rThigh ?? lThigh),
    };
  });

  return (
    <HistoryClient
      profile={profile}
      weightLogs={weightLogs}
      dailyNutrition={dailyNutrition}
      workoutDays={workoutDays}
      dailyWater={dailyWater}
      bodyMetrics={bodyMetrics}
      bodyMeasurements={bodyMeasurements}
    />
  );
}
