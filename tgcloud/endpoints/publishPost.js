import { EndpointError } from 'sdk';
import { requireUser } from '../lib/endpoint.js';
import { starsForPost } from '../lib/pricing.js';
import { sanitizePayload } from '../lib/rich.js';
import { publishChannelPost } from '../lib/publish.js';
import { saveDraft } from '../lib/store.js';
import { withLock } from '../lib/locks.js';

export default async function (input, ctx) {
  const user = await requireUser(ctx);
  const channelRef = input?.channelChatId ?? input?.channelRef;
  if (channelRef == null || channelRef === '') {
    throw new EndpointError('Choose a channel first.', { code: 'NO_CHANNEL' });
  }

  const clean = sanitizePayload(input?.blocks);
  if (!clean.ok) throw new EndpointError(clean.error, { code: 'INVALID_POST' });

  const stars = starsForPost(user, clean.plainLength);
  if (stars > 0) {
    throw new EndpointError('This post requires a Stars payment.', {
      code: 'PAYMENT_REQUIRED',
      stars,
    });
  }

  const result = await withLock(`publish:${user.tgId}:${channelRef}`, 20, async () => {
    return publishChannelPost({
      userId: user.tgId,
      channelRef,
      blocks: clean.blocks,
      starsPaid: 0,
    });
  });

  if (!result) throw new EndpointError('A publish is already in progress.', { code: 'BUSY' });
  if (!result.ok) throw new EndpointError(result.error, { code: 'PUBLISH_FAILED' });
  await saveDraft(user.tgId, clean.blocks, input?.title || '');
  return {
    ok: true,
    messageId: result.messageId,
    link: result.link,
    title: result.chat?.title,
    plainLength: result.plainLength,
    stars: 0,
  };
}
