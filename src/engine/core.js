// Briques communes du moteur : hasard rejouable, journal, équipe, mort d'un champion.
import { ladder } from './rules.js';

export class RuleError extends Error {}

// ---------- hasard ----------
export function rand(s) {
  // mulberry32
  s.rng = (s.rng + 0x6d2b79f5) >>> 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function pick(s, arr) { return arr[Math.floor(rand(s) * arr.length)]; }
export function sample(s, arr, n) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}
export function weighted(s, items) {
  const total = items.reduce((t, i) => t + i.weight, 0);
  let r = rand(s) * total;
  for (const i of items) { if ((r -= i.weight) < 0) return i; }
  return items[items.length - 1];
}

// ---------- journal ----------
export function log(s, t, type, msg, data) {
  s.log.push({ t, type, msg, ...(data ? { data } : {}) });
  if (s.log.length > 500) s.log.splice(0, s.log.length - 500);
}

// ---------- équipe ----------
const ALIVE = new Set(['team', 'pc', 'pension', 'kidnapped', 'revenant']); // revenant : réanimé pour quelques parties par Mordekaiser
export const isAlive = (c) => ALIVE.has(c.status);
export const team = (s) => Object.values(s.champions).filter((c) => c.status === 'team');
// places prises dans l'équipe : un champion kidnappé garde sa place (il revient après sa captivité)
export const slotsUsed = (s) => Object.values(s.champions).filter((c) => c.status === 'team' || c.status === 'kidnapped').length;
export const nameOf = (ctx, key) => ctx?.names?.[key] || key;

export function kill(s, c, now, ctx, effects, reason) {
  c.status = 'dead';
  c.diedAt = now;
  c.diedGame = s.counters.counted;
  c.diedLadder = ladder(s.lastRank) ?? 0; // pour sa tombe sur la montagne, selon la façon de grimper
  c.diedWins = s.counters.wins;
  c.deathReason = reason;
  // l'event pendant lequel il est tombé donne son allure à sa tombe (Tahm Kench ne compte que s'il l'a dévoré)
  const w = s.world && !['horizon', 'wait'].includes(s.world.phase) ? s.world.type : null;
  c.diedWorld = w === 'market' && !/Tahm Kench/.test(reason) ? null : w;
  c.resting = false;
  log(s, now, 'death', `${nameOf(ctx, c.key)} est mort (${reason}).`, { key: c.key });
  effects.push({ type: 'death', key: c.key, link: c.link, reason });
}
