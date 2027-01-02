import { NextResponse, after } from 'next/server';
import { COACH_NAME } from '@/lib/coach-persona';
import { timingSafeEqual } from 'crypto';
import { sql } from '@/lib/db';
import { brazilToday } from '@/lib/timezone';
import { addWaterLog, MAX_WATER_ML } from '@/lib/water';
import { dayWaterTarget, getDayStatus, getUserTargets } from '@/lib/day-status';
import { buildStatusMessage } from '@/lib/notification-messages';
import { markNotificationActed } from '@/lib/notification-logger';
import {
  answerCallbackQuery,
  escapeHtml,
  openAppButton,
  waterButtons,
  type InlineKeyboard,
} from '@/lib/telegram';
import { isUuid } from '@/lib/chat/recovery';
import { handleMealCallback, handleMealPhoto, type TgPhoto } from '@/lib/telegram-meals';
import { cleanupExpiredMessages, deleteNow, sendTracked } from '@/lib/telegram-messages';

type TgUser = { id: number; username?: string; first_name?: string };
type TgChat = { id: number; type: string };
type TgUpdate = {
  update_id: number;
  message?: { message_id: number; chat: TgChat; from?: TgUser; text?: string; photo?: TgPhoto[]; caption?: string };
  callback_query?: { id: string; from: TgUser; message?: { message_id: number; chat: TgChat }; data?: string };
};

// The photo analysis runs after the response and can take most of a minute.
export const maxDuration = 90;

const HELP = [
  '📷 Mande a foto do prato (a legenda ajuda: "150g de frango, sem óleo") e eu registro a refeição.',
  '',
  '<b>Comandos</b>',
  '/resumo — como está o seu dia (água, calorias, proteína, treino)',
  '/agua 300 — registra 300ml de água (sem número, mostra atalhos)',
  '/desconectar — para de receber notificações aqui',
  '',
  'Preferências e horário silencioso: app → Notificações.',
].join('\n');

// Bot answers to commands are short-lived (10 min by default) to keep the chat clean.
async function reply(chatId: number, html: string, keyboard?: InlineKeyboard, ttlMin?: number) {
  await sendTracked(chatId, html, 'reply', keyboard, ttlMin);
}

function validSecret(req: Request): boolean {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET;
  const got = req.headers.get('x-telegram-bot-api-secret-token') ?? '';
  if (!expected || got.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

async function userIdForChat(chatId: number): Promise<string | null> {
  const [data] = await sql`SELECT user_id FROM telegram_links WHERE chat_id = ${chatId}`;
  return (data as { user_id: string } | undefined)?.user_id ?? null;
}

async function waterProgressText(userId: string): Promise<string> {
  const [targets, day] = await Promise.all([getUserTargets(userId), getDayStatus(userId, brazilToday())]);
  const target = dayWaterTarget(targets, day);
  const pct = Math.round((day.waterMl / target) * 100);
  const total = (day.waterMl / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const goal  = (target / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  return pct >= 100 ? `🎉 Meta batida! ${total}L de ${goal}L` : `${total}L de ${goal}L (${pct}%)`;
}

async function handleStart(chat: TgChat, from: TgUser | undefined, token: string | undefined) {
  if (!token) {
    const linked = await userIdForChat(chat.id);
    await reply(chat.id, linked
      ? `✅ Este chat já está conectado ao HealthCoach.\n\n${HELP}`
      : `👋 Oi! Eu sou a <b>${COACH_NAME}</b>, sua coach no HealthCoach. Para receber minhas mensagens aqui, abra o app em <b>Notificações → Conectar Telegram</b>.`);
    return;
  }

  const [data] = await sql`SELECT user_id, link_token_expires_at FROM telegram_links WHERE link_token = ${token}`;
  const link = data as { user_id: string; link_token_expires_at: string | null } | undefined;

  if (!link || !link.link_token_expires_at || new Date(link.link_token_expires_at) < new Date()) {
    await reply(chat.id, '⚠️ Este link expirou ou já foi usado. Gere um novo no app em <b>Notificações → Conectar Telegram</b>.');
    return;
  }

  // A chat belongs to a single account: detach it from any previous one.
  try {
    const now = new Date().toISOString();
    await sql.transaction([
      sql`UPDATE telegram_links SET chat_id = NULL WHERE chat_id = ${chat.id} AND user_id <> ${link.user_id}`,
      sql`
        UPDATE telegram_links SET
          chat_id               = ${chat.id},
          username              = ${from?.username ?? null},
          linked_at             = ${now},
          link_token            = NULL,
          link_token_expires_at = NULL,
          updated_at            = ${now}
        WHERE user_id = ${link.user_id}
      `,
    ]);
  } catch (err) {
    console.error('[telegram] link failed:', err instanceof Error ? err.message : err);
    await reply(chat.id, '❌ Não consegui conectar agora. Tente gerar um novo link no app.');
    return;
  }

  const targets = await getUserTargets(link.user_id);
  await reply(
    chat.id,
    [
      `✅ <b>Pronto, ${escapeHtml(targets.firstName)}!</b> Seu HealthCoach está conectado.`,
      '',
      `Aqui é a <b>${COACH_NAME}</b>, sua coach de saúde 🌿 Vou te mandar por aqui: resumo da manhã e da noite, lembretes de água no seu ritmo, refeições não registradas e treino. Sempre com os seus números e um próximo passo.`,
      '',
      HELP,
    ].join('\n'),
    [waterButtons(), openAppButton('⚙️ Preferências', '/notifications')].filter((r) => r.length > 0),
    60,
  );
}

async function handleCommand(chat: TgChat, from: TgUser | undefined, text: string) {
  const [rawCmd, ...args] = text.trim().split(/\s+/);
  const cmd = rawCmd.toLowerCase().replace(/@.*$/, '');

  if (cmd === '/start') return handleStart(chat, from, args[0]);

  const userId = await userIdForChat(chat.id);
  if (!userId) {
    await reply(chat.id, 'Este chat não está conectado. Abra o app em <b>Notificações → Conectar Telegram</b>.');
    return;
  }

  switch (cmd) {
    case '/resumo': {
      const [targets, day] = await Promise.all([getUserTargets(userId), getDayStatus(userId, brazilToday())]);
      await reply(chat.id, buildStatusMessage(targets, day), [waterButtons(), openAppButton('📊 Abrir o app', '/dashboard')].filter((r) => r.length > 0));
      return;
    }
    case '/agua':
    case '/água': {
      const ml = args[0] ? parseInt(args[0].replace(/\D/g, ''), 10) : NaN;
      if (Number.isNaN(ml)) {
        await reply(chat.id, '💧 Quanto você bebeu?', [waterButtons(undefined, [200, 300]), waterButtons(undefined, [500, 750])]);
        return;
      }
      if (!(await addWaterLog(userId, ml))) {
        await reply(chat.id, `⚠️ Informe um valor entre 1 e ${MAX_WATER_ML}ml. Ex.: /agua 300`);
        return;
      }
      await reply(chat.id, `✅ +${ml}ml registrados · ${await waterProgressText(userId)}`);
      return;
    }
    case '/desconectar': {
      await sql`UPDATE telegram_links SET chat_id = NULL, updated_at = ${new Date().toISOString()} WHERE user_id = ${userId}`;
      await reply(chat.id, '🔕 Desconectado. Você não vai mais receber notificações aqui. Para voltar, conecte de novo pelo app.');
      return;
    }
    case '/ajuda':
    case '/help':
      await reply(chat.id, HELP);
      return;
    default:
      await reply(chat.id, `Não entendi 🤔\n\n${HELP}`);
  }
}

async function handleCallback(cb: NonNullable<TgUpdate['callback_query']>) {
  const chatId = cb.message?.chat.id ?? cb.from.id;
  const userId = await userIdForChat(chatId);
  if (!userId) {
    await answerCallbackQuery(cb.id, 'Chat não conectado ao HealthCoach.');
    return;
  }

  const [kind, value, logId] = (cb.data ?? '').split(':');
  if (kind === 'w') {
    const ml = parseInt(value, 10);
    if (!(await addWaterLog(userId, ml))) {
      await answerCallbackQuery(cb.id, '❌ Não foi possível registrar.');
      return;
    }
    if (logId) await markNotificationActed(logId, userId);
    await answerCallbackQuery(cb.id, `✅ +${ml}ml · ${await waterProgressText(userId)}`);
    // The message did its job — remove it so the chat doesn't pile up.
    if (cb.message) await deleteNow(chatId, cb.message.message_id);
    return;
  }
  if (kind === 'm' && isUuid(logId)) {
    await handleMealCallback({ id: cb.id, chatId, messageId: cb.message?.message_id }, userId, value, logId);
    return;
  }
  await answerCallbackQuery(cb.id);
}

async function handlePhoto(chat: TgChat, photos: TgPhoto[], caption?: string) {
  const userId = await userIdForChat(chat.id);
  if (!userId) {
    await reply(chat.id, 'Este chat não está conectado. Abra o app em <b>Notificações → Conectar Telegram</b>.');
    return;
  }
  try {
    await handleMealPhoto(chat.id, userId, photos, caption);
  } catch (err) {
    console.error('[telegram] photo failed:', err instanceof Error ? err.message : err);
    await reply(chat.id, '😕 Não consegui analisar a foto agora. Tente de novo em instantes.');
  }
}

// POST /api/telegram/webhook — registered with Telegram by /api/telegram/setup.
export async function POST(req: Request) {
  if (!validSecret(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let update: TgUpdate;
  try {
    update = await req.json() as TgUpdate;
  } catch {
    return NextResponse.json({ ok: true });
  }

  // Always answer 200: Telegram re-delivers failed updates, which would duplicate water logs.
  try {
    if (update.callback_query) {
      await handleCallback(update.callback_query);
    } else if (update.message?.photo?.length && update.message.chat.type === 'private') {
      const { chat, photo, caption } = update.message;
      // Answer first: the AI takes longer than Telegram waits before re-sending.
      after(() => handlePhoto(chat, photo, caption));
    } else if (update.message?.text && update.message.chat.type === 'private') {
      const { chat, from, text, message_id } = update.message;
      await handleCommand(chat, from, text);
      // The user's own command is no longer useful once processed.
      await deleteNow(chat.id, message_id);
      await cleanupExpiredMessages(chat.id);
    }
  } catch (err) {
    console.error('[telegram] webhook error:', err);
  }
  return NextResponse.json({ ok: true });
}
