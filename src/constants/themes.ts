export type ThemeId =
  | 'dark'
  | 'light'
  | 'space'
  | 'cyber'
  | 'forest'
  | 'matrix'
  | 'sunset'
  | 'ocean'
  | 'gold'
  | 'lavender'
  | 'retro'
  | 'rosegold'
  | 'emerald'
  | 'midnight'
  | 'dracula'
  | 'nord'
  | 'neoncity'
  | 'neonnight'
  | 'aurora'
  | 'lava'
  | 'ultramarine'
  | 'cybermint'
  | 'sakura'
  | 'coffee'
  | 'galaxy'
  | 'toxic'
  | 'vapor'
  | 'desert'
  | 'arctic'
  | 'volcano'
  | 'neon-pink'
  | 'hacker'
  | 'olive'
  | 'slate-blue'
  | 'sage'
  | 'dusty-rose'
  | 'muted-plum'
  | 'moss'
  | 'taupe'
  | 'fjord'
  | 'terracotta'
  | 'smoky-lavender'
  | 'charcoal-mint'
  | 'stormy-blue'
  | 'eucalyptus'
  | 'cocoa-ash'
  | 'indigo-mist'
  | 'amber-clay'
  | 'denim-mist'
  | 'pine-ash';

export type FontId = 'default' | 'mono' | 'serif' | 'system' | 'comic';

export interface ThemeMeta {
  id: ThemeId;
  label: string;
  bg: string;
  card: string;
  accent: string;
  text: string;
  isLight?: boolean;
  group?: 'classic' | 'pastel';
}

export const THEMES: readonly ThemeMeta[] = [
  // Original 32 themes
  { id: 'dark', label: '🌙 Dark Default', bg: '#0d1117', card: '#161b22', accent: '#58a6ff', text: '#c9d1d9', group: 'classic' },
  { id: 'light', label: '☀️ Light Mode', bg: '#f6f8fa', card: '#ffffff', accent: '#0969da', text: '#24292f', isLight: true, group: 'classic' },
  { id: 'space', label: '🌌 Deep Space', bg: '#050505', card: '#11111b', accent: '#7aa2f7', text: '#e0e0e0', group: 'classic' },
  { id: 'cyber', label: '🤖 Cyberpunk', bg: '#0b0214', card: '#1a0430', accent: '#ff00ff', text: '#00fff2', group: 'classic' },
  { id: 'forest', label: '🌲 Forest', bg: '#0a110a', card: '#152215', accent: '#4caf50', text: '#e0f0e0', group: 'classic' },
  { id: 'matrix', label: '💚 Matrix', bg: '#000000', card: '#050505', accent: '#00ff41', text: '#00ff41', group: 'classic' },
  { id: 'sunset', label: '🌅 Sunset', bg: '#1a0f1a', card: '#2d162d', accent: '#ff5e62', text: '#ffcc33', group: 'classic' },
  { id: 'ocean', label: '🌊 Ocean', bg: '#00121a', card: '#001f2d', accent: '#00b4d8', text: '#ade8f4', group: 'classic' },
  { id: 'gold', label: '👑 Luxury Gold', bg: '#0c0c0c', card: '#1a1a1a', accent: '#d4af37', text: '#f1c40f', group: 'classic' },
  { id: 'lavender', label: '💜 Lavender', bg: '#f3f0ff', card: '#ffffff', accent: '#8e7cc3', text: '#5a4da3', isLight: true, group: 'classic' },
  { id: 'retro', label: '🕹️ Retro 90s', bg: '#c0c0c0', card: '#808080', accent: '#0000ff', text: '#000080', isLight: true, group: 'classic' },
  { id: 'rosegold', label: '💎 Rose Gold', bg: '#1a0f0f', card: '#2d1a1a', accent: '#b76e79', text: '#ffcccc', group: 'classic' },
  { id: 'emerald', label: '💚 Emerald', bg: '#0a1a0a', card: '#0f2d0f', accent: '#50c878', text: '#c8f0c8', group: 'classic' },
  { id: 'midnight', label: '🌑 Midnight', bg: '#000000', card: '#0a0a0a', accent: '#444444', text: '#888888', group: 'classic' },
  { id: 'dracula', label: '🧛 Dracula', bg: '#282a36', card: '#44475a', accent: '#bd93f9', text: '#f8f8f2', group: 'classic' },
  { id: 'nord', label: '❄️ Nord Arctic', bg: '#2e3440', card: '#3b4252', accent: '#88c0d0', text: '#eceff4', group: 'classic' },
  { id: 'neoncity', label: '🏙️ Neon City', bg: '#0a0014', card: '#1a0a2e', accent: '#00ffff', text: '#ff00ff', group: 'classic' },
  { id: 'neonnight', label: '🌌 Неонова ніч', bg: '#1a0033', card: '#320064', accent: '#a855f7', text: '#e0d0ff', group: 'classic' },
  { id: 'aurora', label: '🌠 Північне сяйво', bg: '#001a1a', card: '#003232', accent: '#10b981', text: '#ccffee', group: 'classic' },
  { id: 'lava', label: '🌋 Лавовий сплеск', bg: '#1a0000', card: '#3c1400', accent: '#f59e0b', text: '#ffeecc', group: 'classic' },
  { id: 'ultramarine', label: '🌊 Ультрамарин', bg: '#000a1a', card: '#001e50', accent: '#3b82f6', text: '#cce0ff', group: 'classic' },
  { id: 'cybermint', label: "⚡ Кібер-м'ята", bg: '#001a0a', card: '#003c28', accent: '#00ff88', text: '#ccffee', group: 'classic' },
  { id: 'sakura', label: '🌸 Сакура', bg: '#2d1520', card: '#3d1f2e', accent: '#ff69b4', text: '#ffc4e1', group: 'classic' },
  { id: 'coffee', label: '☕ Кава', bg: '#1a0f0a', card: '#2d1f1a', accent: '#8b4513', text: '#d4a574', group: 'classic' },
  { id: 'galaxy', label: '🌌 Галактика', bg: '#0a0015', card: '#1a0f2e', accent: '#9d4edd', text: '#b8a9ff', group: 'classic' },
  { id: 'toxic', label: '☢️ Токсик', bg: '#0a1a05', card: '#152d0f', accent: '#76ff03', text: '#ccff00', group: 'classic' },
  { id: 'vapor', label: '🌊 Vaporwave', bg: '#1a0033', card: '#2e0a4d', accent: '#00d9ff', text: '#ff6ec7', group: 'classic' },
  { id: 'desert', label: '🏜️ Пустеля', bg: '#1a1205', card: '#2d2010', accent: '#ff6f00', text: '#ffcc80', group: 'classic' },
  { id: 'arctic', label: '🧊 Арктика', bg: '#0a1520', card: '#152535', accent: '#80deea', text: '#e0f7ff', group: 'classic' },
  { id: 'volcano', label: '🌋 Вулкан', bg: '#200a05', card: '#351510', accent: '#ff5722', text: '#ffccbc', group: 'classic' },
  { id: 'neon-pink', label: '💗 Неон-Рожевий', bg: '#1a0014', card: '#2e0a28', accent: '#ff1493', text: '#ffb3d9', group: 'classic' },
  { id: 'hacker', label: '👾 Hacker Green', bg: '#000a00', card: '#001a00', accent: '#39ff14', text: '#00ff00', group: 'classic' },

  // New 18 dark pastel themes
  { id: 'olive', label: '🫒 Темна олива', bg: '#181b14', card: '#22271c', accent: '#a3b18a', text: '#e6ebdc', group: 'pastel' },
  { id: 'slate-blue', label: '🌫️ Сіро-синій', bg: '#151a22', card: '#1e2631', accent: '#7fa3c4', text: '#dde6f0', group: 'pastel' },
  { id: 'sage', label: '🌿 Шавлія', bg: '#141c19', card: '#1c2823', accent: '#89b09a', text: '#dfece5', group: 'pastel' },
  { id: 'dusty-rose', label: '🥀 Пильна троянда', bg: '#1f171a', card: '#2b2024', accent: '#c98fa0', text: '#f0dfe4', group: 'pastel' },
  { id: 'muted-plum', label: '🍇 Приглушена слива', bg: '#1b1620', card: '#261f2d', accent: '#a98cc4', text: '#e8dff0', group: 'pastel' },
  { id: 'moss', label: '🍃 Моховий', bg: '#141915', card: '#1d251f', accent: '#7ea074', text: '#dce6d9', group: 'pastel' },
  { id: 'taupe', label: '🪨 Теплий тауп', bg: '#1c1917', card: '#282320', accent: '#b8a490', text: '#ece5de', group: 'pastel' },
  { id: 'fjord', label: '🏔️ Фіорд', bg: '#131b1f', card: '#1b272d', accent: '#6fa8b8', text: '#d9e9ee', group: 'pastel' },
  { id: 'terracotta', label: '🏺 Теракота', bg: '#201714', card: '#2d201c', accent: '#cf8a6b', text: '#f2e1d9', group: 'pastel' },
  { id: 'smoky-lavender', label: '🪻 Димна лаванда', bg: '#191823', card: '#232233', accent: '#9fa0cf', text: '#e2e2f2', group: 'pastel' },
  { id: 'charcoal-mint', label: "🍵 Графіт і м'ята", bg: '#161b1a', card: '#202726', accent: '#78b8a8', text: '#dcebe7', group: 'pastel' },
  { id: 'stormy-blue', label: '🌧️ Грозовий синій', bg: '#12171f', card: '#1a222f', accent: '#6f91b8', text: '#d8e2ee', group: 'pastel' },
  { id: 'eucalyptus', label: '🐨 Евкаліпт', bg: '#151c1c', card: '#1e2929', accent: '#78a9a5', text: '#dceaea', group: 'pastel' },
  { id: 'cocoa-ash', label: '🫘 Попелясте какао', bg: '#1a1615', card: '#26201e', accent: '#b0907e', text: '#eae0db', group: 'pastel' },
  { id: 'indigo-mist', label: '🌆 Індиго-туман', bg: '#151624', card: '#1f2136', accent: '#8693c9', text: '#dfe3f5', group: 'pastel' },
  { id: 'amber-clay', label: '🌾 Бурштинова глина', bg: '#1d1812', card: '#2a2219', accent: '#c9a26d', text: '#f0e5d5', group: 'pastel' },
  { id: 'denim-mist', label: '👖 Приглушений денім', bg: '#161a21', card: '#202731', accent: '#839cb8', text: '#dee6ef', group: 'pastel' },
  { id: 'pine-ash', label: '🌲 Хвойний попіл', bg: '#141a18', card: '#1d2623', accent: '#7b9e8d', text: '#dce8e2', group: 'pastel' },
];

export const FONTS: ReadonlyArray<{ id: FontId; label: string }> = [
  { id: 'default', label: 'Segoe UI' },
  { id: 'mono', label: 'Monospace' },
  { id: 'serif', label: 'Serif' },
  { id: 'system', label: 'System' },
  { id: 'comic', label: 'Comic Sans' },
];

export function isValidThemeId(raw: string | null | undefined): raw is ThemeId {
  return THEMES.some((t) => t.id === raw);
}

export function isValidFontId(raw: string | null | undefined): raw is FontId {
  return FONTS.some((f) => f.id === raw);
}

export function isLightTheme(theme: ThemeId): boolean {
  return theme === 'light' || theme === 'lavender' || theme === 'retro';
}
