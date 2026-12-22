// Importe le build d'un champion dans le client LoL, par son API locale officielle (LCU) :
// - une page de runes « NuzLoL » pour le champion verrouillé ;
// - un ensemble d'objets par champion de l'équipe, visible dans la boutique en partie.
// Rien de ce qui appartient au joueur n'est touché : on ne remplace que la page et les ensembles créés par NuzLoL.

const PAGE = 'NuzLoL';
const UID = 'nuzlol-';
const RIFT = 11; // Faille de l'invocateur
const isStat = (id) => id >= 5000 && id < 5100; // petites runes de statistiques

// Un build existe s'il a au moins un objet ou une rune.
export const hasBuild = (c) => !!(c?.build && (c.build.items?.length || c.build.runes));

// ---------- runes ----------
// Runes lues dans les statistiques d'un joueur : écran de fin (PERK0) ou historique (perk0).
export function runesFromStats(st) {
  if (!st) return null;
  const n = (up, low) => Number(st[up] ?? st[low]) || 0;
  const primaryId = n('PERK_PRIMARY_STYLE', 'perkPrimaryStyle'); const subId = n('PERK_SUB_STYLE', 'perkSubStyle');
  const perks = [0, 1, 2, 3, 4, 5].map((i) => n(`PERK${i}`, `perk${i}`)).filter(Boolean);
  if (!primaryId || !perks.length) return null;
  const shards = [0, 1, 2].map((i) => n(`STAT_PERK_${i}`, `statPerk${i}`)).filter(Boolean);
  return { keystoneId: perks[0], primaryId, subId, perks, ...(shards.length === 3 ? { shards } : {}) };
}

// Page complète et valide à partir de ce qu'on sait. En partie, LoL ne montre que la rune clé et les deux arbres
// de l'adversaire : le reste vient de la page conseillée par Riot, sinon du premier choix de chaque ligne.
export function completeRunes(runes, styles, recos = []) {
  const byName = (name) => styles.find((s) => name && s.name === name)?.id;
  const main = (s) => s.slots.filter((x) => !/stat/i.test(x.type || '')).map((x) => x.perks);
  const r = runes || {};
  const style = styles.find((s) => s.id === (r.primaryId || byName(r.primary))) || styles.find((s) => r.keystoneId && main(s)[0]?.includes(r.keystoneId))
    || styles.find((s) => !runes && s.id === recos[0]?.primaryPerkStyleId);
  if (!style) return null;
  const ids = (p) => (p?.perks || []).map((x) => x.id ?? x);
  const same = recos.filter((p) => p.primaryPerkStyleId === style.id);
  const reco = same.find((p) => ids(p).includes(r.keystoneId)) || same[0] || null;
  const allowed = (id) => id && id !== style.id && styles.some((s) => s.id === id);
  const subId = [r.subId, byName(r.secondary), reco?.secondaryPerkStyleId, style.defaultSubStyle, ...(style.allowedSubStyles || [])].find(allowed);
  const sub = styles.find((s) => s.id === subId);
  if (!sub) return null;
  const wanted = [r.keystoneId, ...(r.perks || []), ...ids(reco)].filter(Boolean);
  const primary = main(style).map((row) => wanted.find((id) => row.includes(id)) ?? row[0]);
  // arbre secondaire : deux runes, sur deux lignes différentes, jamais la rune clé
  const rows = main(sub).slice(1); const chosen = new Map();
  for (const id of [...wanted, ...rows.map((row) => row[0])]) {
    const i = rows.findIndex((row) => row.includes(id));
    if (i >= 0 && !chosen.has(i) && chosen.size < 2) chosen.set(i, id);
  }
  const statRows = style.slots.filter((x) => /stat/i.test(x.type || '')).map((x) => x.perks);
  const recoShards = ids(reco).filter(isStat);
  const shards = (statRows.length ? statRows : [[5008], [5008], [5001]]).map((row, i) => [r.shards?.[i], recoShards[i]].find((id) => row.includes(id)) ?? row[0]);
  return { primaryStyleId: style.id, subStyleId: sub.id, selectedPerkIds: [...primary, ...[...chosen].sort(([a], [b]) => a - b).map(([, id]) => id), ...shards] };
}

// Pages conseillées par Riot pour un champion, à son poste habituel.
export async function recommendedPages(lcu, championId, position) {
  const pos = position || await lcu.get(`/lol-perks/v1/recommended-pages-position/champion/${championId}`).catch(() => null) || 'NONE';
  const pages = await lcu.get(`/lol-perks/v1/recommended-pages/champion/${championId}/position/${encodeURIComponent(String(pos).toUpperCase())}/map/${RIFT}`).catch(() => null);
  return Array.isArray(pages) ? pages : [];
}

export async function importRunes(lcu, { championId, name, runes, position }) {
  const [styles, recos] = await Promise.all([lcu.get('/lol-perks/v1/styles'), recommendedPages(lcu, championId, position)]);
  const page = completeRunes(runes, styles || [], recos);
  if (!page) throw new Error('ces runes n\'existent plus dans le jeu');
  const pages = await lcu.get('/lol-perks/v1/pages');
  const mine = (pages || []).filter((p) => p.isDeletable !== false && String(p.name).startsWith(`${PAGE} `));
  if (!mine.length && (await lcu.get('/lol-perks/v1/inventory').catch(() => null))?.canAddCustomPage === false) {
    throw new Error('toutes tes pages de runes sont prises, supprimes-en une dans le client');
  }
  for (const p of mine) await lcu.send('DELETE', `/lol-perks/v1/pages/${p.id}`);
  const made = await lcu.send('POST', '/lol-perks/v1/pages', { name: `${PAGE} ${name}`.slice(0, 24), ...page, current: true });
  if (made?.isValid === false) throw new Error('le client a refusé la page de runes');
  return page;
}

// ---------- ensembles d'objets ----------
// list = [{ championId, name, build, forced, bonusXp }] ; forced = nombre d'objets qui rapportent le bonus de la 1re partie
export function itemSets(list, items = {}) {
  return list.map(({ championId, name, build, forced = 0, bonusXp = 0 }) => {
    const all = (build?.items || []).filter((i) => i.id > 0);
    const main = all.filter((i) => i.legendary !== false || items[i.id]?.boots); // les composants restés dans l'inventaire n'aident pas
    const shown = main.length ? main : all;
    if (!shown.length) return null;
    const first = forced > 0 ? shown.filter((i) => i.legendary !== false).slice(0, forced) : [];
    const rest = shown.filter((i) => !first.includes(i));
    const block = (type, x) => ({ type, hideIfSummonerSpell: '', showIfSummonerSpell: '', items: x.map((i) => ({ id: String(i.id), count: 1 })) });
    return {
      uid: `${UID}${championId}`, title: `${PAGE} : ${name}`, type: 'custom', map: 'any', mode: 'any', sortrank: 0, startedFrom: 'blank',
      associatedChampions: [championId], associatedMaps: [RIFT], preferredItemSlots: [],
      blocks: [...(first.length ? [block(`À finir en premier : +${bonusXp} XP`, first)] : []), ...(rest.length ? [block(first.length ? 'La suite du build' : 'Ton build', rest)] : [])],
    };
  }).filter(Boolean);
}

export async function importItemSets(lcu, sets) {
  const me = await lcu.summoner();
  if (!me?.summonerId) throw new Error('compte LoL introuvable');
  const url = `/lol-item-sets/v1/item-sets/${me.summonerId}/sets`;
  const cur = await lcu.get(url);
  // l'envoi remplace toute la liste : sans la liste actuelle, on n'écrit rien
  if (!Array.isArray(cur?.itemSets)) throw new Error('ensembles d\'objets illisibles');
  const others = cur.itemSets.filter((s) => !String(s.uid || '').startsWith(UID));
  if (!sets.length && others.length === cur.itemSets.length) return;
  await lcu.send('PUT', url, { ...cur, itemSets: [...sets, ...others], timestamp: Date.now() });
}

// ---------- trouver un build (Capsule Technique) ----------
const itemsOf = (st) => [0, 1, 2, 3, 4, 5].map((i) => Number(st?.[`item${i}`]) || 0).filter(Boolean);

// Builds de tous les joueurs croisés dans une partie de l'historique.
export function buildsFromMatch(g) {
  const who = new Map((g?.participantIdentities || []).map((p) => [p.participantId, p.player?.gameName || p.player?.summonerName || null]));
  return (g?.participants || []).map((p) => ({ championId: p.championId, win: !!p.stats?.win, items: itemsOf(p.stats), runes: runesFromStats(p.stats), from: who.get(p.participantId) || null }));
}

async function* recentBuilds(lcu, max = 40) {
  const h = await lcu.get(`/lol-match-history/v1/products/lol/current-summoner/matches?begIndex=0&endIndex=${max - 1}`).catch(() => null);
  const games = (h?.games?.games || []).filter((g) => g.mapId === RIFT && g.gameDuration >= 900);
  for (let i = 0; i < games.length; i += 5) {
    const full = await Promise.all(games.slice(i, i + 5).map((g) => lcu.get(`/lol-match-history/v1/games/${g.gameId}`).catch(() => null)));
    yield full.flatMap(buildsFromMatch);
  }
}

// Objets conseillés par Riot dans les fichiers du jeu. Tous les champions n'en ont pas.
export function riotItems(bin, items = {}) {
  const known = (id) => !Object.keys(items).length || items[id];
  const set = Object.values(bin || {}).find((x) => x?.__type === 'ItemRecommendationOverrideSet');
  const o = (set?.mOverrides || []).find((x) => x.mOverrideContexts?.some((c) => c.mMapID === RIFT && c.mModeNameStringId === 'CLASSIC' && !c.mPosition));
  const out = [];
  for (const r of o?.mRecItemRanges || []) {
    const id = (r.items || []).map((x) => Number(String(x).split('/').pop())).find((x) => x > 0 && known(x) && !out.includes(x));
    if (id) out.push(id);
  }
  return out;
}
async function fetchBin(key) {
  const k = key.toLowerCase();
  const r = await fetch(`https://raw.communitydragon.org/latest/game/data/characters/${k}/${k}.bin.json`, { signal: AbortSignal.timeout(12000) });
  return r.ok ? r.json() : null;
}

// 1) un joueur croisé avec ce champion dans tes dernières parties, 2) les objets conseillés par Riot,
// 3) un champion du même genre croisé récemment. Rend { items, runes, from } ou null.
export async function findBuild(lcu, champ, { champions, items = {}, bin = fetchBin }) {
  const full = (b) => b.items.filter((id) => items[id]?.legendary ?? id >= 3000).length;
  const score = (b) => (b.win ? 3 : 0) + full(b);
  const best = (list) => list.filter((b) => full(b) >= 2).sort((a, b) => score(b) - score(a))[0];
  const seen = [];
  if (lcu) for await (const part of recentBuilds(lcu)) {
    seen.push(...part);
    if (part.some((b) => b.championId === champ.id && b.win && full(b) >= 3)) break;
  }
  const out = (b, from, runes) => ({ items: b.map((id) => ({ id })), runes, from });
  const own = best(seen.filter((b) => b.championId === champ.id));
  if (own) return out(own.items, own.from, own.runes);
  // le build vient d'ailleurs : les runes sont celles que Riot conseille à ce champion
  const reco = lcu ? (await recommendedPages(lcu, champ.id))[0] : null;
  const perks = (reco?.perks || []).map((p) => p.id);
  const runes = reco ? { keystoneId: reco.keystone?.id || perks[0], primaryId: reco.primaryPerkStyleId, subId: reco.secondaryPerkStyleId, perks: perks.filter((id) => !isStat(id)), shards: perks.filter(isStat) } : null;
  const riot = riotItems(await bin(champ.key).catch(() => null), items);
  if (riot.length >= 3) return out(riot, 'Riot', runes);
  const tags = new Map(champions.map((c) => [c.id, c.tags || []]));
  const near = (min) => best(seen.filter((b) => { const t = tags.get(b.championId) || []; return t[0] && t[0] === champ.tags?.[0] && t.filter((x) => champ.tags.includes(x)).length >= min; }));
  const like = near(2) || near(1);
  return like ? out(like.items, champions.find((c) => c.id === like.championId)?.name || null, runes) : null;
}

// Noms des runes dans la langue du client, pour les afficher sur la fiche.
export async function nameRunes(lcu, runes) {
  if (!runes || !lcu) return runes;
  const [perks, styles] = await Promise.all([lcu.get('/lol-perks/v1/perks').catch(() => []), lcu.get('/lol-perks/v1/styles').catch(() => [])]);
  const of = (list, id) => (list || []).find((x) => x.id === id)?.name;
  return { ...runes, keystone: runes.keystone || of(perks, runes.keystoneId), primary: runes.primary || of(styles, runes.primaryId), secondary: runes.secondary || of(styles, runes.subId) };
}
