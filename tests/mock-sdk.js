/** In-memory stand-in for the Telegram Serverless SDK. */

export class BotApiError extends Error {
  constructor(code, description, method, parameters) {
    super(description);
    this.name = 'BotApiError';
    this.code = code;
    this.description = description;
    this.method = method;
    this.parameters = parameters;
  }
}

export class TaskError extends Error {
  constructor(type, description, parameters) {
    super(description);
    this.name = 'TaskError';
    this.type = type;
    this.description = description;
    this.parameters = parameters;
  }
}

export class EndpointError extends Error {
  constructor(description, parameters) {
    super(description);
    this.name = 'EndpointError';
    this.description = description;
    this.parameters = parameters;
  }
}

export class InputFile {}
export class CacheError extends Error {}
export class KvError extends Error {}

function col(kind, name) {
  const c = {
    kind,
    name,
    jsName: name,
    _unique: false,
    _pk: false,
    _auto: false,
    _notNull: false,
    _default: undefined,
    primaryKey(opts = {}) {
      c._pk = true;
      c._auto = Boolean(opts.autoIncrement);
      return c;
    },
    unique() {
      c._unique = true;
      return c;
    },
    notNull() {
      c._notNull = true;
      return c;
    },
    default(v) {
      c._default = v;
      return c;
    },
  };
  return c;
}

export function integer(name) { return col('integer', name); }
export function text(name) { return col('text', name); }
export function boolean(name) { return col('boolean', name); }
export function json(name) { return col('json', name); }
export function real(name) { return col('real', name); }

export function index(name) {
  return { name, unique: false, on(...cols) { this.cols = cols; return this; }, where() { return this; } };
}
export function uniqueIndex(name) {
  return { name, unique: true, on(...cols) { this.cols = cols; return this; }, where() { return this; } };
}

const tables = new Map();

function registerTable(t) {
  if (!tables.has(t.name)) tables.set(t.name, { def: t, rows: [], auto: 1 });
  else tables.get(t.name).def = t;
}

export function table(name, columns, extras) {
  const t = { __table: true, name, columns, extras: extras ? extras(columns) : {} };
  for (const [jsName, column] of Object.entries(columns)) {
    column.jsName = jsName;
    column.table = t;
    t[jsName] = column;
  }
  registerTable(t);
  return t;
}

export function sql(strings, ...values) {
  return { __sql: true, strings: [...strings], values };
}

function pred(op, left, right) {
  return { op, left, right };
}
export const eq = (a, b) => pred('eq', a, b);
export const ne = (a, b) => pred('ne', a, b);
export const gt = (a, b) => pred('gt', a, b);
export const gte = (a, b) => pred('gte', a, b);
export const lt = (a, b) => pred('lt', a, b);
export const lte = (a, b) => pred('lte', a, b);
export const and = (...args) => ({ op: 'and', args: args.filter(Boolean) });
export const or = (...args) => ({ op: 'or', args: args.filter(Boolean) });
export const not = (a) => ({ op: 'not', arg: a });
export const inArray = (a, list) => pred('in', a, list);
export const isNull = (a) => pred('isnull', a, null);
export const isNotNull = (a) => pred('isnotnull', a, null);
export const desc = (c) => ({ dir: 'desc', col: c });
export const asc = (c) => ({ dir: 'asc', col: c });
export const count = () => ({ __agg: 'count' });

function storeOf(tableRef) {
  const name = tableRef.name || tableRef;
  if (!tables.has(name)) tables.set(name, { def: tableRef, rows: [], auto: 1 });
  return tables.get(name);
}

function colJsName(column) {
  if (!column) return null;
  if (typeof column === 'string') return column;
  return column.jsName || column.name;
}

function readValue(row, column) {
  return row[colJsName(column)];
}

function matchPred(row, p) {
  if (!p) return true;
  if (p.op === 'and') return p.args.every((x) => matchPred(row, x));
  if (p.op === 'or') return p.args.some((x) => matchPred(row, x));
  if (p.op === 'not') return !matchPred(row, p.arg);
  const left = readValue(row, p.left);
  const right = p.right?.jsName ? readValue(row, p.right) : p.right;
  switch (p.op) {
    case 'eq': return left === right || (left == null && right == null);
    case 'ne': return left !== right;
    case 'gt': return left > right;
    case 'gte': return left >= right;
    case 'lt': return left < right;
    case 'lte': return left <= right;
    case 'in': return (right || []).includes(left);
    case 'isnull': return left == null;
    case 'isnotnull': return left != null;
    default: return true;
  }
}

function uniqueKeys(def) {
  const keys = [];
  for (const column of Object.values(def.columns || {})) {
    if (column._pk || column._unique) keys.push([column.jsName]);
  }
  for (const extra of Object.values(def.extras || {})) {
    if (extra?.unique && extra.cols) keys.push(extra.cols.map((c) => c.jsName));
  }
  return keys;
}

function violatesUnique(store, row, ignoreIndex = -1) {
  for (const key of uniqueKeys(store.def)) {
    const hit = store.rows.findIndex((r, idx) => {
      if (idx === ignoreIndex) return false;
      return key.every((k) => r[k] != null && r[k] === row[k]);
    });
    if (hit !== -1) return true;
  }
  return false;
}

function applyDefaults(def, values) {
  const row = { ...values };
  for (const column of Object.values(def.columns || {})) {
    if (row[column.jsName] === undefined && column._default !== undefined) {
      row[column.jsName] = column._default;
    }
  }
  return row;
}

class SelectBuilder {
  constructor() {
    this._table = null;
    this._where = null;
    this._order = [];
    this._limit = null;
  }
  from(t) { this._table = t; return this; }
  where(...args) { this._where = args.length === 1 ? args[0] : and(...args); return this; }
  orderBy(...args) { this._order = args; return this; }
  limit(n) { this._limit = n; return this; }
  offset() { return this; }
  _rows() {
    const store = storeOf(this._table);
    let rows = store.rows.filter((r) => matchPred(r, this._where)).map((r) => ({ ...r }));
    if (this._order.length) {
      rows.sort((a, b) => {
        for (const o of this._order) {
          const key = colJsName(o.col || o);
          const dir = o.dir === 'desc' ? -1 : 1;
          if (a[key] < b[key]) return -1 * dir;
          if (a[key] > b[key]) return 1 * dir;
        }
        return 0;
      });
    }
    if (this._limit != null) rows = rows.slice(0, this._limit);
    return rows;
  }
  async all() { return this._rows(); }
  async get() { return this._rows()[0] || null; }
  async values() { return this._rows().map((r) => Object.values(r)); }
}

class InsertBuilder {
  constructor(t) { this._table = t; this._values = null; this._returning = false; this._conflict = null; }
  values(v) { this._values = v; return this; }
  returning() { this._returning = true; return this; }
  onConflictDoUpdate() { this._conflict = 'update'; return this; }
  onConflictDoNothing() { this._conflict = 'nothing'; return this; }
  async run() {
    const store = storeOf(this._table);
    const list = Array.isArray(this._values) ? this._values : [this._values];
    const out = [];
    for (const raw of list) {
      const row = applyDefaults(store.def, raw);
      const pk = Object.values(store.def.columns).find((c) => c._pk && c._auto);
      if (pk && row[pk.jsName] == null) row[pk.jsName] = store.auto++;
      if (violatesUnique(store, row)) {
        if (this._conflict === 'nothing') continue;
        const err = new Error('UNIQUE constraint failed');
        err.code = 'SQLITE_CONSTRAINT';
        throw err;
      }
      store.rows.push(row);
      out.push({ ...row });
    }
    return this._returning ? out : { rowsAffected: out.length, lastInsertRowid: out.at(-1)?.id || 0, rows: out };
  }
}

class UpdateBuilder {
  constructor(t) { this._table = t; this._set = {}; this._where = null; this._returning = false; }
  set(v) { this._set = v; return this; }
  where(...args) { this._where = args.length === 1 ? args[0] : and(...args); return this; }
  returning() { this._returning = true; return this; }
  async run() {
    const store = storeOf(this._table);
    const updated = [];
    for (let i = 0; i < store.rows.length; i++) {
      const row = store.rows[i];
      if (!matchPred(row, this._where)) continue;
      const next = { ...row, ...this._set };
      if (violatesUnique(store, next, i)) {
        const err = new Error('UNIQUE constraint failed');
        err.code = 'SQLITE_CONSTRAINT';
        throw err;
      }
      store.rows[i] = next;
      updated.push({ ...next });
    }
    return this._returning ? updated : { rowsAffected: updated.length, rows: updated };
  }
}

class DeleteBuilder {
  constructor(t) { this._table = t; this._where = null; }
  where(...args) { this._where = args.length === 1 ? args[0] : and(...args); return this; }
  async run() {
    const store = storeOf(this._table);
    const keep = [];
    let n = 0;
    for (const row of store.rows) {
      if (matchPred(row, this._where)) n++;
      else keep.push(row);
    }
    store.rows = keep;
    return { rowsAffected: n, rows: [] };
  }
}

export const db = {
  select() { return new SelectBuilder(); },
  insert(t) { return new InsertBuilder(t); },
  update(t) { return new UpdateBuilder(t); },
  delete(t) { return new DeleteBuilder(t); },
  async $count(t, where) {
    return storeOf(t).rows.filter((r) => matchPred(r, where)).length;
  },
};

export const faults = {
  rich: false,
  html: false,
  edit: false,
  invoiceSubscription: false,
};

export const calls = [];
export const taskQueue = [];
export const chats = new Map();
export const members = new Map();
export const blockedUsers = new Set();

let nextMessageId = 1;
const kvStore = new Map();

function alive(entry) {
  if (!entry) return false;
  if (entry.expiresAt != null && entry.expiresAt <= Date.now()) return false;
  return true;
}

function kvRead(key) {
  const entry = kvStore.get(key);
  if (!alive(entry)) {
    if (entry) kvStore.delete(key);
    return null;
  }
  return entry.value;
}

function kvWrite(key, value, ttl) {
  kvStore.set(key, {
    value,
    expiresAt: ttl != null ? Date.now() + Number(ttl) * 1000 : null,
  });
}

export const kv = {
  async get(key) { return kvRead(key); },
  async set(key, value, opts = {}) { kvWrite(key, value, opts.ttl); },
  async add(key, value, opts = {}) {
    if (kvRead(key) !== null) return false;
    kvWrite(key, value, opts.ttl);
    return true;
  },
  async delete(key) {
    const existed = kvRead(key) !== null;
    kvStore.delete(key);
    return existed;
  },
};

export const cache = kv;

export const tasks = {
  async enqueue(name, input = {}, opts = {}) {
    taskQueue.push({ name, input, opts });
  },
};

function fail(method, description, code = 400, parameters) {
  throw new BotApiError(code, description, method, parameters);
}

function messageResult(params) {
  return {
    message_id: nextMessageId++,
    chat: { id: params.chat_id, type: Number(params.chat_id) < 0 ? 'channel' : 'private' },
    text: params.text,
    rich_message: params.rich_message,
    reply_markup: params.reply_markup,
  };
}

async function invoke(method, params = {}) {
  calls.push({ method, params: structuredClone(params) });

  if (blockedUsers.has(params.chat_id) && (method === 'sendMessage' || method === 'sendRichMessage' || method === 'copyMessage')) {
    fail(method, 'Forbidden: bot was blocked by the user', 403);
  }

  if (method === 'sendRichMessage' && faults.rich) {
    fail(method, 'Bad Request: rich messages are not available');
  }
  if (method === 'sendMessage' && faults.html) {
    fail(method, 'Bad Request: html send rejected');
  }
  if (method === 'editMessageText' && faults.edit) {
    fail(method, 'Bad Request: message cannot be edited');
  }

  if (method === 'getMe') {
    return { id: 9001, is_bot: true, first_name: 'Formatting', username: 'formatting_bot' };
  }
  if (method === 'getChat') {
    const chat = chats.get(String(params.chat_id)) || chats.get(params.chat_id);
    if (!chat) fail(method, 'Bad Request: chat not found');
    return chat;
  }
  if (method === 'getChatMember') {
    const key = `${params.chat_id}:${params.user_id}`;
    const member = members.get(key);
    if (!member) return { status: 'left', user: { id: params.user_id } };
    return member;
  }
  if (method === 'createInvoiceLink') {
    if (params.subscription_period && faults.invoiceSubscription) {
      fail(method, 'Bad Request: SUBSCRIPTION_PERIOD_INVALID');
    }
    return `https://t.me/invoice/${encodeURIComponent(params.payload)}`;
  }
  if (method === 'answerPreCheckoutQuery' || method === 'answerCallbackQuery') return true;
  if (method === 'copyMessage') return { message_id: nextMessageId++ };
  if (method === 'sendMessage' || method === 'sendRichMessage' || method === 'editMessageText') {
    return messageResult(params);
  }
  return true;
}

export const api = new Proxy({}, {
  get(_target, method) {
    if (method === 'then') return undefined;
    return (params) => invoke(String(method), params ?? {});
  },
});

export function resetMock() {
  for (const store of tables.values()) {
    store.rows = [];
    store.auto = 1;
  }
  calls.length = 0;
  taskQueue.length = 0;
  kvStore.clear();
  chats.clear();
  members.clear();
  blockedUsers.clear();
  nextMessageId = 1;
  for (const key of Object.keys(faults)) faults[key] = false;
}

export function callsOf(method) {
  return calls.filter((c) => c.method === method);
}

export function lastCall(method) {
  const list = method ? callsOf(method) : calls;
  return list[list.length - 1] ?? null;
}

export function setChat(chat) {
  chats.set(String(chat.id), chat);
  if (chat.username) chats.set(`@${chat.username}`, chat);
}

export function setMember(chatId, userId, member) {
  members.set(`${chatId}:${userId}`, { user: { id: userId }, ...member });
}

export function blockUser(userId) {
  blockedUsers.add(userId);
}
