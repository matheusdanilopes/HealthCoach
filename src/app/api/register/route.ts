import { NextResponse } from 'next/server';
import { insertInto, sql, updateWhere } from '@/lib/db';
import { parseMotivation, parseTargetWeight, targetWeightError } from '@/lib/goal-weight';
import bcrypt from 'bcryptjs';
import {
  calculateAge,
  calculateTMB,
  calculateTDEE,
  calculateTargetCalories,
  calculateWaterTarget,
} from '@/lib/calculations';

const VALID_ACTIVITY_LEVELS = ['sedentary', 'moderate', 'active'];
const VALID_SEX = ['male', 'female'];

export async function POST(req: Request) {
  try {
    const { email, password, fullName, birthDate, sex, weight, height, activityLevel, targetWeight, motivation } =
      await req.json();

    if (!email || !password || !fullName || !birthDate || !sex || !weight || !height || !activityLevel) {
      return NextResponse.json({ error: 'Todos os campos são obrigatórios.' }, { status: 400 });
    }
    if (typeof password !== 'string' || password.length < 6) {
      return NextResponse.json({ error: 'Senha deve ter pelo menos 6 caracteres.' }, { status: 400 });
    }
    if (!VALID_SEX.includes(sex)) {
      return NextResponse.json({ error: 'Sexo inválido.' }, { status: 400 });
    }
    if (!VALID_ACTIVITY_LEVELS.includes(activityLevel)) {
      return NextResponse.json({ error: 'Nível de atividade inválido.' }, { status: 400 });
    }

    const w = parseFloat(weight);
    const h = parseFloat(height);
    const age = calculateAge(birthDate);

    if (isNaN(w) || w <= 0 || isNaN(h) || h <= 0 || isNaN(age) || age <= 0 || age > 130) {
      return NextResponse.json({ error: 'Dados de perfil inválidos.' }, { status: 400 });
    }

    const goalWeight = parseTargetWeight(targetWeight);
    const goalError = targetWeightError(goalWeight, h);
    if (goalError) return NextResponse.json({ error: goalError }, { status: 400 });

    const [existing] = await sql`SELECT id FROM users WHERE email = ${email}`;

    if (existing) {
      return NextResponse.json({ error: 'Email já cadastrado.' }, { status: 409 });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const tmb = calculateTMB(w, h, age, sex);
    const tdee = calculateTDEE(tmb, activityLevel);
    const targetCal = calculateTargetCalories(tdee, sex);
    const targetWater = calculateWaterTarget(w, h);
    const today = new Date().toISOString().split('T')[0];

    const [newUser] = await insertInto<{ id: string }>('users', {
        email,
        password_hash: passwordHash,
        full_name: fullName,
        birth_date: birthDate,
        sex,
        current_weight: w,
        height_cm: h,
        activity_level: activityLevel,
        tdee,
        target_calories: targetCal,
        target_water_ml: targetWater,
    }, { returning: 'id' });

    if (!newUser?.id) {
      return NextResponse.json({ error: 'Erro interno.' }, { status: 500 });
    }

    // Separate so that creating the account never depends on these columns
    // (db/migrations/006).
    const reason = parseMotivation(motivation);
    if (goalWeight != null || reason) {
      try {
        await updateWhere('users', { target_weight: goalWeight, motivation: reason }, { id: newUser.id });
      } catch (goalErr) {
        console.error('goal update failed (non-fatal):', goalErr instanceof Error ? goalErr.message : goalErr);
      }
    }

    try {
      await insertInto('body_metrics', {
        user_id: newUser.id,
        weight: w,
        date: today,
      }, { onConflict: 'user_id,date' });
    } catch (weightErr) {
      console.error('body_metrics insert failed (non-fatal):', weightErr);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('Register error:', message, err);
    if (message.includes('duplicate key') || message.includes('unique') || message.includes('already exists')) {
      return NextResponse.json({ error: 'Email já cadastrado.' }, { status: 409 });
    }
    if (message.includes('DATABASE_URL') || message.includes('connection') || message.includes('database') || message.includes('relation')) {
      return NextResponse.json({ error: 'Serviço temporariamente indisponível. Tente novamente em instantes.' }, { status: 503 });
    }
    return NextResponse.json({ error: 'Erro interno.' }, { status: 500 });
  }
}
