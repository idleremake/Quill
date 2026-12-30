const HTML_ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
};

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"]/g, (ch) => HTML_ESCAPES[ch]);
}

export function displayName(user) {
  if (!user) return 'Unknown';
  const parts = [user.first_name ?? user.firstName, user.last_name ?? user.lastName].filter(Boolean);
  if (parts.length) return parts.join(' ');
  if (user.username) return user.username;
  if (user.id != null) return String(user.id);
  if (user.tgId != null) return String(user.tgId);
  return 'Unknown';
}

export function mention(user) {
  const name = escapeHtml(displayName(user));
  const id = user?.id ?? user?.tgId ?? '';
  return `<a href="tg://user?id=${id}">${name}</a>`;
}

export function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

export function randomId(prefix = '') {
  const body = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return prefix ? `${prefix}${body}` : body;
}

export function parseCommand(text) {
  if (!text || !String(text).startsWith('/')) return null;
  const trimmed = String(text).trim();
  const [raw, ...args] = trimmed.split(/\s+/);
  const cmd = raw.slice(1).split('@')[0].toLowerCase();
  return { cmd, args, rest: args.join(' ') };
}

export function parseUserId(value) {
  const n = Number.parseInt(String(value ?? '').trim(), 10);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

export function channelPostLink(chat, messageId) {
  if (!chat || messageId == null) return null;
  if (chat.username) return `https://t.me/${chat.username}/${messageId}`;
  const raw = String(chat.id ?? chat.chatId ?? '');
  const internal = raw.startsWith('-100') ? raw.slice(4) : raw.replace(/^-/, '');
  if (!internal) return null;
  return `https://t.me/c/${internal}/${messageId}`;
}

export function formatUtcDate(unixSeconds) {
  if (!unixSeconds) return '—';
  const d = new Date(Number(unixSeconds) * 1000);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toISOString().slice(0, 10);
}

export function readEnv(name) {
  try {
    if (typeof process !== 'undefined' && process.env && process.env[name] != null && process.env[name] !== '') {
      return String(process.env[name]);
    }
  } catch {
    // Serverless isolates may not expose process.env.
  }
  try {
    const bag = globalThis.__TGCLOUD_ENV__;
    if (bag && bag[name] != null && bag[name] !== '') return String(bag[name]);
  } catch {
    // ignore
  }
  return undefined;
}
