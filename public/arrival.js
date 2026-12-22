// La scène d'un event : il arrive et repart dans la fenêtre de la montagne, avec sa musique (omen.js).
// Le reste de la page s'assombrit et se bloque : ni défilement, ni onglets, ni clavier, jusqu'à la fin.
import { omen } from '/omen.js';

const TIME = { arrive: 8200, boss: 6000, leave: 5600 };

export function createArrival({ mount, view }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)'); let shut = null;
  // Joue la scène et garde la page bloquée derrière les fenêtres qui suivent ; la fonction rendue la libère.
  async function play(type, kind) {
    shut?.();
    const m = document.createElement('div'); m.id = 'weStage'; m.className = `sky-${type}`; m.innerHTML = '<i></i>';
    // les raccourcis du navigateur et de Windows restent permis
    const block = (e) => { if (e.type === 'keydown' && (e.ctrlKey || e.altKey || e.metaKey || /^F\d+$/.test(e.key))) return; e.preventDefault(); e.stopImmediatePropagation(); };
    const EV = ['wheel', 'touchmove', 'keydown']; for (const n of EV) addEventListener(n, block, { capture: true, passive: false });
    const free = () => { for (const n of EV) removeEventListener(n, block, { capture: true }); };
    let closed = false; let vx = null;
    const close = shut = () => { if (closed) return; closed = true; shut = null; free(); vx?.curtain(false); m.classList.add('out'); document.documentElement.classList.remove('ws-on'); setTimeout(async () => { m.remove(); await mount(); }, 400); };
    document.body.append(m);
    try { vx = await mount(); } catch { /* montagne indisponible */ }
    if (!vx || !view()) { close(); return close; }
    view().scrollIntoView({ block: 'center' }); document.documentElement.classList.add('ws-on');
    // le cadre clair suit la fenêtre de la montagne, même si la page se redessine ou change de taille
    const ring = m.firstChild; const follow = () => {
      if (!m.isConnected) return; const r = view()?.getBoundingClientRect();
      if (r) ring.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
      requestAnimationFrame(follow);
    };
    follow(); vx.curtain(true);
    if (!still.matches) {
      const ms = TIME[kind]; omen(type, kind, ms / 1000);
      // si l'onglet se cache, la montagne ne se dessine plus : on n'attend pas pour rien
      await Promise.race([vx.stage(type, kind, ms), new Promise((r) => setTimeout(r, ms + 900))]); vx.finish();
    }
    free(); m.classList.add('done');
    return close;
  }
  return { play };
}
