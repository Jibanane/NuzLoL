// La scène d'un event : la montagne en plein écran, où il arrive puis d'où il repart, avec sa musique (omen.js).
// Rien d'autre ne s'affiche pendant ce temps. Clic, Échap ou Espace : on saute à la fin.
import { omen } from '/omen.js';

const TIME = { arrive: 8200, boss: 6000, leave: 5600 };

export function createArrival({ mount }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)'); let shut = null;
  // Joue la scène et la laisse ouverte derrière les fenêtres qui suivent ; la fonction rendue la referme.
  async function play(type, kind) {
    shut?.();
    const m = document.createElement('div'); m.id = 'weStage'; m.className = `sky-${type}`; m.innerHTML = '<div class="ws-view"></div><i></i><i></i><small>Clique pour passer</small>';
    document.body.append(m); document.documentElement.classList.add('ws-on');
    const vx = await mount(); // la montagne quitte sa page pour la scène
    let closed = false;
    const close = shut = () => { if (closed) return; closed = true; shut = null; vx?.curtain(false); m.classList.add('out'); document.documentElement.classList.remove('ws-on'); setTimeout(async () => { m.remove(); await mount(); }, 600); };
    if (!vx) { close(); return close; }
    vx.curtain(true); if (still.matches) return close;
    const ms = TIME[kind]; const hush = omen(type, kind, ms / 1000);
    const skip = (e) => { if (e.type === 'keydown' && !['Escape', ' ', 'Enter'].includes(e.key)) return; e.preventDefault(); e.stopPropagation(); hush(0.5); vx.finish(); };
    m.addEventListener('click', skip); addEventListener('keydown', skip, true);
    // si l'onglet se cache, la montagne ne se dessine plus : on n'attend pas pour rien
    await Promise.race([vx.stage(type, kind, ms), new Promise((r) => setTimeout(r, ms + 900))]); vx.finish();
    m.removeEventListener('click', skip); removeEventListener('keydown', skip, true); m.classList.add('done');
    return close;
  }
  return { play };
}
