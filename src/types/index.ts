import type { FoodGroup } from '@/lib/food-quality';

export interface Profile {
  id: string;
  full_name: string | null;
  birth_date: string | null;
  sex: 'male' | 'female' | null;
  current_weight: number | null;
  height_cm: number | null;
  activity_level: 'sedentary' | 'moderate' | 'active' | null;
  tdee: number | null;
  custom_tmb?: number | null;
  target_calories: number | null;
  target_protein_g: number | null;
  target_water_ml: number;
  // Days analysed by the dashboard weight projection (NULL = default).
  projection_days?: number | null;
  // % of the workout burn credited back to the day's target (NULL = default).
  exercise_credit_estimated?: number | null;
  exercise_credit_measured?: number | null;
  // Shows up in the ranking between users (opt-in).
  ranking_opt_in?: boolean;
  // Goal weight (kg) and the user's own reason for it, both optional.
  target_weight?: number | null;
  motivation?: string | null;
}

export interface FoodLog {
  id: string;
  user_id: string;
  created_at: string;
  food_name: string;
  meal_type: MealType | 'snack' | null;
  calories: number;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  hydration_ml: number;
  hydration_source: 'meal' | 'manual' | null;
  hydration_confidence: 'high' | 'medium' | 'low' | null;
  // Workouts only (negative calories): where the burn came from. NULL = estimated.
  exercise_source?: 'measured' | 'estimated' | null;
  // Quality (NULL = unknown: old and manual entries).
  fiber?: number | null;
  food_group?: FoodGroup | null;
  ultra_processed?: boolean | null;
}

export interface WaterLog {
  id: string;
  user_id: string;
  log_date: string;
  amount_ml: number;
}

export interface WaterLogEntry {
  id?: string;
  amount_ml: number;
  created_at: string;
}

export interface DailyStats {
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  totalWater: number;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp?: string;
  /** Id gravado em chat_messages (pergunta: gerado pelo app; resposta: pelo servidor). */
  id?: string;
  /** 👍 (1) / 👎 (-1) dado pelo usuário a uma resposta. */
  rating?: 1 | -1 | null;
}

export interface BodyMetrics {
  id: string;
  user_id: string;
  date: string;
  weight: number;
  muscle_mass: number | null;
  body_fat: number | null;
  visceral_fat: number | null;
  created_at: string;
  updated_at: string;
}

export interface BodyMeasurements {
  id: string;
  user_id: string;
  date: string;
  waist: number | null;
  neck: number | null;
  hips: number | null;
  chest: number | null;
  right_arm: number | null;
  left_arm: number | null;
  right_thigh: number | null;
  left_thigh: number | null;
  right_calf: number | null;
  left_calf: number | null;
  created_at: string;
  updated_at: string;
}

export type MealType =
  | 'breakfast'
  | 'morning_snack'
  | 'lunch'
  | 'afternoon_snack'
  | 'dinner'
  | 'supper'
  | 'pre_workout'
  | 'post_workout'
  | 'other';
export type ActivityLevel = 'sedentary' | 'moderate' | 'active';

export type CoachImpact = 'alto' | 'medio' | 'baixo';

export interface CoachAnalysis {
  summary: string;
  score: number | null;
  scoreLabel: string;
  strengths: { title: string; detail: string }[];
  mistakes: { title: string; detail: string; evidence: string }[];
  improvements: { title: string; action: string; impact: CoachImpact }[];
  strategy: {
    headline: string;
    calories: string;
    protein: string;
    training: string;
    habits: string[];
  };
  nextSteps: string[];
  closing: string;
}
