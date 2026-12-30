const DEMO_CHANNELS = [
  { chatId: -1001234567890, title: 'Demo Channel', username: 'demochannel' },
];

function telegramApp() {
  return window.Telegram?.WebApp ?? null;
}

export function isTelegramMiniApp() {
  const app = telegramApp();
  return Boolean(app?.Serverless && app.initData);
}

function callServerless(name, input) {
  return new Promise((resolve, reject) => {
    window.Telegram.WebApp.Serverless.call(name, input ?? {}, (err, result) => {
      if (err) reject(err);
      else resolve(result);
    });
  });
}

const demoState = {
  user: {
    id: 1,
    firstName: 'Preview',
    username: 'preview',
    tier: 'pay',
    pricing: {
      shortMax: 500,
      mediumMax: 1500,
      shortStars: 5,
      mediumStars: 7,
      longStars: 10,
      tier: 'pay',
      free: false,
    },
  },
  channels: [...DEMO_CHANNELS],
  draft: null,
};

async function demoCall(name, input = {}) {
  if (name === 'bootstrap') {
    return {
      user: demoState.user,
      config: { emojis: null, premiumPriceStars: 100, webAppUrl: '' },
      channels: demoState.channels,
      draft: demoState.draft,
    };
  }
  if (name === 'channels') {
    if (input.action === 'add') {
      const title = String(input.ref || 'New Channel');
      const channel = { chatId: -100000 - demoState.channels.length, title, username: title.replace(/^@/, '') };
      demoState.channels.push(channel);
      return { channel };
    }
    if (input.action === 'remove') {
      demoState.channels = demoState.channels.filter((c) => c.chatId !== Number(input.chatId));
      return { ok: true };
    }
    return { channels: demoState.channels };
  }
  if (name === 'preview') {
    return { ok: true, messageId: 1, plainLength: 0, stars: 5, priceLabel: '5 Stars' };
  }
  if (name === 'saveDraft') {
    demoState.draft = { title: input.title || '', blocks: input.blocks, updatedAt: Date.now() / 1000 };
    return { ok: true };
  }
  if (name === 'createPostInvoice') {
    return { ok: true, free: false, stars: 5, invoiceUrl: 'https://t.me/invoice/demo', payload: 'demo' };
  }
  if (name === 'publishPost') {
    return { ok: true, messageId: 42, link: 'https://t.me/demochannel/42', title: 'Demo Channel', stars: 0 };
  }
  if (name === 'premium') {
    return { ok: true, invoiceUrl: 'https://t.me/invoice/premium', stars: 100 };
  }
  throw new Error(`Unknown demo endpoint ${name}`);
}

export async function api(name, input) {
  if (isTelegramMiniApp()) return callServerless(name, input);
  return demoCall(name, input);
}

export function openInvoice(url) {
  return new Promise((resolve) => {
    if (!isTelegramMiniApp()) {
      resolve('demo');
      return;
    }
    const app = telegramApp();
    if (typeof app?.openInvoice !== 'function') {
      resolve('unsupported');
      return;
    }
    try {
      app.openInvoice(url, (status) => resolve(status || 'unknown'));
    } catch {
      resolve('failed');
    }
  });
}

export function bootTelegramChrome() {
  const app = telegramApp();
  if (!app) return;
  app.ready?.();
  app.expand?.();
  app.setHeaderColor?.('#5D3A24');
  app.setBackgroundColor?.('#FAF6F2');
}
