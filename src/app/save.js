// Lecture et écriture d'une sauvegarde sans jamais perdre la run : écriture à côté puis remplacement,
// copie de la version précédente (.bak), et un fichier abîmé est mis de côté au lieu d'être écrasé.
import { readFile, writeFile, rename, mkdir, copyFile } from 'node:fs/promises';
import path from 'node:path';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// null : pas de fichier ; undefined : fichier illisible (vide, coupé…). Un fichier bloqué est réessayé, puis lève une erreur.
async function load(file) {
  for (let i = 0; ; i++) {
    try {
      const d = JSON.parse(await readFile(file, 'utf8'));
      return d && typeof d === 'object' && !Array.isArray(d) ? d : undefined;
    } catch (e) {
      if (e.code === 'ENOENT') return null;
      if (e instanceof SyntaxError) return undefined;
      if (i >= 4) throw e;
      await sleep(400);
    }
  }
}

export async function readSave(file) {
  const data = await load(file);
  if (data) return { data, notice: null };
  if (data === null) return { data: null, notice: null }; // premier lancement
  const bak = await load(file + '.bak');
  const aside = `${file}.abimee-${Date.now()}`; await copyFile(file, aside);
  const kept = ` Le fichier abîmé est gardé dans data/${path.basename(aside)}.`;
  if (!bak) return { data: null, notice: `Ta sauvegarde était illisible et il n'y avait pas de copie de secours.${kept}` };
  await copyFile(file + '.bak', file);
  return { data: bak, notice: `Ta sauvegarde était illisible : NuzLoL a repris la copie de secours, faite juste avant ta dernière action.${kept}` };
}

export async function writeSave(file, text) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file + '.tmp', text, { flush: true }); // sur le disque avant de remplacer l'ancienne
  await copyFile(file, file + '.bak').catch((e) => { if (e.code !== 'ENOENT') throw e; });
  await rename(file + '.tmp', file);
}
