// Champion gagné à la roue : le moteur l'ajoute tout de suite, mais l'écran ne doit le montrer qu'une fois
// la roue arrêtée. De même, le champion tombé pendant la partie reste debout jusque-là. On garde le dernier état reçu, et on en retire les champions encore « voilés ».
const veiled = new Map(); // champion gagné -> champion tombé (ou null)
let raw = null;

export const wheelWins = (effects) => effects.filter((e) => e.type === 'wheelSpun' && effects.some((x) => x.type === 'capture' && x.key === e.result)).map((e) => e.result);
export const fallenOf = (effects) => effects.find((e) => e.type === 'death' && e.afterWheel)?.key || null;
export const veil = (key, fallen = null) => veiled.set(key, fallen);
export const unveil = (key) => veiled.delete(key);
// état à afficher ; sans argument, relit le dernier reçu (après un unveil)
export function view(data = raw) {
  raw = data; const s = JSON.parse(raw); const run = s.run;
  const standing = [...(run?.pending?.wheels || []).map((w) => w.fallen?.key), ...veiled.values()].filter(Boolean);
  for (const k of standing) {
    const c = run?.champions[k]; if (c?.status !== 'dead') continue;
    c.status = 'team'; c.fallen = true;
    run.log = run.log?.filter((x) => !(x.type === 'death' && x.data?.key === k));
  }
  if (run) for (const k of veiled.keys()) {
    delete run.champions[k];
    run.log = run.log?.filter((x) => !(x.type === 'capture' && x.key === k));
    if (run.world?.won) run.world.won = run.world.won.filter((x) => x !== k);
    if (s.dex?.[k]?.runs?.length <= 1) delete s.dex[k]; // jamais eu avant : le Pokédex attend aussi
  }
  return s;
}
