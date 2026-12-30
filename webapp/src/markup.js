import { EMOJIS } from './templates.js';

const EMOJI_BY_NAME = Object.fromEntries(EMOJIS.map((e) => [e.name, e]));

export function uid() {
  return Math.random().toString(36).slice(2, 9);
}

export function emptyBlock(type) {
  if (type === 'heading') return { id: uid(), type, size: 2, text: '' };
  if (type === 'paragraph') return { id: uid(), type, text: '' };
  if (type === 'blockquote' || type === 'expandable_blockquote') return { id: uid(), type, text: '', credit: '' };
  if (type === 'pre') return { id: uid(), type, language: '', text: '' };
  if (type === 'table') {
    return {
      id: uid(),
      type,
      is_bordered: true,
      is_striped: true,
      is_compact: false,
      rows: [['', ''], ['', '']],
    };
  }
  if (type === 'buttons') return { id: uid(), type, buttons: [{ text: 'Open', url: 'https://', style: 'primary' }] };
  if (type === 'divider') return { id: uid(), type };
  if (type === 'footer') return { id: uid(), type, text: '' };
  return { id: uid(), type: 'paragraph', text: '' };
}

export function fromApiBlocks(blocks) {
  return (blocks || []).map((block) => {
    const id = uid();
    if (block.type === 'table') {
      return {
        id,
        type: 'table',
        is_bordered: Boolean(block.is_bordered),
        is_striped: Boolean(block.is_striped),
        is_compact: Boolean(block.is_compact),
        rows: (block.cells || []).map((row) => row.map((cell) => plain(cell?.text))),
      };
    }
    if (block.type === 'blockquote' || block.type === 'expandable_blockquote') {
      return {
        id,
        type: block.type,
        text: (block.blocks || []).map((child) => plain(child.text)).join('\n'),
        credit: plain(block.credit),
      };
    }
    if (block.type === 'buttons') {
      return {
        id,
        type: 'buttons',
        buttons: (block.buttons || []).map((btn) => ({
          text: plain(btn.text),
          url: btn.url || '',
          style: btn.style === 'danger' ? 'destructive' : (btn.style || 'default'),
        })),
      };
    }
    return { id, ...block, text: plain(block.text) };
  });
}

export function plain(text) {
  if (text == null) return '';
  if (typeof text === 'string' || typeof text === 'number') return String(text);
  if (Array.isArray(text)) return text.map(plain).join('');
  if (typeof text !== 'object') return String(text);
  if (text.type === 'custom_emoji') return `{{${nameForEmoji(text.custom_emoji_id) || 'star'}}}`;
  if (text.type === 'bold') return `**${plain(text.text)}**`;
  if (text.type === 'italic') return `*${plain(text.text)}*`;
  if (text.type === 'underline') return `__${plain(text.text)}__`;
  if (text.type === 'strikethrough') return `~~${plain(text.text)}~~`;
  if (text.type === 'spoiler') return `||${plain(text.text)}||`;
  if (text.type === 'code') return `\`${plain(text.text)}\``;
  if (text.type === 'url') return `[${plain(text.text)}](${text.url || ''})`;
  return plain(text.text);
}

function nameForEmoji(id) {
  return EMOJIS.find((e) => e.id === String(id))?.name;
}

export function parseInline(source) {
  const text = String(source ?? '');
  const nodes = [];
  const re = /\{\{([A-Za-z]+)\}\}|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|\|\|([\s\S]+?)\|\||`([^`]+)`|\*\*([^*]+)\*\*|__([^_]+)__|~~([^~]+)~~|\*([^*]+)\*/g;
  let last = 0;
  let match;
  while ((match = re.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    if (match[1]) {
      const emoji = EMOJI_BY_NAME[match[1]];
      nodes.push(emoji
        ? { type: 'custom_emoji', custom_emoji_id: emoji.id, alternative_text: emoji.alt }
        : match[0]);
    } else if (match[2]) {
      nodes.push({ type: 'url', text: match[2], url: match[3] });
    } else if (match[4] != null) {
      nodes.push({ type: 'spoiler', text: match[4] });
    } else if (match[5] != null) {
      nodes.push({ type: 'code', text: match[5] });
    } else if (match[6] != null) {
      nodes.push({ type: 'bold', text: match[6] });
    } else if (match[7] != null) {
      nodes.push({ type: 'underline', text: match[7] });
    } else if (match[8] != null) {
      nodes.push({ type: 'strikethrough', text: match[8] });
    } else if (match[9] != null) {
      nodes.push({ type: 'italic', text: match[9] });
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  if (!nodes.length) return '';
  if (nodes.length === 1) return nodes[0];
  return nodes;
}

export function toApiBlocks(blocks) {
  return blocks.map((block) => {
    if (block.type === 'heading') return { type: 'heading', size: Number(block.size) || 2, text: parseInline(block.text) };
    if (block.type === 'paragraph') return { type: 'paragraph', text: parseInline(block.text) };
    if (block.type === 'footer') return { type: 'footer', text: parseInline(block.text) };
    if (block.type === 'pre') return { type: 'pre', text: block.text || '', language: block.language || undefined };
    if (block.type === 'divider') return { type: 'divider' };
    if (block.type === 'blockquote' || block.type === 'expandable_blockquote') {
      const quote = { type: block.type, blocks: [{ type: 'paragraph', text: parseInline(block.text) }] };
      if (block.credit) quote.credit = block.credit;
      return quote;
    }
    if (block.type === 'table') {
      return {
        type: 'table',
        is_bordered: Boolean(block.is_bordered),
        is_striped: Boolean(block.is_striped),
        is_compact: Boolean(block.is_compact),
        cells: (block.rows || []).map((row, r) => row.map((value) => ({
          text: parseInline(value),
          is_header: r === 0,
          align: 'left',
          valign: 'middle',
        }))),
      };
    }
    if (block.type === 'buttons') {
      return {
        type: 'buttons',
        buttons: (block.buttons || []).map((btn) => ({
          text: btn.text || 'Open',
          url: btn.url,
          style: btn.style || 'default',
        })),
      };
    }
    return { type: 'paragraph', text: parseInline(block.text) };
  });
}

export function visibleLength(blocks) {
  const walk = (value) => {
    if (value == null) return '';
    if (typeof value === 'string') {
      return value.replace(/\{\{([A-Za-z]+)\}\}/g, (_, name) => EMOJI_BY_NAME[name]?.alt || '');
    }
    return String(value);
  };
  let out = '';
  for (const block of blocks) {
    if (block.type === 'buttons' || block.type === 'divider') continue;
    if (block.type === 'table') {
      for (const row of block.rows || []) out += row.map(walk).join('');
    } else {
      out += walk(block.text || '');
      out += walk(block.credit || '');
    }
  }
  return [...out.replace(/\*\*|__|~~|\|\||`|\*|\[|\]\([^)]+\)/g, '')].length;
}

export function starsFor(length, pricing) {
  if (pricing?.free) {
    if (pricing.tier === 'owner') return { stars: 0, label: 'FREE · Owner' };
    if (pricing.tier === 'approved') return { stars: 0, label: 'FREE · Approved' };
    if (pricing.tier === 'premium') return { stars: 0, label: 'FREE · Premium' };
    return { stars: 0, label: 'FREE' };
  }
  if (length <= (pricing?.shortMax ?? 500)) return { stars: pricing?.shortStars ?? 5, label: `${pricing?.shortStars ?? 5} Stars` };
  if (length <= (pricing?.mediumMax ?? 1500)) return { stars: pricing?.mediumStars ?? 7, label: `${pricing?.mediumStars ?? 7} Stars` };
  return { stars: pricing?.longStars ?? 10, label: `${pricing?.longStars ?? 10} Stars` };
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
}

export function renderInlineHtml(source) {
  const parsed = parseInline(source);
  const render = (node) => {
    if (node == null) return '';
    if (typeof node === 'string') return escapeHtml(node);
    if (Array.isArray(node)) return node.map(render).join('');
    if (node.type === 'custom_emoji') return `<span class="emoji-badge" title="${escapeHtml(node.custom_emoji_id)}">${escapeHtml(node.alternative_text)}</span>`;
    if (node.type === 'bold') return `<strong>${render(node.text)}</strong>`;
    if (node.type === 'italic') return `<em>${render(node.text)}</em>`;
    if (node.type === 'underline') return `<u>${render(node.text)}</u>`;
    if (node.type === 'strikethrough') return `<s>${render(node.text)}</s>`;
    if (node.type === 'spoiler') return `<button type="button" class="spoiler" data-spoiler>${render(node.text)}</button>`;
    if (node.type === 'code') return `<code>${render(node.text)}</code>`;
    if (node.type === 'url') return `<a href="${escapeHtml(node.url)}" target="_blank" rel="noreferrer">${render(node.text)}</a>`;
    return render(node.text);
  };
  return render(parsed);
}
