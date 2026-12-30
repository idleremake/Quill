import { api } from 'sdk';
import { markOnce, withLock } from './locks.js';
import { sanitizePayload } from './rich.js';
import { starsForPost, isFreePoster } from './pricing.js';
import { premiumPriceStars, PREMIUM_PERIOD_SECONDS } from './config.js';
import { createStarsInvoiceLink, verifyChannelAccess, sendRich } from './telegram.js';
import {
  getUserByTgId, upsertUser, insertPayment, getPaymentByPayload, getPaymentByChargeId,
  updatePayment, getPaymentById, setPremiumUntil, getPostByPaymentId,
} from './store.js';
import { publishChannelPost, notifyPublished } from './publish.js';
import { nowSeconds, randomId } from './util.js';
import { ownerNotice } from './screens.js';

export async function createPostInvoiceForUser(user, { channelRef, blocks }) {
  const clean = sanitizePayload(blocks);
  if (!clean.ok) return clean;

  const access = await verifyChannelAccess(channelRef, user.tgId);
  if (!access.ok) return access;

  const stars = starsForPost(user, clean.plainLength);
  if (stars === 0) {
    return {
      ok: true,
      free: true,
      stars: 0,
      plainLength: clean.plainLength,
      channelChatId: access.chat.id,
    };
  }

  const payment = await insertPayment({
    userId: user.tgId,
    kind: 'post',
    payload: `pending:${randomId()}`,
    stars,
    status: 'pending',
    channelChatId: access.chat.id,
    blocks: clean.blocks,
    plainLength: clean.plainLength,
    createdAt: nowSeconds(),
  });
  const payload = `post:${payment.id}`;
  await updatePayment(payment.id, { payload });

  const url = await createStarsInvoiceLink({
    title: 'Channel post',
    description: `Publish a ${clean.plainLength}-character post (${stars} Stars).`,
    payload,
    stars,
  });

  return {
    ok: true,
    free: false,
    stars,
    plainLength: clean.plainLength,
    paymentId: payment.id,
    payload,
    invoiceUrl: url,
    channelChatId: access.chat.id,
  };
}

export async function createPremiumInvoiceForUser(user) {
  if (isFreePoster(user) && !user.isApproved) {
    // Owner and active premium do not need a new invoice; approved users may still subscribe.
  }
  const stars = premiumPriceStars();
  const payment = await insertPayment({
    userId: user.tgId,
    kind: 'premium',
    payload: `pending:${randomId()}`,
    stars,
    status: 'pending',
    createdAt: nowSeconds(),
  });
  const payload = `prem:${payment.id}`;
  await updatePayment(payment.id, { payload });

  const url = await createStarsInvoiceLink({
    title: 'Premium 30 days',
    description: 'Unlimited channel posts for 30 days.',
    payload,
    stars,
    subscriptionPeriod: PREMIUM_PERIOD_SECONDS,
  });

  return { ok: true, stars, paymentId: payment.id, payload, invoiceUrl: url };
}

export async function answerCheckout(query) {
  const payload = query?.invoice_payload;
  const payment = await getPaymentByPayload(payload);
  const user = await getUserByTgId(query.from?.id);

  const deny = async (message) => {
    await api.answerPreCheckoutQuery({
      pre_checkout_query_id: query.id,
      ok: false,
      error_message: message,
    });
    return { ok: false, error: message };
  };

  if (!payment) return deny('This invoice is no longer valid.');
  if (payment.status === 'paid') return deny('This invoice was already paid.');
  if (!user || user.isRestricted) return deny('This account cannot complete the payment.');
  if (payment.userId !== user.tgId) return deny('This invoice belongs to another account.');
  if (query.currency && query.currency !== 'XTR') return deny('Only Telegram Stars are accepted.');
  if (Number(query.total_amount) !== Number(payment.stars)) return deny('The Stars amount does not match this invoice.');

  if (payment.kind === 'post') {
    const access = await verifyChannelAccess(payment.channelChatId, user.tgId);
    if (!access.ok) return deny(access.error);
  }

  await api.answerPreCheckoutQuery({
    pre_checkout_query_id: query.id,
    ok: true,
  });
  return { ok: true };
}

async function fulfillPost(payment, chargeId) {
  const existing = await getPostByPaymentId(payment.id);
  if (existing) {
    await updatePayment(payment.id, {
      status: 'paid',
      telegramChargeId: chargeId,
      paidAt: payment.paidAt || nowSeconds(),
      postId: existing.id,
    });
    return { ok: true, duplicate: true, post: existing };
  }

  const result = await publishChannelPost({
    userId: payment.userId,
    channelRef: payment.channelChatId,
    blocks: payment.blocks,
    starsPaid: payment.stars,
    paymentId: payment.id,
  });

  if (!result.ok) {
    await updatePayment(payment.id, {
      status: 'paid_unpublished',
      telegramChargeId: chargeId,
      paidAt: nowSeconds(),
    });
    await sendRich(payment.userId, ownerNotice(`Payment received, but publishing failed: ${result.error}`));
    return result;
  }

  await updatePayment(payment.id, {
    status: 'paid',
    telegramChargeId: chargeId,
    paidAt: nowSeconds(),
    postId: result.post.id,
  });
  await notifyPublished(payment.userId, result, payment.stars);
  return result;
}

async function fulfillPremium(payment, successfulPayment) {
  const user = await getUserByTgId(payment.userId) || await upsertUser({ id: payment.userId, first_name: String(payment.userId) });
  const now = nowSeconds();
  const fromApi = Number(successfulPayment?.subscription_expiration_date) || 0;
  const base = Math.max(now, Number(user.premiumUntil) || 0);
  const until = fromApi > now ? fromApi : base + PREMIUM_PERIOD_SECONDS;
  await setPremiumUntil(payment.userId, until);
  await updatePayment(payment.id, {
    status: 'paid',
    telegramChargeId: successfulPayment.telegram_payment_charge_id,
    paidAt: now,
  });
  await sendRich(payment.userId, ownerNotice(`Premium is active until ${new Date(until * 1000).toISOString().slice(0, 10)}.`));
  return { ok: true, premiumUntil: until };
}

export async function handleSuccessfulPayment(message) {
  const successful = message.successful_payment;
  if (!successful) return { ok: false };
  const chargeId = successful.telegram_payment_charge_id;
  const payload = successful.invoice_payload;

  return withLock(`pay:${chargeId || payload}`, 30, async () => {
    const already = chargeId ? await getPaymentByChargeId(chargeId) : null;
    if (already?.status === 'paid') return { ok: true, duplicate: true, payment: already };

    const first = await markOnce(`charge:${chargeId || payload}`, 86400 * 30);
    if (!first) {
      const payment = await getPaymentByPayload(payload);
      return { ok: true, duplicate: true, payment };
    }

    const payment = await getPaymentByPayload(payload);
    if (!payment) return { ok: false, error: 'Unknown payment payload.' };
    if (payment.status === 'paid') return { ok: true, duplicate: true, payment };

    if (payment.kind === 'premium') {
      return fulfillPremium(payment, successful);
    }
    return fulfillPost(payment, chargeId);
  });
}

export { getPaymentById };
