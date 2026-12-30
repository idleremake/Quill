import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { resetWorld, lastRich, callsOf } from './helpers.js';
import {
  rich, heading, paragraph, table, cell, spoiler, expandableQuote, blockquote,
  pre, buttons, urlButton, callbackButton, webAppButton, footer, divider,
  blocksToHtml, extractInlineKeyboard, normalizeRich, hasCustomEmoji, sanitizePayload,
} from '../tgcloud/lib/rich.js';
import { EMOJIS, richEmoji, htmlEmoji } from '../tgcloud/lib/emoji.js';
import { sendRich, editMessageInPlace } from '../tgcloud/lib/telegram.js';
import { faults } from './mock-sdk.js';

describe('rich builders and HTML fallback', () => {
  beforeEach(async () => {
    await resetWorld();
  });

  it('builds Bot API 10.5 blocks including expandable quotes with nested blocks', () => {
    const blocks = [
      heading('Title', 1),
      paragraph(['Hello ', spoiler('secret')]),
      blockquote([paragraph('Quoted')], 'Ada'),
      expandableQuote([paragraph('More')], 'Lin'),
      pre('const x = 1;', 'js'),
      table([[cell('A', { is_header: true }), cell('B', { is_header: true })], [cell('1'), cell('2')]], { is_bordered: true }),
      buttons([urlButton('Site', 'https://example.com', { style: 'primary' }), callbackButton('Help', 'help')]),
      divider(),
      footer('Done'),
    ];
    const payload = rich(blocks);
    assert.equal(payload.blocks[3].type, 'expandable_blockquote');
    assert.equal(payload.blocks[3].blocks[0].type, 'paragraph');
    assert.equal(normalizeRich(blocks).blocks.length, 9);
  });

  it('renders AdaptivePixelEmoji in rich nodes and HTML fallback', () => {
    const node = richEmoji('star');
    assert.equal(node.custom_emoji_id, EMOJIS.star.id);
    assert.match(htmlEmoji('fire'), /5303040337059543238/);
    const html = blocksToHtml([paragraph([richEmoji('crown'), ' Premium'])]);
    assert.match(html, /<tg-emoji emoji-id="5373346752671804066">/);
    assert.equal(hasCustomEmoji([paragraph(richEmoji('ok'))]), true);
  });

  it('extracts in-message buttons into an inline keyboard for HTML fallback', () => {
    const content = [
      paragraph('Hi'),
      buttons([
        webAppButton('Open Editor', 'https://app.example.test/'),
        urlButton('Docs', 'https://example.com'),
      ]),
    ];
    const markup = extractInlineKeyboard(content);
    assert.equal(markup.inline_keyboard[0][0].web_app.url, 'https://app.example.test/');
    assert.equal(markup.inline_keyboard[0][1].url, 'https://example.com');
    assert.equal(blocksToHtml(content).includes('Open Editor'), false);
  });

  it('falls back to HTML sendMessage when sendRichMessage fails', async () => {
    faults.rich = true;
    await sendRich(111, [heading('Hi', 2), buttons([callbackButton('Help', 'help')])]);
    assert.equal(callsOf('sendRichMessage').length, 1);
    const html = callsOf('sendMessage')[0];
    assert.equal(html.params.parse_mode, 'HTML');
    assert.equal(html.params.reply_markup.inline_keyboard[0][0].callback_data, 'help');
  });

  it('does not duplicate in-text link buttons as reply_markup on rich sends', async () => {
    const content = [
      paragraph('Channel update'),
      buttons([urlButton('Read more', 'https://telegram.org', { style: 'primary' })]),
    ];
    await sendRich(111, content);
    const richSend = callsOf('sendRichMessage')[0];
    assert.equal(richSend.params.reply_markup, undefined);
    assert.match(JSON.stringify(richSend.params.rich_message), /Read more/);
    assert.match(JSON.stringify(richSend.params.rich_message), /https:\/\/telegram.org/);
  });

  it('keeps HTML fallback buttons that have no in-text equivalent', async () => {
    faults.rich = true;
    await sendRich(111, [
      paragraph('Channel update'),
      buttons([urlButton('Read more', 'https://telegram.org', { style: 'primary' })]),
    ]);
    const html = callsOf('sendMessage')[0];
    assert.equal(html.params.text.includes('Read more'), false);
    assert.equal(html.params.reply_markup.inline_keyboard[0][0].text, 'Read more');
    assert.equal(html.params.reply_markup.inline_keyboard[0][0].url, 'https://telegram.org');
  });

  it('drops HTML fallback keyboard buttons whose link or label is already in the text', () => {
    const content = [
      paragraph(['See ', { type: 'url', text: 'Read more', url: 'https://telegram.org' }]),
      buttons([
        urlButton('Read more', 'https://telegram.org', { style: 'primary' }),
        urlButton('Docs', 'https://example.com'),
      ]),
    ];
    const markup = extractInlineKeyboard(content, { againstText: blocksToHtml(content) });
    assert.equal(markup.inline_keyboard.length, 1);
    assert.equal(markup.inline_keyboard[0].length, 1);
    assert.equal(markup.inline_keyboard[0][0].text, 'Docs');
  });

  it('edits groups with custom emoji through HTML tg-emoji and DMs with rich_message', async () => {
    const content = [paragraph([richEmoji('bell'), ' Ping'])];
    await editMessageInPlace(-1001, 5, content);
    const groupEdit = callsOf('editMessageText')[0];
    assert.equal(groupEdit.params.parse_mode, 'HTML');
    assert.match(groupEdit.params.text, /<tg-emoji/);

    await editMessageInPlace(111, 6, content);
    const dmEdit = callsOf('editMessageText')[1];
    assert.ok(dmEdit.params.rich_message);
  });

  it('sanitizes Mini App payloads and rejects empty posts', () => {
    const bad = sanitizePayload([{ type: 'paragraph', text: '' }]);
    assert.equal(bad.ok, false);
    const good = sanitizePayload([
      { type: 'heading', text: 'News', size: 9 },
      { type: 'script', text: 'nope' },
      { type: 'paragraph', text: [{ type: 'bold', text: 'Hello' }] },
      { type: 'buttons', buttons: [{ text: 'Go', url: 'javascript:alert(1)' }, { text: 'Site', url: 'https://example.com', style: 'destructive' }] },
    ]);
    assert.equal(good.ok, true);
    assert.equal(good.blocks[0].size, 6);
    assert.equal(good.blocks.some((b) => b.type === 'script'), false);
    const btn = good.blocks.find((b) => b.type === 'buttons').buttons[0];
    assert.equal(btn.url, 'https://example.com');
    assert.equal(btn.style, 'danger');
  });
});
