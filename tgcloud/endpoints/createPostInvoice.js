import { EndpointError } from 'sdk';
import { requireUser } from '../lib/endpoint.js';
import { createPostInvoiceForUser } from '../lib/payments.js';
import { saveDraft } from '../lib/store.js';

export default async function (input, ctx) {
  const user = await requireUser(ctx);
  const channelRef = input?.channelChatId ?? input?.channelRef;
  if (channelRef == null || channelRef === '') {
    throw new EndpointError('Choose a channel first.', { code: 'NO_CHANNEL' });
  }
  const result = await createPostInvoiceForUser(user, {
    channelRef,
    blocks: input?.blocks,
  });
  if (!result.ok) throw new EndpointError(result.error, { code: 'INVOICE_FAILED' });
  if (input?.blocks) await saveDraft(user.tgId, input.blocks, input?.title || '');
  return result;
}
