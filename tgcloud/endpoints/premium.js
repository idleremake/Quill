import { EndpointError } from 'sdk';
import { requireUser, publicUser } from '../lib/endpoint.js';
import { createPremiumInvoiceForUser } from '../lib/payments.js';
import { isFreePoster } from '../lib/pricing.js';
import { isSudo, premiumPriceStars } from '../lib/config.js';

export default async function (input, ctx) {
  const user = await requireUser(ctx);
  const action = input?.action || 'status';

  if (action === 'status') {
    return {
      user: publicUser(user),
      premiumPriceStars: premiumPriceStars(),
      canSubscribe: !isSudo(user.tgId) && !user.isApproved,
    };
  }

  if (action === 'subscribe') {
    if (isSudo(user.tgId) || user.isApproved || isFreePoster(user)) {
      if (isSudo(user.tgId) || user.isApproved) {
        return { ok: true, alreadyFree: true, user: publicUser(user) };
      }
    }
    const invoice = await createPremiumInvoiceForUser(user);
    return invoice;
  }

  throw new EndpointError('Unknown premium action.', { code: 'BAD_ACTION' });
}
