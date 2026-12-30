import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  resetWorld, sendCommand, checkout, pay, USER, OWNER, CHANNEL_ID,
  createPostInvoice, publishPost, previewEndpoint, premiumEndpoint,
  ctxFor, sampleBlocks, longText, callsOf,
} from './helpers.js';
import { EndpointError } from './mock-sdk.js';
import { getUserByTgId, setApproved, collectStats, getDraft } from '../tgcloud/lib/store.js';
import { paragraph, buttons, urlButton } from '../tgcloud/lib/rich.js';
import { faults } from './mock-sdk.js';
import saveDraftEndpoint from '../tgcloud/endpoints/saveDraft.js';

describe('Stars payments and publishing', () => {
  beforeEach(async () => {
    await resetWorld();
    await sendCommand(USER, '/start');
    await sendCommand(OWNER, '/start');
  });

  it('creates a length-based invoice, accepts checkout, and publishes once', async () => {
    const invoice = await createPostInvoice({
      channelChatId: CHANNEL_ID,
      blocks: sampleBlocks(longText(501)),
    }, ctxFor(USER));
    assert.equal(invoice.free, false);
    assert.equal(invoice.stars, 7);
    assert.match(invoice.invoiceUrl, /invoice/);

    await checkout(USER, invoice.payload, 7);
    const answer = callsOf('answerPreCheckoutQuery').at(-1);
    assert.equal(answer.params.ok, true);

    await pay(USER, invoice.payload, 7, 'chg_post_1');
    const channelPosts = callsOf('sendRichMessage').filter((c) => c.params.chat_id === CHANNEL_ID);
    assert.equal(channelPosts.length, 1);

    await pay(USER, invoice.payload, 7, 'chg_post_1');
    const again = callsOf('sendRichMessage').filter((c) => c.params.chat_id === CHANNEL_ID);
    assert.equal(again.length, 1);

    const stats = await collectStats();
    assert.equal(stats.posts, 1);
    assert.equal(stats.postStars, 7);
  });

  it('rejects a mismatched pre-checkout amount', async () => {
    const invoice = await createPostInvoice({
      channelChatId: CHANNEL_ID,
      blocks: sampleBlocks('short'),
    }, ctxFor(USER));
    assert.equal(invoice.stars, 5);
    await checkout(USER, invoice.payload, 10);
    assert.equal(callsOf('answerPreCheckoutQuery').at(-1).params.ok, false);
  });

  it('publishes immediately for approved users and sends a free DM preview', async () => {
    await setApproved(USER.id, true);
    const preview = await previewEndpoint({ blocks: sampleBlocks('Preview me') }, ctxFor(USER));
    assert.equal(preview.ok, true);
    assert.equal(preview.stars, 0);
    const dm = callsOf('sendRichMessage').filter((c) => c.params.chat_id === USER.id);
    assert.ok(dm.length >= 1);

    const published = await publishPost({
      channelChatId: CHANNEL_ID,
      blocks: sampleBlocks('Free post'),
    }, ctxFor(USER));
    assert.equal(published.ok, true);
    assert.match(published.link, /t\.me\/demochannel\//);
  });

  it('does not duplicate Read more buttons on preview, publish, fallback, or drafts', async () => {
    await setApproved(USER.id, true);
    const blocks = [
      paragraph('Channel update'),
      buttons([urlButton('Read more', 'https://telegram.org', { style: 'primary' })]),
    ];

    const preview = await previewEndpoint({ blocks }, ctxFor(USER));
    assert.equal(preview.ok, true);
    const previewSend = callsOf('sendRichMessage').filter((c) => c.params.chat_id === USER.id).at(-1);
    assert.equal(previewSend.params.reply_markup, undefined);
    assert.match(JSON.stringify(previewSend.params.rich_message), /Read more/);

    const draft = await getDraft(USER.id);
    assert.equal(draft.blocks.filter((block) => block.type === 'buttons').length, 1);
    assert.equal(draft.blocks.find((block) => block.type === 'buttons').buttons.length, 1);

    const saved = await saveDraftEndpoint({ blocks }, ctxFor(USER));
    assert.equal(saved.ok, true);
    const stored = await getDraft(USER.id);
    assert.equal(stored.blocks.filter((block) => block.type === 'buttons').length, 1);

    const published = await publishPost({ channelChatId: CHANNEL_ID, blocks }, ctxFor(USER));
    assert.equal(published.ok, true);
    const channelSend = callsOf('sendRichMessage').filter((c) => c.params.chat_id === CHANNEL_ID).at(-1);
    assert.equal(channelSend.params.reply_markup, undefined);
    assert.match(JSON.stringify(channelSend.params.rich_message), /Read more/);

    faults.rich = true;
    await previewEndpoint({ blocks }, ctxFor(USER));
    const fallback = callsOf('sendMessage').filter((c) => c.params.chat_id === USER.id).at(-1);
    assert.equal(fallback.params.reply_markup.inline_keyboard[0][0].text, 'Read more');
    assert.equal(fallback.params.text.includes('Read more'), false);
  });

  it('requires payment on publishPost for standard users', async () => {
    await assert.rejects(
      () => publishPost({ channelChatId: CHANNEL_ID, blocks: sampleBlocks('Paid') }, ctxFor(USER)),
      (err) => err instanceof EndpointError && err.parameters.code === 'PAYMENT_REQUIRED',
    );
  });

  it('activates a 30-day premium subscription and then allows free posts', async () => {
    const invoice = await premiumEndpoint({ action: 'subscribe' }, ctxFor(USER));
    assert.equal(invoice.stars, 100);
    await checkout(USER, invoice.payload, 100);
    assert.equal(callsOf('answerPreCheckoutQuery').at(-1).params.ok, true);

    const before = Math.floor(Date.now() / 1000);
    await pay(USER, invoice.payload, 100, 'chg_prem_1');
    const user = await getUserByTgId(USER.id);
    assert.ok(user.premiumUntil >= before + 2592000 - 5);

    await pay(USER, invoice.payload, 100, 'chg_prem_1');
    const again = await getUserByTgId(USER.id);
    assert.equal(again.premiumUntil, user.premiumUntil);

    const published = await publishPost({
      channelChatId: CHANNEL_ID,
      blocks: [paragraph(longText(1600))],
    }, ctxFor(USER));
    assert.equal(published.stars, 0);

    const stats = await collectStats();
    assert.equal(stats.premiumStars, 100);
    assert.equal(stats.premium, 1);
  });
});
