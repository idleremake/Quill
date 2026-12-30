import { table, integer, text, boolean, json, index } from 'sdk/db';

export const users = table('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  tgId: integer('tg_id').notNull().unique(),
  firstName: text('first_name').notNull().default(''),
  lastName: text('last_name'),
  username: text('username'),
  isApproved: boolean('is_approved').notNull().default(false),
  isRestricted: boolean('is_restricted').notNull().default(false),
  restrictReason: text('restrict_reason'),
  premiumUntil: integer('premium_until').notNull().default(0),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
}, (t) => ({
  approvedIdx: index('idx_users_approved').on(t.isApproved),
  restrictedIdx: index('idx_users_restricted').on(t.isRestricted),
  premiumIdx: index('idx_users_premium').on(t.premiumUntil),
}));

export const channels = table('channels', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  chatId: integer('chat_id').notNull().unique(),
  title: text('title').notNull().default(''),
  username: text('username'),
  addedByUserId: integer('added_by_user_id'),
  botCanPost: boolean('bot_can_post').notNull().default(false),
  active: boolean('active').notNull().default(true),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
}, (t) => ({
  activeIdx: index('idx_channels_active').on(t.active),
}));

export const drafts = table('drafts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull().unique(),
  title: text('title').notNull().default(''),
  blocks: json('blocks').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const posts = table('posts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  channelChatId: integer('channel_chat_id').notNull(),
  messageId: integer('message_id'),
  blocks: json('blocks').notNull(),
  plainLength: integer('plain_length').notNull().default(0),
  starsPaid: integer('stars_paid').notNull().default(0),
  paymentId: integer('payment_id'),
  status: text('status').notNull().default('published'),
  createdAt: integer('created_at').notNull(),
}, (t) => ({
  userIdx: index('idx_posts_user').on(t.userId),
  channelIdx: index('idx_posts_channel').on(t.channelChatId),
  paymentIdx: index('idx_posts_payment').on(t.paymentId),
}));

export const payments = table('payments', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  kind: text('kind').notNull(),
  payload: text('payload').notNull().unique(),
  stars: integer('stars').notNull().default(0),
  status: text('status').notNull().default('pending'),
  telegramChargeId: text('telegram_charge_id').unique(),
  channelChatId: integer('channel_chat_id'),
  blocks: json('blocks'),
  plainLength: integer('plain_length').notNull().default(0),
  postId: integer('post_id'),
  createdAt: integer('created_at').notNull(),
  paidAt: integer('paid_at'),
}, (t) => ({
  userIdx: index('idx_payments_user').on(t.userId),
  kindIdx: index('idx_payments_kind').on(t.kind),
  statusIdx: index('idx_payments_status').on(t.status),
}));

export const broadcasts = table('broadcasts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  ownerId: integer('owner_id').notNull(),
  mode: text('mode').notNull().default('text'),
  text: text('text'),
  fromChatId: integer('from_chat_id'),
  fromMessageId: integer('from_message_id'),
  status: text('status').notNull().default('queued'),
  cursor: integer('cursor').notNull().default(0),
  sent: integer('sent').notNull().default(0),
  failed: integer('failed').notNull().default(0),
  blocked: integer('blocked').notNull().default(0),
  skipped: integer('skipped').notNull().default(0),
  createdAt: integer('created_at').notNull(),
  finishedAt: integer('finished_at'),
}, (t) => ({
  statusIdx: index('idx_broadcasts_status').on(t.status),
}));
