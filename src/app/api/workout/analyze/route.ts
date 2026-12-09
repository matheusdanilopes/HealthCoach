import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { sql } from '@/lib/db';
import { AIParseError, aiErrorResponse, generateJSON } from '@/lib/ai';
import { calculateAge, netExerciseKcal } from '@/lib/calculations';
import { buildWorkoutFacts, confidenceFromRange, normalizeRange, type Sex } from '@/lib/workout-analysis';
import { getFormat, getWorkoutType } from '@/lib/workout-types';

const SYSTEM = `Você é um especialista em ciências do esporte e metabolismo energético. Estime o gasto calórico com rigor científico e de forma CONSISTENTE: os mesmos dados devem sempre gerar o mesmo resultado.

FÓRMULA BASE: kcal = MET × peso_kg × duração_horas
O servidor já informa quanto vale 1 MET nesta duração e os demais cálculos (FC máxima, zona de FC, estimativa pela FC, velocidade, MET pelo ritmo, coerência do RPE). Use esses valores como FATOS — não recalcule.

COMO CHEGAR NO VALOR:
1. Escolha o MET pela tabela abaixo conforme modalidade, formato e intensidade.
2. Se houver MET pelo ritmo (corrida, caminhada, ciclismo, natação, remo), ele prevalece sobre a tabela.
3. Se houver estimativa pela FC coerente com o MET (diferença ≤ 25%), use a média das duas.
4. Se houver kcal do smartwatch, o resultado final deve ficar a ±20% desse valor.
5. Seja CONSERVADOR: na dúvida, prefira o MET menor. Nunca assuma intensidade máxima sem evidência.
6. Use o FORMATO informado (ex.: dupla, aparelho, esteira, sparring) para escolher a linha exata da tabela.
7. Sem intensidade declarada: deduza pela zona de FC, pelo RPE ou pelas kcal do smartwatch; sem nenhum deles, use a intensidade moderada da modalidade.

ESCALAS:
- RPE: 1-3 leve | 4-6 moderado | 7-8 intenso | 9-10 máximo. Diferença de 1 nível entre RPE e intensidade declarada é normal e NÃO é contradição.
- Zona de FC (% da FC máxima): < 60 leve | 60-75 moderada | 75-85 intensa | > 85 muito intensa.

METs (tabela ACSM conservadora; já consideram as pausas típicas — não aplique redução adicional):
- Caminhada leve: 2.5 | moderada: 3.5 | rápida: 4.5 | trilha: 6.0 (com mochila/subidas fortes: 7.0)
- Corrida: 7.0 (8 km/h) a 11.5 (12 km/h) — interpole pela velocidade/intensidade; trilha: +10% sobre a rua
- Ciclismo leve: 4.0 | moderado: 6.8 | intenso: 9.5 (pela velocidade: < 16 km/h 4.0 | 16-19 6.8 | 19-22 8.0 | 22-25 10.0 | > 25 12.0) | mountain bike: 8.5
- Bike indoor / spinning: leve 4.5 | moderada 6.8 | intensa 8.5
- Natação: crawl leve 5.8 | moderado 7.0 | intenso 8.3 | peito 5.3 | costas 4.8 (o MET pelo ritmo prevalece)
- Hidroginástica: 5.3
- Elíptico: leve 4.0 | moderado 5.0 | intenso 6.5
- Remo ergômetro: leve 4.8 | moderado 7.0 | intenso 8.5 | barco/caiaque recreativo: 5.0
- Escada (simulador): leve 4.0 | moderada 6.0 | intensa 8.8
- Pular corda: moderado 8.0 | intenso 11.0
- Musculação: leve 3.5 | moderada 5.0 | intensa 6.0 (NÃO ultrapasse 6.5 sem evidência)
- HIIT: 8.0-12.0 conforme intensidade real
- Crossfit: leve 5.0 | moderado 6.5 | intenso 8.0
- Funcional: 5.0-7.5
- Calistenia: leve 3.5 | moderada 4.5 | intensa 8.0
- Lutas: treino técnico 5.3 | saco/manopla 5.5-7.0 | sparring/rola 7.8
- Cardio (geral): 5.0-8.0
- Esportes: 6.0-8.0
- Tênis: dupla recreativo leve 4.5 | dupla recreativo moderado 5.5 | simples recreativo moderado 6.5 | simples competitivo intenso 7.3. NUNCA MET > 7.5 em tênis recreativo.
- Pilates: solo leve 2.8 | solo moderado 3.2 | aparelho/reformer leve 3.5 | aparelho/reformer moderado 4.2. NUNCA equipare pilates a HIIT ou cardio intenso.
- Beach tennis / padel: aula 4.5 | jogo recreativo 5.5 | jogo intenso 6.5
- Squash: recreativo 7.3 | competitivo 9.0
- Futebol: treino 6.0 | pelada 7.0 | jogo competitivo 9.0
- Vôlei: quadra recreativo 3.0 | quadra competitivo 4.0 | praia/areia 7.0
- Basquete: recreativo 6.0 | jogo competitivo 8.0
- Yoga: hatha/suave 2.5 | vinyasa/power 4.0
- Alongamento / mobilidade: 2.3
- Dança: salão 3.0 | zumba/fitdance 6.0 | ballet/jazz 5.0

FAIXA DE INCERTEZA (caloriesMin / caloriesMax):
A largura da faixa reflete a QUALIDADE dos dados, não a quantidade de campos preenchidos. Escolha a primeira situação que se aplica:
- ±7-9%: há dado medido (estimativa pela FC ou kcal do smartwatch) coerente com o MET, ou MET pelo ritmo.
- ±9-10%: atividade bem especificada — modalidade com MET tabelado + formato ou contexto (ex.: tênis simples recreativo, pilates no aparelho, musculação com carga informada, ciclismo com velocidade) + intensidade declarada + RPE coerente.
- ±12-15%: modalidade com MET tabelado e intensidade declarada, mas sem formato/contexto ou sem RPE.
- ±16-20%: tipo genérico (outro esporte, cardio geral, funcional, outro) sem detalhes na descrição.
- ±25-35%: dados contraditórios (o servidor sinaliza com "Atenção" ou "contradiz") ou descrição vaga.
estimatedCalories deve ficar dentro da faixa.

Retorne SOMENTE JSON válido sem markdown, sem texto adicional:
{"estimatedCalories":420,"caloriesMin":380,"caloriesMax":460,"intensity":"moderada","trainingLoad":"moderada","metValue":5.5,"summary":"Descrição objetiva em até 80 caracteres"}

Campos obrigatórios:
- estimatedCalories: inteiro positivo realista
- caloriesMin, caloriesMax: inteiros positivos, faixa conforme as regras acima
- intensity: "baixa" | "moderada" | "alta" | "muito alta"
- trainingLoad: "leve" | "moderada" | "alta" | "muito alta"
- metValue: decimal com 1 casa (ex: 5.5) — o MET efetivo usado
- summary: frase curta descritiva (máx 80 chars). NUNCA use aspas duplas (") dentro do texto do summary — isso quebra o JSON. Não use nenhum tipo de aspas para dar ênfase a palavras.`;

// Last-resort recovery for when the model's JSON is well-formed enough to be
// obviously the right shape but fails strict JSON.parse — most commonly an
// unescaped double quote inside the free-text "summary" field. Since the
// schema is fixed and flat, each field can be pulled out with a targeted
// regex instead of giving up and surfacing a parse error to the user.
function recoverWorkoutFields(raw: string): Record<string, unknown> | null {
  const numberField = (key: string): number | undefined => {
    const m = raw.match(new RegExp(`"${key}"\\s*:\\s*(-?\\d+(?:\\.\\d+)?)`));
    return m ? Number(m[1]) : undefined;
  };
  const enumField = (key: string): string | undefined => {
    const m = raw.match(new RegExp(`"${key}"\\s*:\\s*"([^"]*)"`));
    return m ? m[1] : undefined;
  };

  const estimatedCalories = numberField('estimatedCalories');
  if (estimatedCalories === undefined) return null;

  // Grab everything between the opening quote and the last quote before the
  // object closes, rather than stopping at the first (possibly inner) quote.
  const summaryMatch = raw.match(/"summary"\s*:\s*"([\s\S]*)"\s*\}/);

  return {
    estimatedCalories,
    intensity: enumField('intensity') ?? 'moderada',
    trainingLoad: enumField('trainingLoad') ?? 'moderada',
    caloriesMin: numberField('caloriesMin'),
    caloriesMax: numberField('caloriesMax'),
    metValue: numberField('metValue') ?? 0,
    summary: summaryMatch ? summaryMatch[1].trim() : '',
  };
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: 'Não foi possível ler a requisição. Tente novamente.' },
        { status: 400 }
      );
    }

    const durationMinutes = Number(body.durationMinutes);
    if (!Number.isFinite(durationMinutes) || durationMinutes <= 0 || durationMinutes > 600) {
      return NextResponse.json({ error: 'Duração do treino inválida.' }, { status: 400 });
    }

    // Números fora da faixa plausível são ignorados em vez de enviados à IA.
    const num = (v: unknown, max: number) => {
      const n = Number(v);
      return Number.isFinite(n) && n > 0 && n <= max ? n : undefined;
    };
    const text = (v: unknown, max: number) =>
      typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined;

    const typeDef = getWorkoutType(typeof body.workoutType === 'string' ? body.workoutType : undefined);
    const workoutType = typeDef?.value ?? text(body.workoutType, 40);
    const format = getFormat(typeDef, typeof body.format === 'string' ? body.format : undefined);
    const description = text(body.description, 300);
    const intensity = text(body.intensity, 20);
    const heartRate = num(body.heartRate, 230);
    const distanceKm = num(body.distanceKm, 300);
    const inclinePct = num(body.inclinePct, 25);
    const exerciseCount = num(body.exerciseCount, 40);
    const totalSets = num(body.totalSets, 150);
    const restStyle = body.restStyle === 'curto' || body.restStyle === 'longo' ? body.restStyle : undefined;
    const rpe = num(body.rpe, 10);
    const loadKg = num(body.loadKg, 100_000);
    const rawWatchKcal = num(body.smartwatchKcal, 10_000);
    const watchKind: 'total' | 'active' = body.smartwatchKind === 'active' ? 'active' : 'total';
    const direct = body.mode === 'direct';

    if (direct && !rawWatchKcal) {
      return NextResponse.json({ error: 'Informe as kcal do smartwatch.' }, { status: 400 });
    }

    const [[profile], [bodyMetrics]] = await Promise.all([
      sql`SELECT current_weight, sex, birth_date, height_cm FROM users WHERE id = ${session.user.id}`,
      sql`
        SELECT weight, body_fat, muscle_mass FROM body_metrics
        WHERE user_id = ${session.user.id} ORDER BY date DESC LIMIT 1
      `,
    ]);

    const weight = Number(bodyMetrics?.weight ?? profile?.current_weight ?? 75);
    // 1 MET ≈ 1 kcal/kg/h: o repouso que a TMB já conta.
    const restingKcal = Math.round(weight * (durationMinutes / 60));
    // O relógio mostra o total (com repouso) ou só as ativas; a conta usa o total.
    const smartwatchKcal = rawWatchKcal
      ? Math.round(watchKind === 'active' ? rawWatchKcal + restingKcal : rawWatchKcal)
      : undefined;

    if (direct && smartwatchKcal) {
      const perMin = smartwatchKcal / durationMinutes;
      if (perMin > 22) {
        return NextResponse.json(
          { error: `${rawWatchKcal} kcal em ${durationMinutes} min é improvável. Confira o valor e a duração.` },
          { status: 422 }
        );
      }
      const estimated = netExerciseKcal(smartwatchKcal, weight, durationMinutes);
      if (estimated <= 0) {
        return NextResponse.json(
          {
            error: watchKind === 'total'
              ? 'O total do relógio ficou abaixo do gasto de repouso. Se o valor for só das kcal ativas, marque "Ativas".'
              : 'O gasto informado ficou abaixo do metabolismo de repouso. Confira o valor e a duração.',
          },
          { status: 422 }
        );
      }
      const met = Math.round((smartwatchKcal / (weight * (durationMinutes / 60))) * 10) / 10;
      return NextResponse.json({
        source: 'smartwatch',
        exerciseSource: 'measured',
        estimatedCalories: estimated,
        grossCalories: smartwatchKcal,
        restingCalories: smartwatchKcal - estimated,
        caloriesMin: null,
        caloriesMax: null,
        intensity: met < 3 ? 'baixa' : met < 6 ? 'moderada' : met < 9 ? 'alta' : 'muito alta',
        trainingLoad: met < 3 ? 'leve' : met < 6 ? 'moderada' : met < 9 ? 'alta' : 'muito alta',
        confidence: 'alta',
        metValue: met,
        summary: watchKind === 'active'
          ? `Kcal ativas do smartwatch (${rawWatchKcal} kcal), sem estimativa da IA.`
          : `Total do smartwatch (${rawWatchKcal} kcal), sem estimativa da IA.`,
      });
    }

    const lines: string[] = ['Dados do treino:'];
    if (typeDef)                    lines.push(`- Modalidade: ${typeDef.label}`);
    else if (workoutType)           lines.push(`- Tipo: ${workoutType}`);
    if (format)                     lines.push(`- Formato: ${format.label}`);
    if (description)                lines.push(`- Descrição livre: ${description}`);
    lines.push(`- Intensidade declarada: ${intensity ?? 'não informada'}`);
    lines.push(`- Duração: ${durationMinutes} minutos`);
    if (distanceKm)                 lines.push(`- Distância: ${distanceKm} km`);
    if (inclinePct)                 lines.push(`- Inclinação da esteira: ${inclinePct}%`);
    if (exerciseCount)              lines.push(`- Exercícios: ${exerciseCount}`);
    if (totalSets)                  lines.push(`- Séries totais: ${totalSets}`);
    if (heartRate)                  lines.push(`- FC média: ${heartRate} bpm`);
    if (loadKg)                     lines.push(`- Carga total movimentada: ${loadKg} kg`);
    if (rpe)                        lines.push(`- Esforço percebido (RPE): ${rpe}/10`);
    if (smartwatchKcal) {
      lines.push(
        watchKind === 'active'
          ? `- Kcal smartwatch (âncora): ${smartwatchKcal} kcal totais (${rawWatchKcal} ativas + ${restingKcal} de repouso)`
          : `- Kcal smartwatch (âncora): ${smartwatchKcal} kcal totais`
      );
    }

    const age = profile?.birth_date ? calculateAge(String(profile.birth_date)) : undefined;
    const sex: Sex | undefined =
      profile?.sex === 'male' || profile?.sex === 'female' ? profile.sex : undefined;

    lines.push('');
    lines.push('Perfil do usuário:');
    lines.push(`- Peso: ${weight} kg`);
    if (sex)                        lines.push(`- Sexo: ${sex === 'male' ? 'masculino' : 'feminino'}`);
    if (age && age > 0)             lines.push(`- Idade: ${age} anos`);
    if (profile?.height_cm)         lines.push(`- Altura: ${profile.height_cm} cm`);
    if (bodyMetrics?.body_fat)      lines.push(`- Gordura corporal: ${bodyMetrics.body_fat}%`);
    if (bodyMetrics?.muscle_mass)   lines.push(`- Massa muscular: ${bodyMetrics.muscle_mass} kg`);

    const facts = buildWorkoutFacts({
      workoutType,
      format: format?.value,
      intensity,
      minutes: durationMinutes,
      heartRate,
      distanceKm,
      inclinePct,
      exerciseCount,
      totalSets,
      restStyle,
      rpe,
      smartwatchKcal,
      weightKg: weight,
      age: age && age > 0 ? age : undefined,
      sex,
    });

    lines.push('');
    lines.push('Cálculos do servidor (fatos — não recalcule):');
    lines.push(...facts.lines);

    const prompt = lines.join('\n');

    const toPositive = (v: unknown) => {
      const n = Number(v);
      return Number.isFinite(n) && n > 0 ? n : 0;
    };

    let data: Record<string, unknown>;
    try {
      data = await generateJSON({
        label: 'workout-analyze',
        system: SYSTEM,
        parts: [{ text: prompt }],
        // The JSON payload itself is small (~150 tokens), but newer models can
        // spend part of the output budget on hidden reasoning before writing
        // it — a tight budget truncates the JSON mid-object.
        maxOutputTokens: 800,
        temperature: 0.15,
        validate: (d) => toPositive(d.estimatedCalories) > 0,
      });
    } catch (err) {
      if (!(err instanceof AIParseError)) throw err;
      const recovered = err.raws.map(recoverWorkoutFields).find((r) => r !== null);
      if (!recovered) {
        return NextResponse.json(
          { error: 'Não foi possível interpretar a resposta da IA. Tente novamente.' },
          { status: 500 }
        );
      }
      data = recovered;
    }

    if (!toPositive(data.estimatedCalories)) {
      return NextResponse.json(
        { error: 'A IA não conseguiu estimar o gasto deste treino. Tente novamente.' },
        { status: 500 }
      );
    }
    data.estimatedCalories = Math.round(toPositive(data.estimatedCalories));
    data.metValue = Math.round(toPositive(data.metValue) * 10) / 10;
    data.summary = typeof data.summary === 'string' ? data.summary.slice(0, 120) : '';

    // A confiança sai da largura da faixa de incerteza, não da opinião do
    // modelo — e contradições detectadas aqui impedem que ela seja alta.
    const gross = data.estimatedCalories as number;
    const range = normalizeRange(gross, data.caloriesMin, data.caloriesMax);

    // A tabela de METs dá o gasto bruto, que inclui o metabolismo de repouso
    // (1 MET) já contado na TMB. O diário recebe só o gasto líquido do treino.
    const toNet = (kcal: number) => netExerciseKcal(kcal, weight, durationMinutes);
    const estimated = toNet(gross);
    if (estimated <= 0) {
      return NextResponse.json(
        { error: 'O gasto deste treino ficou abaixo do metabolismo de repouso. Confira a duração e a intensidade.' },
        { status: 422 }
      );
    }

    return NextResponse.json({
      source: 'ai',
      // Relógio ou FC média ancoram a estimativa: conta como gasto medido,
      // que tem um crédito próprio na meta do dia (Perfil).
      exerciseSource: smartwatchKcal || heartRate ? 'measured' : 'estimated',
      estimatedCalories: estimated,
      grossCalories: gross,
      restingCalories: gross - estimated,
      caloriesMin: range ? toNet(range.min) : null,
      caloriesMax: range ? toNet(range.max) : null,
      intensity: typeof data.intensity === 'string' ? data.intensity : 'moderada',
      trainingLoad: typeof data.trainingLoad === 'string' ? data.trainingLoad : 'moderada',
      confidence: confidenceFromRange(gross, range, facts.contradictions),
      metValue: data.metValue,
      summary: data.summary,
    });
  } catch (err) {
    return aiErrorResponse(err, 'workout-analyze', 'Erro ao analisar o treino. Tente novamente.');
  }
}
