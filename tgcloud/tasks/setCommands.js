import { api } from 'sdk';
import { OWNER_ID } from '../lib/config.js';

// Registers the bot's command menu. Run once after deploy: npx tgcloud run tasks/setCommands
const PUBLIC_COMMANDS = [
  { command: 'start', description: 'Open Quill and start writing a post' },
  { command: 'help', description: 'How to use Quill' },
  { command: 'premium', description: 'Unlimited free posts for 30 days' },
];

const OWNER_COMMANDS = [
  ...PUBLIC_COMMANDS,
  { command: 'stats', description: 'Bot usage stats' },
  { command: 'broadcast', description: 'Message all users' },
  { command: 'approve', description: 'Give a user free posting' },
  { command: 'restrict', description: 'Block a user from Quill' },
  { command: 'unrestrict', description: 'Unblock a user' },
];

export default async function (input) {
  await api.setMyCommands({ commands: PUBLIC_COMMANDS, scope: { type: 'default' } });
  await api.setMyCommands({ commands: OWNER_COMMANDS, scope: { type: 'chat', chat_id: OWNER_ID } });
  return { public: PUBLIC_COMMANDS.map((c) => c.command), owner: OWNER_COMMANDS.map((c) => c.command) };
}
