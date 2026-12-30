import { dispatchCallback } from '../lib/commands.js';

export default async function (query) {
  await dispatchCallback(query);
}
