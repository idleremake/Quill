import { EndpointError } from 'sdk';
import { requireUser } from '../lib/endpoint.js';
import { sendPreviewToDm } from '../lib/publish.js';
import { saveDraft } from '../lib/store.js';
import { starsForPost, priceLabel } from '../lib/pricing.js';
import { sanitizePayload } from '../lib/rich.js';

export default async function (input, ctx) {
  const user = await requireUser(ctx);
  const clean = sanitizePayload(input?.blocks);
  if (!clean.ok) throw new EndpointError(clean.error, { code: 'INVALID_POST' });
  await saveDraft(user.tgId, clean.blocks, input?.title || '');
  const sent = await sendPreviewToDm(user.tgId, clean.blocks);
  if (!sent.ok) throw new EndpointError(sent.error, { code: 'PREVIEW_FAILED' });
  return {
    ok: true,
    messageId: sent.messageId,
    plainLength: clean.plainLength,
    stars: starsForPost(user, clean.plainLength),
    priceLabel: priceLabel(user, clean.plainLength),
  };
}
