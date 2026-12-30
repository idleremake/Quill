import { api, BotApiError, tasks } from 'sdk';
import { BROADCAST_BATCH_SIZE } from '../lib/config.js';
import { getBroadcast, updateBroadcast, listBroadcastRecipients } from '../lib/store.js';
import { sendRich } from '../lib/telegram.js';
import { heading, paragraph } from '../lib/rich.js';
import { richEmoji } from '../lib/emoji.js';

function isBlocked(error) {
  const text = `${error?.description ?? ''} ${error?.message ?? ''}`;
  return error?.code === 403 || /blocked|deactivated|chat not found/i.test(text);
}

async function deliver(broadcast, userId) {
  if (broadcast.mode === 'copy' && broadcast.fromChatId && broadcast.fromMessageId) {
    await api.copyMessage({
      chat_id: userId,
      from_chat_id: broadcast.fromChatId,
      message_id: broadcast.fromMessageId,
    });
    return;
  }
  await api.sendMessage({
    chat_id: userId,
    text: broadcast.text || ' ',
  });
}

export default async function (input, ctx) {
  const broadcastId = input?.broadcastId;
  const cursor = Number(input?.cursor) || 0;
  const broadcast = await getBroadcast(broadcastId);
  if (!broadcast || broadcast.status === 'done') return;

  if (broadcast.status === 'queued') {
    await updateBroadcast(broadcastId, { status: 'running' });
  }

  const batch = await listBroadcastRecipients(cursor, BROADCAST_BATCH_SIZE);
  let sent = broadcast.sent;
  let failed = broadcast.failed;
  let blocked = broadcast.blocked;
  let nextCursor = cursor;

  for (const user of batch) {
    try {
      await deliver(broadcast, user.tgId);
      sent += 1;
    } catch (error) {
      if (error?.parameters?.retry_after) {
        await updateBroadcast(broadcastId, { sent, failed, blocked, cursor: nextCursor });
        await tasks.enqueue(
          ctx?.task?.name || 'sendBroadcast',
          { broadcastId, cursor: nextCursor },
          { delay: error.parameters.retry_after },
        );
        return;
      }
      if (isBlocked(error) || (error instanceof BotApiError && error.code === 403)) blocked += 1;
      else failed += 1;
    }
    nextCursor = user.tgId;
  }

  await updateBroadcast(broadcastId, { sent, failed, blocked, cursor: nextCursor });

  if (batch.length === BROADCAST_BATCH_SIZE) {
    await tasks.enqueue('sendBroadcast', { broadcastId, cursor: nextCursor });
    return;
  }

  await updateBroadcast(broadcastId, {
    status: 'done',
    finishedAt: Math.floor(Date.now() / 1000),
    sent,
    failed,
    blocked,
  });

  await sendRich(broadcast.ownerId, [
    heading([richEmoji('ok'), ' Broadcast finished'], 2),
    paragraph(`#${broadcastId}: sent ${sent}, failed ${failed}, blocked ${blocked}.`),
  ]);
}
