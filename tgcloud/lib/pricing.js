import {
  MEDIUM_POST_MAX,
  PRICE_LONG,
  PRICE_MEDIUM,
  PRICE_SHORT,
  SHORT_POST_MAX,
  isSudo,
} from './config.js';
import { nowSeconds } from './util.js';

export const TIERS = {
  SHORT: { key: 'short', max: SHORT_POST_MAX, stars: PRICE_SHORT, label: 'Short' },
  MEDIUM: { key: 'medium', max: MEDIUM_POST_MAX, stars: PRICE_MEDIUM, label: 'Medium' },
  LONG: { key: 'long', max: Infinity, stars: PRICE_LONG, label: 'Long' },
};

export function lengthTier(plainLength) {
  const n = Math.max(0, Number(plainLength) || 0);
  if (n <= SHORT_POST_MAX) return TIERS.SHORT;
  if (n <= MEDIUM_POST_MAX) return TIERS.MEDIUM;
  return TIERS.LONG;
}

export function baseStarsForLength(plainLength) {
  return lengthTier(plainLength).stars;
}

export function isPremiumActive(user, now = nowSeconds()) {
  return Boolean(user && Number(user.premiumUntil) > now);
}

export function accessTier(user, now = nowSeconds()) {
  if (!user) return 'pay';
  if (isSudo(user.tgId ?? user.id)) return 'owner';
  if (user.isApproved) return 'approved';
  if (isPremiumActive(user, now)) return 'premium';
  return 'pay';
}

export function isFreePoster(user, now = nowSeconds()) {
  return accessTier(user, now) !== 'pay';
}

/**
 * Stars due for a channel post.
 * Approved users, active premium subscribers, and owner/sudo users pay 0.
 */
export function starsForPost(user, plainLength, now = nowSeconds()) {
  if (isFreePoster(user, now)) return 0;
  return baseStarsForLength(plainLength);
}

export function priceLabel(user, plainLength, now = nowSeconds()) {
  const tier = accessTier(user, now);
  if (tier === 'owner') return 'FREE · Owner';
  if (tier === 'approved') return 'FREE · Approved';
  if (tier === 'premium') return 'FREE · Premium';
  return `${starsForPost(user, plainLength, now)} Stars`;
}

export function pricingPublic(user, now = nowSeconds()) {
  return {
    shortMax: SHORT_POST_MAX,
    mediumMax: MEDIUM_POST_MAX,
    shortStars: PRICE_SHORT,
    mediumStars: PRICE_MEDIUM,
    longStars: PRICE_LONG,
    tier: accessTier(user, now),
    free: isFreePoster(user, now),
    label: priceLabel(user, 0, now),
  };
}
