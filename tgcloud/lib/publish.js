import { sendRich } from './telegram.js';
import { verifyChannelAccess } from './telegram.js';
import { sanitizePayload } from './rich.js';
import { insertPost, upsertChannel, getChannelByChatId } from './store.js';
import { channelPostLink, nowSeconds } from './util.js';
import { publishedBlocks } from './screens.js';

export async function publishChannelPost({ userId, channelRef, blocks, starsPaid = 0, paymentId = null }) {
  const clean = sanitizePayload(blocks);
  if (!clean.ok) return { ok: false, error: clean.error };

  const access = await verifyChannelAccess(channelRef, userId);
  if (!access.ok) return access;

  const sent = await sendRich(access.chat.id, clean.blocks);
  if (!sent?.message_id) {
    return { ok: false, error: 'Telegram did not accept the channel post.' };
  }

  await upsertChannel(access.chat, {
    botCanPost: true,
    active: true,
    addedByUserId: userId,
  });

  const post = await insertPost({
    userId,
    channelChatId: access.chat.id,
    messageId: sent.message_id,
    blocks: clean.blocks,
    plainLength: clean.plainLength,
    starsPaid,
    paymentId,
    status: 'published',
    createdAt: nowSeconds(),
  });

  const link = channelPostLink(access.chat, sent.message_id);
  return {
    ok: true,
    post,
    messageId: sent.message_id,
    chat: access.chat,
    link,
    plainLength: clean.plainLength,
    blocks: clean.blocks,
  };
}

export async function sendPreviewToDm(userId, blocks) {
  const clean = sanitizePayload(blocks);
  if (!clean.ok) return clean;
  const sent = await sendRich(userId, clean.blocks);
  return { ok: true, messageId: sent?.message_id ?? null, plainLength: clean.plainLength };
}

export async function notifyPublished(userId, result, stars = 0) {
  const channel = result.chat || (await getChannelByChatId(result.post?.channelChatId));
  await sendRich(userId, publishedBlocks({
    title: channel?.title,
    link: result.link,
    stars,
  }));
}
