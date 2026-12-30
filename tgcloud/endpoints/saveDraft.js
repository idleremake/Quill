import { EndpointError } from 'sdk';
import { requireUser } from '../lib/endpoint.js';
import { sanitizePayload } from '../lib/rich.js';
import { saveDraft } from '../lib/store.js';

export default async function (input, ctx) {
  const user = await requireUser(ctx);
  const clean = sanitizePayload(input?.blocks);
  if (!clean.ok) throw new EndpointError(clean.error, { code: 'INVALID_POST' });
  const draft = await saveDraft(user.tgId, clean.blocks, input?.title || '');
  return { ok: true, updatedAt: draft.updatedAt, plainLength: clean.plainLength };
}
