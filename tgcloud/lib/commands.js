import { tasks } from 'sdk';
import { sendRich } from './telegram.js';
import { isSudo } from './config.js';
import { parseUserId, nowSeconds, displayName } from './util.js';
import {
  upsertUser, getUserByTgId, setApproved, setRestricted, listApproved, listRestricted,
  collectStats, insertBroadcast, userIsRestricted,
} from './store.js';
import {
  startBlocks, helpBlocks, statsBlocks, premiumBlocks, restrictedBlocks,
  ownerNotice, invoiceBlocks,
} from './screens.js';
import { createPremiumInvoiceForUser } from './payments.js';
import { richEmoji } from './emoji.js';
import { heading, paragraph, buttons, callbackButton } from './rich.js';

async function reply(chatId, blocks) {
  return sendRich(chatId, blocks);
}

function denyOwner(chatId) {
  return reply(chatId, ownerNotice('This command is only available to the bot owner.'));
}

export async function ensureUser(from) {
  return upsertUser(from);
}

export async function guardRestricted(chatId, user) {
  if (userIsRestricted(user)) {
    await reply(chatId, restrictedBlocks(user));
    return true;
  }
  return false;
}

export async function cmdStart(message, user) {
  await reply(message.chat.id, startBlocks(message.from || user));
}

export async function cmdHelp(message) {
  await reply(message.chat.id, helpBlocks(message.from.id));
}

export async function cmdStats(message) {
  if (!isSudo(message.from.id)) return denyOwner(message.chat.id);
  const stats = await collectStats();
  await reply(message.chat.id, statsBlocks(stats));
}

export async function cmdPremium(message, user) {
  await reply(message.chat.id, premiumBlocks(user));
}

export async function cmdPremiumBuy(chatId, user) {
  if (isSudo(user.tgId) || user.isApproved) {
    await reply(chatId, premiumBlocks(user));
    return;
  }
  const invoice = await createPremiumInvoiceForUser(user);
  await reply(chatId, invoiceBlocks(invoice.invoiceUrl, `Subscribe for ${invoice.stars} Stars / 30 days.`));
}

export async function cmdApprove(message, args) {
  if (!isSudo(message.from.id)) return denyOwner(message.chat.id);
  const chatId = message.chat.id;

  if (args[0] === 'list') {
    const rows = await listApproved();
    const text = rows.length
      ? rows.map((row) => `${row.tgId}${row.username ? ` @${row.username}` : ''}`).join('\n')
      : 'No approved users.';
    await reply(chatId, [
      heading([richEmoji('ok'), ' Approved users'], 2),
      paragraph(text),
    ]);
    return;
  }

  if (args[0] === 'remove') {
    const id = parseUserId(args[1]);
    if (!id) {
      await reply(chatId, ownerNotice('Usage: /approve remove <user_id>'));
      return;
    }
    await setApproved(id, false);
    await reply(chatId, ownerNotice(`Removed free posting for ${id}.`));
    return;
  }

  const id = parseUserId(args[0]);
  if (!id) {
    await reply(chatId, ownerNotice('Usage: /approve <user_id> | /approve remove <user_id> | /approve list'));
    return;
  }
  await setApproved(id, true);
  await reply(chatId, ownerNotice(`User ${id} can publish for free.`));
  await sendRich(id, [
    heading([richEmoji('ok'), ' Approved'], 2),
    paragraph('You can publish channel posts for free.'),
  ]).catch(() => null);
}

export async function cmdRestrict(message, args, { lift = false } = {}) {
  if (!isSudo(message.from.id)) return denyOwner(message.chat.id);
  const chatId = message.chat.id;

  if (!lift && args[0] === 'list') {
    const rows = await listRestricted();
    const text = rows.length
      ? rows.map((row) => `${row.tgId}${row.restrictReason ? ` — ${row.restrictReason}` : ''}`).join('\n')
      : 'No restricted users.';
    await reply(chatId, [
      heading([richEmoji('blocked'), ' Restricted users'], 2),
      paragraph(text),
    ]);
    return;
  }

  const removing = lift || args[0] === 'remove';
  const id = parseUserId(removing && args[0] === 'remove' ? args[1] : args[0]);
  if (!id) {
    await reply(chatId, ownerNotice(removing
      ? 'Usage: /restrict remove <user_id> or /unrestrict <user_id>'
      : 'Usage: /restrict <user_id> [reason] | /restrict remove <user_id> | /restrict list'));
    return;
  }
  if (isSudo(id)) {
    await reply(chatId, ownerNotice('Owner and sudo accounts cannot be restricted.'));
    return;
  }

  if (removing) {
    await setRestricted(id, false);
    await reply(chatId, ownerNotice(`Restriction lifted for ${id}.`));
    return;
  }

  const reason = args.slice(1).join(' ').trim() || 'Restricted by the owner';
  await setRestricted(id, true, reason);
  await reply(chatId, ownerNotice(`Restricted ${id}. ${reason}`));
}

export async function cmdBroadcast(message, rest) {
  if (!isSudo(message.from.id)) return denyOwner(message.chat.id);
  const chatId = message.chat.id;
  const replyTo = message.reply_to_message;
  const text = String(rest || '').trim();

  if (!text && !replyTo) {
    await reply(chatId, ownerNotice('Usage: /broadcast <text> or reply to a message with /broadcast.'));
    return;
  }

  const broadcast = await insertBroadcast({
    ownerId: message.from.id,
    mode: replyTo ? 'copy' : 'text',
    text: text || replyTo.text || replyTo.caption || '',
    fromChatId: replyTo ? message.chat.id : null,
    fromMessageId: replyTo ? replyTo.message_id : null,
    status: 'queued',
    cursor: 0,
    sent: 0,
    failed: 0,
    blocked: 0,
    skipped: 0,
    createdAt: nowSeconds(),
  });

  await tasks.enqueue('sendBroadcast', { broadcastId: broadcast.id, cursor: 0 });
  await reply(chatId, [
    heading([richEmoji('bell'), ' Broadcast queued'], 2),
    paragraph(`Broadcast #${broadcast.id} is sending in batches.`),
  ]);
}

export async function dispatchMessage(message) {
  if (!message?.from || message.from.is_bot) return;
  const user = await ensureUser(message.from);

  if (message.successful_payment) {
    const { handleSuccessfulPayment } = await import('./payments.js');
    await handleSuccessfulPayment(message);
    return;
  }

  const parsed = (await import('./util.js')).parseCommand(message.text);
  if (!parsed) return;

  if (await guardRestricted(message.chat.id, user)) {
    return;
  }

  switch (parsed.cmd) {
    case 'start':
      return cmdStart(message, user);
    case 'help':
      return cmdHelp(message);
    case 'stats':
      return cmdStats(message);
    case 'premium':
      return cmdPremium(message, user);
    case 'approve':
      return cmdApprove(message, parsed.args);
    case 'restrict':
      return cmdRestrict(message, parsed.args);
    case 'unrestrict':
      return cmdRestrict(message, parsed.args, { lift: true });
    case 'broadcast':
      return cmdBroadcast(message, parsed.rest);
    default:
      return undefined;
  }
}

export async function dispatchCallback(query) {
  const from = query.from;
  if (!from) return;
  const user = await ensureUser(from);
  const chatId = query.message?.chat?.id ?? from.id;
  const data = query.data || '';

  const { api } = await import('sdk');
  await api.answerCallbackQuery({ callback_query_id: query.id }).catch(() => null);

  if (userIsRestricted(user)) {
    await reply(chatId, restrictedBlocks(user));
    return;
  }

  if (data === 'start') return reply(chatId, startBlocks(from));
  if (data === 'help') return reply(chatId, helpBlocks(from.id));
  if (data === 'premium') return reply(chatId, premiumBlocks(user));
  if (data === 'premium_buy') return cmdPremiumBuy(chatId, user);
  if (data === 'need_webapp') {
    const { needWebAppBlocks } = await import('./screens.js');
    return reply(chatId, needWebAppBlocks());
  }
}

export { getUserByTgId, displayName, buttons, callbackButton };
