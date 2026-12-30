import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  resetWorld, memberHandler, channelsEndpoint, bootstrap, sendCommand,
  USER, OTHER, OWNER, CHANNEL_ID, BOT_ID, ctxFor, sampleBlocks, createPostInvoice,
} from './helpers.js';
import { setMember, setChat } from './mock-sdk.js';
import { EndpointError } from './mock-sdk.js';
import { getChannelByChatId } from '../tgcloud/lib/store.js';
import { verifyChannelAccess } from '../tgcloud/lib/telegram.js';

describe('channel admin verification', () => {
  beforeEach(async () => {
    await resetWorld();
    await sendCommand(USER, '/start');
  });

  it('tracks channels from my_chat_member when the bot becomes a posting admin', async () => {
    await memberHandler({
      chat: { id: CHANNEL_ID, type: 'channel', title: 'Demo Channel', username: 'demochannel' },
      from: USER,
      new_chat_member: { status: 'administrator', can_post_messages: true, user: { id: BOT_ID } },
    });
    const row = await getChannelByChatId(CHANNEL_ID);
    assert.equal(row.active, true);
    assert.equal(row.botCanPost, true);

    const listed = await channelsEndpoint({ action: 'list' }, ctxFor(USER));
    assert.equal(listed.channels.length, 1);
    assert.equal(listed.channels[0].username, 'demochannel');
  });

  it('lets a channel admin add a channel by username after a live access check', async () => {
    const added = await channelsEndpoint({ action: 'add', ref: '@demochannel' }, ctxFor(USER));
    assert.equal(added.channel.chatId, CHANNEL_ID);
  });

  it('rejects a non-admin user and a bot without can_post_messages', async () => {
    const deniedUser = await verifyChannelAccess(CHANNEL_ID, OTHER.id);
    assert.equal(deniedUser.ok, false);
    assert.match(deniedUser.error, /administrator/);

    await assert.rejects(
      () => channelsEndpoint({ action: 'add', ref: CHANNEL_ID }, ctxFor(OTHER)),
      (err) => err instanceof EndpointError && err.parameters.code === 'CHANNEL_DENIED',
    );

    setMember(CHANNEL_ID, BOT_ID, { status: 'administrator', can_post_messages: false });
    const deniedBot = await verifyChannelAccess(CHANNEL_ID, USER.id);
    assert.equal(deniedBot.ok, false);
    assert.match(deniedBot.error, /Post Messages/);

    await assert.rejects(
      () => createPostInvoice({ channelChatId: CHANNEL_ID, blocks: sampleBlocks('Nope') }, ctxFor(USER)),
      (err) => err instanceof EndpointError,
    );
  });

  it('bootstrap hides channels the current user cannot administer', async () => {
    await channelsEndpoint({ action: 'add', ref: CHANNEL_ID }, ctxFor(USER));
    const ownerBoot = await bootstrap({}, ctxFor(OWNER));
    assert.equal(ownerBoot.channels.length, 1);

    setMember(CHANNEL_ID, USER.id, { status: 'member' });
    const userBoot = await bootstrap({}, ctxFor(USER));
    assert.equal(userBoot.channels.length, 0);
  });

  it('marks a channel inactive when the bot is removed', async () => {
    await memberHandler({
      chat: { id: CHANNEL_ID, type: 'channel', title: 'Demo Channel', username: 'demochannel' },
      from: USER,
      new_chat_member: { status: 'administrator', can_post_messages: true, user: { id: BOT_ID } },
    });
    await memberHandler({
      chat: { id: CHANNEL_ID, type: 'channel', title: 'Demo Channel', username: 'demochannel' },
      from: USER,
      new_chat_member: { status: 'left', user: { id: BOT_ID } },
    });
    const row = await getChannelByChatId(CHANNEL_ID);
    assert.equal(row.active, false);
  });

  it('does not treat a group as a publish target', async () => {
    setChat({ id: -50, type: 'supergroup', title: 'Group' });
    const result = await verifyChannelAccess(-50, USER.id);
    assert.equal(result.ok, false);
    assert.match(result.error, /not a channel/);
  });
});
