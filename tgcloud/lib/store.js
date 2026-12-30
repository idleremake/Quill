import { db } from 'sdk';
import { and, eq, gt, desc } from 'sdk/db';
import { users, channels, drafts, posts, payments, broadcasts } from '../schema.js';
import { nowSeconds } from './util.js';
import { isSudo } from './config.js';

export async function getUserByTgId(tgId) {
  return db.select().from(users).where(eq(users.tgId, Number(tgId))).get();
}

export async function upsertUser(from) {
  if (!from?.id) return null;
  const now = nowSeconds();
  const existing = await getUserByTgId(from.id);
  const patch = {
    firstName: from.first_name ?? existing?.firstName ?? '',
    lastName: from.last_name ?? existing?.lastName ?? null,
    username: from.username ?? existing?.username ?? null,
    updatedAt: now,
  };
  if (!existing) {
    const [row] = await db.insert(users).values({
      tgId: from.id,
      ...patch,
      isApproved: false,
      isRestricted: false,
      premiumUntil: 0,
      createdAt: now,
    }).returning().run();
    return row;
  }
  await db.update(users).set(patch).where(eq(users.tgId, from.id)).run();
  return getUserByTgId(from.id);
}

export async function setApproved(tgId, approved) {
  const user = await getUserByTgId(tgId);
  if (!user) {
    await upsertUser({ id: tgId, first_name: String(tgId) });
  }
  await db.update(users)
    .set({ isApproved: Boolean(approved), updatedAt: nowSeconds() })
    .where(eq(users.tgId, Number(tgId)))
    .run();
  return getUserByTgId(tgId);
}

export async function setRestricted(tgId, restricted, reason = null) {
  const user = await getUserByTgId(tgId);
  if (!user) {
    await upsertUser({ id: tgId, first_name: String(tgId) });
  }
  await db.update(users)
    .set({
      isRestricted: Boolean(restricted),
      restrictReason: restricted ? (reason || 'Restricted by the owner') : null,
      updatedAt: nowSeconds(),
    })
    .where(eq(users.tgId, Number(tgId)))
    .run();
  return getUserByTgId(tgId);
}

export async function setPremiumUntil(tgId, until) {
  await db.update(users)
    .set({ premiumUntil: Number(until) || 0, updatedAt: nowSeconds() })
    .where(eq(users.tgId, Number(tgId)))
    .run();
  return getUserByTgId(tgId);
}

export async function listApproved() {
  return db.select().from(users).where(eq(users.isApproved, true)).all();
}

export async function listRestricted() {
  return db.select().from(users).where(eq(users.isRestricted, true)).all();
}

export async function listBroadcastRecipients(cursor, limit) {
  const rows = await db.select().from(users)
    .where(gt(users.tgId, Number(cursor) || 0))
    .all();
  return rows
    .filter((row) => !row.isRestricted)
    .sort((a, b) => a.tgId - b.tgId)
    .slice(0, limit);
}

export async function getChannelByChatId(chatId) {
  return db.select().from(channels).where(eq(channels.chatId, Number(chatId))).get();
}

export async function upsertChannel(chat, extra = {}) {
  const now = nowSeconds();
  const existing = await getChannelByChatId(chat.id);
  const patch = {
    title: chat.title ?? existing?.title ?? '',
    username: chat.username ?? existing?.username ?? null,
    botCanPost: extra.botCanPost ?? existing?.botCanPost ?? false,
    active: extra.active ?? true,
    addedByUserId: extra.addedByUserId ?? existing?.addedByUserId ?? null,
    updatedAt: now,
  };
  if (!existing) {
    const [row] = await db.insert(channels).values({
      chatId: chat.id,
      ...patch,
      createdAt: now,
    }).returning().run();
    return row;
  }
  await db.update(channels).set(patch).where(eq(channels.chatId, chat.id)).run();
  return getChannelByChatId(chat.id);
}

export async function deactivateChannel(chatId) {
  await db.update(channels)
    .set({ active: false, botCanPost: false, updatedAt: nowSeconds() })
    .where(eq(channels.chatId, Number(chatId)))
    .run();
}

export async function listActiveChannels() {
  const rows = await db.select().from(channels).where(eq(channels.active, true)).all();
  return rows.filter((row) => row.botCanPost);
}

export async function getDraft(userId) {
  return db.select().from(drafts).where(eq(drafts.userId, Number(userId))).get();
}

export async function saveDraft(userId, blocks, title = '') {
  const now = nowSeconds();
  const existing = await getDraft(userId);
  if (!existing) {
    const [row] = await db.insert(drafts).values({
      userId: Number(userId),
      title: title || '',
      blocks,
      updatedAt: now,
    }).returning().run();
    return row;
  }
  await db.update(drafts)
    .set({ title: title || '', blocks, updatedAt: now })
    .where(eq(drafts.userId, Number(userId)))
    .run();
  return getDraft(userId);
}

export async function insertPost(row) {
  const [saved] = await db.insert(posts).values(row).returning().run();
  return saved;
}

export async function getPostByPaymentId(paymentId) {
  return db.select().from(posts).where(eq(posts.paymentId, Number(paymentId))).get();
}

export async function insertPayment(row) {
  const [saved] = await db.insert(payments).values(row).returning().run();
  return saved;
}

export async function getPaymentById(id) {
  return db.select().from(payments).where(eq(payments.id, Number(id))).get();
}

export async function getPaymentByPayload(payload) {
  return db.select().from(payments).where(eq(payments.payload, String(payload))).get();
}

export async function getPaymentByChargeId(chargeId) {
  if (!chargeId) return null;
  return db.select().from(payments).where(eq(payments.telegramChargeId, String(chargeId))).get();
}

export async function updatePayment(id, patch) {
  await db.update(payments).set(patch).where(eq(payments.id, Number(id))).run();
  return getPaymentById(id);
}

export async function insertBroadcast(row) {
  const [saved] = await db.insert(broadcasts).values(row).returning().run();
  return saved;
}

export async function getBroadcast(id) {
  return db.select().from(broadcasts).where(eq(broadcasts.id, Number(id))).get();
}

export async function updateBroadcast(id, patch) {
  await db.update(broadcasts).set(patch).where(eq(broadcasts.id, Number(id))).run();
  return getBroadcast(id);
}

export async function collectStats() {
  const now = nowSeconds();
  const allUsers = await db.select().from(users).all();
  const allChannels = await db.select().from(channels).all();
  const allPosts = await db.select().from(posts).all();
  const paid = await db.select().from(payments).where(eq(payments.status, 'paid')).all();

  const approved = allUsers.filter((u) => u.isApproved).length;
  const restricted = allUsers.filter((u) => u.isRestricted).length;
  const premium = allUsers.filter((u) => Number(u.premiumUntil) > now).length;
  const connected = allChannels.filter((c) => c.active && c.botCanPost).length;
  const postStars = paid.filter((p) => p.kind === 'post').reduce((sum, p) => sum + (p.stars || 0), 0);
  const premiumStars = paid.filter((p) => p.kind === 'premium').reduce((sum, p) => sum + (p.stars || 0), 0);

  return {
    users: allUsers.length,
    approved,
    premium,
    restricted,
    channels: connected,
    posts: allPosts.filter((p) => p.status === 'published').length,
    postStars,
    premiumStars,
    totalStars: postStars + premiumStars,
  };
}

export function userIsRestricted(user) {
  return Boolean(user?.isRestricted) && !isSudo(user?.tgId);
}

export { users, channels, drafts, posts, payments, broadcasts, and, eq, desc };
