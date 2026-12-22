// L'habillage propre à chaque event : la scène de son panneau, et la bordure en pixel art reprise partout
// (panneau, tutoriel, décision, cinématique, bandeau). Les events sans scène gardent la frise de worlds.js.
import { bossSvg } from '/bosses.js';
import { ico } from '/icons.js';

// une image en pixels : lignes de caractères et palette, comme les sprites
const svg = (rows, pal, attrs = '') => { const w = Math.max(...rows.map((r) => r.length)); return `<svg xmlns="http://www.w3.org/2000/svg" ${attrs} viewBox="0 0 ${w} ${rows.length}" shape-rendering="crispEdges">${rows.map((r, y) => [...r].map((c, x) => (pal[c] ? `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${pal[c]}"/>` : '')).join('')).join('')}</svg>`; };

// ---------- bordures ----------
const EDGE = {
  // stalactites
  ice: [['wwiwwwwiwwwiwwwwwiwwwwiw', 'iwwiwiwwiwwwiwwiwwwiwwwi', 'iiwi.iwi.iwi.iiwi.iwiiwi', '.iw..iwi..i..iiw..iw.iwi', '.iw...i...i...iw...i..w.', '..i...i.......iw...i..i.', '..i...........i.........', '..............i.........'], { w: '#f0f9ff', i: '#7cc4ea' }],
  // guirlande : fanions blancs (Agneau) et noirs (Loup), lampions
  masks: [['s......................s', '.sss................sss.', '..wwwsss........ssskkk..', '..wwwwwwsssssssskkkkkk..', '...www.www.pp.kkk.kkk...', '....w...w.pppp.k...k....', '..........pyyp..........', '..........pyyp..........', '...........pp...........'], { s: '#a78bfa', w: '#f1f5f9', k: '#4c3f8f', p: '#c026d3', y: '#fde68a' }],
  // chaînes
  death: [['.mmmmmm...mmmmmm........', 'mm....mmmmm....mmmmmmmmm', 'm..dd..dddd.dd..dddddd..', 'mm....mmmmm....mmmmmmmmm', '.mmmmmm...mmmmmm........'], { m: '#7c8aa3', d: '#364058' }],
  // auvent rayé
  market: [['aaaaaacccccc', 'aaaaaacccccc', 'aaaaaacccccc', 'aaaaaacccccc', 'bbbbbbdddddd', 'aaaaaacccccc', '.aaaa..cccc.', '..aa....cc..'], { a: '#b91c1c', b: '#8f1515', c: '#fef3c7', d: '#e5d3a0' }],
};
for (const [k, [rows, pal]] of Object.entries(EDGE)) {
  const w = rows[0].length;
  document.documentElement.style.setProperty(`--edge-${k}`, `url("data:image/svg+xml,${encodeURIComponent(svg(rows, pal, `width="${w * 4}" height="${rows.length * 4}"`))}")`);
}
export const hasStage = (type) => !!EDGE[type];
export const edge = (type) => (EDGE[type] ? `<div class="we-edge" aria-hidden="true"></div>` : '');
export const skinOf = (type) => (EDGE[type] ? `skin skin-${type}` : '');

// ---------- scènes ----------
const LAMB = ['..ww.........ww..', '..www.......www..', '..wpww.....wwpw..', '..wpwwwwwwwwwpw..', '...wwwwwwwwwww...', '..wwwwwwwwwwwww..', '..wwbwwwwwwwbww..', '..wwkkkwwwkkkww..', '..wwkbkwwwkbkww..', '..wwwkwwwwwkwww..', '...wwwwwwwwwww...', '...wsswwwwwssw...', '....wwwwkwwww....', '....wwwkkkwww....', '.....wwwkwww.....', '......wwwww......'];
const WOLF = ['.k.............k.', '.kk...........kk.', '.kdk.........kdk.', '.kddk.kkkkk.kddk.', '.kkkkkkkkkkkkkkk.', '..kkkkkkkkkkkkk..', '..kbbbkkkkkbbbk..', '..kkbbbkkkbbbkk..', '..kkkkkkkkkkkkk..', '...kkkkdddkkkk...', '...kkkdddddkkk...', '...kwkkkkkkkwk...', '...kwkwkwkwkwk...', '....kwkwkwkwk....', '....kkkkkkkkk....', '......kkkkk......'];
const FIRE = ['.....y.....', '....yy..y..', '..y.yyy.y..', '..yyywyyy..', '.yyywwwyyy.', '.yywwwwwyy.', '.yywwwwwyy.', '..ywwwwwy..', '.bbbbbbbbb.', 'bbdbbdbbdbb'];

export function stage(type, { w, view, cname, img, esc }) {
  const pl = (n, x) => `${n} ${x}${n > 1 ? 's' : ''}`;
  const face = (k) => `<img src="${img(k)}" alt="">`;
  const next = (i) => i === w.turns.length && w.turns.length < 3;
  if (type === 'ice') {
    const ks = view.facts[0].keys; const t = w.turns;
    const block = [0, 1, 2].map((i) => { const k = ks[i]; return `<li class="${k ? 'full' : 'void'}" style="--i:${i}"><div class="ib">${k ? face(k) : ''}<i></i></div><b>${k ? esc(cname(k)) : i === ks.length ? 'Le prochain' : 'Vide'}</b><small>${k ? 'Pris dans la glace' : i === ks.length && t.length < 2 ? 'Après ta partie' : ''}</small></li>`; }).join('');
    return `<div class="stg stg-ice"><div class="cave"></div><ol class="iblocks">${block}</ol><div class="throne">${bossSvg('ice', t.length >= 2 ? 'here' : '')}<b>Le sacrifice</b><small>${t.length >= 2 ? 'C\'est la dernière partie' : `Encore ${pl(3 - t.length, 'partie')}`}</small></div></div>`;
  }
  if (type === 'masks') {
    const won = w.turns.filter((t) => t.win).length, lost = w.turns.length - won; const own = view.facts.map((f) => f.value === 'Obtenu');
    const mask = (cls, rows, pal, n, name, goal, got) => `<div class="mask ${cls} ${got ? 'got' : ''}" style="--n:${n}">${svg(rows, pal)}<b>${name}</b><small>${got ? 'Déjà obtenu' : `${n} sur 3 ${goal}`}</small></div>`;
    const lamps = [0, 1, 2].map((i) => { const t = w.turns[i]; return `<li class="${t ? (t.win ? 'lamb' : 'wolf') : next(i) ? 'on' : ''}" style="--i:${i}"><span>${t ? face(t.key) : ico('masks')}</span><small>${t ? (t.win ? 'Agneau' : 'Loup') : next(i) ? 'Maintenant' : ''}</small></li>`; }).join('');
    return `<div class="stg stg-masks">${mask('lamb', LAMB, { w: '#f8fafc', p: '#f9a8d4', b: '#60a5fa', k: '#312e5e', s: '#dbeafe' }, won, 'Agneau', 'victoires', own[0])}<div class="feast"><ol>${lamps}</ol><div class="fire">${svg(FIRE, { y: '#a855f7', w: '#f3e8ff', b: '#5b3a26', d: '#3b2417' })}</div></div>${mask('wolf', WOLF, { k: '#2a2454', d: '#443a80', b: '#7dd3fc', w: '#f1f5f9' }, lost, 'Loup', 'défaites', own[1])}</div>`;
  }
  if (type === 'death') {
    const tomb = [0, 1, 2].map((i) => { const t = w.turns[i]; const st = t ? (t.win ? 'saved' : 'lost') : next(i) ? 'on' : ''; return `<li class="${st}" style="--i:${i}"><div class="tomb">${t ? face(t.key) : ico('death')}${st === 'lost' ? '<i></i>' : ''}</div><b>${t ? esc(cname(t.key)) : ['Première âme', 'Deuxième âme', 'Dernière âme'][i]}</b><small>${t ? (t.win ? 'Il reviendra' : 'Exilé pour toujours') : next(i) ? 'C\'est maintenant' : 'À venir'}</small></li>`; }).join('');
    return `<div class="stg stg-death"><div class="gate"><span></span>${bossSvg('death', 'here')}</div><ol class="tombs">${tomb}</ol></div>`;
  }
  // Frog Market : le comptoir et ses trois tours ; l'addition ne se montre qu'au moment de payer
  const won = w.won || [], shiny = view.shiny || {}; const debt = w.ask?.id === 'debt';
  const bill = debt ? `<div class="bill"><h3>L'addition</h3>${won.map((k) => `<p><span>${esc(cname(k))}${shiny[k] ? ' (shiny)' : ''}</span><b>${shiny[k] ? 'offert' : '1 champion'}</b></p>`).join('')}<p class="sum"><span>À payer</span><b>${pl(w.ask.n, 'champion')}</b></p></div>` : '';
  return `<div class="stg stg-market"><div class="moonlit"></div><div class="shop">${bossSvg('market', 'here')}${wheelTurns(w, { view, cname, img, esc })}<div class="counter"></div></div>${bill}</div>`;
}
// les trois tours du Frog Market : gagnés, à prendre (on clique dessus) ou restants
export function wheelTurns(w, { view, cname, img, esc }) {
  const won = w.won || [], shiny = view?.shiny || {}; const open = w.ask?.id === 'market';
  return `<ol class="turns">${[0, 1, 2].map((i) => {
    const k = won[i]; const on = open && i === won.length;
    const disc = k ? `<span class="got" role="button" tabindex="0" data-action="detail" data-key="${esc(k)}" data-tip="info:${esc(cname(k))}${shiny[k] ? ' ✨' : ''}|Clique pour ouvrir sa page."><img src="${img(k)}" alt=""></span>` : on ? '<button class="noglide" data-action="marketOp" data-op="spin" data-wo="spin" aria-label="Tourner la roue"></button>' : '<span></span>';
    return `<li class="${k ? 'spun' : on ? 'on' : open ? '' : 'off'} ${k && shiny[k] ? 'shiny' : ''}" style="--i:${i}">${disc}<small>${k ? esc(cname(k)) : on ? 'Tourner' : ''}</small></li>`;
  }).join('')}</ol>`;
}
// ce que la scène montre déjà n'est pas répété dessous
const KEEP = { ice: [], masks: [], death: ['Peuvent combattre'], market: [] };
export const factsLeft = (type, facts) => (KEEP[type] ? facts.filter((f) => KEEP[type].includes(f.label)) : facts);
