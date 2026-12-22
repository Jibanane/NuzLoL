// Donner un objet à la main : le site se borde de la couleur de l'objet, qui suit la souris jusqu'au champion choisi.
// Les règles restent dans le moteur : ici, on montre seulement qui peut recevoir l'objet, et pourquoi.
import { itemIco } from '/icons.js';

const COLORS = { candy: '#60a5fa', buildDisc: '#a78bfa', focusSash: '#f87171', luckyEgg: '#fcd34d', scopeLens: '#a78bfa', trueIce: '#7dd3fc', lambMask: '#dbeafe', deathMace: '#a3e635', scythe: '#fb7185', banner: '#ef4444' };
const LIVING = ['team', 'pc', 'pension'];

export function createItemUse({ S, esc, cname, capOf, card, byStatus, api, sfx, toast, go }) {
  let use = null; // { item, to, first, busy } : first = le mort à ramener, pour la Masse
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const it = () => S().items[use.item];

  // ---------- qui peut le recevoir ----------
  const wantsDead = () => use.item === 'lambMask' || (use.item === 'deathMace' && !use.first);
  // { ok, text } : l'effet sur ce champion, ou la raison du refus
  function verdict(c) {
    if (S().itemsLocked) return { text: 'Partie en cours' };
    if (c.fallen) return { text: 'Tombé au combat' };
    if (wantsDead()) return c.exiled ? { text: 'Son âme est exilée' } : { ok: true, text: use.item === 'deathMace' ? 'Le ramener' : 'Il revient à la vie' };
    const lock = S().locks?.[c.key];
    switch (use.item) {
      case 'candy': return c.ice > 0 ? { text: 'Gelé : pas de niveau' } : c.level >= capOf(c) ? { text: 'Niveau maximum' } : { ok: true, text: `Niveau ${c.level} → ${c.level + 1}` };
      case 'buildDisc': return c.build?.items?.length || c.build?.runes ? { text: 'Il a déjà un build' } : { ok: true, text: 'Débloquer son build' };
      case 'trueIce': return c.ice > 0 ? { text: 'Déjà protégé' } : { ok: true, text: 'Survit à 2 défaites' };
      case 'deathMace': return lock ? { text: lock } : { ok: true, text: 'Exiler son âme' };
      case 'banner': return { ok: true, text: 'Le prêter' };
      default: return c.held === use.item ? { text: 'Il en tient déjà un' } : { ok: true, text: c.held ? `Remplace ${S().items[c.held].name}` : 'Le faire tenir' };
    }
  }
  const pool = () => (wantsDead() ? byStatus('dead') : byStatus(LIVING));
  // au moins un champion peut-il recevoir cet objet ?
  function possible(item) { const old = use; use = { item }; const ok = pool().some((c) => verdict(c).ok) && (item !== 'deathMace' || byStatus(LIVING).length > 0); use = old; return ok; }

  const ask = () => {
    if (use.item === 'deathMace') return use.first ? `Quelle âme donner en échange de ${cname(use.first)} ?` : 'Qui veux-tu ramener ?';
    return use.item === 'lambMask' ? 'Qui veux-tu ramener ?' : use.item === 'banner' ? 'Qui veux-tu prêter ?' : 'À qui le donner ?';
  };

  // ---------- l'onglet Équipe pendant le choix ----------
  function view() {
    const box = (title, list) => (list.length ? `<div class="panel"><h2>${title} <span class="count">${list.length}</span></h2><div class="grid team2">${list.map((c) => card(c)).join('')}</div></div>` : '');
    return wantsDead() ? box('Cimetière', byStatus('dead')) : box('Équipe', byStatus('team')) + box('PC', byStatus('pc')) + box('Pension', byStatus('pension'));
  }

  // ---------- contour, barre et objet au bout de la souris ----------
  const el = (id) => document.getElementById(id);
  const pos = { x: innerWidth / 2, y: innerHeight / 2, tx: 0, ty: 0, r: 0 }; let raf = 0; let over = null;
  function draw() {
    const cur = el('useCur'); if (!cur) { raf = 0; return; }
    const dx = pos.tx - pos.x; const k = still ? 1 : 0.32; pos.x += dx * k; pos.y += (pos.ty - pos.y) * k; pos.r += ((still ? 0 : Math.max(-22, Math.min(22, dx * 0.7))) - pos.r) * 0.25;
    cur.style.transform = `translate(${pos.x}px, ${pos.y}px)`; cur.firstElementChild.style.rotate = `${pos.r}deg`;
    raf = requestAnimationFrame(draw);
  }
  function bar() {
    const n = S().run.bag[use.item] || 0;
    el('useBar').innerHTML = `${itemIco(use.item, it().icon)}<div><b>${esc(it().name)}${n > 1 ? ` × ${n}` : ''}</b><span>${esc(ask())}</span></div><button class="small" data-use="cancel">Annuler <kbd>Échap</kbd></button>`;
  }
  function hover(c) {
    if (c === over) return; over?.classList.remove('aim'); over = c;
    const cur = el('useCur'); const v = c && verdict(S().run.champions[c.dataset.key]);
    cur.className = v ? (v.ok ? 'yes' : 'no') : ''; cur.lastElementChild.textContent = v?.text || '';
    if (v?.ok) { c.classList.add('aim'); sfx.hover(); }
  }
  const cardAt = (t) => t.closest?.('#view .card[data-key]') || null;

  function start(item, { to = null, x = innerWidth / 2, y = innerHeight / 2 } = {}) {
    if (use) end();
    use = { item, to, first: null, busy: false }; Object.assign(pos, { x, y, tx: x, ty: y, r: 0 });
    document.body.classList.add('using'); document.body.style.setProperty('--uc', COLORS[item] || '#fde68a');
    document.body.insertAdjacentHTML('beforeend', `<div id="useFrame" aria-hidden="true"><i></i><i></i><i></i><i></i></div><div id="useBar" role="status"></div><div id="useCur" aria-hidden="true"><span>${itemIco(item, it().icon)}</span><em></em></div>`);
    bar(); raf ||= requestAnimationFrame(draw); sfx.open(); go('team'); scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
  }
  function end() {
    use = null; over = null; document.body.classList.remove('using');
    for (const id of ['useFrame', 'useBar', 'useCur']) el(id)?.remove();
  }
  function cancel() { if (!use || use.busy) return; end(); sfx.close(); go('bag'); }

  async function give(c) {
    const champ = S().run.champions[c.dataset.key]; const v = verdict(champ);
    if (use.busy) return;
    if (!v.ok) { sfx.warn(); c.classList.remove('nope'); void c.offsetWidth; c.classList.add('nope'); return; }
    if (use.item === 'deathMace' && !use.first) { use.first = champ.key; sfx.open(); over = null; hover(null); bar(); go('team'); return; }
    use.busy = true; const { item, to, first } = use; const name = it().name;
    // l'objet plonge dans la carte
    const r = c.getBoundingClientRect(); pos.tx = r.left + r.width / 2; pos.ty = r.top + r.height / 2; el('useCur').className = 'drop';
    if (item === 'buildDisc') el('useBar').querySelector('span').textContent = `Recherche d'un build pour ${cname(champ.key)}…`;
    try {
      await Promise.all([api('/api/run/item', { item, key: first || champ.key, key2: first ? champ.key : undefined, to: to || undefined }), new Promise((ok) => setTimeout(ok, still ? 0 : 260))]);
      end(); go('team');
      if (!['lambMask', 'deathMace'].includes(item)) { toast(`${name} pour ${cname(champ.key)}`, champ.key, 'gold', `${item === 'buildDisc' ? 'Son build est sur sa fiche' : v.text}. Ctrl+Z pour annuler (10 s).`); }
    } catch { if (use) { use.busy = false; el('useCur').className = ''; bar(); } } // l'erreur s'affiche déjà
  }

  // après chaque rendu : on marque les cartes, ou on range l'objet s'il n'est plus utilisable
  function paint() {
    if (!use) return;
    const run = S().run; if (!use.busy && (run?.status !== 'active' || !(run.bag[use.item] > 0))) { end(); go('team'); return; }
    document.querySelectorAll('#view .card[data-key]').forEach((c) => { const ok = verdict(run.champions[c.dataset.key]).ok; c.classList.toggle('can', !!ok); c.classList.toggle('cannot', !ok); c.draggable = false; c.tabIndex = 0; });
    if (over && !over.isConnected) { over = null; hover(null); el('useCur').className = ''; el('useCur').lastElementChild.textContent = ''; }
  }

  addEventListener('pointermove', (e) => { if (!use || use.busy) return; pos.tx = e.clientX; pos.ty = e.clientY; el('useCur').classList.toggle('touch', e.pointerType === 'touch'); hover(cardAt(e.target)); });
  // en capture : pendant le choix, cliquer sur une carte donne l'objet au lieu d'ouvrir la fiche
  document.addEventListener('click', (e) => {
    if (!use) return;
    if (e.target.closest('#useBar [data-use]')) { e.stopPropagation(); cancel(); return; }
    const c = cardAt(e.target);
    if (c) { e.stopPropagation(); e.preventDefault(); give(c); } else if (e.target.closest('#tabs button, header [data-action="goTab"]') && !use.busy) end();
  }, true);
  document.addEventListener('contextmenu', (e) => { if (use) { e.preventDefault(); cancel(); } });
  document.addEventListener('keydown', (e) => {
    if (!use) return;
    if (e.key === 'Escape') { e.stopPropagation(); cancel(); } else if ((e.key === 'Enter' || e.key === ' ') && cardAt(e.target)) { e.preventDefault(); give(cardAt(e.target)); }
  }, true);

  return { start, end, paint, view, possible, active: () => !!use };
}
