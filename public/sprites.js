// Sprites 2.5D pixelisés des champions (rendus 3D réduits en pixel art). Prototype : Akali.
export const SPRITES = new Set(); // on garde l'icône ingame pour tout le monde (sprites trop longs à faire champion par champion)
export const spriteUrl = (key) => (SPRITES.has(key) ? `/sprites/${encodeURIComponent(key)}.png` : null);
