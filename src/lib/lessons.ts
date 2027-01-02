// One-minute lessons: general education on eating and habits, no prescriptions.

export interface Lesson {
  id: string;
  emoji: string;
  title: string;
  /** Short paragraphs, about a minute of reading. */
  body: string[];
  /** One thing to try today. */
  tryIt: string;
}

export const LESSONS: Lesson[] = [
  { id: 'deficit', emoji: '⚖️', title: 'O que faz o peso mudar', body: [
    'O peso muda quando, ao longo de semanas, você come menos ou mais energia do que gasta. Nenhum alimento sozinho engorda ou emagrece.',
    'Um déficit pequeno é mais fácil de manter do que um corte grande. Quem corta demais costuma sentir mais fome, perder músculo e desistir.',
  ], tryIt: 'Olhe a média da semana em vez do número de um único dia.' },
  { id: 'scale', emoji: '📈', title: 'Por que a balança sobe de um dia para o outro', body: [
    'Variar de 1 a 2 kg entre dias é normal: sal, carboidrato, intestino, sono e ciclo menstrual mudam a água do corpo.',
    'Para ganhar 1 kg de gordura em um dia seria preciso comer cerca de 7.700 kcal além do que você gasta. Quase sempre é água.',
  ], tryIt: 'Pese-se nas mesmas condições e compare semanas, não dias.' },
  { id: 'protein', emoji: '🍳', title: 'Proteína segura a fome', body: [
    'Entre os nutrientes, a proteína é a que mais sacia. Ela também ajuda a preservar músculo enquanto você emagrece.',
    'Distribuir ao longo do dia costuma funcionar melhor do que concentrar tudo no jantar.',
  ], tryIt: 'Inclua ovo, iogurte natural, queijo, frango, peixe ou feijão na próxima refeição.' },
  { id: 'fiber', emoji: '🥦', title: 'Fibra: volume que sacia', body: [
    'Verduras, legumes, frutas com casca, feijões e grãos integrais ocupam espaço no prato com poucas calorias e demoram mais para digerir.',
    'A referência para adultos é de pelo menos 25 g por dia. Aumente aos poucos e beba água, para o intestino se adaptar.',
  ], tryIt: 'Comece o almoço pela salada ou some uma fruta com casca ao lanche.' },
  { id: 'plate', emoji: '🍽️', title: 'O prato que dispensa balança', body: [
    'Metade do prato com verduras e legumes, um quarto com proteína e um quarto com arroz, massa, batata ou outro carboidrato.',
    'Não precisa ser perfeito. É um ponto de partida que funciona em casa, no restaurante por quilo e na casa da avó.',
  ], tryIt: 'Monte a próxima refeição principal nessas proporções.' },
  { id: 'oil', emoji: '🫒', title: 'As calorias que não aparecem', body: [
    'Uma colher de sopa de óleo ou azeite tem cerca de 110 kcal. Óleo bom continua sendo óleo.',
    'Molhos, maionese, açúcar no café e a beliscada enquanto cozinha também somam. Não precisa cortar, só enxergar.',
  ], tryIt: 'Meça o óleo com uma colher uma vez, só para conhecer o seu padrão.' },
  { id: 'liquid', emoji: '🥤', title: 'Bebidas contam, mas quase não saciam', body: [
    'Refrigerante, suco, cerveja e café adoçado trazem calorias sem matar a fome do mesmo jeito que a comida.',
    'O suco tem o açúcar de várias frutas e perde boa parte da fibra. A fruta inteira sacia mais.',
  ], tryIt: 'Troque uma bebida adoçada de hoje por água com gás e limão.' },
  { id: 'hunger', emoji: '🔎', title: 'Fome ou vontade?', body: [
    'A fome física cresce aos poucos e aceita várias comidas. A vontade chega de repente e costuma pedir algo específico.',
    'As duas são normais. Reconhecer qual é já muda a escolha, sem precisar proibir nada.',
  ], tryIt: 'Antes do próximo lanche, dê uma nota de 1 a 3 para a sua fome.' },
  { id: 'emotion', emoji: '🫶', title: 'Comer por emoção não é fraqueza', body: [
    'Comida conforta, e todo mundo usa esse recurso às vezes. Ele só vira problema quando é o único.',
    'Ter outras opções prontas ajuda: uma caminhada curta, um banho, uma mensagem para alguém. Se isso pesa na sua vida, um psicólogo ou nutricionista pode ajudar.',
  ], tryIt: 'Anote duas coisas que te acalmam e não envolvem comida.' },
  { id: 'slow', emoji: '⏱️', title: 'Comer devagar ajuda', body: [
    'Os sinais de saciedade levam uns 15 a 20 minutos para chegar com clareza. Comendo rápido, você passa do ponto antes de perceber.',
    'Descansar os talheres e conversar já diminui o ritmo.',
  ], tryIt: 'Na próxima refeição, espere 10 minutos antes de repetir.' },
  { id: 'sleep', emoji: '😴', title: 'Dormir mal dá fome', body: [
    'Noites curtas aumentam o apetite, principalmente por comida calórica, e diminuem a disposição para se mexer.',
    'Se a semana está difícil, cuidar do sono pode render mais do que apertar a dieta.',
  ], tryIt: 'Escolha um horário para largar o celular hoje à noite.' },
  { id: 'ultra', emoji: '📦', title: 'Como reconhecer um ultraprocessado', body: [
    'Olhe a lista de ingredientes: se tem vários nomes que você não usaria na cozinha, como aromatizantes, emulsificantes e corantes, provavelmente é.',
    'Eles são fáceis de comer rápido e em excesso. Reduzir aos poucos funciona melhor do que proibir.',
  ], tryIt: 'Leia o rótulo de um item que você compra toda semana.' },
  { id: 'weekend', emoji: '🎉', title: 'Fim de semana sem recomeçar na segunda', body: [
    'Dois dias muito acima podem anular cinco dias de déficit. Mas um almoço em família não estraga nada.',
    'Escolha o que vale mais a pena, aproveite e siga a refeição seguinte normalmente, sem compensar com jejum.',
  ], tryIt: 'Decida antes qual é o ponto alto do próximo evento e aproveite esse.' },
  { id: 'slip', emoji: '🌱', title: 'Saiu do plano? Continue', body: [
    'O que define o resultado é a média das semanas. Uma refeição fora do plano é só uma refeição.',
    'O pensamento "já estraguei tudo" costuma custar mais do que o deslize. Registrar mesmo assim mantém você no caminho.',
  ], tryIt: 'Registre a próxima refeição como ela for, sem julgamento.' },
  { id: 'strength', emoji: '🏋️', title: 'Músculo também conta', body: [
    'Ao emagrecer, parte do peso perdido pode ser músculo. Treino de força e proteína reduzem essa perda.',
    'Não precisa de academia: agachar, empurrar e puxar com o peso do corpo, de duas a três vezes por semana, já é um começo.',
  ], tryIt: 'Faça duas séries de agachamento ou de sentar e levantar da cadeira.' },
  { id: 'plateau', emoji: '🪜', title: 'O peso parou. E agora?', body: [
    'Um corpo mais leve gasta menos energia, então o ritmo diminui com o tempo. Isso é esperado.',
    'Antes de cortar mais, confira os registros, o sono e os passos por duas ou três semanas. As medidas do corpo às vezes mudam antes da balança.',
  ], tryIt: 'Tire a medida da cintura hoje para comparar daqui a um mês.' },
];

/** Lesson of the day: changes daily, skipping what was already read. */
export function lessonOfDay(date: string, read: string[]): Lesson | null {
  const unread = LESSONS.filter((l) => !read.includes(l.id));
  if (unread.length === 0) return null;
  return unread[Math.floor(Date.parse(date) / 86_400_000) % unread.length];
}
