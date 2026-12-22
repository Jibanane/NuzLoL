// La montée de la montagne, partagée entre le moteur et l'interface.
// Deux façons de grimper : 'wins' (Casu, par défaut) compte les victoires de la run, 'ranked' suit le rang LoL.
// Les deux donnent une hauteur dans la même unité : 400 par camp, Fer à 0, Maître à 2800.

// victoires à atteindre pour chaque camp : Fer, Bronze, Argent, Or, Platine, Émeraude, Diamant, Maître et plus
export const WIN_STEPS = [5, 10, 20, 30, 40, 50, 60, 80];
const LAST = WIN_STEPS.length - 1;
const BASE = -200;   // Casu : le camp de base (0 victoire) est sous le camp Fer
const AFTER = 20;    // Casu : hauteur gagnée par victoire une fois Maître

export const winTier = (wins) => WIN_STEPS.filter((n) => wins >= n).length - 1; // -1 : camp de base
export function winHeight(wins) {
  const i = winTier(wins);
  if (i < 0) return BASE * (1 - wins / WIN_STEPS[0]);
  if (i === LAST) return LAST * 400 + (wins - WIN_STEPS[LAST]) * AFTER;
  return i * 400 + ((wins - WIN_STEPS[i]) / (WIN_STEPS[i + 1] - WIN_STEPS[i])) * 400;
}
// l'inverse : à combien de victoires correspond une hauteur
export function heightWins(h) {
  if (h < 0) return Math.max(0, Math.round(WIN_STEPS[0] * (1 - h / BASE)));
  const i = Math.min(LAST, Math.floor(h / 400));
  if (i === LAST) return Math.round(WIN_STEPS[LAST] + (h - LAST * 400) / AFTER);
  return Math.round(WIN_STEPS[i] + ((h - i * 400) / 400) * (WIN_STEPS[i + 1] - WIN_STEPS[i]));
}
// place sur le sentier : 0 au pied, 1 au sommet
export const trail = (h, casu) => Math.max(0, Math.min(1.05, casu ? (h - BASE) / (3200 - BASE) : h / 3200));
