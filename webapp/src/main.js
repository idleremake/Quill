import { api, bootTelegramChrome, isTelegramMiniApp, openInvoice } from './api.js';
import { EMOJIS, TEMPLATES } from './templates.js';
import {
  emptyBlock, fromApiBlocks, toApiBlocks, visibleLength, starsFor,
  renderInlineHtml, escapeHtml,
} from './markup.js';

const state = {
  demo: !isTelegramMiniApp(),
  loading: true,
  error: '',
  toast: '',
  tab: 'editor',
  user: null,
  pricing: null,
  channels: [],
  channelId: '',
  channelRef: '',
  blocks: [emptyBlock('heading'), emptyBlock('paragraph')],
  emojiFor: null,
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

function selectedChannel() {
  return state.channels.find((c) => String(c.chatId) === String(state.channelId));
}

async function load() {
  state.loading = true;
  state.error = '';
  render();
  try {
    const boot = await api('bootstrap', {});
    state.user = boot.user;
    state.pricing = boot.user?.pricing;
    state.channels = boot.channels || [];
    if (boot.draft?.blocks?.length) state.blocks = fromApiBlocks(boot.draft.blocks);
    if (state.channels[0]) state.channelId = String(state.channels[0].chatId);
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
  updateBlock(id, { text: next });
}

function insertEmoji(name) {
  if (!state.emojiFor) return;
  const block = state.blocks.find((item) => item.id === state.emojiFor);
  if (!block) return;
  updateBlock(block.id, { text: `${block.text || ''}{{${name}}}` });
  state.emojiFor = null;
}

function applyTemplate(id) {
  const template = TEMPLATES.find((item) => item.id === id);
  if (!template) return;
  state.blocks = template.blocks.map((block) => ({ ...emptyBlock(block.type), ...block, id: emptyBlock(block.type).id }));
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

async function sendPreview() {
  try {
    await api('preview', { blocks: toApiBlocks(state.blocks) });
    toast(state.demo ? 'Demo preview recorded locally' : 'Preview sent to your DM');
  } catch (err) {
    state.error = err?.message || 'Preview failed.';
    render();
  }
}

async function publish() {
  if (!state.channelId) {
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

function renderPreview() {
  const html = state.blocks.map((block) => {
    if (block.type === 'heading') return `<h${block.size || 2}>${renderInlineHtml(block.text)}</h${block.size || 2}>`;
    if (block.type === 'paragraph') return `<p>${renderInlineHtml(block.text)}</p>`;
    if (block.type === 'footer') return `<footer>${renderInlineHtml(block.text)}</footer>`;
    if (block.type === 'divider') return '<hr />';
    if (block.type === 'pre') return `<pre><code>${escapeHtml(block.text)}</code></pre>`;
    if (block.type === 'blockquote' || block.type === 'expandable_blockquote') {
      const open = block.type === 'blockquote' || state.expanded[block.id];
      return `<div class="quote">${open ? renderInlineHtml(block.text) : 'Show quote'} ${block.credit ? `<span class="credit">${escapeHtml(block.credit)}</span>` : ''} ${block.type === 'expandable_blockquote' ? `<button type="button" class="chip" data-expand="${block.id}">${open ? 'Collapse' : 'Expand'}</button>` : ''}</div>`;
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
    <div class="preview-phone">
      <div class="muted" style="color:#fff;margin:0 8px 10px">${escapeHtml(channel?.title || 'Channel preview')}</div>
      <div class="bubble">${html || '<p class="muted">Start writing to preview the post.</p>'}</div>
    </div>
  `;
}

function renderBlock(block) {
  const formats = block.type === 'paragraph' || block.type === 'heading' || block.type === 'footer' || block.type === 'blockquote' || block.type === 'expandable_blockquote';
  return `
    <article class="block" data-block="${block.id}">
      <header>
        <strong>${escapeHtml(block.type.replace('_', ' '))}</strong>
        <div class="row">
          <button class="btn ghost" data-move="${block.id}" data-dir="-1">Up</button>
          <button class="btn ghost" data-move="${block.id}" data-dir="1">Down</button>
          <button class="btn danger" data-remove="${block.id}">Remove</button>
        </div>
      </header>
      ${block.type === 'heading' ? `<select data-size="${block.id}">${[1,2,3,4,5,6].map((n) => `<option value="${n}" ${Number(block.size)===n?'selected':''}>H${n}</option>`).join('')}</select>` : ''}
      ${formats || block.type === 'pre' ? `<textarea data-field="${block.id}">${escapeHtml(block.text || '')}</textarea>` : ''}
      ${block.type === 'pre' ? `<input data-lang="${block.id}" placeholder="language" value="${escapeHtml(block.language || '')}" />` : ''}
      ${block.type === 'blockquote' || block.type === 'expandable_blockquote' ? `<input data-credit="${block.id}" placeholder="Optional credit" value="${escapeHtml(block.credit || '')}" />` : ''}
      ${formats ? `
        <div class="toolbar fmt">
          <button data-wrap="${block.id}" data-mark="**">B</button>
          <button data-wrap="${block.id}" data-mark="*">I</button>
          <button data-wrap="${block.id}" data-mark="__">U</button>
          <button data-wrap="${block.id}" data-mark="~~">S</button>
          <button data-wrap="${block.id}" data-mark="||">Spoil</button>
          <button data-wrap="${block.id}" data-mark="\`">Code</button>
          <button data-link="${block.id}">Link</button>
          <button data-emoji="${block.id}">Emoji</button>
        </div>` : ''}
      ${block.type === 'table' ? renderTable(block) : ''}
      ${block.type === 'buttons' ? renderButtons(block) : ''}
      ${state.emojiFor === block.id ? `<div class="emoji-drawer"><div class="emoji-grid">${EMOJIS.map((e) => `<button data-insert-emoji="${e.name}" title="${e.name}">${e.alt}</button>`).join('')}</div></div>` : ''}
    </article>
  `;
}

function renderTable(block) {
  const cols = block.rows[0]?.length || 2;
  return `
    <div class="stack">
      <div class="row">
        <label class="switch"><input type="checkbox" data-flag="${block.id}" data-key="is_bordered" ${block.is_bordered ? 'checked' : ''}/> Bordered</label>
        <label class="switch"><input type="checkbox" data-flag="${block.id}" data-key="is_striped" ${block.is_striped ? 'checked' : ''}/> Striped</label>
        <label class="switch"><input type="checkbox" data-flag="${block.id}" data-key="is_compact" ${block.is_compact ? 'checked' : ''}/> Compact</label>
        <button class="btn" data-row="${block.id}">Add row</button>
        <button class="btn" data-col="${block.id}">Add col</button>
        <button class="btn ghost" data-del-row="${block.id}">Remove row</button>
        <button class="btn ghost" data-del-col="${block.id}">Remove col</button>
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
        <div class="row">
          <input data-btn-text="${block.id}" data-i="${i}" value="${escapeHtml(btn.text)}" placeholder="Label" />
          <input data-btn-url="${block.id}" data-i="${i}" value="${escapeHtml(btn.url)}" placeholder="https://" />
          <select data-btn-style="${block.id}" data-i="${i}">
            ${['default', 'primary', 'destructive', 'success'].map((style) => `<option ${btn.style === style ? 'selected' : ''}>${style}</option>`).join('')}
          </select>
        </div>
      `).join('')}
      <button class="btn" data-add-btn="${block.id}">Add button</button>
    </div>
  `;
}

function render() {
  const price = currentPrice();
  const length = currentLength();
  app.innerHTML = `
    <div class="shell">
      ${state.demo ? '<div class="demo-banner">Local browser preview mode. Open this Mini App from Telegram to publish for real.</div>' : ''}
      ${state.error ? `<div class="error-banner">${escapeHtml(state.error)}</div>` : ''}
      <div class="topbar">
        <div class="brand">
          <h1>Formatting</h1>
          <p>${state.user ? `${escapeHtml(state.user.firstName || 'Editor')} · ${escapeHtml(state.user.tier || 'pay')}` : 'Rich channel posts'}</p>
        </div>
        <div class="cost-pill">${length} chars · ${escapeHtml(price.label)}</div>
      </div>
      <div class="row" style="margin-bottom:14px">
        <div class="seg mobile-only">
          <button class="${state.tab === 'editor' ? 'active' : ''}" data-tab="editor">Editor</button>
          <button class="${state.tab === 'preview' ? 'active' : ''}" data-tab="preview">Preview</button>
          <button class="${state.tab === 'channels' ? 'active' : ''}" data-tab="channels">Channels</button>
        </div>
      </div>
      ${state.loading ? '<div class="card">Loading editor…</div>' : `
      <div class="layout split">
        <section class="card editor-pane" ${state.tab !== 'editor' ? 'data-hide-mobile' : ''}>
          <h2>Editor</h2>
          <div class="templates">${TEMPLATES.map((t) => `<button class="chip" data-template="${t.id}">${t.label}</button>`).join('')}</div>
          <div class="toolbar" style="margin-top:12px">
            ${['heading','paragraph','blockquote','expandable_blockquote','pre','table','buttons','divider','footer'].map((type) => `<button class="btn" data-add="${type}">${type.replace('_',' ')}</button>`).join('')}
          </div>
          ${state.blocks.map(renderBlock).join('')}
        </section>
        <aside class="stack">
          <section class="card desktop-preview">
            <h2>Live preview</h2>
            <div data-preview-root>${renderPreview()}</div>
          </section>
          <section class="card mobile-only" ${state.tab === 'preview' ? '' : 'data-hide-mobile'}>
            <h2>Live preview</h2>
            <div data-preview-root>${renderPreview()}</div>
          </section>
          <section class="card" ${state.tab !== 'channels' ? 'data-hide-mobile' : ''}>
            <h3>Channels</h3>
            <div class="channel-list">
              ${state.channels.map((c) => `<button class="chip" data-channel="${c.chatId}">${escapeHtml(c.title || c.username || c.chatId)}</button>`).join('') || '<span class="muted">No channels yet.</span>'}
            </div>
            <div class="row" style="margin-top:10px">
              <input id="channelRef" placeholder="@channel or -100…" value="${escapeHtml(state.channelRef)}" />
              <button class="btn" id="addChannel">Add</button>
            </div>
            <p class="muted">Add the bot as a channel admin with Post Messages, then connect it here.</p>
          </section>
        </aside>
      </div>`}
    </div>
    <div class="dock">
      <div class="actions">
        <button class="btn" id="previewDm">Send preview to my DM</button>
        <button class="btn primary" id="publish">${price.stars ? `Publish · ${price.label}` : 'Publish free'}</button>
      </div>
    </div>
    ${state.toast ? `<div class="toast">${escapeHtml(state.toast)}</div>` : ''}
  `;

  bind();
}

function bind() {
  app.querySelectorAll('[data-tab]').forEach((btn) => btn.onclick = () => { state.tab = btn.dataset.tab; render(); });
  app.querySelectorAll('[data-template]').forEach((btn) => btn.onclick = () => applyTemplate(btn.dataset.template));
  app.querySelectorAll('[data-add]').forEach((btn) => btn.onclick = () => { state.blocks.push(emptyBlock(btn.dataset.add)); render(); });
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
  app.querySelectorAll('[data-field]').forEach((field) => field.oninput = () => {
    const block = state.blocks.find((b) => b.id === field.dataset.field);
    if (block) block.text = field.value;
    refreshLiveBits();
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
  app.querySelectorAll('[data-wrap]').forEach((btn) => btn.onclick = () => wrapSelection(btn.dataset.wrap, btn.dataset.mark));
  app.querySelectorAll('[data-link]').forEach((btn) => btn.onclick = () => {
    const url = prompt('Link URL', 'https://');
    if (url) wrapSelection(btn.dataset.link, '[', `](${url})`);
  });
  app.querySelectorAll('[data-emoji]').forEach((btn) => btn.onclick = () => { state.emojiFor = btn.dataset.emoji; render(); });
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
  app.querySelectorAll('[data-channel]').forEach((btn) => btn.onclick = () => { state.channelId = btn.dataset.channel; render(); });
  const ref = app.querySelector('#channelRef');
  if (ref) ref.oninput = () => { state.channelRef = ref.value; };
  const add = app.querySelector('#addChannel');
  if (add) add.onclick = addChannel;
  const previewBtn = app.querySelector('#previewDm');
  if (previewBtn) previewBtn.onclick = sendPreview;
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

bootTelegramChrome();
load();
