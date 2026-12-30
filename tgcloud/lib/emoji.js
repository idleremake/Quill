/** AdaptivePixelEmoji custom emoji IDs (Telegram Premium custom emoji pack). */

export const EMOJIS = {
  bookmark: { id: '5237868881267153432', alt: '🔖' },
  star:     { id: '5460980668378931880', alt: '⭐' },
  fire:     { id: '5303040337059543238', alt: '🔥' },
  thumbsUp: { id: '5339256974473199519', alt: '👍' },
  crown:    { id: '5373346752671804066', alt: '👑' },
  trophy:   { id: '5312160339335347417', alt: '🏆' },
  alert:    { id: '5258382581375723416', alt: '❗️' },
  news:     { id: '5373318693650458620', alt: '📰' },
  ok:       { id: '5294436345039577067', alt: '🆗' },
  blocked:  { id: '5339428493992162714', alt: '🚫' },
  chat:     { id: '5296258510684712098', alt: '💬' },
  bell:     { id: '5373136788900571050', alt: '🔔' },
  pencil:   { id: '5301173701323028420', alt: '✏️' },
  hourglass:{ id: '5296482716567495148', alt: '⌛' },
  skull:    { id: '5343978724079467577', alt: '💀' },
  index:    { id: '5298853345241358103', alt: '🗂' },
  coin:     { id: '5318972874726339331', alt: '🪙' },
  plus:     { id: '5343584360182349563', alt: '➕' },
};

export const EMOJI_LIST = Object.entries(EMOJIS).map(([name, value]) => ({
  name,
  id: value.id,
  alt: value.alt,
}));

function lookup(key) {
  const e = EMOJIS[key];
  if (!e) throw new Error(`Unknown custom emoji: ${key}`);
  return e;
}

export function richEmoji(key) {
  const e = lookup(key);
  return { type: 'custom_emoji', custom_emoji_id: e.id, alternative_text: e.alt };
}

export function htmlEmoji(key) {
  const e = lookup(key);
  return `<tg-emoji emoji-id="${e.id}">${e.alt}</tg-emoji>`;
}

export function iconId(key) {
  return lookup(key).id;
}

export function emojiById(id) {
  const wanted = String(id ?? '');
  return EMOJI_LIST.find((item) => item.id === wanted) ?? null;
}
