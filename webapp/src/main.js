import { api, bootTelegramChrome, isTelegramMiniApp, openInvoice } from './api.js';
import { EMOJIS, TEMPLATES } from './templates.js';
import {
  emptyBlock, fromApiBlocks, toApiBlocks, visibleLength, starsFor,
  renderInlineHtml, escapeHtml,
} from './markup.js';

const BLOCK_TYPES = [
  ['heading', 'Heading'],
  ['paragraph', 'Paragraph'],
  ['blockquote', 'Quote'],
  ['expandable_blockquote', 'Expandable quote'],
  ['pre', 'Code block'],
  ['table', 'Table'],
  ['buttons', 'Buttons'],
  ['divider', 'Divider'],
  ['footer', 'Footer'],
];

const ICONS = {
  more: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="6" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="18" cy="12" r="1.7"/></svg>',
  preview: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.6"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 14l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 10l6 6 6-6"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M8 7l1 12h6l1-12"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1"/></svg>',
  emoji: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="8.2"/><path d="M9 10h.01M15 10h.01M8.8 14.2c.9 1.2 2 1.8 3.2 1.8s2.3-.6 3.2-1.8"/></svg>',
};

const state = {
  demo: !isTelegramMiniApp(),
  loading: true,
  error: '',
  toast: '',
  tab: 'editor',
  sheet: '',
  user: null,
  config: null,
  pricing: null,
  premium: null,
  channels: [],
  channelId: '',
  channelRef: '',
  blocks: [emptyBlock('heading'), emptyBlock('paragraph')],
  emojiFor: null,
  focusedId: null,
  expanded: {},
};

const app = document.getElementById('app');

function toast(message) {
  state.toast = message;
  render();
  setTimeout(() => {
    if (state.toast === message) {
      state.toast = '';
      render();
    }
  }, 2600);
}

function currentLength() {
  return visibleLength(state.blocks);
}

function currentPrice() {
  return starsFor(currentLength(), state.pricing);
}

function selectedChannel() {
  return state.channels.find((c) => String(c.chatId) === String(state.channelId));
}

function textBlockId() {
  const focused = state.blocks.find((block) => block.id === state.focusedId);
  if (focused && isFormattable(focused)) return focused.id;
  return state.blocks.find(isFormattable)?.id || null;
}

function isFormattable(block) {
  return ['paragraph', 'heading', 'footer', 'blockquote', 'expandable_blockquote'].includes(block.type);
}

function refreshLiveBits() {
  const price = currentPrice();
  const length = currentLength();
  const pill = app.querySelector('.cost-pill');
  if (pill) pill.textContent = `${length} chars · ${price.label}`;
  const publishBtn = app.querySelector('#publish');
  if (publishBtn) publishBtn.textContent = price.stars ? `Publish · ${price.label}` : 'Publish free';
  app.querySelectorAll('[data-preview-root]').forEach((node) => {
    node.innerHTML = renderPreview();
  });
  bindPreviewInteractions();
}

function autosize(field) {
  if (!field) return;
  field.style.height = 'auto';
  field.style.height = `${Math.max(field.scrollHeight, 48)}px`;
}

function autosizeAll() {
  app.querySelectorAll('textarea[data-field]').forEach(autosize);
}

async function load() {
  state.loading = true;
  state.error = '';
  render();
  try {
    const boot = await api('bootstrap', {});
    state.user = boot.user;
    state.config = boot.config || {};
    state.pricing = boot.user?.pricing;
    state.channels = boot.channels || [];
    if (boot.draft?.blocks?.length) state.blocks = fromApiBlocks(boot.draft.blocks);
    if (state.channels[0]) state.channelId = String(state.channels[0].chatId);
    state.focusedId = state.blocks.find(isFormattable)?.id || state.blocks[0]?.id || null;
  } catch (err) {
    state.error = err?.message || 'Could not load the editor.';
  } finally {
    state.loading = false;
    render();
  }
}

function updateBlock(id, patch) {
  state.blocks = state.blocks.map((block) => (block.id === id ? { ...block, ...patch } : block));
  render();
}

function wrapSelection(id, before, after = before) {
  const field = document.querySelector(`[data-field="${id}"]`);
  const block = state.blocks.find((item) => item.id === id);
  if (!field || !block) return;
  const start = field.selectionStart ?? 0;
  const end = field.selectionEnd ?? 0;
  const value = field.value;
  const next = `${value.slice(0, start)}${before}${value.slice(start, end) || 'text'}${after}${value.slice(end)}`;
  state.focusedId = id;
  updateBlock(id, { text: next });
  const restored = document.querySelector(`[data-field="${id}"]`);
  restored?.focus();
}

function insertEmoji(name) {
  const target = state.emojiFor || textBlockId();
  if (!target) return;
  const block = state.blocks.find((item) => item.id === target);
  if (!block) return;
  const field = document.querySelector(`[data-field="${block.id}"]`);
  const token = `{{${name}}}`;
  if (field) {
    const start = field.selectionStart ?? field.value.length;
    const end = field.selectionEnd ?? start;
    const next = `${field.value.slice(0, start)}${token}${field.value.slice(end)}`;
    state.emojiFor = null;
    state.sheet = '';
    updateBlock(block.id, { text: next });
    return;
  }
  state.emojiFor = null;
  state.sheet = '';
  updateBlock(block.id, { text: `${block.text || ''}${token}` });
}

function applyTemplate(id) {
  const template = TEMPLATES.find((item) => item.id === id);
  if (!template) return;
  state.blocks = template.blocks.map((block) => ({ ...emptyBlock(block.type), ...block, id: emptyBlock(block.type).id }));
  state.focusedId = state.blocks.find(isFormattable)?.id || state.blocks[0]?.id || null;
  state.sheet = '';
  render();
}

function addBlock(type) {
  const block = emptyBlock(type);
  state.blocks.push(block);
  state.focusedId = block.id;
  state.sheet = '';
  render();
}

async function addChannel() {
  try {
    const result = await api('channels', { action: 'add', ref: state.channelRef });
    state.channels = [...state.channels.filter((c) => c.chatId !== result.channel.chatId), result.channel];
    state.channelId = String(result.channel.chatId);
    state.channelRef = '';
    toast('Channel connected');
  } catch (err) {
    state.error = err?.message || 'Could not add that channel.';
    render();
  }
}

async function removeChannel(chatId) {
  try {
    await api('channels', { action: 'remove', chatId: Number(chatId) });
    state.channels = state.channels.filter((c) => String(c.chatId) !== String(chatId));
    if (String(state.channelId) === String(chatId)) {
      state.channelId = state.channels[0] ? String(state.channels[0].chatId) : '';
    }
    toast('Channel removed');
  } catch (err) {
    state.error = err?.message || 'Could not remove that channel.';
    render();
  }
}

async function sendPreview() {
  try {
    await api('preview', { blocks: toApiBlocks(state.blocks) });
    toast(state.demo ? 'Demo preview recorded locally' : 'Preview sent to your DM');
  } catch (err) {
    state.error = err?.message || 'Preview failed.';
    render();
  }
}

async function saveDraft() {
  try {
    await api('saveDraft', { blocks: toApiBlocks(state.blocks) });
    state.sheet = '';
    toast('Draft saved');
  } catch (err) {
    state.error = err?.message || 'Could not save the draft.';
    render();
  }
}

async function openPremium() {
  state.sheet = 'premium';
  render();
  try {
    state.premium = await api('premium', { action: 'status' });
    render();
  } catch (err) {
    state.error = err?.message || 'Could not load Premium.';
    render();
  }
}

async function subscribePremium() {
  try {
    const invoice = await api('premium', { action: 'subscribe' });
    if (invoice.alreadyFree) {
      toast('You already post for free.');
      return;
    }
    const status = await openInvoice(invoice.invoiceUrl);
    if (status === 'paid') toast('Premium payment received.');
    else if (status === 'demo') toast('Demo checkout complete. Open this Mini App in Telegram to pay with Stars.');
    else toast(`Checkout ${status}`);
  } catch (err) {
    state.error = err?.message || 'Premium checkout failed.';
    render();
  }
}

async function publish() {
  if (!state.channelId) {
    state.sheet = 'channels';
    state.error = 'Choose a channel first.';
    render();
    return;
  }
  const blocks = toApiBlocks(state.blocks);
  try {
    const price = currentPrice();
    if (price.stars === 0) {
      const result = await api('publishPost', { channelChatId: Number(state.channelId), blocks });
      toast(result.link ? `Published: ${result.link}` : 'Published');
      return;
    }
    const invoice = await api('createPostInvoice', { channelChatId: Number(state.channelId), blocks });
    if (invoice.free) {
      const result = await api('publishPost', { channelChatId: Number(state.channelId), blocks });
      toast(result.link ? `Published: ${result.link}` : 'Published');
      return;
    }
    const status = await openInvoice(invoice.invoiceUrl);
    if (status === 'paid') {
      toast('Payment received. The bot will publish and DM you the link.');
    } else if (status === 'demo') {
      toast('Demo checkout complete. Open this Mini App in Telegram to pay with Stars.');
    } else {
      toast(`Checkout ${status}`);
    }
  } catch (err) {
    state.error = err?.message || 'Publish failed.';
    render();
  }
}

function previewHasContent() {
  return state.blocks.some((block) => {
    if (block.type === 'divider') return true;
    if (block.type === 'buttons') return (block.buttons || []).some((btn) => btn.text || btn.url);
    if (block.type === 'table') return (block.rows || []).flat().some((cell) => String(cell || '').trim());
    return Boolean(String(block.text || '').trim() || String(block.credit || '').trim());
  });
}

function renderPreview() {
  const html = state.blocks.map((block) => {
    if (block.type === 'heading') return `<h${block.size || 2}>${renderInlineHtml(block.text)}</h${block.size || 2}>`;
    if (block.type === 'paragraph') return `<p>${renderInlineHtml(block.text)}</p>`;
    if (block.type === 'footer') return `<footer>${renderInlineHtml(block.text)}</footer>`;
    if (block.type === 'divider') return '<hr />';
    if (block.type === 'pre') return `<pre><code>${escapeHtml(block.text)}</code></pre>`;
    if (block.type === 'blockquote' || block.type === 'expandable_blockquote') {
      const open = block.type === 'blockquote' || state.expanded[block.id];
      return `<div class="quote">${open ? renderInlineHtml(block.text) : 'Show quote'} ${block.credit ? `<span class="credit">${escapeHtml(block.credit)}</span>` : ''} ${block.type === 'expandable_blockquote' ? `<button type="button" class="quiet" data-expand="${block.id}">${open ? 'Collapse' : 'Expand'}</button>` : ''}</div>`;
    }
    if (block.type === 'table') {
      const cls = [block.is_bordered ? 'bordered' : '', block.is_striped ? 'striped' : '', block.is_compact ? 'compact' : ''].join(' ');
      const rows = (block.rows || []).map((row, r) => `<tr>${row.map((cell) => r === 0 ? `<th>${renderInlineHtml(cell)}</th>` : `<td>${renderInlineHtml(cell)}</td>`).join('')}</tr>`).join('');
      return `<table class="${cls}">${rows}</table>`;
    }
    if (block.type === 'buttons') {
      return `<div class="preview-btns">${(block.buttons || []).map((btn) => `<span class="${escapeHtml(btn.style || 'default')}">${escapeHtml(btn.text)}</span>`).join('')}</div>`;
    }
    return '';
  }).join('');
  const channel = selectedChannel();
  return `
    <div class="preview-stage">
      <p class="preview-kicker">${escapeHtml(channel?.title || 'Channel preview')}</p>
      <div class="bubble">${previewHasContent() ? html : '<p class="muted">Start writing to preview the post.</p>'}</div>
    </div>
  `;
}

function renderBlock(block) {
  const formats = isFormattable(block);
  const placeholders = {
    heading: 'Title',
    paragraph: 'Write the post…',
    footer: 'Footer',
    pre: 'Code',
    blockquote: 'Quote',
    expandable_blockquote: 'Quote',
  };
  return `
    <article class="block" data-block="${block.id}" data-type="${block.type}">
      <div class="block-bar">
        <span class="block-kind">${block.type === 'heading' || block.type === 'paragraph' ? '' : escapeHtml(block.type.replaceAll('_', ' '))}</span>
        <div class="block-tools">
          ${block.type === 'heading' ? `<select data-size="${block.id}" aria-label="Heading size">${[1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${Number(block.size) === n ? 'selected' : ''}>H${n}</option>`).join('')}</select>` : ''}
          <button class="icon-btn" data-move="${block.id}" data-dir="-1" title="Move up" aria-label="Move up">${ICONS.up}</button>
          <button class="icon-btn" data-move="${block.id}" data-dir="1" title="Move down" aria-label="Move down">${ICONS.down}</button>
          <button class="icon-btn" data-remove="${block.id}" title="Remove block" aria-label="Remove block">${ICONS.trash}</button>
        </div>
      </div>
      ${formats || block.type === 'pre' ? `<textarea data-field="${block.id}" placeholder="${placeholders[block.type] || ''}">${escapeHtml(block.text || '')}</textarea>` : ''}
      ${block.type === 'pre' ? `<input class="meta-input" data-lang="${block.id}" placeholder="language" value="${escapeHtml(block.language || '')}" />` : ''}
      ${block.type === 'blockquote' || block.type === 'expandable_blockquote' ? `<input class="meta-input" data-credit="${block.id}" placeholder="Optional credit" value="${escapeHtml(block.credit || '')}" />` : ''}
      ${block.type === 'table' ? renderTable(block) : ''}
      ${block.type === 'buttons' ? renderButtons(block) : ''}
    </article>
  `;
}

function renderTable(block) {
  const cols = block.rows[0]?.length || 2;
  return `
    <div class="stack">
      <div class="table-tools">
        <label class="switch"><input type="checkbox" data-flag="${block.id}" data-key="is_bordered" ${block.is_bordered ? 'checked' : ''}/> Bordered</label>
        <label class="switch"><input type="checkbox" data-flag="${block.id}" data-key="is_striped" ${block.is_striped ? 'checked' : ''}/> Striped</label>
        <label class="switch"><input type="checkbox" data-flag="${block.id}" data-key="is_compact" ${block.is_compact ? 'checked' : ''}/> Compact</label>
        <button class="quiet" data-row="${block.id}">Add row</button>
        <button class="quiet" data-col="${block.id}">Add column</button>
        <button class="quiet" data-del-row="${block.id}">Remove row</button>
        <button class="quiet" data-del-col="${block.id}">Remove column</button>
      </div>
      <div class="table-grid">
        ${block.rows.map((row, r) => `<div class="cells" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${row.map((cell, c) => `<input data-cell="${block.id}" data-r="${r}" data-c="${c}" value="${escapeHtml(cell)}" />`).join('')}</div>`).join('')}
      </div>
    </div>
  `;
}

function renderButtons(block) {
  return `
    <div class="stack">
      ${(block.buttons || []).map((btn, i) => `
        <div class="btn-row">
          <input data-btn-text="${block.id}" data-i="${i}" value="${escapeHtml(btn.text)}" placeholder="Label" />
          <input data-btn-url="${block.id}" data-i="${i}" value="${escapeHtml(btn.url)}" placeholder="https://" />
          <select data-btn-style="${block.id}" data-i="${i}">
            ${['default', 'primary', 'destructive', 'success'].map((style) => `<option ${btn.style === style ? 'selected' : ''}>${style}</option>`).join('')}
          </select>
        </div>
      `).join('')}
      <button class="quiet" data-add-btn="${block.id}">Add button</button>
    </div>
  `;
}

function renderToolbar() {
  return `
    <div class="toolbar">
      <div class="fmt">
        <button data-fmt="**" title="Bold" aria-label="Bold">B</button>
        <button data-fmt="*" title="Italic" aria-label="Italic"><em>I</em></button>
        <button data-fmt="__" title="Underline" aria-label="Underline"><u>U</u></button>
        <button data-fmt="~~" title="Strikethrough" aria-label="Strikethrough"><s>S</s></button>
        <span class="sep"></span>
        <button data-fmt="||" title="Spoiler" aria-label="Spoiler">||</button>
        <button data-fmt="\`" title="Inline code" aria-label="Inline code">&lt;/&gt;</button>
        <button data-link-active title="Link" aria-label="Link">${ICONS.link}</button>
        <button data-emoji-active title="AdaptivePixelEmoji" aria-label="AdaptivePixelEmoji">${ICONS.emoji}</button>
      </div>
      <span class="grow"></span>
      <button class="icon-btn" data-sheet="insert" title="Add block" aria-label="Add block">${ICONS.plus}</button>
    </div>
  `;
}

function renderSheet() {
  if (!state.sheet) return '';
  const titles = {
    menu: 'Quill',
    templates: 'Templates',
    insert: 'Add a block',
    channels: 'Channels',
    premium: 'Premium',
    emoji: 'AdaptivePixelEmoji',
  };
  return `
    <div class="scrim" data-close-sheet></div>
    <aside class="sheet" role="dialog" aria-modal="true" aria-label="${titles[state.sheet] || 'Menu'}">
      <div class="sheet-head">
        <h2>${titles[state.sheet] || 'Menu'}</h2>
        <button class="icon-btn" data-close-sheet title="Close" aria-label="Close">${ICONS.close}</button>
      </div>
      ${state.sheet === 'menu' ? renderMenu() : ''}
      ${state.sheet === 'templates' ? renderTemplates() : ''}
      ${state.sheet === 'insert' ? renderInsert() : ''}
      ${state.sheet === 'channels' ? renderChannels() : ''}
      ${state.sheet === 'premium' ? renderPremium() : ''}
      ${state.sheet === 'emoji' ? renderEmoji() : ''}
    </aside>
  `;
}

function renderMenu() {
  const channel = selectedChannel();
  return `
    <div class="menu-list">
      <button class="menu-item" data-sheet="templates">Templates<small>Announcement, release notes, and other setups</small></button>
      <button class="menu-item" data-sheet="insert">Add a block<small>Heading, quote, table, buttons, and more</small></button>
      <button class="menu-item" data-sheet="channels">Channels<small>${escapeHtml(channel?.title || 'Connect a channel')}</small></button>
      <button class="menu-item" data-open-premium>Premium<small>${escapeHtml(state.user?.tier || 'pay-per-post')} · Stars pricing</small></button>
      <button class="menu-item" id="saveDraft">Save draft<small>Keep this post for later</small></button>
      <button class="menu-item" id="previewDm">Send preview to my DM<small>Check the post in Telegram first</small></button>
    </div>
    <p class="muted" style="margin-top:16px">${state.user ? `${escapeHtml(state.user.firstName || 'Editor')} · ${escapeHtml(state.user.tier || 'pay')}` : 'Rich channel posts'}</p>
  `;
}

function renderTemplates() {
  return `<div class="choice-list">${TEMPLATES.map((t) => `<button class="choice" data-template="${t.id}">${escapeHtml(t.label)}</button>`).join('')}</div>`;
}

function renderInsert() {
  return `<div class="choice-list">${BLOCK_TYPES.map(([type, label]) => `<button class="choice" data-add="${type}">${label}</button>`).join('')}</div>`;
}

function renderChannels() {
  return `
    <div class="channel-list">
      ${state.channels.map((c) => `
        <div class="row">
          <button class="channel-item ${String(c.chatId) === String(state.channelId) ? 'active' : ''}" data-channel="${c.chatId}">${escapeHtml(c.title || c.username || c.chatId)}</button>
          <button class="icon-btn" data-remove-channel="${c.chatId}" title="Remove channel" aria-label="Remove channel">${ICONS.trash}</button>
        </div>
      `).join('') || '<span class="muted">No channels yet.</span>'}
    </div>
    <div class="row" style="margin-top:12px">
      <input id="channelRef" placeholder="@channel or -100…" value="${escapeHtml(state.channelRef)}" />
      <button class="btn" id="addChannel">Add</button>
    </div>
    <p class="muted">Add the bot as a channel admin with Post Messages, then connect it here.</p>
  `;
}

function renderPremium() {
  const price = state.premium?.premiumPriceStars ?? state.config?.premiumPriceStars ?? 100;
  const tier = state.premium?.user?.tier || state.user?.tier || 'pay';
  const canSubscribe = state.premium ? state.premium.canSubscribe : tier === 'pay';
  return `
    <div class="stack">
      <p>Current tier: <strong>${escapeHtml(tier)}</strong></p>
      <p class="muted">Pay-per-post is 5 / 7 / 10 Stars by length. Premium is ${escapeHtml(String(price))} Stars for 30 days of free posts.</p>
      ${canSubscribe ? `<button class="btn primary" id="buyPremium">Subscribe · ${escapeHtml(String(price))} Stars</button>` : '<p class="muted">You already post for free.</p>'}
    </div>
  `;
}

function renderEmoji() {
  return `<div class="emoji-grid">${EMOJIS.map((e) => `<button data-insert-emoji="${e.name}" title="${e.name}">${e.alt}</button>`).join('')}</div>`;
}

function render() {
  const price = currentPrice();
  const length = currentLength();
  const channel = selectedChannel();
  const showEditor = state.tab !== 'preview';
  app.innerHTML = `
    <div class="shell">
      ${state.demo ? '<div class="demo-banner">Demo mode. Open Quill from Telegram to publish for real.</div>' : ''}
      ${state.error ? `<div class="error-banner">${escapeHtml(state.error)}</div>` : ''}
      <div class="topbar">
        <div class="brand">
          <h1>Quill</h1>
          <button class="channel-switch" data-sheet="channels" title="Choose channel">${escapeHtml(channel?.title || 'Choose channel')}</button>
        </div>
        <div class="top-actions">
          <div class="cost-pill">${length} chars · ${escapeHtml(price.label)}</div>
          <button class="icon-btn mobile-only" data-tab="${state.tab === 'preview' ? 'editor' : 'preview'}" title="${state.tab === 'preview' ? 'Back to editor' : 'Preview'}" aria-label="${state.tab === 'preview' ? 'Back to editor' : 'Preview'}" aria-pressed="${state.tab === 'preview'}">${ICONS.preview}</button>
          <button class="icon-btn" data-sheet="menu" title="More" aria-label="More">${ICONS.more}</button>
        </div>
      </div>
      ${state.loading ? '<div class="loading">Opening the desk…</div>' : `
      <div class="workspace split">
        <section class="editor-pane" ${showEditor ? '' : 'data-hide-mobile'}>
          <div class="page">
            ${renderToolbar()}
            ${state.blocks.map(renderBlock).join('')}
          </div>
        </section>
        <aside class="preview-pane">
          <section class="desktop-preview desktop-only">
            <h2>Preview</h2>
            <div data-preview-root>${renderPreview()}</div>
          </section>
          <section class="mobile-only" ${state.tab === 'preview' ? '' : 'data-hide-mobile'}>
            <div data-preview-root>${renderPreview()}</div>
          </section>
        </aside>
      </div>`}
    </div>
    <div class="dock">
      <div class="actions">
        <button class="btn ghost mobile-only" data-tab="${state.tab === 'preview' ? 'editor' : 'preview'}">${state.tab === 'preview' ? 'Editor' : 'Preview'}</button>
        <button class="btn ghost desktop-only" id="previewDmDock">Send preview</button>
        <button class="btn primary" id="publish">${price.stars ? `Publish · ${price.label}` : 'Publish free'}</button>
      </div>
    </div>
    ${renderSheet()}
    ${state.toast ? `<div class="toast">${escapeHtml(state.toast)}</div>` : ''}
  `;

  bind();
  autosizeAll();
}

function bind() {
  app.querySelectorAll('[data-tab]').forEach((btn) => btn.onclick = () => { state.tab = btn.dataset.tab; render(); });
  app.querySelectorAll('[data-sheet]').forEach((btn) => btn.onclick = () => { state.sheet = btn.dataset.sheet; render(); });
  app.querySelectorAll('[data-close-sheet]').forEach((btn) => btn.onclick = () => { state.sheet = ''; state.emojiFor = null; render(); });
  app.querySelectorAll('[data-open-premium]').forEach((btn) => btn.onclick = openPremium);
  app.querySelectorAll('[data-template]').forEach((btn) => btn.onclick = () => applyTemplate(btn.dataset.template));
  app.querySelectorAll('[data-add]').forEach((btn) => btn.onclick = () => addBlock(btn.dataset.add));
  app.querySelectorAll('[data-remove]').forEach((btn) => btn.onclick = () => { state.blocks = state.blocks.filter((b) => b.id !== btn.dataset.remove); render(); });
  app.querySelectorAll('[data-move]').forEach((btn) => btn.onclick = () => {
    const i = state.blocks.findIndex((b) => b.id === btn.dataset.move);
    const j = i + Number(btn.dataset.dir);
    if (i < 0 || j < 0 || j >= state.blocks.length) return;
    const next = [...state.blocks];
    [next[i], next[j]] = [next[j], next[i]];
    state.blocks = next;
    render();
  });
  app.querySelectorAll('[data-field]').forEach((field) => {
    field.onfocus = () => { state.focusedId = field.dataset.field; };
    field.oninput = () => {
      const block = state.blocks.find((b) => b.id === field.dataset.field);
      if (block) block.text = field.value;
      autosize(field);
      refreshLiveBits();
    };
  });
  app.querySelectorAll('[data-size]').forEach((field) => field.onchange = () => updateBlock(field.dataset.size, { size: Number(field.value) }));
  app.querySelectorAll('[data-lang]').forEach((field) => field.oninput = () => {
    const block = state.blocks.find((b) => b.id === field.dataset.lang);
    if (block) block.language = field.value;
    refreshLiveBits();
  });
  app.querySelectorAll('[data-credit]').forEach((field) => field.oninput = () => {
    const block = state.blocks.find((b) => b.id === field.dataset.credit);
    if (block) block.credit = field.value;
    refreshLiveBits();
  });
  app.querySelectorAll('[data-fmt]').forEach((btn) => btn.onclick = () => {
    const id = textBlockId();
    if (id) wrapSelection(id, btn.dataset.fmt);
  });
  app.querySelectorAll('[data-link-active]').forEach((btn) => btn.onclick = () => {
    const id = textBlockId();
    if (!id) return;
    const url = prompt('Link URL', 'https://');
    if (url) wrapSelection(id, '[', `](${url})`);
  });
  app.querySelectorAll('[data-emoji-active]').forEach((btn) => btn.onclick = () => {
    state.emojiFor = textBlockId();
    state.sheet = 'emoji';
    render();
  });
  app.querySelectorAll('[data-insert-emoji]').forEach((btn) => btn.onclick = () => insertEmoji(btn.dataset.insertEmoji));
  app.querySelectorAll('[data-flag]').forEach((field) => field.onchange = () => updateBlock(field.dataset.flag, { [field.dataset.key]: field.checked }));
  app.querySelectorAll('[data-cell]').forEach((field) => field.oninput = () => {
    const block = state.blocks.find((b) => b.id === field.dataset.cell);
    if (!block) return;
    block.rows[Number(field.dataset.r)][Number(field.dataset.c)] = field.value;
    refreshLiveBits();
  });
  app.querySelectorAll('[data-row]').forEach((btn) => btn.onclick = () => {
    const block = state.blocks.find((b) => b.id === btn.dataset.row);
    block.rows.push(Array(block.rows[0].length).fill(''));
    render();
  });
  app.querySelectorAll('[data-col]').forEach((btn) => btn.onclick = () => {
    const block = state.blocks.find((b) => b.id === btn.dataset.col);
    block.rows.forEach((row) => row.push(''));
    render();
  });
  app.querySelectorAll('[data-del-row]').forEach((btn) => btn.onclick = () => {
    const block = state.blocks.find((b) => b.id === btn.dataset.delRow);
    if (block.rows.length > 1) block.rows.pop();
    render();
  });
  app.querySelectorAll('[data-del-col]').forEach((btn) => btn.onclick = () => {
    const block = state.blocks.find((b) => b.id === btn.dataset.delCol);
    if (block.rows[0].length > 1) block.rows.forEach((row) => row.pop());
    render();
  });
  app.querySelectorAll('[data-btn-text]').forEach((field) => field.oninput = () => {
    state.blocks.find((b) => b.id === field.dataset.btnText).buttons[Number(field.dataset.i)].text = field.value;
    refreshLiveBits();
  });
  app.querySelectorAll('[data-btn-url]').forEach((field) => field.oninput = () => {
    state.blocks.find((b) => b.id === field.dataset.btnUrl).buttons[Number(field.dataset.i)].url = field.value;
    refreshLiveBits();
  });
  app.querySelectorAll('[data-btn-style]').forEach((field) => field.onchange = () => {
    state.blocks.find((b) => b.id === field.dataset.btnStyle).buttons[Number(field.dataset.i)].style = field.value;
    refreshLiveBits();
  });
  app.querySelectorAll('[data-add-btn]').forEach((btn) => btn.onclick = () => {
    const block = state.blocks.find((b) => b.id === btn.dataset.addBtn);
    if (block.buttons.length < 8) block.buttons.push({ text: 'Open', url: 'https://', style: 'default' });
    render();
  });
  app.querySelectorAll('[data-channel]').forEach((btn) => btn.onclick = () => { state.channelId = btn.dataset.channel; state.sheet = ''; render(); });
  app.querySelectorAll('[data-remove-channel]').forEach((btn) => btn.onclick = () => removeChannel(btn.dataset.removeChannel));
  const ref = app.querySelector('#channelRef');
  if (ref) ref.oninput = () => { state.channelRef = ref.value; };
  const add = app.querySelector('#addChannel');
  if (add) add.onclick = addChannel;
  const previewBtn = app.querySelector('#previewDm');
  if (previewBtn) previewBtn.onclick = sendPreview;
  const previewDock = app.querySelector('#previewDmDock');
  if (previewDock) previewDock.onclick = sendPreview;
  const saveBtn = app.querySelector('#saveDraft');
  if (saveBtn) saveBtn.onclick = saveDraft;
  const buyPremium = app.querySelector('#buyPremium');
  if (buyPremium) buyPremium.onclick = subscribePremium;
  const publishBtn = app.querySelector('#publish');
  if (publishBtn) publishBtn.onclick = publish;
  bindPreviewInteractions();
}

function bindPreviewInteractions() {
  app.querySelectorAll('[data-spoiler]').forEach((btn) => btn.onclick = () => btn.classList.toggle('open'));
  app.querySelectorAll('[data-expand]').forEach((btn) => btn.onclick = () => {
    state.expanded[btn.dataset.expand] = !state.expanded[btn.dataset.expand];
    render();
  });
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && state.sheet) {
    state.sheet = '';
    state.emojiFor = null;
    render();
  }
});

bootTelegramChrome();
load();
