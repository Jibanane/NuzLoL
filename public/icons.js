// Icônes de l'interface (SVG dessinés pour NuzLoL, pas d'emoji).
const S = (body, extra = '') => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${body}</svg>`;
const UI = {
  team: '<path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="m13 19 6-6"/><path d="m16 16 4 4"/><path d="m19 21 2-2"/><path d="M9.5 17.5 21 6V3h-3L6.5 14.5"/><path d="m11 19-6-6"/><path d="m8 16-4 4"/><path d="m5 21-2-2"/>',
  wheel: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M12 3v7M12 14v7M3 12h7M14 12h7M5.6 5.6l5 5M13.4 13.4l5 5M18.4 5.6l-5 5M10.6 13.4l-5 5"/>',
  mountain: '<path d="m8 3 4 8 5-5 5 15H2L8 3z"/><path d="m6.5 8 1.5 2 2-1.5"/>',
  trainer: '<circle cx="12" cy="9" r="6"/><path d="M8.2 13.6 7 22l5-3 5 3-1.2-8.4"/><path d="m12 6 1 2 2 .3-1.5 1.4.4 2.1L12 10.8l-1.9 1 .4-2.1L9 8.3 11 8z"/>',
  pc: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
  bag: '<path d="M6 8h12l1 13H5L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/><path d="M9 13h6"/>',
  grave: '<path d="M6 21V9a6 6 0 0 1 12 0v12"/><path d="M3 21h18"/><path d="M12 8v6M9.5 10.5h5"/>',
  dex: '<path d="M4 19.5V5a2 2 0 0 1 2-2h14v18H6a2 2 0 0 1-2-1.5z"/><path d="M4 19.5A2 2 0 0 1 6 17h14"/><circle cx="12" cy="10" r="3"/><path d="M9 10h6"/>',
  trophy: '<path d="M8 21h8M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  log: '<path d="M8 3h11a2 2 0 0 1 2 2v2h-4"/><path d="M17 7v12a2 2 0 0 1-4 0v-1H3v1a2 2 0 0 0 2 2h10"/><path d="M8 3a2 2 0 0 0-2 2v13"/><path d="M10 8h4M10 12h4"/>',
  multi: '<circle cx="9" cy="8" r="3.5"/><path d="M2 21v-1a6 6 0 0 1 12 0v1"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2a5 5 0 0 1 6 4.8v1"/>',
  rules: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  manual: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
  pencil: '<path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
  games: '<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 11v3M5.5 12.5h3"/><circle cx="16" cy="11.5" r=".6" fill="currentColor"/><circle cx="18" cy="13.5" r=".6" fill="currentColor"/>',
  win: '<path d="M8 21h8M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  rate: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 6-7"/>',
  kills: '<circle cx="12" cy="12" r="8"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
  streak: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  idle: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v9h14v-9"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
  ribbon: '<circle cx="12" cy="8" r="5"/><path d="m9 12.5-2 8.5 5-3 5 3-2-8.5"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  swords: '<path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="m13 19 6-6M16 16l4 4"/>',
  palette: '<circle cx="13.5" cy="6.5" r="1" fill="currentColor"/><circle cx="17.5" cy="10.5" r="1" fill="currentColor"/><circle cx="8.5" cy="7.5" r="1" fill="currentColor"/><circle cx="6.5" cy="12.5" r="1" fill="currentColor"/><path d="M12 2a10 10 0 0 0 0 20c1 0 1.7-.8 1.7-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.8-1.7 1.7-1.7h2A5.6 5.6 0 0 0 22 11c0-5-4.5-9-10-9z"/>',
  tool: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9l-3.8 3.8z"/>',
  sound: '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
  mute: '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m22 9-6 6M16 9l6 6"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
  arena: '<path d="M3 21h18M5 21V10M19 21V10M9 21v-6h6v6"/><path d="M2 10 12 3l10 7z"/>',
  runner: '<circle cx="14" cy="4" r="2"/><path d="m6 21 3-6 3 2 1 4"/><path d="m8 11 3-3 3 2 3 1M11 8l2 5"/>',
  leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10z"/><path d="M2 21c0-3 1.9-5.4 5.1-6"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
};
export const ico = (name, cls = '') => (UI[name] ? S(UI[name], cls ? `data-c="${cls}"` : '') : '');

// Objets : petites illustrations en couleur.
const ITEM_SVG = {
  superBall: '<circle cx="16" cy="16" r="13" fill="#f4f4f4" stroke="#111" stroke-width="2"/><path d="M3 16a13 13 0 0 1 26 0z" fill="#2563eb" stroke="#111" stroke-width="2"/><path d="M7 9.5 11 12M25 9.5 21 12" stroke="#ef4444" stroke-width="3" stroke-linecap="round"/><path d="M3 16h26" stroke="#111" stroke-width="2.5"/><circle cx="16" cy="16" r="4" fill="#f4f4f4" stroke="#111" stroke-width="2"/>',
  honorBall: '<circle cx="16" cy="16" r="13" fill="#f8fafc" stroke="#111" stroke-width="2"/><path d="M3 16h26" stroke="#ef4444" stroke-width="2.5"/><path d="M3 16a13 13 0 0 1 26 0" fill="none" stroke="#111" stroke-width="2"/><circle cx="16" cy="16" r="4" fill="#fff" stroke="#ef4444" stroke-width="2"/>',
  repel: '<rect x="10" y="4" width="12" height="5" rx="1.5" fill="#94a3b8" stroke="#111" stroke-width="1.5"/><path d="M9 9h14l1 18a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2z" fill="#a855f7" stroke="#111" stroke-width="1.8"/><path d="M11 15h10v7H11z" fill="#f4f4f4"/><path d="M13 18.5h6" stroke="#a855f7" stroke-width="2"/>',
  candy: '<path d="M4 10 9 13 4 16zM28 16l-5 3 5 3z" fill="#60a5fa" stroke="#111" stroke-width="1.5"/><ellipse cx="16" cy="16" rx="8" ry="6.5" fill="#3b82f6" stroke="#111" stroke-width="1.8"/><path d="M11 13c2 3 8 3 10 0" stroke="#bfdbfe" stroke-width="2" fill="none"/>',
  focusSash: '<path d="M4 10c6 3 18 3 24 0v6c-6 3-18 3-24 0z" fill="#ef4444" stroke="#111" stroke-width="1.8"/><path d="M13 16l-3 12 4-2 2 3 1-13" fill="#dc2626" stroke="#111" stroke-width="1.6"/><rect x="12.5" y="10.5" width="7" height="6.5" rx="1.5" fill="#fbbf24" stroke="#111" stroke-width="1.5"/>',
  luckyEgg: '<path d="M16 3c6 0 10 9 10 15a10 10 0 0 1-20 0C6 12 10 3 16 3z" fill="#fef3c7" stroke="#111" stroke-width="1.8"/><circle cx="12" cy="15" r="2.2" fill="#ef4444"/><circle cx="19" cy="19" r="2.6" fill="#ef4444"/><circle cx="18" cy="10" r="1.6" fill="#ef4444"/>',
  scopeLens: '<circle cx="13" cy="13" r="9" fill="#bae6fd" stroke="#111" stroke-width="2"/><path d="M9 10a5 5 0 0 1 5-3" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="m20 20 8 8" stroke="#111" stroke-width="4" stroke-linecap="round"/><path d="m20 20 8 8" stroke="#f59e0b" stroke-width="2" stroke-linecap="round"/>',
};
export const itemIco = (k, fallback = '') => (ITEM_SVG[k] ? `<svg class="iti" viewBox="0 0 32 32" aria-hidden="true">${ITEM_SVG[k]}</svg>` : fallback);
