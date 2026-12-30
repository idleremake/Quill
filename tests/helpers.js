import {
  resetMock, setChat, setMember, callsOf, taskQueue,
} from './mock-sdk.js';
import messageHandler from '../tgcloud/handlers/message.js';
import callbackHandler from '../tgcloud/handlers/callback_query.js';
import checkoutHandler from '../tgcloud/handlers/pre_checkout_query.js';
import memberHandler from '../tgcloud/handlers/my_chat_member.js';
import sendBroadcast from '../tgcloud/tasks/sendBroadcast.js';
import bootstrap from '../tgcloud/endpoints/bootstrap.js';
import channelsEndpoint from '../tgcloud/endpoints/channels.js';
import previewEndpoint from '../tgcloud/endpoints/preview.js';
import createPostInvoice from '../tgcloud/endpoints/createPostInvoice.js';
import publishPost from '../tgcloud/endpoints/publishPost.js';
import premiumEndpoint from '../tgcloud/endpoints/premium.js';
import { paragraph } from '../tgcloud/lib/rich.js';

export const OWNER = { id: 6294805935, first_name: 'Ishant', username: 'owner' };
export const USER = { id: 111, first_name: 'Ada', username: 'ada' };
export const OTHER = { id: 222, first_name: 'Lin', username: 'lin' };
export const CHANNEL_ID = -1001234567890;
export const BOT_ID = 9001;

export function ctxFor(user) {
  return { initData: { user } };
}

export function sampleBlocks(text = 'Hello channel') {
  return [paragraph(text)];
}

export function longText(n) {
  return 'a'.repeat(n);
}

export async function resetWorld() {
  process.env.WEBAPP_URL = 'https://app.example.test/';
  process.env.PREMIUM_PRICE_STARS = '100';
  resetMock();
  setChat({
    id: CHANNEL_ID,
    type: 'channel',
    title: 'Demo Channel',
    username: 'demochannel',
  });
  setMember(CHANNEL_ID, BOT_ID, { status: 'administrator', can_post_messages: true });
  setMember(CHANNEL_ID, USER.id, { status: 'administrator' });
  setMember(CHANNEL_ID, OWNER.id, { status: 'creator' });
  setMember(CHANNEL_ID, OTHER.id, { status: 'member' });
}

export async function sendCommand(user, text, extra = {}) {
  await messageHandler({
    message_id: extra.message_id ?? 1,
    chat: extra.chat ?? { id: user.id, type: 'private' },
    from: user,
    text,
    reply_to_message: extra.reply_to_message,
    successful_payment: extra.successful_payment,
  });
}

export async function press(user, data) {
  await callbackHandler({
    id: 'cb1',
    from: user,
    data,
    message: { message_id: 9, chat: { id: user.id, type: 'private' } },
  });
}

export async function checkout(user, payload, amount) {
  await checkoutHandler({
    id: 'pc1',
    from: user,
    currency: 'XTR',
    total_amount: amount,
    invoice_payload: payload,
  });
}

export async function pay(user, payload, amount, chargeId = 'chg_1') {
  await sendCommand(user, undefined, {
    successful_payment: {
      currency: 'XTR',
      total_amount: amount,
      invoice_payload: payload,
      telegram_payment_charge_id: chargeId,
      provider_payment_charge_id: 'prov_1',
    },
  });
}

export async function drainBroadcasts() {
  const ran = [];
  while (taskQueue.length) {
    const job = taskQueue.shift();
    ran.push(job);
    if (job.name === 'sendBroadcast') {
      await sendBroadcast(job.input, { task: { name: 'sendBroadcast' } });
    }
  }
  return ran;
}

export function lastRich() {
  const list = callsOf('sendRichMessage');
  return list[list.length - 1] ?? null;
}

export function richTexts() {
  return callsOf('sendRichMessage').map((c) => JSON.stringify(c.params.rich_message));
}

export {
  messageHandler, callbackHandler, checkoutHandler, memberHandler,
  bootstrap, channelsEndpoint, previewEndpoint, createPostInvoice, publishPost, premiumEndpoint,
  callsOf, taskQueue,
};
