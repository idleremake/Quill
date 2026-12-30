/**
 * KV lock and markOnce idempotency.
 * Keys must be 1–128 characters from A–Z a–z 0–9 _ - . : /
 */

import { kv } from 'sdk';
import { randomId } from './util.js';

const KEY_SAFE = /[^A-Za-z0-9_\-.:/]/g;

function storeKey(prefix, key) {
  const raw = `${prefix}:${String(key)}`.replace(KEY_SAFE, '_');
  if (raw.length <= 128) return raw;
  return raw.slice(0, 128);
}

export async function withLock(key, ttlSeconds, fn) {
  const lockKey = storeKey('lock', key);
  const token = randomId('t');
  const ttl = Math.max(1, Number(ttlSeconds) || 1);
  const acquired = await kv.add(lockKey, token, { ttl });
  if (!acquired) return undefined;

  try {
    return await fn();
  } finally {
    const current = await kv.get(lockKey, { consistent: true });
    if (current === token) await kv.delete(lockKey);
  }
}

export async function markOnce(key, ttlSeconds) {
  const onceKey = storeKey('once', key);
  const ttl = Math.max(1, Number(ttlSeconds) || 1);
  return kv.add(onceKey, 1, { ttl });
}

export async function clearOnce(key) {
  return kv.delete(storeKey('once', key));
}
