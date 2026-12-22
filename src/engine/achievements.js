// Succès : débloqués automatiquement d'après l'état de la run (fonctions pures, testables).
import { TIERS } from './rules.js';
import { LIVE_WORLDS } from './worlds-info.js';

const all = (s) => Object.values(s.champions);
const done = (s, type) => s.counters.worlds?.[type] || {};
const caught = (s) => all(s).filter((c) => c.source !== 'starter');
const tierAt = (s, t) => s.bestTier && TIERS.indexOf(s.bestTier) >= TIERS.indexOf(t);
function streak(s) {
  let n = 0;
  for (let i = s.log.length - 1; i >= 0; i--) {
    const t = s.log[i].type;
    if (t === 'win') n++; else if (t === 'loss') break;
  }
  return n;
}

// rarity : common | rare | epic | legendary (couleur du trophée) ; world : le World Event qui le donne
export const ACHIEVEMENTS = [
  { id: 'firstCatch', icon: '🔴', name: 'Attrapez-les tous', text: 'Capturer un premier champion.', rarity: 'common', test: (s) => caught(s).length >= 1 },
  { id: 'fullTeam', icon: '👥', name: 'Équipe au complet', text: 'Avoir 6 champions dans l\'équipe.', rarity: 'common', test: (s) => all(s).filter((c) => c.status === 'team').length >= s.rules.team.size },
  { id: 'catch10', icon: '📦', name: 'Collectionneur', text: 'Capturer 10 champions dans une run.', rarity: 'rare', test: (s) => caught(s).length >= 10 },
  { id: 'catch25', icon: '🏛', name: 'Professeur', text: 'Capturer 25 champions dans une run.', rarity: 'epic', test: (s) => caught(s).length >= 25 },
  { id: 'shiny', icon: '✨', name: 'Ça brille !', text: 'Capturer un champion shiny.', rarity: 'epic', test: (s) => all(s).some((c) => c.shiny) },
  { id: 'evolve', icon: '🌟', name: 'Quoi ? Il évolue !', text: 'Faire évoluer un champion (niveau 5).', rarity: 'rare', test: (s) => all(s).some((c) => c.stage >= 1) },
  { id: 'master', icon: '👑', name: 'Maître', text: 'Monter un champion au niveau maximum.', rarity: 'legendary', test: (s) => all(s).some((c) => c.level >= s.rules.levels.max) },
  { id: 'streak3', icon: '🔥', name: 'En feu', text: 'Gagner 3 parties d\'affilée.', rarity: 'common', test: (s) => streak(s) >= 3 },
  { id: 'streak7', icon: '☄', name: 'Inarrêtable', text: 'Gagner 7 parties d\'affilée.', rarity: 'epic', test: (s) => streak(s) >= 7 },
  { id: 'wins25', icon: '🏆', name: 'Vétéran', text: 'Gagner 25 parties dans une run.', rarity: 'rare', test: (s) => s.counters.wins >= 25 },
  { id: 'noDeath10', icon: '🛡', name: 'Intouchable', text: '10 parties comptées sans aucune mort.', rarity: 'rare', test: (s) => s.counters.counted >= 10 && !all(s).some((c) => c.status === 'dead') },
  { id: 'firstDeath', icon: '🪦', name: 'Repose en paix', text: 'Perdre un premier champion.', rarity: 'common', test: (s) => all(s).some((c) => c.status === 'dead') },
  { id: 'rescue', icon: '⛓', name: 'Plus rapide que la lumière', text: 'Libérer un champion de la Team One.', rarity: 'rare', test: (s) => (s.counters.rescued || 0) >= 1 },
  { id: 'honor', icon: '⚪', name: 'Choix du cœur', text: 'Choisir sa capture avec une Honor Ball.', rarity: 'rare', test: (s) => (s.counters.honorUsed || 0) >= 1 },
  { id: 'egg', icon: '🥚', name: 'Heureux événement', text: 'Faire éclore un œuf de la pension.', rarity: 'rare', test: (s) => all(s).some((c) => c.source === 'egg') },
  { id: 'kills100', icon: '⚔', name: 'Chasseur', text: '100 kills cumulés par ton équipe.', rarity: 'rare', test: (s) => all(s).reduce((n, c) => n + (c.kills || 0), 0) >= 100 },
  { id: 'badge3', icon: '🏅', name: 'Trois badges', text: 'Obtenir 3 badges de rang.', rarity: 'rare', test: (s) => s.badges.length >= 3 },
  { id: 'gold', icon: '🥇', name: 'Au sommet de la colline', text: 'Atteindre Or pendant une run.', rarity: 'rare', test: (s) => tierAt(s, 'GOLD') },
  { id: 'diamond', icon: '💎', name: 'Diamant brut', text: 'Atteindre Diamant pendant une run.', rarity: 'epic', test: (s) => tierAt(s, 'DIAMOND') },
  { id: 'master5', icon: '🏔', name: 'Sommet de la montagne', text: 'Atteindre Maître pendant une run.', rarity: 'legendary', test: (s) => tierAt(s, 'MASTER') },
  { id: 'mist', icon: '🌫', name: 'Le roi est déchu', text: 'Repousser Viego avec une jauge à 0.', rarity: 'epic', world: 'mist', test: (s) => (s.counters.mistPerfect || 0) >= 1 },
  { id: 'worldMist', icon: '👑', name: 'Le roi change de camp', text: 'Gagner 3 parties avec des champions corrompus et rallier Viego.', rarity: 'legendary', world: 'mist', test: (s) => done(s, 'mist').perfect >= 1 },
  { id: 'worldIce', icon: '❄', name: 'Sang froid', text: 'Gagner les 3 parties du Pacte de glace.', rarity: 'legendary', world: 'ice', test: (s) => done(s, 'ice').flawless >= 1 },
  { id: 'worldMasks', icon: '🎭', name: 'Agneau et Loup', text: 'Réunir les deux masques dans la même run.', rarity: 'legendary', world: 'masks', test: (s) => done(s, 'masks').perfect >= 1 },
  { id: 'worldDeath', icon: '💀', name: 'Plus morts que vifs', text: 'Gagner les 3 parties du Royaume des morts.', rarity: 'legendary', world: 'death', test: (s) => done(s, 'death').perfect >= 1 },
  { id: 'worldMarket', icon: '🐸', name: 'Le client est roi', text: 'Prendre les 3 tours du Frog Market et tomber sur un shiny.', rarity: 'legendary', world: 'market', test: (s) => done(s, 'market').perfect >= 1 },
  { id: 'worldList', icon: '🩸', name: 'Contrats remplis', text: 'Rayer les 3 noms de la Liste de Pyke.', rarity: 'legendary', world: 'list', test: (s) => done(s, 'list').perfect >= 1 },
  { id: 'worldScythe', icon: '☄', name: 'Pas aujourd\'hui, Rhaast', text: 'Faire gagner les âmes bleues.', rarity: 'legendary', world: 'scythe', test: (s) => done(s, 'scythe').perfect >= 1 },
  { id: 'worldSun', icon: '☀', name: 'Transcendance', text: 'Élever un champion avec le Disque solaire.', rarity: 'legendary', world: 'sun', test: (s) => done(s, 'sun').perfect >= 1 },
  { id: 'worldTime', icon: '⏳', name: 'Aucun regret', text: 'Gagner les 3 parties de l\'Heure brisée sans rien effacer.', rarity: 'legendary', world: 'time', test: (s) => done(s, 'time').perfect >= 1 },
  { id: 'worldConquest', icon: '🦅', name: 'La montagne tient bon', text: 'Finir la Conquête de Noxus sans aucun prisonnier.', rarity: 'legendary', world: 'conquest', test: (s) => done(s, 'conquest').perfect >= 1 },
  { id: 'worldTour', icon: '🌍', name: 'Tour du monde', text: 'Vivre les 4 World Events dans une même run.', rarity: 'legendary', test: (s) => LIVE_WORLDS.every((t) => done(s, t).done >= 1) },
  { id: 'hardcore', icon: '💀', name: 'Sans filet', text: 'Gagner 10 parties en mode Hardcore.', rarity: 'legendary', test: (s) => !!s.rules.hardcore && s.counters.wins >= 10 },
];
export const ACH = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

// Ajoute les succès nouvellement remplis ; renvoie la liste des nouveaux.
export function checkAchievements(s, now = Date.now()) {
  s.achievements ||= {};
  if (s.status === 'starter') return [];
  const fresh = [];
  for (const a of ACHIEVEMENTS) {
    if (s.achievements[a.id]) continue;
    let ok = false; try { ok = a.test(s); } catch { ok = false; }
    if (ok) { s.achievements[a.id] = now; fresh.push(a.id); }
  }
  return fresh;
}
export const publicAchievements = () => ACHIEVEMENTS.map(({ test, ...a }) => a);
