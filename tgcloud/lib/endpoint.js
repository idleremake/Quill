import { EndpointError } from 'sdk';
import { upsertUser, userIsRestricted } from './store.js';
import { pricingPublic } from './pricing.js';
import { EMOJI_LIST } from './emoji.js';
import { premiumPriceStars, webAppUrl, isSudo } from './config.js';
import { accessTier } from './pricing.js';
import { formatUtcDate } from './util.js';

export async function requireUser(ctx) {
  const tgUser = ctx?.initData?.user;
  if (!tgUser?.id) {
    throw new EndpointError('Open this Mini App from Telegram.', { code: 'NO_USER' });
  }
  const user = await upsertUser(tgUser);
  if (userIsRestricted(user)) {
    throw new EndpointError(
      user.restrictReason ? `Access restricted: ${user.restrictReason}` : 'Access restricted.',
      { code: 'RESTRICTED' },
    );
  }
  return user;
}

export function publicUser(user) {
  const tier = accessTier(user);
  return {
    id: user.tgId,
    firstName: user.firstName,
    username: user.username,
    approved: Boolean(user.isApproved),
    restricted: Boolean(user.isRestricted),
    premiumUntil: user.premiumUntil || 0,
    premiumUntilDate: user.premiumUntil ? formatUtcDate(user.premiumUntil) : null,
    tier,
    owner: isSudo(user.tgId),
    pricing: pricingPublic(user),
  };
}

export function publicConfig() {
  return {
    emojis: EMOJI_LIST,
    premiumPriceStars: premiumPriceStars(),
    webAppUrl: webAppUrl(),
  };
}
