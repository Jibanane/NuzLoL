// Données des champions et objets : Data Dragon (Riot, en français), mises en cache dans data/.
// Sans Internet, on retombe sur la liste embarquée (champions-fallback.txt).

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const DD = 'https://ddragon.leagueoflegends.com';

async function getJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

export async function loadData(dataDir) {
  await mkdir(dataDir, { recursive: true });
  const cacheFile = path.join(dataDir, 'ddragon-cache.json');
  let cache = null;
  try { cache = JSON.parse(await readFile(cacheFile, 'utf8')); } catch { /* pas de cache */ }
  try {
    const [version] = await getJson(`${DD}/api/versions.json`);
    if (!cache || cache.version !== version || cache.schema !== 3) {
      const ch = await getJson(`${DD}/cdn/${version}/data/fr_FR/champion.json`);
      const it = await getJson(`${DD}/cdn/${version}/data/fr_FR/item.json`);
      cache = {
        schema: 3,
        version,
        champions: Object.values(ch.data).map((c) => ({ key: c.id, id: Number(c.key), name: c.name, title: c.title, tags: c.tags })),
        items: Object.fromEntries(Object.entries(it.data).map(([id, x]) => [id, {
          name: x.name, gold: x.gold?.total || 0,
          legendary: !(x.into || []).length && (x.gold?.total || 0) >= 2000 && !(x.tags || []).includes('Consumable'),
          ...((x.tags || []).includes('Boots') ? { boots: true } : {}),
        }])),
      };
      await writeFile(cacheFile, JSON.stringify(cache));
    }
  } catch { /* hors ligne : cache ou liste embarquée */ }
  if (!cache) {
    const lines = (await readFile(path.join(here, 'champions-fallback.txt'), 'utf8')).trim().split('\n');
    const version = lines.shift();
    cache = { version, items: {}, champions: lines.map((l) => { const [key, id, name, tags] = l.split('|'); return { key, id: Number(id), name, tags: tags.split(',') }; }) };
  }
  return makeCatalog(cache);
}

export function makeCatalog(cache) {
  const byId = new Map(cache.champions.map((c) => [c.id, c.key]));
  return {
    version: cache.version,
    champions: cache.champions,
    items: cache.items,
    names: Object.fromEntries(cache.champions.map((c) => [c.key, c.name])),
    idToKey: (id) => byId.get(Number(id)) || null,
    splash: (key) => `${DD}/cdn/img/champion/splash/${key}_0.jpg`,
    img: (key) => `${DD}/cdn/${cache.version}/img/champion/${key}.png`,
  };
}
