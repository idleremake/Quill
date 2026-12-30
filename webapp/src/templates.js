export const EMOJIS = [
  { name: 'bookmark', id: '5237868881267153432', alt: '🔖' },
  { name: 'star', id: '5460980668378931880', alt: '⭐' },
  { name: 'fire', id: '5303040337059543238', alt: '🔥' },
  { name: 'thumbsUp', id: '5339256974473199519', alt: '👍' },
  { name: 'crown', id: '5373346752671804066', alt: '👑' },
  { name: 'trophy', id: '5312160339335347417', alt: '🏆' },
  { name: 'alert', id: '5258382581375723416', alt: '❗️' },
  { name: 'news', id: '5373318693650458620', alt: '📰' },
  { name: 'ok', id: '5294436345039577067', alt: '🆗' },
  { name: 'blocked', id: '5339428493992162714', alt: '🚫' },
  { name: 'chat', id: '5296258510684712098', alt: '💬' },
  { name: 'bell', id: '5373136788900571050', alt: '🔔' },
  { name: 'pencil', id: '5301173701323028420', alt: '✏️' },
  { name: 'hourglass', id: '5296482716567495148', alt: '⌛' },
  { name: 'skull', id: '5343978724079467577', alt: '💀' },
  { name: 'index', id: '5298853345241358103', alt: '🗂' },
  { name: 'coin', id: '5318972874726339331', alt: '🪙' },
  { name: 'plus', id: '5343584360182349563', alt: '➕' },
];

export const TEMPLATES = [
  {
    id: 'announcement',
    label: 'Announcement',
    blocks: [
      { type: 'heading', size: 1, text: '{{news}} Channel update' },
      { type: 'paragraph', text: 'We shipped a calmer editor, live channel preview, and Stars checkout.' },
      { type: 'blockquote', text: 'Open the editor, pick a channel, and publish when the preview looks right.', credit: 'Studio' },
      { type: 'buttons', buttons: [{ text: 'Read more', url: 'https://telegram.org', style: 'primary' }] },
      { type: 'footer', text: 'Posted with Telegram Formatting' },
    ],
  },
  {
    id: 'release',
    label: 'Release Notes',
    blocks: [
      { type: 'heading', size: 2, text: '{{trophy}} Release 1.4' },
      { type: 'paragraph', text: '**Highlights** for this build:' },
      { type: 'expandable_blockquote', text: 'Rich headings, tables, spoilers, and AdaptivePixelEmoji now survive the HTML fallback.', credit: 'Changelog' },
      { type: 'pre', language: 'js', text: 'await publish({ channel, blocks });' },
      { type: 'divider' },
      { type: 'footer', text: 'Thanks for testing' },
    ],
  },
  {
    id: 'table',
    label: 'Feature Table',
    blocks: [
      { type: 'heading', size: 2, text: '{{index}} What you can format' },
      {
        type: 'table',
        is_bordered: true,
        is_striped: true,
        is_compact: true,
        rows: [
          ['Block', 'Use'],
          ['Heading', 'H1–H6 titles'],
          ['Table', 'Specs and comparisons'],
          ['Spoiler', 'Hide a reveal'],
        ],
      },
    ],
  },
  {
    id: 'spoiler',
    label: 'Spoiler Drop',
    blocks: [
      { type: 'heading', size: 2, text: '{{fire}} Tonight' },
      { type: 'paragraph', text: 'The drop is ready. Tap to reveal: ||midnight caramel||' },
      { type: 'expandable_blockquote', text: 'Early supporters get the first look. Expand for the full note.', credit: 'Drop desk' },
      { type: 'buttons', buttons: [{ text: 'Notify me', url: 'https://t.me/telegram', style: 'success' }] },
    ],
  },
];
