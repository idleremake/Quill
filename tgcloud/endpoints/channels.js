import { EndpointError } from 'sdk';
import { requireUser } from '../lib/endpoint.js';
import { verifyChannelAccess } from '../lib/telegram.js';
import { upsertChannel, listActiveChannels, deactivateChannel, getChannelByChatId } from '../lib/store.js';

function normalizeRef(input) {
  const raw = String(input?.ref ?? input?.chatId ?? input?.username ?? '').trim();
  if (!raw) return null;
  if (/^-?\d+$/.test(raw)) return Number(raw);
  return raw.startsWith('@') ? raw : `@${raw.replace(/^https?:\/\/t\.me\//i, '')}`;
}

export default async function (input, ctx) {
  const user = await requireUser(ctx);
  const action = input?.action || 'list';

  if (action === 'list') {
    const stored = await listActiveChannels();
    const channels = [];
    for (const channel of stored) {
      const access = await verifyChannelAccess(channel.chatId, user.tgId);
      if (access.ok) {
        channels.push({
          chatId: channel.chatId,
          title: access.chat.title || channel.title,
          username: access.chat.username || channel.username,
        });
      }
    }
    return { channels };
  }

  if (action === 'add') {
    const ref = normalizeRef(input);
    if (ref == null) throw new EndpointError('Enter a channel @username or -100… id.', { code: 'BAD_REF' });
    const access = await verifyChannelAccess(ref, user.tgId);
    if (!access.ok) throw new EndpointError(access.error, { code: 'CHANNEL_DENIED' });
    const row = await upsertChannel(access.chat, {
      botCanPost: true,
      active: true,
      addedByUserId: user.tgId,
    });
    return {
      channel: {
        chatId: row.chatId,
        title: row.title,
        username: row.username,
      },
    };
  }

  if (action === 'remove') {
    const chatId = Number(input?.chatId);
    const existing = await getChannelByChatId(chatId);
    if (!existing) throw new EndpointError('Channel not found.', { code: 'NOT_FOUND' });
    await deactivateChannel(chatId);
    return { ok: true };
  }

  throw new EndpointError('Unknown channel action.', { code: 'BAD_ACTION' });
}
