// Règles par défaut, d'après le NuzLoL de Splinter (épisodes 1 à 37).
// Toutes les valeurs sont réglables dans l'interface (⚙ Règles) et, en salon, par l'hôte.

export const DEFAULT_RULES = {
  starter: {
    choices: 3,            // champions proposés au début ; on en garde un
    rerolls: 0,            // relances autorisées (Splinter : aucune)
  },
  queues: {
    // 400 Draft normale, 420 Classée Solo/Duo, 440 Classée Flex, 480 Partie rapide (Swiftplay), 490 son ancienne version
    allowed: [400, 420, 440, 480, 490],
  },
  hardcore: false,        // mode Hardcore (préréglage plus dur, succès dédié)
  remakeSeconds: 240,      // une partie plus courte est un remake : ignorée
  team: {
    size: 6,               // équipe : seuls ces champions peuvent être joués
    pcAccess: 'event',     // 'always' : échanges libres avec le PC | 'event' : seulement quand l'event « PC » tombe
  },
  capture: {
    placementGames: 5,     // les N premières parties comptées donnent chacune une roulette
    lostOnDefeat: false,   // true : pendant ces premières parties, une défaite ne donne pas de roulette
    winsStep: 2,           // ensuite : une roulette toutes les N victoires, classée comprise
    lpStep: 0,             // 100 : en classée, une roulette tous les 100 LP gagnés (palier jamais atteint) au lieu des victoires ; 0 : désactivé
    wheelWeighting: 'kills', // 'kills' : poids = nombre de kills sur le champion | 'uniform'
    wheelPool: 'mixed',    // 'mixed' : champions tués + champions au hasard (roulette façon Splinter) | 'kills' : seulement les tués | 'all' : au hasard
    wheelSize: 12,         // nombre de cases de la roulette
  },
  drops: {
    enabled: true,
    base: 0.02,            // chaque kill a son propre tirage : 2 % au premier kill sur un champion…
    perExtraKill: 0.01,    // … et +1 % à chaque nouveau kill sur lui dans la partie (3 % au 2e, 4 % au 3e…)
    max: 0.25,             // chance maximale d'un kill
    onDefeat: true,        // une capture est une capture : même en défaite
  },
  shiny: {
    chance: 0.01,          // 1 chance sur 100 à chaque capture (purement visuel)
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
    xpPerKill: 5,
    evolutions: [5, 10],   // niveaux d'évolution (skin puis chroma conseillés)
    maxLevelDropBonus: 0.01, // niveau max : +1 % de drop par kill…
    maxLevelShinyMultiplier: 2, // … et shiny 2 fois plus fréquents
  },
  build: {
    inherit: true,         // un champion capturé arrive avec le build (objets, runes) du joueur adverse
    forcedFirstGame: 3,    // 1re partie : construire ces N premiers objets (bonus d'XP si respecté)
    bonusXp: 40,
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
    pool: ['teamRocket', 'pc', 'role', 'superBall', 'candy', 'gift', 'tallGrass', 'rival', 'market'],
  },
  world: {
    enabled: true,         // World Events : un boss s'installe sur la montagne pendant plusieurs parties
    chance: 0.2,           // probabilité qu'il en arrive un après une partie comptée, une fois qu'un petit event est tombé
    minTeam: 4,            // il faut au moins autant de champions vivants (équipe, PC et pension) ; ne vaut pas pour le Marché
    smallWithin: 4,        // deux World Events ne se suivent jamais : il faut un petit event entre eux, garanti au bout de tant de parties
    pool: ['mist', 'ice', 'masks', 'death'],
  },
  multiplayer: {
    exclusive: true,       // un champion ne peut appartenir qu'à un seul joueur du salon
    soulLink: false,       // lien d'âme : le n-ième champion de chacun est lié ; si l'un meurt, les autres aussi
  },
  legendary: {
    enabled: true,         // réservés aux World Events : ni starter, ni drop, ni roue, ni œuf
  },
  classes: {
    enabled: true,         // faiblesses de classe : bonus d'XP pour chaque kill « super efficace »
    xpPerEffectiveKill: 10,
  },
  arenas: { enabled: true },   // chaque nouveau badge se valide par un défi d'arène
  rival: { enabled: true },    // un rival fantôme grimpe la montagne en même temps que toi
  seasons: { enabled: true },  // un bonus spécial différent chaque semaine
  trainer: { enabled: true },  // progression de dresseur : niveau total de tes champions
  casu: { enabled: false },    // mode Casu : objectifs pendant la montée au niveau 30 d'un nouveau compte
  auto: {
    spinWheel: true,       // après une partie de capture, la roue tourne toute seule quand le joueur revient sur NuzLoL (sauf si tu as une Honor Ball)
    spinDelay: 4,          // secondes au premier plan avant que la roue tourne
  },
};

// Objets du sac, gagnés en montant de niveau.
export const ITEMS = {
  superBall: { name: 'Super Ball', icon: '🔵', text: 'Prochaine partie : chances de drop doublées.' },
  honorBall: { name: 'Honor Ball', icon: '⚪', text: 'Prochaine roue : tu choisis toi-même le champion capturé.' },
  repel: { name: 'Repousse', icon: '🟣', text: 'Bloque le prochain event négatif (Team One, Rôle imposé).' },
  candy: { name: 'Super Bonbon', icon: '🍬', text: '+1 niveau au champion de ton choix.' },
  buildDisc: { name: 'Capsule Technique', icon: '💿', rarity: 'peu commun', text: 'Débloque un build pour un champion qui n\'en a pas, comme ton starter. Il part dans LoL avec ses runes.' },
  // objets tenus : un par champion
  focusSash: { name: 'Ceinture Force', icon: '🥋', held: true, rarity: 'peu commun', text: 'Tenue : le champion survit à une défaite (une seule fois), puis la ceinture se brise.' },
  luckyEgg: { name: 'Œuf Chance', icon: '🥚', held: true, rarity: 'commun', text: 'Tenu : +50 % d\'XP pour ce champion.' },
  scopeLens: { name: 'Lentille Zoom', icon: '🔍', held: true, rarity: 'commun', text: 'Tenue : +2 % de chance de drop sur chaque champion tué avec ce champion.' },
  // un objet par World Event
  ruinedBlade: { name: 'Lame du roi déchu', icon: '🗡', world: 'mist', legendary: true, rarity: 'légendaire', text: 'Une fois activée, le premier adversaire que tu tues et que tu n\'as jamais eu est capturé d\'office, même si tu perds. Elle reste active tant qu\'elle n\'a rien capturé.' },
  trueIce: { name: 'Glace pure', icon: '❄', world: 'ice', legendary: true, rarity: 'légendaire', text: 'Gèle un champion : il survit à 2 défaites, mais ne gagne plus de niveau tant que la glace tient.' },
  lambMask: { name: 'Masque d\'Agneau', icon: '🐑', world: 'masks', legendary: true, rarity: 'légendaire', text: 'Ramène à la vie le champion mort de ton choix, quand tu veux. Une seule fois.' },
  wolfMask: { name: 'Masque de Loup', icon: '🐺', world: 'masks', legendary: true, rarity: 'légendaire', auto: true, text: 'Si ta run devait finir faute de champions, ton dernier mort revient à la vie. Il s\'utilise tout seul, une fois.' },
  deathMace: { name: 'Masse du Royaume spirituel', icon: '🔨', world: 'death', legendary: true, rarity: 'légendaire', text: 'Ramène un champion mort en échange de l\'âme d\'un champion vivant, exilée pour toujours.' },
  goldCoin: { name: 'Pièce d\'or', icon: '🪙', world: 'market', legendary: true, rarity: 'légendaire', text: 'S\'échange contre l\'objet commun ou peu commun de ton choix.' },
  drownedList: { name: 'Carnet du noyé', icon: '📓', world: 'list', legendary: true, rarity: 'légendaire', text: 'Écris le nom d\'un champion : il sera capturé d\'office la prochaine fois que tu le tueras, même si tu perds.' },
  scythe: { name: 'Faux de Rhaast', icon: '☄', world: 'scythe', held: true, legendary: true, rarity: 'légendaire', text: 'Tenue : tous les kills de ce champion sont super efficaces, quelle que soit la classe de l\'adversaire.' },
  solarShard: { name: 'Éclat solaire', icon: '☀', world: 'sun', legendary: true, rarity: 'légendaire', text: 'Prochaine partie : l\'XP gagnée va aussi à tout le reste de l\'équipe.' },
  hourglass: { name: 'Sablier brisé', icon: '⏳', world: 'time', legendary: true, rarity: 'légendaire', text: 'Annule entièrement ta dernière partie : mort, XP et captures. Tes LP ne bougent pas. Marche même si ta run vient de finir.' },
  banner: { name: 'Étendard de Noxus', icon: '🚩', world: 'conquest', legendary: true, rarity: 'légendaire', text: 'Prête un de tes champions à un ami du salon pour une partie. Personne ne meurt s\'il perd.' },
};

// Progression de dresseur : niveau total de tous les champions de la run.
// Mode Casu : étapes de la montée au niveau 30 (compte LoL), chacune avec un objectif.
export const CASU_STEPS = [
  { lv: 5, name: 'Premiers pas', goal: { type: 'wins', n: 2, text: 'Gagne 2 parties' }, item: 'candy' },
  { lv: 10, name: 'Apprenti', goal: { type: 'captures', n: 2, text: 'Capture 2 champions' }, item: 'superBall' },
  { lv: 15, name: 'Aventurier', goal: { type: 'kills', n: 40, text: 'Fais 40 kills au total' }, item: 'honorBall' },
  { lv: 20, name: 'Explorateur', goal: { type: 'evolved', n: 1, text: 'Fais évoluer un champion' }, item: 'luckyEgg' },
  { lv: 25, name: 'Vétéran', goal: { type: 'winners', n: 3, text: 'Gagne avec 3 champions différents' }, item: 'scopeLens' },
  { lv: 30, name: 'Prêt pour la classée', goal: { type: 'wins', n: 15, text: 'Gagne 15 parties' }, item: 'focusSash' },
];

export const TRAINER_REWARDS = [
  { at: 10, title: 'Dresseur en herbe', item: 'buildDisc' },
  { at: 20, title: 'Randonneur', item: 'luckyEgg' },
  { at: 30, title: 'Campeur', item: 'honorBall' },
  { at: 45, title: 'Montagnard', item: 'scopeLens' },
  { at: 60, title: 'Alpiniste', item: 'focusSash' },
  { at: 80, title: 'Guide de haute montagne', item: 'candy', n: 2 },
  { at: 100, title: 'As de la Ligue', item: 'honorBall', n: 2 },
  { at: 125, title: 'Champion', item: 'focusSash' },
  { at: 150, title: 'Maître de la Ligue', item: 'luckyEgg' },
  { at: 200, title: 'Légende', item: 'focusSash', n: 2 },
];

// Faiblesses de classe (classes Riot) : qui bat qui.
export const CLASS_BEATS = {
  Assassin: ['Mage', 'Marksman'],
  Mage: ['Tank', 'Support'],
  Tank: ['Assassin', 'Marksman'],
  Fighter: ['Tank', 'Assassin'],
  Marksman: ['Fighter', 'Tank'],
  Support: ['Assassin', 'Fighter'],
};
export const CLASS_FR = { Fighter: 'Combattant', Tank: 'Tank', Mage: 'Mage', Assassin: 'Assassin', Marksman: 'Tireur', Support: 'Support' };

// Champions légendaires : on les obtient en réussissant un World Event.
// Ceux-ci ont chacun leur World Event ; les autres sont tirés au hasard par les events sans légendaire attitré.
export const BOSS_LEGENDARIES = ['Viego', 'Lissandra', 'Kindred', 'Mordekaiser', 'TahmKench'];
export const LEGENDARIES = ['AurelionSol', 'Belveth', 'Bard', 'Ryze', 'Zoe', 'Hwei', 'Aurora', 'Ambessa', 'Mel', ...BOSS_LEGENDARIES];

// Saisons : un bonus différent chaque semaine (numéro de semaine).
export const SEASONS = [
  { id: 'shiny', name: 'Semaine scintillante', icon: '✨', text: 'Shiny 3 fois plus fréquents.', shinyMult: 3 },
  { id: 'grass', name: 'Semaine des hautes herbes', icon: '🌿', text: '+2 % de chance de drop sur chaque kill.', dropFlat: 0.02 },
  { id: 'xp', name: 'Semaine d\'entraînement', icon: '💪', text: 'XP ×1,5 pour tous les champions.', xpMult: 1.5 },
  { id: 'legend', name: 'Semaine des Légendes', icon: '🌟', text: 'Les World Events arrivent deux fois plus souvent.', worldMult: 2 },
  { id: 'rocket', name: 'Semaine Team One', icon: '⛓', text: 'Events deux fois plus fréquents… et la Team One rôde.', eventMult: 2 },
  { id: 'calm', name: 'Semaine tranquille', icon: '☕', text: 'Pas d\'event négatif cette semaine.', noNegative: true },
];
export function seasonAt(t) {
  const d = new Date(t); const start = Date.UTC(2026, 0, 5); // un lundi
  const week = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - start) / (7 * 86400000));
  return SEASONS[((week % SEASONS.length) + SEASONS.length) % SEASONS.length];
}

// Récompenses de niveau : chaque niveau rapporte quelque chose.
export const LEVEL_REWARDS = {
  1: { note: 'Capturé : rejoint ta collection' }, // affiché seulement (rien à donner)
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
  normal: { name: 'Normal', text: 'Les règles de base de NuzLoL.', rules: {} },
  splinter: { name: 'Splinter', text: 'Son rythme d\'origine : les 5 premières victoires, puis une roulette toutes les 3 victoires, ou tous les 100 LP en classée.', rules: { capture: { lostOnDefeat: true, winsStep: 3, lpStep: 100 } } },
  hardcore: {
    name: 'Hardcore', text: 'Drops plus rares, events plus fréquents, une partie à vide tue un champion au hasard, PC fermé hors event, XP réduite.',
    rules: { hardcore: true, drops: { base: 0.01, perExtraKill: 0.005, max: 0.12 }, voidGames: { penaltyKillRandom: true }, events: { chance: 0.3 }, levels: { xpWin: 70 }, team: { pcAccess: 'event' }, starter: { rerolls: 0 } },
  },
  chill: { name: 'Détente', text: 'Pour découvrir : PC toujours ouvert, drops plus fréquents.', rules: { starter: { rerolls: 1 }, team: { pcAccess: 'always' }, drops: { base: 0.04, perExtraKill: 0.02, max: 0.35 }, levels: { xpWin: 130 } } },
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
    name: 'Team One',
    text: (c) => `La Team One a kidnappé ${c} ! Il est indisponible jusqu'à ta prochaine victoire.`,
  },
  pc: { name: 'Centre Pokémon', text: () => 'Accès au PC : réorganise ton équipe avant la prochaine partie.' },
  role: { name: 'Rôle imposé', text: (r) => `La prochaine partie se joue au poste ${r}.` },
  flash: { name: 'Éblouissement', text: () => 'Prochaine partie sans Flash. Sinon, la victoire ne rapporte rien.' },
  superBall: { name: 'Super Ball', text: () => 'Prochaine partie : chances de drop doublées.' },
  candy: { name: 'Super Bonbon', text: (c) => `${c} gagne un niveau.` },
  gift: { name: 'Cadeau du Prof', text: (i) => `Tu reçois : ${i}.` },
  tallGrass: { name: 'Hautes herbes', text: () => 'Prochaine partie : +3 % de chance de drop par champion tué.' },
  market: { name: 'Le Marché', text: () => 'Tahm Kench accoste au pied de la montagne.' }, // se joue dans worlds.js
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
