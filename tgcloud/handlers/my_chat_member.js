import { upsertChannel, deactivateChannel } from '../lib/store.js';
import { sendRich } from '../lib/telegram.js';
import { heading, paragraph } from '../lib/rich.js';
import { richEmoji } from '../lib/emoji.js';

export default async function (update) {
  const chat = update?.chat;
  const next = update?.new_chat_member;
  if (!chat || chat.type !== 'channel' || !next) return;

  const status = next.status;
  const canPost = status === 'creator' || (status === 'administrator' && next.can_post_messages !== false);

  if (status === 'administrator' || status === 'creator') {
    await upsertChannel(chat, {
      botCanPost: canPost,
      active: true,
      addedByUserId: update.from?.id ?? null,
    });
    if (update.from?.id) {
      await sendRich(update.from.id, [
        heading([richEmoji('ok'), ' Channel connected'], 2),
        paragraph(canPost
          ? `${chat.title || 'Channel'} is ready. Open the editor to publish.`
          : `${chat.title || 'Channel'} was added, but Post Messages is off. Enable it in channel admin rights.`),
      ]).catch(() => null);
    }
    return;
  }

  if (status === 'left' || status === 'kicked' || status === 'member') {
    await deactivateChannel(chat.id);
  }
}
