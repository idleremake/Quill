import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  resetWorld, sendCommand, press, drainBroadcasts, OWNER, USER, OTHER,
  lastRich, richTexts, callsOf, CHANNEL_ID,
} from './helpers.js';
import { getUserByTgId, setRestricted, upsertUser } from '../tgcloud/lib/store.js';
import { EMOJIS } from '../tgcloud/lib/emoji.js';

describe('bot commands', () => {
  beforeEach(async () => {
    await resetWorld();
  });

  it('/start registers the user and sends AdaptivePixelEmoji rich buttons', async () => {
    await sendCommand(USER, '/start');
    const user = await getUserByTgId(USER.id);
    assert.equal(user.username, 'ada');
    const sent = lastRich();
    assert.equal(sent.params.chat_id, USER.id);
    const blob = JSON.stringify(sent.params.rich_message);
    assert.match(blob, new RegExp(EMOJIS.pencil.id));
    assert.match(blob, /Open Editor/);
    assert.match(blob, /web_app/);
  });

  it('/help explains formatting and hides owner commands from normal users', async () => {
    await sendCommand(USER, '/help');
    const userHelp = JSON.stringify(lastRich().params.rich_message);
    assert.match(userHelp, /5 Stars/);
    assert.equal(userHelp.includes('/stats'), false);

    await sendCommand(OWNER, '/help');
    const ownerHelp = JSON.stringify(lastRich().params.rich_message);
    assert.match(ownerHelp, /\/stats/);
    assert.match(ownerHelp, /\/broadcast/);
  });

  it('/stats is owner-only and shows a metrics table', async () => {
    await sendCommand(USER, '/start');
    await sendCommand(USER, '/stats');
    assert.match(JSON.stringify(lastRich().params.rich_message), /only available to the bot owner/);

    await sendCommand(OWNER, '/stats');
    const blob = JSON.stringify(lastRich().params.rich_message);
    assert.match(blob, /"type":"table"/);
    assert.match(blob, /Users/);
    assert.match(blob, /Stars total/);
  });

  it('/premium shows the pay-per-post tier and can issue a Stars invoice', async () => {
    await sendCommand(USER, '/premium');
    assert.match(JSON.stringify(lastRich().params.rich_message), /Pay-per-post/);
    await press(USER, 'premium_buy');
    const invoice = callsOf('createInvoiceLink').at(-1);
    assert.equal(invoice.params.currency, 'XTR');
    assert.equal(invoice.params.subscription_period, 2592000);
    assert.equal(invoice.params.prices[0].amount, 100);
    assert.match(JSON.stringify(lastRich().params.rich_message), /Pay with Stars/);
  });

  it('/approve grants, lists, and revokes free posting', async () => {
    await sendCommand(USER, '/approve 111');
    assert.match(JSON.stringify(lastRich().params.rich_message), /only available to the bot owner/);

    await sendCommand(OWNER, `/approve ${USER.id}`);
    assert.equal((await getUserByTgId(USER.id)).isApproved, true);

    await sendCommand(OWNER, '/approve list');
    assert.match(JSON.stringify(lastRich().params.rich_message), /111/);

    await sendCommand(OWNER, `/approve remove ${USER.id}`);
    assert.equal((await getUserByTgId(USER.id)).isApproved, false);
  });

  it('/restrict blocks a user, refuses sudo targets, and /unrestrict lifts it', async () => {
    await sendCommand(USER, `/restrict ${OTHER.id}`);
    assert.match(JSON.stringify(lastRich().params.rich_message), /only available to the bot owner/);

    await sendCommand(OWNER, `/restrict ${OWNER.id} nope`);
    assert.match(JSON.stringify(lastRich().params.rich_message), /cannot be restricted/);

    await sendCommand(OWNER, `/restrict ${USER.id} spam`);
    assert.equal((await getUserByTgId(USER.id)).isRestricted, true);

    await sendCommand(USER, '/help');
    assert.match(JSON.stringify(lastRich().params.rich_message), /Access restricted/);

    await sendCommand(OWNER, '/restrict list');
    assert.match(JSON.stringify(lastRich().params.rich_message), /111/);

    await sendCommand(OWNER, `/unrestrict ${USER.id}`);
    assert.equal((await getUserByTgId(USER.id)).isRestricted, false);
  });

  it('/broadcast sends to non-restricted users in batches and reports completion', async () => {
    await sendCommand(USER, '/start');
    await sendCommand(OTHER, '/start');
    await sendCommand(OWNER, '/start');
    await setRestricted(OTHER.id, true, 'spam');

    await sendCommand(USER, '/broadcast hi');
    assert.match(JSON.stringify(lastRich().params.rich_message), /only available to the bot owner/);

    await sendCommand(OWNER, '/broadcast Hello everyone');
    await drainBroadcasts();

    const texts = callsOf('sendMessage').map((c) => c.params);
    const delivered = texts.filter((p) => p.text === 'Hello everyone').map((p) => p.chat_id).sort();
    assert.deepEqual(delivered, [USER.id, OWNER.id].sort());
    assert.match(richTexts().at(-1), /Broadcast finished/);
  });

  it('restricted users are stopped on /start', async () => {
    await upsertUser(USER);
    await setRestricted(USER.id, true, 'abuse');
    await sendCommand(USER, '/start');
    assert.match(JSON.stringify(lastRich().params.rich_message), /Access restricted/);
  });
});
