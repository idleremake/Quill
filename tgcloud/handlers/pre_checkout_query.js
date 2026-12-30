import { answerCheckout } from '../lib/payments.js';
import { upsertUser } from '../lib/store.js';

export default async function (query) {
  if (query?.from) await upsertUser(query.from);
  await answerCheckout(query);
}
