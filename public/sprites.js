// Sprites 2.5D pixelisés des champions (rendus 3D réduits en pixel art). Prototype : Akali.
export const SPRITES = new Set(['Akali']);
export const spriteUrl = (key) => (SPRITES.has(key) ? `/sprites/${encodeURIComponent(key)}.png` : null);
