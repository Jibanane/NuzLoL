// Vérifie ce qu'un joueur publie au salon. Seuls les champs connus passent, avec le bon type :
// l'interface des autres affiche ces valeurs, et un message mal formé ne doit ni la casser ni y glisser du code.
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
const str = (v, n = 80) => (typeof v === 'string' ? v.slice(0, n) : '');
const key = (v) => (typeof v === 'string' && /^\w{1,40}$/.test(v) ? v : null);
const puuid = (v) => (typeof v === 'string' && /^[\w-]{1,100}$/.test(v) ? v : null);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const list = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);

const skinNum = (v) => (Number.isInteger(v) && v >= 0 && v < 1000 ? v : null);

function champion(c) {
  if (!obj(c) || !key(c.key)) return null;
  return {
    key: c.key, status: key(c.status) || 'gone', source: key(c.source) || '', mood: key(c.mood) || 'ok', kidnappedBy: key(c.kidnappedBy),
    level: num(c.level, 1), stage: num(c.stage), link: num(c.link), games: num(c.games), wins: num(c.wins), kills: num(c.kills),
    shiny: !!c.shiny, skin: skinNum(c.skin), skins: list(c.skins, 40).filter((n) => skinNum(n) != null), corrupted: !!c.corrupted, fragment: !!c.fragment, exiled: !!c.exiled, rescued: !!c.rescued, ascended: !!c.ascended, inARow: num(c.inARow), sinceLastPlayed: num(c.sinceLastPlayed),
    nickname: str(c.nickname), epitaph: str(c.epitaph), ribbons: list(c.ribbons, 30).filter((r) => typeof r === 'string').map((r) => r.slice(0, 40)),
  };
}
const counters = (o) => Object.fromEntries(Object.entries(obj(o) || {}).filter(([k, v]) => key(k) && Number.isFinite(v)).slice(0, 80));

export function cleanView(v) {
  if (!obj(v)) return null;
  const rank = obj(v.lastRank); const world = obj(v.world); const conquest = obj(v.conquest); const event = obj(v.event); const back = obj(v.backdrop);
  return {
    puuid: puuid(v.puuid), runNo: Number.isInteger(v.runNo) && v.runNo > 0 ? v.runNo : null, // qui c'est sur LoL (pour le relier à la liste d'amis), et sa combientième run
    trainer: str(v.trainer, 40), status: key(v.status) || 'active', hardcore: !!v.hardcore, achievements: num(v.achievements),
    counters: { counted: 0, wins: 0, losses: 0, ...counters(v.counters) },
    bestTier: key(v.bestTier),
    lastRank: rank && key(rank.tier) ? { tier: rank.tier, division: key(rank.division), leaguePoints: num(rank.leaguePoints) } : null,
    badges: list(v.badges, 60).filter(obj).map((b) => ({ tier: key(b.tier), division: key(b.division), at: num(b.at), game: num(b.game) })),
    event: event ? { type: key(event.type), name: str(event.name), text: str(event.text, 200) } : null,
    world: world && key(world.type) ? { type: world.type, phase: key(world.phase), gauge: num(world.gauge), ...(world.type === 'conquest' ? { id: str(world.id), prisoners: num(world.prisoners) } : {}) } : null,
    conquest: conquest ? { id: str(conquest.id), left: num(conquest.left) } : null,
    favorite: key(v.favorite), trainerLevel: num(v.trainerLevel),
    backdrop: back && key(back.key) && skinNum(back.num) != null ? { key: back.key, num: back.num } : null,
    champions: list(v.champions, 250).map(champion).filter(Boolean),
  };
}
export function cleanPlayer(p) {
  p = obj(p) || {};
  return { id: str(p.id, 40), name: str(p.name, 40) || 'Dresseur', view: cleanView(p.view), joinedAt: num(p.joinedAt), online: !!p.online };
}
