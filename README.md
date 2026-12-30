<p align="center"><img src="assets/quill-logo.png" alt="Quill" width="140"></p>

# Quill

Telegram Serverless (`tgcloud`) bot and Mini App for composing Bot API 10.5 rich channel posts, previewing them, and publishing to channels where the bot is an administrator.

The Mini App is a warm, bookish writing desk: parchment surfaces, brown ink, a compact editor, and live preview. Templates, channels, and Premium sit behind a quiet menu. Pay-per-post pricing is **5 / 7 / 10 Telegram Stars** by plain-text length. Approved users, active Premium subscribers, and the owner post for free.

## What it includes

- Bot commands: `/start`, `/help`, `/stats`, `/broadcast`, `/premium`, `/approve`, `/restrict`, `/unrestrict`
- Mini App editor with headings, inline formatting, quotes, code, tables, buttons, AdaptivePixelEmoji, live preview, DM preview, and channel publishing
- Stars checkout for pay-per-post and a 30-day Premium subscription (`XTR`, `subscription_period: 2592000`)
- SQLite tables for users, channels, drafts, posts, payments, and broadcasts

## Pricing

| Length (plain text) | Price |
| --- | --- |
| ≤ 500 characters | 5 Stars |
| 501 – 1,500 characters | 7 Stars |
| > 1,500 characters | 10 Stars |
| Approved, Premium, or owner/sudo | 0 Stars |

Premium default: **100 Stars / 30 days**. Override with `PREMIUM_PRICE_STARS`.

## Local development

```bash
npm install
npm test
npm run build
npm run preview
```

`npm test` runs the Node test suite against `tests/mock-sdk.js`. `npm run build` writes the Mini App to `dist/`. Open the preview URL in a normal browser to inspect the editor in local demo mode.

## Deploy on Telegram Serverless

This project is meant for Telegram Serverless, not Grok Build hosting.

1. Create the empty private GitHub repository `https://github.com/idleremake/telegram-formatting` if it does not exist yet.
2. Push the feature branch:

```bash
git remote add github https://github.com/idleremake/telegram-formatting.git
git push -u github feat/telegram-formatting
```

If `github` is already used, pick another remote name. Keep `main` as the initial commit and do the product work on `feat/telegram-formatting`.

3. In [@BotFather](https://t.me/BotFather), open the bot → **Serverless** and turn it on. Copy the CLI access token (`app<id>:<secret>`).
4. From this folder:

```bash
npm install
npm run build
npx tgcloud login
npx tgcloud push
npx tgcloud migrate
```

5. `push` prints the Mini App URL, `https://app<app_id>.tgcloud.ai/`. Set that as the bot's Mini App URL in BotFather.
6. Set `WEBAPP_URL` to the same address so `/start` can open the editor. Serverless isolates often cannot read `process.env`; if the Open Editor button asks for `WEBAPP_URL`, put the URL in the environment your deploy uses, or update `DEFAULT_WEBAPP_URL` in `tgcloud/lib/config.js` after the first push.
7. Optional overrides: `SUDO_USER_IDS` (comma-separated), `PREMIUM_PRICE_STARS`. The bootstrap owner id is `6294805935`.

`npx tgcloud push` uploads `tgcloud/` and the `dist/` static site together. Build before every push.

## Channel setup

1. Add the bot to the channel as an administrator.
2. Enable **Post Messages**.
3. Open the Mini App, connect the channel by `@username` or `-100…` id, preview, then publish.

The bot also records a channel when it is added as a posting admin (`my_chat_member`). Publishing still checks that the requesting user is the channel creator or an administrator.

## Project layout

```
tgcloud/
  schema.js
  handlers/     message, callback_query, my_chat_member, pre_checkout_query
  endpoints/    bootstrap, channels, preview, createPostInvoice, publishPost, premium, saveDraft
  tasks/        sendBroadcast
  lib/          rich, telegram, emoji, pricing, locks, config, store
webapp/         Vite Mini App
tests/          node:test + mock sdk
dist/           production Mini App build
```

## Notes

- Rich sends try `sendRichMessage` and fall back to HTML `sendMessage` with the same inline keyboard.
- Group or channel edits that contain custom emoji use HTML `<tg-emoji>` because rich edits can drop custom emoji outside private chats.
- Duplicate Stars payments are ignored with KV `markOnce` / locks keyed by `telegram_payment_charge_id`.
- Broadcasts run in batches through `tasks.enqueue` because the runtime has no `setTimeout`.
