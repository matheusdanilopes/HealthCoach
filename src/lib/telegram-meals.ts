import { insertInto, sql } from '@/lib/db';
import { analyzeMeal, mealParts } from '@/lib/food-analysis';
import { isMealType, logMeal, normalizeItems } from '@/lib/food-log';
import { mealFeedback } from '@/lib/food-quality';
import { getUserTargets } from '@/lib/day-status';
import { answerCallbackQuery, callTelegram, downloadFile, escapeHtml, type InlineKeyboard } from '@/lib/telegram';
import { deleteNow, sendTracked } from '@/lib/telegram-messages';
import { brazilHour, brazilToday } from '@/lib/timezone';
import { getMealIcon, getMealLabel, suggestMealType } from '@/lib/utils';
import type { MealType } from '@/types';

// Meal photo sent to the bot: analysed, shown with buttons and only logged
// after the user confirms.

export type TgPhoto = { file_id: string; width: number; height: number; file_size?: number };

const PENDING_TTL_MIN = 120;
const PICK: MealType[] = ['breakfast', 'morning_snack', 'lunch', 'afternoon_snack', 'dinner', 'supper'];

const int = (n: number) => Math.round(n).toLocaleString('pt-BR');

/** Largest photo up to ~1280 px: enough detail without a slow upload. */
export function pickPhoto(photos: TgPhoto[]): TgPhoto | null {
  const sorted = [...photos].sort((a, b) => a.width * a.height - b.width * b.height);
  return sorted.filter((p) => Math.max(p.width, p.height) <= 1280).at(-1) ?? sorted[0] ?? null;
}

const button = (text: string, action: string, id: string) => ({ text, callback_data: `m:${action}:${id}` });

export async function handleMealPhoto(chatId: number, userId: string, photos: TgPhoto[], caption?: string): Promise<void> {
  const photo = pickPhoto(photos);
  if (!photo) return;
  void callTelegram('sendChatAction', { chat_id: chatId, action: 'typing' });

  const image = await downloadFile(photo.file_id);
  const analysis = image
    ? await analyzeMeal(mealParts({ description: caption?.slice(0, 500), image: { mimeType: 'image/jpeg', data: image } })).catch((err) => {
        console.error('[telegram-meals] analysis failed:', err instanceof Error ? err.message : err);
        return null;
      })
    : null;
  const items = analysis && normalizeItems(analysis.foods.map((f) => ({
    ...f,
    food_name: f.quantity ? `${f.name} (${f.quantity})` : f.name,
    hydration_ml: f.hydration_ml ?? 0,
  })));
  if (!analysis || !items) {
    await sendTracked(chatId, '😕 Não consegui analisar essa foto. Tente outra mais de perto ou conte na legenda o que tem no prato.', 'reply');
    return;
  }

  // Pending analyses nobody confirmed are useless after the buttons expire.
  await sql`DELETE FROM telegram_pending_meals WHERE user_id = ${userId} AND created_at < now() - interval '2 hours'`;
  const mealType = suggestMealType(brazilHour());
  const [pending] = await insertInto<{ id: string }>('telegram_pending_meals', {
    user_id: userId, meal_type: mealType, log_date: brazilToday(), items: JSON.stringify(items),
  }, { returning: 'id' });

  const html = [
    `${getMealIcon(mealType)} <b>${getMealLabel(mealType)}</b> · ~${int(analysis.totalCalories)} kcal · ${int(analysis.totalProtein)} g de proteína`,
    '',
    ...items.map((i) => `• ${escapeHtml(i.food_name)}: ${int(i.calories)} kcal`),
    ...(analysis.questions.length
      ? ['', `❓ ${escapeHtml(analysis.questions[0].question)} Se quiser ajustar, mande a foto de novo com a resposta na legenda.`]
      : []),
    '',
    'É uma estimativa. Posso registrar?',
  ].join('\n');
  const keyboard: InlineKeyboard = [
    [button(`✅ Registrar no ${getMealLabel(mealType).toLowerCase()}`, 'save', pending.id)],
    [button('🔁 Outra refeição', 'pick', pending.id), button('✖️ Descartar', 'drop', pending.id)],
  ];
  await sendTracked(chatId, html, 'reply', keyboard, PENDING_TTL_MIN);
}

/** Buttons of the analysis: m:save|pick|drop|<meal type>:<pending id>. */
export async function handleMealCallback(
  cb: { id: string; chatId: number; messageId?: number },
  userId: string,
  action: string,
  pendingId: string,
): Promise<void> {
  if (action === 'pick') {
    await answerCallbackQuery(cb.id);
    if (cb.messageId) {
      await callTelegram('editMessageReplyMarkup', {
        chat_id: cb.chatId,
        message_id: cb.messageId,
        reply_markup: {
          inline_keyboard: [0, 2, 4].map((i) =>
            PICK.slice(i, i + 2).map((m) => button(`${getMealIcon(m)} ${getMealLabel(m)}`, m, pendingId))),
        },
      });
    }
    return;
  }

  // Deleting first means a double tap can't log the meal twice.
  const [row] = await sql`
    DELETE FROM telegram_pending_meals WHERE id = ${pendingId} AND user_id = ${userId}
    RETURNING meal_type, log_date, items
  `;
  const items = normalizeItems(row?.items);
  if (!row || !items) {
    await answerCallbackQuery(cb.id, 'Essa análise expirou. Mande a foto de novo.');
    if (cb.messageId) await deleteNow(cb.chatId, cb.messageId);
    return;
  }
  if (action === 'drop') {
    await answerCallbackQuery(cb.id, 'Descartado.');
    if (cb.messageId) await deleteNow(cb.chatId, cb.messageId);
    return;
  }

  const mealType = (isMealType(action) ? action : row.meal_type) as MealType;
  try {
    await logMeal(userId, mealType, row.log_date as string, items);
  } catch (err) {
    console.error('[telegram-meals] save failed:', err instanceof Error ? err.message : err);
    await insertInto('telegram_pending_meals', {
      id: pendingId, user_id: userId, meal_type: mealType, log_date: row.log_date, items: JSON.stringify(items),
    });
    await answerCallbackQuery(cb.id, '❌ Não consegui registrar. Toque de novo.');
    return;
  }
  await answerCallbackQuery(cb.id, '✅ Registrado!');
  if (cb.messageId) await deleteNow(cb.chatId, cb.messageId);

  const targets = await getUserTargets(userId);
  const fb = mealFeedback(items, { mealType, proteinTarget: targets.protein });
  const kcal = items.reduce((s, i) => s + i.calories, 0);
  await sendTracked(cb.chatId, [
    `✅ <b>${getMealLabel(mealType)}</b> registrado: ${int(kcal)} kcal`,
    ...fb.positives.map((p) => `🌿 ${escapeHtml(p)}`),
    ...(fb.suggestion ? [`💡 ${escapeHtml(fb.suggestion)}`] : []),
  ].join('\n'), 'reply');
}
