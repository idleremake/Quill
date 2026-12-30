/**
 * Composable Bot API 10.5 InputRichMessage builders, HTML fallback,
 * and a sanitizer for Mini App payloads.
 */

import { escapeHtml } from './util.js';
import { MAX_BLOCKS, MAX_BUTTONS_PER_ROW, MAX_RICH_CHARS, MAX_TABLE_COLS } from './config.js';
import { EMOJIS } from './emoji.js';

const ALLOWED_BLOCKS = new Set([
  'heading', 'paragraph', 'pre', 'footer', 'divider',
  'blockquote', 'expandable_blockquote', 'table', 'buttons',
]);

const ALLOWED_TEXT = new Set([
  'bold', 'italic', 'underline', 'strikethrough', 'spoiler',
  'code', 'url', 'custom_emoji',
]);

const BUTTON_STYLES = new Set(['primary', 'danger', 'success', 'destructive', 'default']);

export function rich(blocks, extra = {}) {
  return { blocks: Array.isArray(blocks) ? blocks : [blocks], ...extra };
}

export function heading(text, size = 2) {
  const n = Math.min(6, Math.max(1, Number(size) || 2));
  return { type: 'heading', text, size: n };
}

export function paragraph(text) {
  return { type: 'paragraph', text };
}

export function pre(text, language) {
  const block = { type: 'pre', text };
  if (language) block.language = String(language);
  return block;
}

export function blockquote(blocks, credit) {
  const inner = Array.isArray(blocks) ? blocks : [paragraph(blocks)];
  const quote = { type: 'blockquote', blocks: inner };
  if (credit != null && credit !== '') quote.credit = credit;
  return quote;
}

export function expandableQuote(blocks, credit) {
  const inner = Array.isArray(blocks) ? blocks : [paragraph(blocks)];
  const quote = { type: 'expandable_blockquote', blocks: inner };
  if (credit != null && credit !== '') quote.credit = credit;
  return quote;
}

export function table(rows, opts = {}) {
  const cells = rows.map((row) =>
    row.map((item) => (item && typeof item === 'object' && 'text' in item && !item.type ? item : cell(item))),
  );
  const block = { type: 'table', cells };
  if (opts.is_bordered) block.is_bordered = true;
  if (opts.is_striped) block.is_striped = true;
  if (opts.is_compact) block.is_compact = true;
  if (opts.caption != null) block.caption = opts.caption;
  return block;
}

export function cell(text, opts = {}) {
  return {
    text,
    align: opts.align || 'left',
    valign: opts.valign || 'middle',
    ...(opts.is_header ? { is_header: true } : {}),
    ...(opts.colspan > 1 ? { colspan: opts.colspan } : {}),
    ...(opts.rowspan > 1 ? { rowspan: opts.rowspan } : {}),
  };
}

export function spoiler(text) {
  return { type: 'spoiler', text };
}

export function bold(text) {
  return { type: 'bold', text };
}

export function italic(text) {
  return { type: 'italic', text };
}

export function underline(text) {
  return { type: 'underline', text };
}

export function strikethrough(text) {
  return { type: 'strikethrough', text };
}

export function code(text) {
  return { type: 'code', text };
}

export function link(text, url) {
  return { type: 'url', text, url };
}

export function buttons(buttonList, align) {
  const block = { type: 'buttons', buttons: buttonList };
  if (align) block.align = align;
  return block;
}

function mapButtonStyle(style) {
  if (!style || style === 'default') return undefined;
  if (style === 'destructive') return 'danger';
  if (style === 'primary' || style === 'danger' || style === 'success') return style;
  return undefined;
}

export function urlButton(text, url, extra = {}) {
  const btn = { text, url };
  const style = mapButtonStyle(extra.style);
  if (style) btn.style = style;
  return btn;
}

export function callbackButton(text, data, extra = {}) {
  const btn = { text, callback_data: data };
  const style = mapButtonStyle(extra.style);
  if (style) btn.style = style;
  return btn;
}

export function webAppButton(text, url, extra = {}) {
  const btn = { text, web_app: { url } };
  const style = mapButtonStyle(extra.style);
  if (style) btn.style = style;
  return btn;
}

export function footer(text) {
  return { type: 'footer', text };
}

export function divider() {
  return { type: 'divider' };
}

export function normalizeRich(content) {
  if (content == null) return { blocks: [] };
  if (typeof content === 'string') return { html: content };
  if (Array.isArray(content)) return { blocks: content };
  if (content.blocks || content.html || content.markdown) return content;
  if (content.type) return { blocks: [content] };
  return { blocks: [] };
}

export function hasCustomEmoji(content) {
  return walkHasCustomEmoji(content);
}

function walkHasCustomEmoji(node) {
  if (node == null) return false;
  if (typeof node === 'string') return /<tg-emoji[\s>]/i.test(node);
  if (Array.isArray(node)) return node.some(walkHasCustomEmoji);
  if (typeof node !== 'object') return false;
  if (node.type === 'custom_emoji' || node.custom_emoji_id) return true;
  if (typeof node.html === 'string' && /<tg-emoji[\s>]/i.test(node.html)) return true;
  return Object.values(node).some(walkHasCustomEmoji);
}

export function richTextToPlain(text) {
  if (text == null) return '';
  if (typeof text === 'string' || typeof text === 'number') return String(text);
  if (Array.isArray(text)) return text.map(richTextToPlain).join('');
  if (typeof text !== 'object') return String(text);
  if (text.type === 'custom_emoji') return text.alternative_text ?? '';
  if (text.text != null) return richTextToPlain(text.text);
  return '';
}

export function richTextToHtml(text) {
  if (text == null) return '';
  if (typeof text === 'string' || typeof text === 'number') return escapeHtml(text);
  if (Array.isArray(text)) return text.map(richTextToHtml).join('');
  if (typeof text !== 'object') return escapeHtml(text);

  switch (text.type) {
    case 'custom_emoji':
      return `<tg-emoji emoji-id="${escapeHtml(text.custom_emoji_id)}">${escapeHtml(text.alternative_text ?? '')}</tg-emoji>`;
    case 'bold':
      return `<b>${richTextToHtml(text.text)}</b>`;
    case 'italic':
      return `<i>${richTextToHtml(text.text)}</i>`;
    case 'underline':
      return `<u>${richTextToHtml(text.text)}</u>`;
    case 'strikethrough':
      return `<s>${richTextToHtml(text.text)}</s>`;
    case 'spoiler':
      return `<tg-spoiler>${richTextToHtml(text.text)}</tg-spoiler>`;
    case 'code':
      return `<code>${richTextToHtml(text.text)}</code>`;
    case 'url':
      return `<a href="${escapeHtml(text.url ?? '')}">${richTextToHtml(text.text)}</a>`;
    case 'text_mention':
      return `<a href="tg://user?id=${text.user?.id ?? ''}">${richTextToHtml(text.text)}</a>`;
    default:
      if (text.text != null) return richTextToHtml(text.text);
      return '';
  }
}

export function blocksToHtml(content) {
  const richMessage = normalizeRich(content);
  if (richMessage.html) return richMessage.html;
  const blocks = richMessage.blocks ?? [];
  return blocks.map(blockToHtml).filter(Boolean).join('\n');
}

function blockToHtml(block) {
  if (!block || typeof block !== 'object') return richTextToHtml(block);
  switch (block.type) {
    case 'heading':
      return `<b>${richTextToHtml(block.text)}</b>`;
    case 'paragraph':
      return richTextToHtml(block.text);
    case 'footer':
      return `<i>${richTextToHtml(block.text)}</i>`;
    case 'divider':
      return '────────';
    case 'pre': {
      const lang = block.language ? ` class="language-${escapeHtml(block.language)}"` : '';
      return `<pre><code${lang}>${richTextToHtml(block.text)}</code></pre>`;
    }
    case 'blockquote':
    case 'expandable_blockquote': {
      const inner = (block.blocks ?? []).map(blockToHtml).filter(Boolean).join('\n');
      const credit = block.credit != null ? `\n${richTextToHtml(block.credit)}` : '';
      const expandable = block.type === 'expandable_blockquote' ? ' expandable' : '';
      return `<blockquote${expandable}>${inner}${credit}</blockquote>`;
    }
    case 'table':
      return tableToHtml(block);
    case 'buttons':
      return '';
    default:
      if (block.text != null) return richTextToHtml(block.text);
      if (Array.isArray(block.blocks)) return block.blocks.map(blockToHtml).filter(Boolean).join('\n');
      return '';
  }
}

function tableToHtml(block) {
  const rows = block.cells ?? [];
  return rows
    .map((row) => row.map((c) => richTextToHtml(c?.text ?? '')).join(' · '))
    .join('\n');
}

function normalizeUrl(url) {
  return String(url ?? '').trim().replace(/\/+$/, '').toLowerCase();
}

function normalizeLabel(label) {
  return richTextToPlain(label).replace(/\s+/g, ' ').trim().toLowerCase();
}

function addUrl(urls, value) {
  const url = normalizeUrl(value);
  if (url) urls.add(url);
}

function collectUrlsFromPlain(text, urls) {
  for (const match of String(text ?? '').matchAll(/https?:\/\/[^\s<>"']+/gi)) {
    addUrl(urls, match[0].replace(/[),.;]+$/, ''));
  }
}

function plainHasLabel(plain, label) {
  if (!label) return false;
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?:$|[^\\p{L}\\p{N}])`, 'u').test(plain);
}

export function collectInTextLinks(content) {
  const urls = new Set();
  const labels = new Set();
  const plainParts = [];

  const walkText = (node) => {
    if (node == null) return;
    if (typeof node === 'string' || typeof node === 'number') {
      const text = String(node);
      plainParts.push(text);
      collectUrlsFromPlain(text, urls);
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(walkText);
      return;
    }
    if (typeof node !== 'object') return;
    if (node.type === 'url') {
      addUrl(urls, node.url);
      const label = normalizeLabel(node.text);
      if (label) labels.add(label);
    }
    if (node.text != null) walkText(node.text);
  };

  const walkBlock = (block) => {
    if (block == null) return;
    if (typeof block !== 'object') {
      walkText(block);
      return;
    }
    if (block.type === 'buttons') return;
    if (block.text != null) walkText(block.text);
    if (block.credit != null) walkText(block.credit);
    if (block.caption != null) walkText(block.caption);
    if (Array.isArray(block.blocks)) block.blocks.forEach(walkBlock);
    if (Array.isArray(block.cells)) {
      for (const row of block.cells) {
        for (const cell of row ?? []) walkText(cell?.text ?? cell);
      }
    }
  };

  if (typeof content === 'string') {
    plainParts.push(content.replace(/<[^>]+>/g, ' '));
    collectUrlsFromPlain(content, urls);
    for (const match of content.matchAll(/<a\s+[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
      addUrl(urls, match[1]);
      const label = normalizeLabel(match[2].replace(/<[^>]+>/g, ''));
      if (label) labels.add(label);
    }
  } else {
    const richMessage = normalizeRich(content);
    if (richMessage.html) {
      return collectInTextLinks(richMessage.html);
    }
    (richMessage.blocks ?? []).forEach(walkBlock);
  }

  return {
    urls,
    labels,
    plain: plainParts.join(' ').replace(/\s+/g, ' ').trim().toLowerCase(),
  };
}

function buttonAlreadyInText(button, index) {
  const url = button?.url || button?.web_app?.url;
  if (url && index.urls.has(normalizeUrl(url))) return true;
  const label = normalizeLabel(button?.text);
  if (!label) return false;
  if (index.labels.has(label)) return true;
  return plainHasLabel(index.plain, label);
}

export function extractInlineKeyboard(content, opts = {}) {
  const richMessage = normalizeRich(content);
  const blocks = richMessage.blocks ?? [];
  const index = opts.againstText != null ? collectInTextLinks(opts.againstText) : null;
  const rows = [];
  for (const block of blocks) {
    if (block?.type !== 'buttons' || !Array.isArray(block.buttons)) continue;
    const row = block.buttons
      .filter((button) => !index || !buttonAlreadyInText(button, index))
      .map(richButtonToInline);
    if (row.length) rows.push(row);
  }
  return rows.length ? { inline_keyboard: rows } : null;
}

function richButtonToInline(button) {
  const text = richTextToPlain(button?.text);
  const inline = { text: text || '•' };
  if (button?.url) inline.url = button.url;
  else if (button?.callback_data) inline.callback_data = button.callback_data;
  else if (button?.web_app) inline.web_app = button.web_app;
  if (button?.style && button.style !== 'link' && button.style !== 'default') {
    inline.style = button.style === 'destructive' ? 'danger' : button.style;
  }
  return inline;
}

export function withExtractedMarkup(content, extra = {}, againstText = content) {
  if (extra.reply_markup) return extra;
  const markup = extractInlineKeyboard(content, { againstText });
  return markup ? { ...extra, reply_markup: markup } : extra;
}

function countBlocks(blocks) {
  let n = 0;
  const walk = (list) => {
    if (!Array.isArray(list)) return;
    for (const block of list) {
      n += 1;
      if (Array.isArray(block?.blocks)) walk(block.blocks);
      if (Array.isArray(block?.cells)) {
        for (const row of block.cells) n += Array.isArray(row) ? row.length : 0;
      }
    }
  };
  walk(blocks);
  return n;
}

function sanitizeText(node, depth = 0) {
  if (depth > 16) return '';
  if (node == null) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map((item) => sanitizeText(item, depth + 1)).filter((item) => item !== '');
  if (typeof node !== 'object') return String(node);
  if (!node.type) {
    if (node.text != null) return sanitizeText(node.text, depth + 1);
    return '';
  }
  if (!ALLOWED_TEXT.has(node.type)) {
    return node.text != null ? sanitizeText(node.text, depth + 1) : '';
  }
  if (node.type === 'custom_emoji') {
    const id = String(node.custom_emoji_id ?? '');
    if (!/^\d{5,32}$/.test(id)) return String(node.alternative_text ?? '');
    const known = Object.values(EMOJIS).find((e) => e.id === id);
    return {
      type: 'custom_emoji',
      custom_emoji_id: id,
      alternative_text: String(node.alternative_text ?? known?.alt ?? '•').slice(0, 16),
    };
  }
  if (node.type === 'url') {
    const url = String(node.url ?? '');
    if (!/^https?:\/\//i.test(url) && !/^tg:\/\//i.test(url)) {
      return sanitizeText(node.text, depth + 1);
    }
    return { type: 'url', text: sanitizeText(node.text ?? url, depth + 1), url: url.slice(0, 2048) };
  }
  return { type: node.type, text: sanitizeText(node.text, depth + 1) };
}

function sanitizeButton(button) {
  if (!button || typeof button !== 'object') return null;
  const text = richTextToPlain(sanitizeText(button.text)).slice(0, 64) || 'Open';
  const style = mapButtonStyle(button.style);
  if (button.url && /^https?:\/\//i.test(String(button.url))) {
    const out = { text, url: String(button.url).slice(0, 2048) };
    if (style) out.style = style;
    return out;
  }
  if (button.web_app?.url && /^https:\/\//i.test(String(button.web_app.url))) {
    const out = { text, web_app: { url: String(button.web_app.url).slice(0, 2048) } };
    if (style) out.style = style;
    return out;
  }
  if (button.callback_data) {
    const data = String(button.callback_data).slice(0, 64);
    if (!data) return null;
    const out = { text, callback_data: data };
    if (style) out.style = style;
    return out;
  }
  return null;
}

function sanitizeBlock(block, depth = 0) {
  if (!block || typeof block !== 'object' || depth > 16) return null;
  const type = block.type;
  if (!ALLOWED_BLOCKS.has(type)) return null;

  if (type === 'divider') return { type: 'divider' };
  if (type === 'heading') {
    return heading(sanitizeText(block.text), block.size);
  }
  if (type === 'paragraph') return paragraph(sanitizeText(block.text));
  if (type === 'footer') return footer(sanitizeText(block.text));
  if (type === 'pre') {
    const language = block.language ? String(block.language).replace(/[^\w+-]/g, '').slice(0, 32) : undefined;
    return pre(sanitizeText(block.text), language);
  }
  if (type === 'blockquote' || type === 'expandable_blockquote') {
    const inner = (Array.isArray(block.blocks) ? block.blocks : [paragraph(block.text ?? '')])
      .map((child) => sanitizeBlock(child, depth + 1))
      .filter(Boolean);
    if (!inner.length) inner.push(paragraph(''));
    const quote = { type, blocks: inner };
    if (block.credit != null && block.credit !== '') quote.credit = sanitizeText(block.credit);
    return quote;
  }
  if (type === 'table') {
    const rows = Array.isArray(block.cells) ? block.cells : [];
    const cells = rows.slice(0, 50).map((row) => {
      const list = Array.isArray(row) ? row.slice(0, MAX_TABLE_COLS) : [];
      return list.map((item) => cell(sanitizeText(item?.text ?? item), {
        is_header: Boolean(item?.is_header),
        align: ['left', 'center', 'right'].includes(item?.align) ? item.align : 'left',
        valign: ['top', 'middle', 'bottom'].includes(item?.valign) ? item.valign : 'middle',
      }));
    }).filter((row) => row.length);
    if (!cells.length) return null;
    const width = Math.max(...cells.map((row) => row.length));
    for (const row of cells) {
      while (row.length < width) row.push(cell(''));
    }
    return table(cells, {
      is_bordered: Boolean(block.is_bordered),
      is_striped: Boolean(block.is_striped),
      is_compact: Boolean(block.is_compact),
      caption: block.caption != null ? sanitizeText(block.caption) : undefined,
    });
  }
  if (type === 'buttons') {
    const list = (Array.isArray(block.buttons) ? block.buttons : [])
      .slice(0, MAX_BUTTONS_PER_ROW)
      .map(sanitizeButton)
      .filter(Boolean);
    if (!list.length) return null;
    const align = ['left', 'center', 'right'].includes(block.align) ? block.align : undefined;
    return buttons(list, align);
  }
  return null;
}

export function plainTextLength(content) {
  const richMessage = normalizeRich(content);
  const blocks = richMessage.blocks ?? [];
  const parts = [];
  const walk = (list) => {
    for (const block of list ?? []) {
      if (!block || typeof block !== 'object') {
        parts.push(richTextToPlain(block));
        continue;
      }
      if (block.type === 'buttons' || block.type === 'divider') continue;
      if (block.text != null) parts.push(richTextToPlain(block.text));
      if (block.credit != null) parts.push(richTextToPlain(block.credit));
      if (block.caption != null) parts.push(richTextToPlain(block.caption));
      if (Array.isArray(block.blocks)) walk(block.blocks);
      if (Array.isArray(block.cells)) {
        for (const row of block.cells) {
          for (const c of row ?? []) parts.push(richTextToPlain(c?.text ?? ''));
        }
      }
    }
  };
  walk(blocks);
  return [...parts.join('')].length;
}

export function sanitizePayload(input) {
  const rawBlocks = Array.isArray(input) ? input : input?.blocks;
  if (!Array.isArray(rawBlocks) || rawBlocks.length === 0) {
    return { ok: false, error: 'Add at least one block before publishing.' };
  }
  const blocks = rawBlocks.map((block) => sanitizeBlock(block)).filter(Boolean);
  if (!blocks.length) {
    return { ok: false, error: 'None of the blocks could be published.' };
  }
  if (countBlocks(blocks) > MAX_BLOCKS) {
    return { ok: false, error: `A rich message can contain at most ${MAX_BLOCKS} blocks.` };
  }
  const length = plainTextLength(blocks);
  if (length < 1) {
    return { ok: false, error: 'The post is empty.' };
  }
  if (length > MAX_RICH_CHARS) {
    return { ok: false, error: `A rich message can contain at most ${MAX_RICH_CHARS} characters.` };
  }
  return { ok: true, blocks, plainLength: length };
}
