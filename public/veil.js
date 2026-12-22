// Champion gagné à la roue : le moteur l'ajoute tout de suite, mais l'écran ne doit le montrer qu'une fois
// la roue arrêtée. On garde le dernier état reçu, et on en retire les champions encore « voilés ».
const veiled = new Set();
let raw = null;

export const wheelWins = (effects) => effects.filter((e) => e.type === 'wheelSpun' && effects.some((x) => x.type === 'capture' && x.key === e.result)).map((e) => e.result);
export const veil = (key) => veiled.add(key);
export const unveil = (key) => veiled.delete(key);
// état à afficher ; sans argument, relit le dernier reçu (après un unveil)
export function view(data = raw) {
  raw = data; const s = JSON.parse(raw); const run = s.run;
  if (run) for (const k of veiled) {
    delete run.champions[k];
    run.log = run.log?.filter((x) => !(x.type === 'capture' && x.key === k));
    if (run.world?.won) run.world.won = run.world.won.filter((x) => x !== k);
    if (s.dex?.[k]?.runs?.length <= 1) delete s.dex[k]; // jamais eu avant : le Pokédex attend aussi
  }
  return s;
}
