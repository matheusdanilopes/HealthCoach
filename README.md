This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Banco de dados (Neon)

O app usa Postgres no [Neon](https://neon.tech) via `@neondatabase/serverless` (`src/lib/db.ts`), configurado pela variável `DATABASE_URL`.

- Schema completo: `db/schema.sql` (equivale às migrations 001–018 de `supabase/migrations`, que ficam só como histórico).
- Alterações em bancos já existentes: `db/migrations/` (rodar em ordem; cada arquivo diz se roda antes ou depois do deploy).
- Peso: todo registro (dashboard e Pesagem) vai para `body_metrics`, um por dia.
- Análise de dados: a view `daily_summary` dá uma linha por usuário e dia (kcal, macros, gasto em treino, água manual + refeições, treinos, peso e composição). As colunas têm `COMMENT ON` com as convenções, como a de que `food_logs.calories` negativo é treino.
- O Supabase continua sendo usado apenas como agendador (`pg_cron` + `pg_net` chamando as rotas do app, ver abaixo); ele não guarda mais dados do app.

## IA (Gemini)

- Modelo: `gemini-3.8-flash` em todas as chamadas (chat, análise de alimentos e treinos, planos, coach). A variável `GEMINI_MODEL` troca sem mudar código — por exemplo `GEMINI_MODEL=gemini-3.5-flash` para voltar ao anterior. Na família 3 o app usa `thinkingLevel` (padrão `low`) e não fixa temperatura; o Groq continua como reserva.
- Chat do Coach (`/api/chat`): responde em streaming (SSE) com um `ping` a cada 8 s. O turno roda até o fim e grava a pergunta e a resposta em `chat_messages` mesmo se o celular derrubar a conexão; o app busca a resposta em `/api/chat/history` quando isso acontece.
- Cada resposta guarda em `chat_messages.meta` o modelo, tokens, rodadas, tempo e o que a ferramenta `log_food` gravou. 👍/👎 (com comentário opcional no 👎) ficam em `rating`/`rating_comment` (`/api/chat/feedback`). Para revisar as negativas:

  ```sql
  SELECT q.content AS pergunta, a.content AS resposta, a.rating_comment, a.meta
    FROM chat_messages a
    JOIN LATERAL (SELECT content FROM chat_messages u
                   WHERE u.conversation_id = a.conversation_id AND u.role = 'user' AND u.created_at <= a.created_at
                   ORDER BY u.created_at DESC LIMIT 1) q ON true
   WHERE a.rating = -1 ORDER BY a.rated_at DESC;
  ```

- Requer a tabela `chat_messages` (final de `db/schema.sql`). Sem ela o chat funciona, mas sem recuperação da resposta nem avaliação.

## Recompensas e dicas do dia

O dashboard reforça a constância em vez de só registrar números. Tudo é calculado a partir dos registros existentes (`food_logs`, `water_logs`, `body_metrics`), sem tabela nova (`src/lib/rewards.ts`, `src/lib/rewards-data.ts`).

- **Missões do dia**: registrar 3 refeições, bater a água, atingir a proteína (≥ 90%), fechar as calorias no alvo (80–110%) e, como bônus, se movimentar. Todas as missões (menos o bônus) = **dia perfeito**.
- **XP e níveis**: +10 por dia com registro, +20/+20/+20/+25 por missão, +15 treino, +25 dia perfeito, +5 pesagem. São 50 níveis e o nível *n* pede `100·(n−1)²` XP: os primeiros vêm em dias, e um ano de registros fica por volta do nível 18. Dias abaixo da meta não tiram XP. Ao mudar a curva, suba `LEVEL_CURVE_VERSION` para o app não celebrar (nem pular) subidas calculadas na curva antiga.
- **Sequência**: qualquer registro mantém. A cada 7 dias seguidos ganha-se um escudo (máx. 2), que cobre um dia sem registro.
- **Conquistas**: 23 medalhas (sequência, água, proteína, treinos, peso perdido, níveis…) em `/conquistas`. Usam as metas *atuais* do Perfil também para dias antigos.
- **Ranking** (`/ranking`, `src/lib/ranking.ts`, `src/lib/ranking-data.ts`): usuários ordenados pelo XP total (o mesmo do nível), com pódio do top 3. É **opt-in**: só participa quem ativar em `/ranking` ou no Perfil (`users.ranking_opt_in`, `db/migrations/005_ranking.sql`), e só aparecem primeiro nome + inicial do sobrenome, nível, XP e sequência — nunca peso ou dieta. No Início, um card mostra a posição e quanto XP falta para passar o próximo (atualiza ao registrar); quem não participa vê um convite que pode dispensar. Enquanto a migration não rodar, o ranking fica oculto.
- **Celebrações**: toast a cada missão cumprida e tela com confete ao subir de nível ou ganhar medalha (o que já foi celebrado fica no `localStorage`).
- **Botão da Nina** (barra inferior): abre um menu radial com **Conversar** (chat), **Refeição** e **Treino**. Refeição e treino abrem o registro no Início (`/dashboard?add=meal|workout` vindo de outra tela, ou o evento `hc:quick-add` quando já está nele), para missões e XP atualizarem na hora.
- **Próximo passo** (`src/lib/daily-guide.ts`): dica por regras conforme o horário e o que falta, com ação de um toque (registrar refeição, +água, treino). A **Dica da Nina** (`POST /api/coach/tip`) é gerada pela IA a partir dos registros do dia, uma vez por período (manhã, tarde, noite) e guardada no aparelho; o usuário pode pedir outra até 3 vezes por período.

## Hábitos e reeducação alimentar

Requer `db/migrations/006_habits.sql` (rodar **antes** do deploy; sem ela o registro continua funcionando e as novidades ficam ocultas ou indisponíveis).

- **Estimativa de calorias** (`src/lib/food-analysis.ts`, usada pelo app e pelo Telegram): valor mais provável, com a gordura de preparo. Com confiança média ou baixa, a IA faz até 2 perguntas (óleo, molho, porção) com respostas de um toque.
- **Repetir em um toque**: igual a ontem, favoritas (`favorite_meals`) e as mais repetidas dos últimos 30 dias (`/api/food/repeat`), com Desfazer.
- **Feedback da refeição** (`src/lib/food-quality.ts`): por regras, a partir de proteína, fibras, grupo e ultraprocessados. Só comenta o que é conhecido (`NULL` = desconhecido) e nunca classifica comida como boa ou ruim.
- **Meta de peso e motivo** (`src/lib/goal-weight.ts`): opcionais, com data estimada pelo ritmo atual ou, sem ele, pela meta de calorias. Não aceita meta com IMC abaixo de 18,5.
- **Nina companheira** (`src/lib/nina-companion.ts`): humor conforme o dia e planta que cresce com o nível. Por decisão de produto, ela nunca fica triste ou com fome.
- **Fome, saciedade e humor** (`meal_checkins`, `src/lib/checkins.ts`): opcional depois de registrar. Os padrões aparecem em Análise Nina e no contexto do chat, como coincidências e só com dados suficientes.
- **Código de barras**: câmera (`@zxing/browser`) ou números digitados, com dados do [Open Food Facts](https://world.openfoodfacts.org).
- **Lições de 1 minuto** (`/aprender`, `src/lib/lessons.ts`): as lidas ficam no `localStorage`.
- **Foto no Telegram**: o bot analisa, mostra o resultado e só registra depois da confirmação.
- **Apple Saúde**: um app web não lê o Saúde direto, então um atalho do iPhone envia os dados. A chave é criada no Perfil (só o hash fica em `health_sync_tokens`):

  ```
  POST /api/health-sync
  Authorization: Bearer hcs_...
  {"steps": "8432", "weight": "77,4", "date": "2027-01-02"}   // date é opcional
  ```

## Testes

`npm test` roda os testes (sem rede: Gemini simulado) e `npm run typecheck` o TypeScript. O workflow **Qualidade** roda typecheck, lint e testes em todo push/PR.

## Notificações (Telegram)

As notificações são enviadas por um bot do Telegram, com agendamento de hora em hora via Supabase `pg_cron` (só dispara as chamadas HTTP; os dados ficam no Neon).

**O que o usuário recebe** (respeitando categorias e horário silencioso definidos em `/notifications`):

| Quando | Mensagem |
| --- | --- |
| Fim do horário silencioso (padrão 7h) | Bom dia: resumo de ontem, foco do dia e metas |
| 9h–20h, só se abaixo do ritmo | Hidratação (máx. 3/dia, intervalo ≥ 2h30) com botões **+250ml / +500ml** |
| 10h / 14h / 20h | Café, almoço ou jantar não registrado, com saldo de kcal e proteína |
| 18h, após 2+ dias sem treino | Lembrete de treino |
| 1h antes do silencioso (padrão 21h) | Fechamento do dia com metas batidas |

Foto do prato (com legenda opcional): registra a refeição após confirmação. Comandos do bot: `/resumo`, `/agua 300`, `/ajuda`, `/desconectar`.

**Chat limpo:** os comandos do usuário são apagados assim que processados. As mensagens do bot somem ao tocar num botão ou ao expirar: lembretes em 2h, respostas de comandos em 10 min, e resumos quando chega o próximo resumo. A limpeza roda a cada 10 min (`/api/telegram/cleanup`, migration 015).

**Configuração**

1. Crie o bot com o [@BotFather](https://t.me/BotFather) e anote o token e o username.
2. Variáveis de ambiente na Vercel:
   - `TELEGRAM_BOT_TOKEN` — token do BotFather
   - `TELEGRAM_BOT_USERNAME` — username do bot (sem `@`)
   - `TELEGRAM_WEBHOOK_SECRET` — string aleatória (`A-Z a-z 0-9 _ -`, até 256 caracteres)
   - `APP_URL` — URL pública do app, ex.: `https://healthcoach.vercel.app`
   - `CRON_SECRET` — já existente
3. No Supabase (agendador), aplique os jobs de `pg_cron` das migrations `014_telegram_notifications.sql` e `015_telegram_message_cleanup.sql` e cadastre os segredos:
   ```sql
   SELECT vault.create_secret('https://SEU-APP.vercel.app', 'app_url');
   SELECT vault.create_secret('<CRON_SECRET>', 'cron_secret');
   ```
4. Após o deploy, registre o webhook e o menu de comandos:
   ```bash
   curl -H "Authorization: Bearer $CRON_SECRET" https://SEU-APP.vercel.app/api/telegram/setup
   ```
5. No app, acesse **Perfil → Notificações → Conectar Telegram**.

## Treinos IA

Tela **Corpo → Treinos IA** (`/treinos`). Gera um plano semanal de treino com IA, em casa ou na academia, com séries, repetições, descanso, carga e explicação de execução de cada exercício.

- **Perfil de treino** (salvo uma vez): nível, dias por semana, tempo por treino, equipamentos em casa e lesões/limitações.
- **Plano semanal**: sessões A/B/C… com aquecimento, exercícios e desaquecimento. Gerar um novo plano mantém os anteriores no histórico.
- **Registro do treino**: marca cada série com repetições (ou segundos) e carga; tem timer de descanso e o treino em andamento fica salvo no aparelho. Ao finalizar, o gasto calórico (MET × peso × duração) entra no diário como `🏋️ Musculação`, então dashboard, Análise Nina e Telegram passam a contar o treino.
- **Progressão**: dupla progressão — quando todas as séries chegam ao topo da faixa, o app sugere subir a carga. O histórico de cargas também vai para a IA ao gerar o próximo plano.

As tabelas de treino já fazem parte de `db/schema.sql`.
