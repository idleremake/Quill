/**
 * Runtime configuration.
 *
 * Telegram Serverless isolates typically cannot read process.env. Defaults
 * below are the production values; tests and local runs may override them
 * through process.env or globalThis.__TGCLOUD_ENV__.
 */

import { readEnv } from './util.js';

export const OWNER_ID = 6294805935;

export const PREMIUM_PERIOD_SECONDS = 2592000;
export const DEFAULT_PREMIUM_PRICE_STARS = 100;
export const DEFAULT_WEBAPP_URL = 'https://app8925760218.tgcloud.ai/';

export const SHORT_POST_MAX = 500;
export const MEDIUM_POST_MAX = 1500;
export const PRICE_SHORT = 5;
export const PRICE_MEDIUM = 7;
export const PRICE_LONG = 10;

export const BROADCAST_BATCH_SIZE = 25;
export const MAX_RICH_CHARS = 32768;
export const MAX_BLOCKS = 500;
export const MAX_TABLE_COLS = 20;
export const MAX_BUTTONS_PER_ROW = 8;

function parseIdList(raw) {
  if (!raw) return [];
  return String(raw)
    .split(/[,\s]+/)
    .map((part) => Number.parseInt(part, 10))
    .filter((n) => Number.isFinite(n) && n > 0);
}

export function sudoUserIds() {
  const extra = parseIdList(readEnv('SUDO_USER_IDS'));
  return [...new Set([OWNER_ID, ...extra])];
}

export function isSudo(userId) {
  return sudoUserIds().includes(Number(userId));
}

export function premiumPriceStars() {
  const raw = readEnv('PREMIUM_PRICE_STARS');
  const n = Number.parseInt(raw ?? '', 10);
  if (Number.isFinite(n) && n > 0 && n <= 10000) return n;
  return DEFAULT_PREMIUM_PRICE_STARS;
}

export function webAppUrl() {
  const raw = (readEnv('WEBAPP_URL') || DEFAULT_WEBAPP_URL).trim();
  if (/^https:\/\//i.test(raw)) return raw.replace(/\/+$/, '') + '/';
  return '';
}
