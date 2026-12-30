/**
 * Telegram Bot API helpers: rich send with HTML fallback, in-place edits,
 * and channel admin verification.
 */

import { api, BotApiError } from 'sdk';
import {
  blocksToHtml,
  extractInlineKeyboard,
  hasCustomEmoji,
  normalizeRich,
  withExtractedMarkup,
} from './rich.js';

const EXPECTED_CODES = new Set([400, 403]);

function isBotApiError(error) {
  return error instanceof BotApiError || error?.name === 'BotApiError';
}

function isExpected(error) {
  return isBotApiError(error) && EXPECTED_CODES.has(error.code);
}

function isNotModified(error) {
  return isBotApiError(error) && /not modified/i.test(error.description ?? error.message ?? '');
}

export function isGroupChat(chatId) {
  if (typeof chatId === 'number') return chatId < 0;
  return String(chatId ?? '').startsWith('-');
}

function htmlPayload(chatId, text, extra = {}) {
  return {
    chat_id: chatId,
    text,
    parse_mode: extra.parse_mode ?? 'HTML',
    ...extra,
  };
}

export async function safeApi(method, params = {}) {
  try {
    return await api[method](params);
  } catch (error) {
    if (isExpected(error)) return null;
    throw error;
  }
}

export async function sendHtml(chatId, text, extra = {}) {
  return api.sendMessage(htmlPayload(chatId, text, extra));
}

export async function sendRich(chatId, blocks, extra = {}) {
  const rich_message = normalizeRich(blocks);
  const payloadExtra = withExtractedMarkup(blocks, extra);
  try {
    return await api.sendRichMessage({
      chat_id: chatId,
      rich_message,
      ...payloadExtra,
    });
  } catch (error) {
    if (!isBotApiError(error)) throw error;
    return sendHtml(chatId, blocksToHtml(blocks) || ' ', payloadExtra);
  }
}

function needsGroupEmojiWorkaround(chatId, content) {
  return isGroupChat(chatId) && hasCustomEmoji(content);
}

function richEditBody(content) {
  if (typeof content === 'string') return { html: content };
  return normalizeRich(content);
}

function htmlEditText(content) {
  if (typeof content === 'string') return content;
  return blocksToHtml(content);
}

function mergeEditMarkup(content, extra) {
  if (extra.reply_markup) return extra;
  const markup = extractInlineKeyboard(content);
  return markup ? { ...extra, reply_markup: markup } : extra;
}

async function editAsHtml(ids, content, extra) {
  try {
    return await api.editMessageText({
      ...ids,
      text: htmlEditText(content) || ' ',
      parse_mode: extra.parse_mode ?? 'HTML',
      ...extra,
    });
  } catch (error) {
    if (isNotModified(error)) return null;
    throw error;
  }
}

async function editAsRichOrHtml(ids, content, extra) {
  try {
    return await api.editMessageText({
      ...ids,
      rich_message: richEditBody(content),
      ...extra,
    });
  } catch (error) {
    if (isNotModified(error)) return null;
    if (!isBotApiError(error)) throw error;
    return editAsHtml(ids, content, extra);
  }
}

/**
 * Edit a message in place.
 * Group/channel edits that contain custom emoji use HTML `<tg-emoji>`.
 * Private DMs keep `rich_message`.
 */
export async function editMessageInPlace(chatId, messageId, content, extra = {}) {
  const payloadExtra = mergeEditMarkup(content, extra);
  const ids = { chat_id: chatId, message_id: messageId };
  if (needsGroupEmojiWorkaround(chatId, content)) {
    return editAsHtml(ids, content, payloadExtra);
  }
  return editAsRichOrHtml(ids, content, payloadExtra);
}

function memberCanPost(member) {
  if (!member) return false;
  if (member.status === 'creator') return true;
  if (member.status !== 'administrator') return false;
  return member.can_post_messages !== false;
}

function userIsChannelAdmin(member) {
  return member?.status === 'creator' || member?.status === 'administrator';
}

/**
 * Confirm the bot can post in the channel and the requesting user is
 * creator or administrator of that channel.
 */
export async function verifyChannelAccess(channelRef, userId) {
  const chat = await safeApi('getChat', { chat_id: channelRef });
  if (!chat) {
    return { ok: false, error: 'Channel not found. Check the username or id.' };
  }
  if (chat.type !== 'channel') {
    return { ok: false, error: 'That chat is not a channel.' };
  }

  const me = await api.getMe();
  const botMember = await safeApi('getChatMember', { chat_id: chat.id, user_id: me.id });
  if (!botMember || (botMember.status !== 'administrator' && botMember.status !== 'creator')) {
    return { ok: false, error: 'Add this bot as an administrator of the channel first.', chat };
  }
  if (!memberCanPost(botMember)) {
    return { ok: false, error: 'The bot needs the Post Messages permission in that channel.', chat };
  }

  const userMember = await safeApi('getChatMember', { chat_id: chat.id, user_id: userId });
  if (!userIsChannelAdmin(userMember)) {
    return { ok: false, error: 'Only a channel creator or administrator can publish there.', chat };
  }

  return {
    ok: true,
    chat,
    botMember,
    userMember,
  };
}

export async function createStarsInvoiceLink({ title, description, payload, stars, subscriptionPeriod }) {
  const params = {
    title: String(title).slice(0, 32),
    description: String(description).slice(0, 255),
    payload: String(payload).slice(0, 128),
    provider_token: '',
    currency: 'XTR',
    prices: [{ label: String(title).slice(0, 32), amount: Number(stars) }],
  };
  if (subscriptionPeriod) params.subscription_period = subscriptionPeriod;
  try {
    return await api.createInvoiceLink(params);
  } catch (error) {
    if (subscriptionPeriod && isBotApiError(error)) {
      const { subscription_period, ...once } = params;
      return api.createInvoiceLink(once);
    }
    throw error;
  }
}
