// Règles par défaut, d'après le NuzLoL de Splinter (épisodes 1 à 37).
// Toutes les valeurs sont réglables dans l'interface (⚙ Règles) et, en salon, par l'hôte.

export const DEFAULT_RULES = {
  starter: {
    choices: 3,            // champions proposés au début ; on en garde un
    rerolls: 0,            // relances autorisées (Splinter : aucune)
  },
  queues: {
    // 400 Draft normale, 420 Classée Solo/Duo, 440 Classée Flex, 490 Partie rapide
    allowed: [400, 420, 440, 490],
  },
  hardcore: false,        // mode Hardcore (préréglage plus dur, succès dédié)
  remakeSeconds: 240,      // une partie plus courte est un remake : ignorée
  team: {
    size: 6,               // équipe : seuls ces champions peuvent être joués
    pcAccess: 'event',     // 'always' : échanges libres avec le PC | 'event' : seulement quand l'event « PC » tombe
  },
  capture: {
    placementGames: 5,     // pendant les N premières parties comptées, chaque victoire est une partie de capture
    lpStep: 100,           // en classée, ensuite : une capture tous les 100 LP gagnés (palier jamais atteint)
    winsStep: 3,           // hors classée : une capture toutes les N victoires
    wheelWeighting: 'kills', // 'kills' : poids = nombre de kills sur le champion | 'uniform'
    lostOnDefeat: true,    // partie de capture perdue = pas de capture
  },
  drops: {
    enabled: true,
    base: 0.02,            // 2 % au premier kill sur un champion…
    perExtraKill: 0.01,    // … +1 % par kill supplémentaire sur ce même champion (2, 3, 4, 5 %…)
    max: 0.25,
    onDefeat: false,       // drops possibles même en défaite
  },
  shiny: {
    chance: 0.02,          // purement visuel, comme dans Pokémon
  },
  death: {
    onDefeat: true,        // défaite = le champion joué meurt
  },
  voidGames: {
    // Jouer un champion hors équipe (ban, mort, PC…) = partie à vide : rien ne compte.
    penaltyKillRandom: false, // true : en plus, un champion vivant de l'équipe meurt au hasard
  },
  neglect: {
    enabled: true,
    warnAfter: 6,          // pas joué depuis 6 parties : il n'est pas content
    leaveAfter: 10,        // pas joué depuis 10 parties : il s'en va
  },
  obedience: {
    enabled: true,
    maxInARow: 5,          // joué 5 parties d'affilée : il refuse la partie suivante
  },
  levels: {
    enabled: true,
    max: 10,
    xpWin: 100,
    xpLoss: 30,            // utile si la mort en défaite est désactivée
    xpPerKill: 10,
    evolutions: [5, 10],   // niveaux d'évolution (skin puis chroma conseillés)
    maxLevelDropBonus: 0.01, // niveau max : +1 % de drop par kill…
    maxLevelShinyMultiplier: 2, // … et shiny 2 fois plus fréquents
  },
  build: {
    inherit: true,         // un champion capturé arrive avec le build (objets, runes) du joueur adverse
    forcedFirstGame: 3,    // 1re partie : construire ces N premiers objets (bonus d'XP si respecté)
    bonusXp: 50,
  },
  pension: {
    enabled: true,
    slots: 2,
    levelEvery: 3,         // +1 niveau toutes les 3 parties
    eggEvery: 6,           // avec 2 champions en pension : un œuf toutes les 6 parties
  },
  events: {
    enabled: true,
    chance: 0.2,           // probabilité qu'un event tombe après une partie comptée
    pool: ['teamRocket', 'pc', 'role', 'flash', 'superBall', 'candy', 'gift', 'tallGrass', 'rival'],
  },
  multiplayer: {
    exclusive: true,       // un champion ne peut appartenir qu'à un seul joueur du salon
    soulLink: false,       // lien d'âme : le n-ième champion de chacun est lié ; si l'un meurt, les autres aussi
  },
  auto: {
    spinWheel: true,       // la roue tourne toute seule à la fin d'une partie de capture (sauf si tu as une Balle Honneur)
    spinDelay: 4,          // secondes avant que la roue tourne
  },
};

// Objets du sac, gagnés en montant de niveau.
export const ITEMS = {
  superBall: { name: 'Super Ball', icon: '🔵', text: 'Prochaine partie : chances de drop doublées.' },
  honorBall: { name: 'Balle Honneur', icon: '⚪', text: 'Prochaine roue : tu choisis toi-même le champion capturé.' },
  repel: { name: 'Repousse', icon: '🟣', text: 'Bloque le prochain event négatif (Team Rocket, Éblouissement, Rôle imposé).' },
  candy: { name: 'Super Bonbon', icon: '🍬', text: '+1 niveau au champion de ton choix.' },
};

// Récompenses de niveau : chaque niveau rapporte quelque chose.
export const LEVEL_REWARDS = {
  2: { ribbon: 'Ruban Bronze', item: 'superBall' },
  3: { item: 'candy' },
  4: { ribbon: 'Ruban Argent', item: 'repel' },
  5: { title: 'Évolution', item: 'honorBall' },
  6: { item: 'superBall' },
  7: { ribbon: 'Ruban Or', item: 'candy' },
  8: { item: 'honorBall' },
  9: { ribbon: 'Ruban Platine', item: 'repel' },
  10: { ribbon: 'Médaille de Maître', title: 'Évolution finale', item: 'honorBall' },
};

// Préréglages proposés dans l'onglet Règles.
export const PRESETS = {
  splinter: { name: 'Splinter (normal)', text: 'Les règles des lives de Splinter.', rules: {} },
  hardcore: {
    name: 'Hardcore', text: 'Drops plus rares, events plus fréquents, une partie à vide tue un champion au hasard, PC fermé hors event, XP réduite.',
    rules: { hardcore: true, drops: { base: 0.01, perExtraKill: 0.005, max: 0.12 }, voidGames: { penaltyKillRandom: true }, events: { chance: 0.3 }, levels: { xpWin: 70 }, team: { pcAccess: 'event' }, starter: { rerolls: 0 } },
  },
  chill: { name: 'Détente', text: 'Pour découvrir : 1 relance du starter, PC toujours ouvert, drops plus fréquents.', rules: { starter: { rerolls: 1 }, team: { pcAccess: 'always' }, drops: { base: 0.04, perExtraKill: 0.02, max: 0.35 }, levels: { xpWin: 130 } } },
};

export function mergeRules(base, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return structuredClone(base);
  const out = structuredClone(base);
  for (const [k, v] of Object.entries(patch)) {
    if (!(k in base)) continue;
    const b = base[k];
    if (b && typeof b === 'object' && !Array.isArray(b)) out[k] = mergeRules(b, v);
    else if (Array.isArray(b) ? Array.isArray(v) : typeof v === typeof b) out[k] = structuredClone(v);
  }
  return out;
}

export const EVENTS = {
  teamRocket: {
    name: 'Team Rocket',
    text: (c) => `La Team Rocket a kidnappé ${c} ! Gagne la prochaine partie pour le récupérer, sinon il est perdu.`,
  },
  pc: { name: 'Centre Pokémon', text: () => 'Accès au PC : réorganise ton équipe avant la prochaine partie.' },
  role: { name: 'Rôle imposé', text: (r) => `La prochaine partie se joue au poste ${r}.` },
  flash: { name: 'Éblouissement', text: () => 'Prochaine partie sans Flash. Sinon, la victoire ne rapporte rien.' },
  superBall: { name: 'Super Ball', text: () => 'Prochaine partie : chances de drop doublées.' },
  candy: { name: 'Super Bonbon', text: (c) => `${c} gagne un niveau.` },
  gift: { name: 'Cadeau du Prof', text: (i) => `Tu reçois : ${i}.` },
  tallGrass: { name: 'Hautes herbes', text: () => 'Prochaine partie : +3 % de chance de drop par champion tué.' },
  rival: { name: 'Rival', text: () => 'Ton rival te défie : la prochaine victoire rapporte le double d\'XP.' },
};
export const NEGATIVE_EVENTS = ['teamRocket', 'flash', 'role'];

export function fromLadder(l) {
  l = Math.max(0, Math.round(l));
  if (l >= 2800) {
    const lp = l - 2800;
    return { tier: lp >= 1000 ? 'CHALLENGER' : lp >= 500 ? 'GRANDMASTER' : 'MASTER', division: 'I', leaguePoints: lp };
  }
  return { tier: TIERS[Math.floor(l / 400)], division: ['IV', 'III', 'II', 'I'][Math.floor((l % 400) / 100)], leaguePoints: l % 100 };
}

export const ROLES = ['Top', 'Jungle', 'Mid', 'ADC', 'Support'];

export const TIERS = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'];
export const TIER_FR = {
  IRON: 'Fer', BRONZE: 'Bronze', SILVER: 'Argent', GOLD: 'Or', PLATINUM: 'Platine', EMERALD: 'Émeraude',
  DIAMOND: 'Diamant', MASTER: 'Maître', GRANDMASTER: 'Grand Maître', CHALLENGER: 'Challenger',
};
const DIVS = { IV: 0, III: 1, II: 2, I: 3 };

// Position sur l'échelle classée, en LP « absolus » (Fer IV 0 LP = 0).
export function ladder(rank) {
  if (!rank || !rank.tier || rank.tier === 'NONE' || rank.tier === '') return null;
  const t = TIERS.indexOf(rank.tier);
  if (t < 0) return null;
  if (t >= 7) return 2800 + (rank.leaguePoints || 0);
  return t * 400 + (DIVS[rank.division] ?? 0) * 100 + (rank.leaguePoints || 0);
}
