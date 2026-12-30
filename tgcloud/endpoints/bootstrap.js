import { requireUser, publicUser, publicConfig } from '../lib/endpoint.js';
import { listActiveChannels, getDraft } from '../lib/store.js';
import { verifyChannelAccess } from '../lib/telegram.js';

export default async function (_input, ctx) {
  const user = await requireUser(ctx);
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
  const draft = await getDraft(user.tgId);
  return {
    user: publicUser(user),
    config: publicConfig(),
    channels,
    draft: draft ? { title: draft.title, blocks: draft.blocks, updatedAt: draft.updatedAt } : null,
  };
}
