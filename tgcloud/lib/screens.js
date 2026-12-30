import {
  heading, paragraph, footer, divider, buttons, callbackButton, webAppButton, urlButton, table, cell,
} from './rich.js';
import { richEmoji } from './emoji.js';
import { displayName, formatUtcDate } from './util.js';
import { webAppUrl, premiumPriceStars, isSudo } from './config.js';
import { accessTier, isPremiumActive } from './pricing.js';

function editorButton() {
  const url = webAppUrl();
  if (url) return webAppButton('Open Editor', url, { style: 'primary' });
  return callbackButton('Open Editor', 'need_webapp', { style: 'primary' });
}

export function restrictedBlocks(user) {
  const reason = user?.restrictReason ? ` Reason: ${user.restrictReason}` : '';
  return [
    heading([richEmoji('blocked'), ' Access restricted'], 2),
    paragraph(`This bot is not available for your account.${reason}`),
    footer('If you think this is a mistake, contact the bot owner.'),
  ];
}

export function startBlocks(user) {
  const name = displayName(user);
  return [
    heading([richEmoji('pencil'), ' Telegram Formatting'], 1),
    paragraph([
      richEmoji('news'),
      ` Hi ${name}. Compose rich channel posts with headings, tables, spoilers, quotes, and AdaptivePixelEmoji.`,
    ]),
    paragraph([
      richEmoji('star'),
      ' Pay-per-post is 5 / 7 / 10 Stars by length. Approved users, Premium, and the owner post for free.',
    ]),
    divider(),
    buttons([
      editorButton(),
      callbackButton('Help', 'help'),
      callbackButton('Premium', 'premium'),
    ], 'left'),
    footer('Add the bot as a channel admin with Post Messages, then publish from the editor.'),
  ];
}

export function helpBlocks(userId) {
  const blocks = [
    heading([richEmoji('bookmark'), ' How it works'], 2),
    paragraph('The editor builds Bot API 10.5 rich messages: H1–H6, paragraphs with bold, italic, underline, strikethrough, spoiler, inline code and links, blockquotes, expandable quotes, code blocks, tables, in-message buttons, dividers, and footers.'),
    paragraph([
      richEmoji('coin'),
      ' Stars pricing by plain-text length: ≤500 chars = 5 Stars, 501–1,500 = 7 Stars, over 1,500 = 10 Stars. Send a free preview to your DM before you pay.',
    ]),
    paragraph([
      richEmoji('bell'),
      ' Add this bot to your channel as an administrator and enable Post Messages. Then open the editor, pick the channel, and publish.',
    ]),
    divider(),
    paragraph('Commands: /start /help /premium'),
  ];
  if (isSudo(userId)) {
    blocks.push(paragraph('Owner: /stats /broadcast /approve /restrict /unrestrict'));
  }
  blocks.push(buttons([
    editorButton(),
    callbackButton('Premium', 'premium'),
    callbackButton('Back', 'start'),
  ]));
  return blocks;
}

export function statsBlocks(stats) {
  return [
    heading([richEmoji('trophy'), ' Bot stats'], 2),
    table([
      [cell('Metric', { is_header: true }), cell('Value', { is_header: true, align: 'right' })],
      [cell('Users'), cell(String(stats.users), { align: 'right' })],
      [cell('Approved free'), cell(String(stats.approved), { align: 'right' })],
      [cell('Active premium'), cell(String(stats.premium), { align: 'right' })],
      [cell('Restricted'), cell(String(stats.restricted), { align: 'right' })],
      [cell('Connected channels'), cell(String(stats.channels), { align: 'right' })],
      [cell('Posts published'), cell(String(stats.posts), { align: 'right' })],
      [cell('Stars from posts'), cell(String(stats.postStars), { align: 'right' })],
      [cell('Stars from premium'), cell(String(stats.premiumStars), { align: 'right' })],
      [cell('Stars total'), cell(String(stats.totalStars), { align: 'right' })],
    ], { is_bordered: true, is_striped: true, is_compact: true }),
    footer('Owner-only snapshot.'),
  ];
}

export function premiumBlocks(user) {
  const tier = accessTier(user);
  const price = premiumPriceStars();
  let status = 'Pay-per-post';
  if (tier === 'owner') status = 'Owner';
  else if (tier === 'approved') status = 'Approved Free';
  else if (tier === 'premium') status = `Premium until ${formatUtcDate(user.premiumUntil)}`;

  const blocks = [
    heading([richEmoji('crown'), ' Premium'], 2),
    paragraph([richEmoji('star'), ` Current tier: ${status}`]),
    paragraph(`Unlimited channel posts for 30 days costs ${price} Stars. Pay-per-post stays available at 5 / 7 / 10 Stars.`),
  ];

  if (tier === 'pay') {
    blocks.push(buttons([
      callbackButton(`Subscribe · ${price} Stars`, 'premium_buy', { style: 'primary' }),
      editorButton(),
      callbackButton('Back', 'start'),
    ]));
  } else {
    blocks.push(paragraph([richEmoji('ok'), ' You already post for free.']));
    blocks.push(buttons([editorButton(), callbackButton('Back', 'start')]));
  }
  return blocks;
}

export function invoiceBlocks(url, label) {
  return [
    heading([richEmoji('coin'), ' Telegram Stars'], 2),
    paragraph(label),
    buttons([urlButton('Pay with Stars', url, { style: 'primary' }), callbackButton('Back', 'premium')]),
  ];
}

export function publishedBlocks({ title, link, stars }) {
  const blocks = [
    heading([richEmoji('ok'), ' Published'], 2),
    paragraph(`Your post is live${title ? ` in ${title}` : ''}.`),
  ];
  if (stars > 0) blocks.push(paragraph(`${stars} Stars received.`));
  if (link) blocks.push(buttons([urlButton('Open channel post', link, { style: 'primary' })]));
  return blocks;
}

export function ownerNotice(text) {
  return [
    heading([richEmoji('alert'), ' Owner'], 3),
    paragraph(text),
  ];
}

export function needWebAppBlocks() {
  return [
    heading([richEmoji('hourglass'), ' Editor URL'], 2),
    paragraph('Set WEBAPP_URL to the Mini App address printed by npx tgcloud push, then open the editor again.'),
  ];
}

export { isPremiumActive };
