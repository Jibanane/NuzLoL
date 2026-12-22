// Fenêtre du patchnote : un décor aux couleurs de la version, ses nouveautés sur la crête, puis la liste des changements.
import { PATCHES, VERSION, announce, minor } from '/patches.js';
import { bossSvg, THEMES } from '/bosses.js';
import { ico } from '/icons.js';
import { edge, skinOf } from '/stages.js';

const KEY = 'nuzlol-patch';
// crête de la montagne (repère 1000 × 240) et places où se tiennent les nouveautés, selon leur nombre
const RIDGE = [[0, 210], [90, 198], [170, 192], [260, 195], [350, 177], [430, 181], [520, 164], [600, 167], [700, 149], [790, 153], [880, 134], [940, 146], [1000, 156]];
const SPOTS = { 2: [4, 8], 3: [2, 6, 10], 4: [2, 4, 7, 10], 5: [1, 4, 6, 8, 10] };
const LISTS = [['news', 'Nouveautés', 'star'], ['better', 'Améliorations', 'check'], ['fixes', 'Bugs corrigés', 'tool']];

export function createPatchnote({ esc, sfx, S, calm, onClose }) {
  const $b = () => document.getElementById('patchBtn');
  const seen = () => localStorage.getItem(KEY);
  function button() {
    const b = $b(); b.innerHTML = `${ico('log')}<b>${minor(VERSION)}</b>`; b.classList.toggle('fresh', !!announce(seen()));
    b.dataset.tip = `info:Patchnote|Version ${VERSION}. Clique pour voir ce qui a changé.`; b.setAttribute('aria-label', `Patchnote de la version ${VERSION}`);
  }
  const starOf = (s) => { const w = s.world && S().worlds[s.world]; return w ? { name: w.name, sub: w.small ? w.boss : `${w.boss}, World Boss`, text: w.brief, color: THEMES[s.world].color, art: bossSvg(s.world), quote: s.quote } : { ...s, art: `<span class="pn-coin">${ico(s.ico)}</span>` }; };

  function open() {
    if (document.getElementById('patch')) return;
    localStorage.setItem(KEY, VERSION); button();
    const m = document.createElement('div'); m.id = 'patch'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', 'Patchnote');
    const from = document.activeElement; let i = 0; let star = 0; let over = null;
    const world = () => PATCHES[i].stars[star]?.world;
    const say = (kind) => { const w = world(); if (w && w !== 'mist') sfx.we(w, kind); else if (w) ({ hover: sfx.mistHover, pick: sfx.mistPage })[kind](); else ({ hover: sfx.hover, pick: sfx.click })[kind](); };
    const tell = () => {
      const s = starOf(PATCHES[i].stars[star]);
      m.style.setProperty('--pc', s.color || PATCHES[i].theme.color); const e = m.querySelector('.pn-edge'); e.className = `pn-edge ${world() ? skinOf(world()) : ''}`; e.innerHTML = world() ? edge(world()) : '';
      m.querySelectorAll('.pn-star').forEach((b, n) => { b.classList.toggle('on', n === star); b.setAttribute('aria-pressed', n === star); });
      m.querySelector('.pn-tell').innerHTML = `<h3>${esc(s.name)}</h3>${s.sub ? `<span>${esc(s.sub)}</span>` : ''}<p>${esc(s.text)}${s.quote ? ` <mark>${esc(s.quote)}</mark>` : ''}</p>`;
    };
    const draw = () => {
      const P = PATCHES[i]; const pts = (a) => a.map((p) => p.join(' ')).join(' L'); const spots = SPOTS[P.stars.length]; star = 0;
      m.style.setProperty('--sky1', P.theme.sky[0]); m.style.setProperty('--sky2', P.theme.sky[1]); m.style.setProperty('--land', P.theme.land);
      const older = PATCHES[i + 1], newer = PATCHES[i - 1];
      m.innerHTML = `<div class="pn-box"><div class="pn-hero"><div class="pn-dots" aria-hidden="true"></div><div class="pn-edge"></div>
          <svg viewBox="0 0 1000 240" preserveAspectRatio="none" aria-hidden="true"><path class="far" d="M0 170 L130 120 L240 150 L390 84 L500 118 L650 58 L760 96 L900 30 L1000 80 L1000 240 L0 240Z"/><path class="near" d="M${pts(RIDGE)} L1000 240 L0 240Z"/><path class="line" d="M${pts(RIDGE)}"/></svg>
          <div class="pn-title"><span>Version ${esc(i ? minor(P.version) : P.version)}</span><h2>${esc(P.name)}</h2><time>${esc(P.date)}</time></div>
          ${P.stars.map((s, n) => { const [x, y] = RIDGE[spots[n]]; const d = starOf(s); return `<button class="pn-star" data-star="${n}" style="left:${x / 10}%;top:${(y / 240) * 100}%;--c:${d.color || P.theme.color};--n:${n}" aria-label="${esc(d.name)}">${d.art}</button>`; }).join('')}
          <button class="pn-x" data-pn="close" aria-label="Fermer">${ico('close')}</button></div>
        <div class="pn-tell" aria-live="polite"></div>
        <div class="pn-lists">${LISTS.filter(([k]) => P[k].length).map(([k, name, icon]) => `<section class="${k}"><h4>${ico(icon)}${name}</h4><ul>${P[k].map((x) => `<li>${esc(x.text || x)}${x.in ? `<em>${esc(x.in)}</em>` : ''}</li>`).join('')}</ul></section>`).join('')}</div>
        <div class="pn-foot">${older ? `<button class="small" data-pn="older">← Voir la ${minor(older.version)}</button>` : ''}${newer ? `<button class="small" data-pn="newer">Revenir à la ${minor(newer.version)} →</button>` : ''}<span class="grow"></span><button class="primary" data-pn="close">${i ? 'Fermer' : 'C\'est parti !'}</button></div></div>`;
      tell();
    };
    const turn = (d) => {
      if (!PATCHES[i + d] || m.classList.contains('turn')) return;
      m.classList.add('turn'); sfx.open();
      setTimeout(() => { i += d; draw(); m.classList.remove('turn'); m.querySelector(`[data-pn="${d > 0 ? 'older' : 'newer'}"], [data-pn="${d > 0 ? 'newer' : 'older'}"]`)?.focus({ preventScroll: true }); }, 180);
    };
    const pick = (n, kind) => { if (n === star) return; star = n; tell(); say(kind); };
    const close = () => {
      if (m.classList.contains('out')) return;
      removeEventListener('keydown', key, true); sfx.close(); m.classList.add('out');
      setTimeout(() => { m.remove(); from?.focus?.({ preventScroll: true }); onClose(); }, 260);
    };
    const key = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === 'ArrowLeft') turn(1); else if (e.key === 'ArrowRight') turn(-1);
      else if (e.key === 'Tab') { // le focus reste dans la fenêtre
        const f = [...m.querySelectorAll('button')]; const at = f.indexOf(document.activeElement);
        if (at < 0 || (e.shiftKey ? at === 0 : at === f.length - 1)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
      }
    };
    m.addEventListener('click', (e) => {
      if (e.target === m) return close();
      const s = e.target.closest('[data-star]'); if (s) { star = +s.dataset.star; tell(); return say('pick'); }
      const a = e.target.closest('[data-pn]')?.dataset.pn; if (a === 'close') close(); else if (a) turn(a === 'older' ? 1 : -1);
    });
    m.addEventListener('pointerover', (e) => {
      const h = e.target.closest('[data-star], [data-pn], .pn-lists li'); if (h === over) return; over = h; if (!h) return;
      if (h.dataset.star && +h.dataset.star !== star) pick(+h.dataset.star, 'hover'); else sfx.hover();
    });
    m.addEventListener('focusin', (e) => { const s = e.target.closest('[data-star]'); if (s) pick(+s.dataset.star, 'hover'); });
    addEventListener('keydown', key, true); draw(); document.body.append(m); sfx.badge();
    m.querySelector('.pn-foot .primary').focus({ preventScroll: true });
  }

  // Ouverture automatique : seulement quand plus rien ne s'affiche ni n'attend de s'afficher depuis 2 secondes.
  let quiet = 0;
  const watch = setInterval(() => {
    if (announce(seen()) !== 'open') { clearInterval(watch); return; }
    quiet = calm() ? quiet + 1 : 0;
    if (quiet >= 5) { clearInterval(watch); open(); }
  }, 400);
  button();
  return { open };
}
