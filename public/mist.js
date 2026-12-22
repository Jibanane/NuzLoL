// Brume noire côté interface : panneau de suivi, cinématiques et section de la console admin.
import { ico, itemIco } from '/icons.js';

const MODE_TXT = {
  free: 'Jauge à 0 : joue le champion que tu veux, ce n\'est pas une esquive.',
  corrupted: 'Tu dois jouer un champion corrompu, au choix.',
  duel: 'La roue a désigné deux corrompus : joue l\'un des deux.',
  forced: 'La roue t\'impose ce corrompu.',
};
const pl = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
// ce qui arrive si l'événement se termine avec cette jauge
export function mistEnding(g) {
  if (g === 0) return { cls: 'win', title: 'Viego est repoussé', text: 'Lame du roi déchu, un champion légendaire, et les fragments d\'Isolde restent.' };
  if (g === 1) return { cls: 'mid', title: 'Viego est repoussé de justesse', text: 'Lame du roi déchu et un champion légendaire, mais les fragments disparaissent et 1 champion est enlevé pour 1 partie.' };
  return { cls: 'lose', title: 'Viego l\'emporte', text: `Aucune récompense, les fragments disparaissent et ${g} champions sont enlevés pour ${g} parties. Les porteurs de fragment sont protégés, et il t'en reste toujours au moins un.` };
}

export function createMist({ esc, img, cname, cine, sfx, burst, showWheel, toast, wait }) {
  const pic = (k, cls = '', tag = '') => `<span class="mpic ${cls}" data-action="detail" data-key="${esc(k)}"><img src="${img(k)}" alt=""><b>${esc(cname(k))}</b>${tag ? `<small>${esc(tag)}</small>` : ''}</span>`;
  const list = (ks) => { const n = ks.map(cname); return n.length > 1 ? `${n.slice(0, -1).join(', ')} et ${n.at(-1)}` : n[0] || ''; };

  // ---------- panneau de suivi ----------
  function panel(run, { compact = false } = {}) {
    const w = run.world; if (w?.type !== 'mist') return '';
    const cs = Object.values(run.champions).filter((c) => c.status === 'team').sort((a, b) => a.link - b.link);
    const bad = cs.filter((c) => c.corrupted), frag = cs.filter((c) => c.fragment), ghosts = Object.values(run.champions).filter((c) => c.spectre);
    const now = w.phase === 'horizon' ? 0 : w.phase === 'viego' ? 3 : 1 + Math.min(1, w.game);
    const steps = ['Horizon', 'Partie 1', 'Partie 2', 'Viego'].map((n, i) => {
      const tr = w.phase !== 'horizon' && i > 0 ? w.turns[i - 1] : null;
      return `<li class="${i < now ? 'done' : i === now ? 'on' : ''}"><i></i><b>${n}</b>${tr ? `<small class="${tr.win ? 'w' : 'l'}">${tr.win ? 'Victoire' : 'Défaite'}${tr.gain ? ` · +${tr.gain}` : ''}</small>` : i === now ? '<small>maintenant</small>' : ''}</li>`;
    }).join('');
    const title = { horizon: 'La brume approche', mist: 'La montagne est sous la brume', viego: 'Viego est sur la montagne' }[w.phase];
    if (compact) return `<div class="mistbar" data-action="goTab" data-t="mountain">${ico('mist')}<b>Brume noire</b><span>${esc(title)}</span>${w.phase === 'horizon' ? '' : `<em>Jauge ${w.gauge}</em>`}</div>`;
    const end = mistEnding(w.gauge);
    const must = w.choice && w.choice.mode !== 'free' ? (w.choice.mode === 'corrupted' ? bad.map((c) => c.key) : w.choice.keys) : [];
    const cost = (a, b, cls) => `<div class="${cls}"><span>${a}</span><b>${b}</b></div>`;
    const body = w.phase === 'horizon'
      ? '<p class="mlead">Le <b>PC est ouvert jusqu\'à ta prochaine partie</b>. Ensuite, la brume recouvre la montagne, Viego corrompt 2 champions de ton équipe et le PC reste fermé jusqu\'à son départ.</p>'
      : w.phase === 'mist'
        ? `<div class="mcosts">${cost('Gagner avec un corrompu', 'Il guérit et gagne un fragment d\'Isolde', 'w')}${cost('Perdre avec un corrompu', 'Il meurt, jauge +1, 2 nouveaux corrompus', 'l')}${cost('Gagner avec un autre', 'Jauge +1, 2 nouveaux corrompus', 'm')}${cost('Perdre avec un autre', 'Il meurt, jauge +2, 2 nouveaux corrompus', 'l')}</div>`
        : `<div class="mviego"><div><b>Dernière partie</b><span>${MODE_TXT[w.choice.mode]}</span></div>${must.length ? `<div class="mpics">${must.map((k) => pic(k, 'bad')).join('')}</div>` : ''}</div>`;
    return `<div class="panel mistpanel ph-${w.phase}"><div class="mhead"><span class="mico">${ico('mist')}</span><div class="grow"><small>Événement mondial</small><h2>Brume noire</h2><span>${esc(title)}</span></div>
        ${w.phase === 'horizon' ? '' : `<div class="mgauge g${Math.min(3, w.gauge)}"><small>Jauge de brume</small><b>${w.gauge}</b><div>${Array.from({ length: Math.max(5, w.gauge) }, (_, i) => `<i class="${i < w.gauge ? 'on' : ''}"></i>`).join('')}</div></div>`}</div>
      <ol class="msteps">${steps}</ol>${body}
      ${w.phase === 'horizon' ? '' : `<div class="mrow">
        <div><h4>Corrompus</h4><div class="mpics">${bad.map((c) => pic(c.key, 'bad')).join('') || '<span class="muted small">Aucun</span>'}</div></div>
        <div><h4>Fragments d'Isolde</h4><div class="mpics">${frag.map((c) => pic(c.key, 'frag')).join('') || '<span class="muted small">Aucun</span>'}</div></div>
        ${ghosts.length ? `<div><h4>Spectres</h4><div class="mpics">${ghosts.map((c) => pic(c.key, 'ghost')).join('')}</div></div>` : ''}</div>
      <div class="mend ${end.cls}"><small>Si Viego repart à ${w.gauge}</small><b>${end.title}</b><span>${end.text}</span></div>`}</div>`;
  }

  // ---------- étiquettes des cartes ----------
  const badge = (c) => (c.status === 'kidnapped' && c.kidnappedBy === 'viego' ? `<span class="mbadge bad" data-tip="info:Prisonnier de Viego|Il erre, corrompu, sur la montagne. Il revient guéri dans ${pl(c.kidnapLeft, 'partie')}.">${ico('mist')} ${c.kidnapLeft} p.</span>`
    : c.status !== 'dead' && c.corrupted ? `<span class="mbadge bad" data-tip="info:Corrompu|Corrompu par Viego. Gagne une partie avec lui pour le guérir et obtenir un fragment d'Isolde.">${ico('mist')}</span>`
      : c.fragment && c.status !== 'dead' ? `<span class="mbadge frag" data-tip="info:Fragment d'Isolde|Immunisé contre la corruption et les enlèvements. À sa prochaine défaite, le fragment disparaît à sa place.">${ico('fragment')}</span>` : '');

  // ---------- cinématiques ----------
  const scene = (cls, html, ms) => cine(`<div class="mfog"><i></i><i></i><i></i></div><div class="reveal">${html}</div>`, `mist ${cls}`, ms);
  const faces = (ks, cls = '') => `<div class="mfaces">${ks.map((k, i) => `<figure class="${cls}" style="--i:${i}"><img src="${img(k)}" alt=""><figcaption>${esc(cname(k))}</figcaption></figure>`).join('')}</div>`;
  async function onFx(e, state) {
    if (e.step === 'horizon') { sfx.mist(); await scene('horizon', '<div class="txt">Une brume noire se lève…</div><div class="muted">Le PC est ouvert jusqu\'à ta prochaine partie. Après, il sera trop tard.</div>', 3600); }
    else if (e.step === 'arrive') { sfx.mist(); await scene('', `<div class="txt">La brume recouvre la montagne</div>${faces(e.keys, 'bad')}<div class="muted">${esc(list(e.keys))} ${e.keys.length > 1 ? 'sont corrompus' : 'est corrompu'} par Viego.</div>`, 4200); }
    else if (e.step === 'turn') {
      if (e.healed) { sfx.evolution(); burst({ n: 90, star: true, colors: ['#a7f3d0', '#67e8f9', '#fff'] }); await scene('heal', `${faces([e.key], 'frag')}<div class="txt">${esc(cname(e.key))} est guéri</div><div class="muted">Il porte un fragment d'Isolde : immunisé, et sauvé de sa prochaine défaite.</div>`, 3200); }
      if (e.gain || e.corrupted.length) { sfx.corrupt(); await scene('', `<div class="mbig">${e.gain ? `Jauge +${e.gain}` : `Jauge ${e.gauge}`}</div>${e.corrupted.length ? `${faces(e.corrupted, 'bad')}<div class="muted">${e.corrupted.length > 1 ? 'Nouveaux corrompus' : 'Nouveau corrompu'} : ${esc(list(e.corrupted))}</div>` : `<div class="muted">La jauge de brume est à ${e.gauge}.</div>`}`, 3200); }
    } else if (e.step === 'viego') {
      sfx.viego(); await scene('viego', `<div class="mking">${ico('crown')}</div><div class="txt">Viego débarque</div><div class="muted">Jauge de brume : ${e.gauge}. ${MODE_TXT[e.mode]}</div>`, 3400);
      await draw(e);
    } else if (e.step === 'redraw') { toast('Champion imposé banni ou pris', e.keys[0], 'death', `Viego désigne ${list(e.keys)}.`); sfx.warn(); }
    else if (e.step === 'end') await ending(e, state);
    else if (e.step === 'empty') toast('La brume se lève', null, '', 'Plus personne à corrompre. Le PC est ouvert pour refaire ton équipe.');
  }
  // jauge 2 et plus : la roue désigne les corrompus
  async function draw(e) {
    if (!['duel', 'forced'].includes(e.mode)) return;
    let pool = e.pool;
    for (const [i, k] of e.keys.entries()) {
      if (pool.length > 1) await showWheel(pool.map((key) => ({ key, weight: 1 })), k, { title: 'La roue de Viego', sub: e.mode === 'duel' ? `Corrompu ${i + 1} sur 2 : tu choisiras entre les deux` : 'Il joue la dernière partie, pas de choix', label: e.mode === 'duel' ? 'Désigné par Viego' : 'Imposé par Viego' });
      pool = pool.filter((x) => x !== k);
    }
  }
  async function ending(e) {
    const end = mistEnding(e.gauge);
    if (e.gauge <= 1) { sfx.shinyCapture(); burst({ n: 180, star: true, colors: ['#a7f3d0', '#f5c542', '#fff'] }); } else sfx.viego();
    await scene(`end ${end.cls}`, `<div class="txt">${end.title}</div><div class="muted">Jauge finale : ${e.gauge}. La brume se lève, ton équipe est guérie.</div>
      ${e.blade ? `<div class="rcards"><div class="rcard" style="animation-delay:.6s">${itemIco('ruinedBlade')}<b>Lame du roi déchu</b><span>dans ton sac</span></div>${e.item ? `<div class="rcard" style="animation-delay:.9s">${itemIco(e.item)}<b>Honor Ball</b><span>tous les légendaires sont déjà passés chez toi</span></div>` : ''}${e.fragments.length ? `<div class="rcard" style="animation-delay:1.1s">${ico('fragment')}<b>${pl(e.fragments.length, 'fragment')}</b><span>${esc(list(e.fragments))}</span></div>` : ''}</div>` : ''}
      ${e.kidnapped.length ? `${faces(e.kidnapped, 'bad')}<div class="muted">${esc(list(e.kidnapped))} ${e.kidnapped.length > 1 ? 'sont enlevés' : 'est enlevé'} pour ${pl(e.games, 'partie')}.</div>` : ''}`, 4800);
  }

  // ---------- console admin ----------
  function dev(S, sel) {
    const run = S.run; const w = run?.world; const b = (op, label, extra = '') => `<button class="small" data-action="mist" data-op="${op}" ${extra}>${label}</button>`;
    const g = (who, win, label, off) => `<button class="small ${win ? 'ok' : 'ko'}" data-action="mistGame" data-who="${who}" data-win="${win}" ${off ? 'disabled' : ''}>${label}</button>`;
    const cs = run ? Object.values(run.champions).filter((c) => c.status === 'team').sort((x, y) => x.link - y.link) : [];
    const n = { corrupted: cs.filter((c) => c.corrupted).length, fragment: cs.filter((c) => c.fragment).length }; n.healthy = cs.length - n.corrupted - n.fragment;
    const captives = run ? Object.values(run.champions).filter((c) => c.kidnappedBy === 'viego').length : 0;
    const phase = !w ? 'Pas de brume' : { horizon: 'À l\'horizon', mist: `Sur la montagne · partie ${w.game + 1} sur 3`, viego: 'Viego est là · partie 3 sur 3' }[w.phase];
    const row = (who, label) => `<div class="mdr"><span>${label} <i>${n[who]}</i></span>${g(who, 1, 'Victoire', !n[who])}${g(who, 0, 'Défaite', !n[who])}</div>`;
    return `<section class="mdev"><h4>${ico('mist')} Brume noire</h4>
      <div class="mdstate"><b>${phase}</b>${w && w.phase !== 'horizon' ? `<span>Jauge <button class="small" data-action="mist" data-op="gauge" data-n="${w.gauge - 1}" ${w.gauge ? '' : 'disabled'}>−</button><b>${w.gauge}</b><button class="small" data-action="mist" data-op="gauge" data-n="${w.gauge + 1}">+</button></span>` : ''}${captives ? `<span>${pl(captives, 'prisonnier')}</span>` : ''}</div>
      <div class="mdl">Aller à</div><div class="row">${b('start', 'Horizon', w ? 'disabled' : '')}${b('arrive', 'Arrivée de la brume', w && w.phase !== 'horizon' ? 'disabled' : '')}${b('viego', w?.phase === 'viego' ? 'Refaire le tirage' : 'Arrivée de Viego')}${b('stop', 'Annuler tout', w ? '' : 'disabled')}</div>
      <div class="mdl">Jouer une partie avec</div>
      ${!w || w.phase === 'horizon' ? `<div class="mdr"><span>N'importe qui</span>${g('any', 1, 'Victoire', !cs.length)}${g('any', 0, 'Défaite', !cs.length)}</div>` : row('corrupted', 'Un corrompu') + row('healthy', 'Un autre') + row('fragment', 'Un porteur de fragment')}
      <div class="mdl">Terminer tout de suite avec une jauge de</div><div class="row">${[0, 1, 2, 3, 4].map((x) => b('end', String(x), `data-n="${x}" title="${esc(mistEnding(x).text)}"`)).join('')}</div>
      <div class="mdl">Champion</div><select id="mistChamp">${cs.map((c) => `<option value="${esc(c.key)}" ${c.key === sel ? 'selected' : ''}>${esc(cname(c.key))}${c.corrupted ? ' · corrompu' : c.fragment ? ' · fragment' : ''}</option>`).join('')}</select>
      <div class="row">${b('corrupt', 'Corrompre / guérir', `data-champ="1" ${w && w.phase !== 'horizon' ? '' : 'disabled'}`)}${b('fragment', 'Donner / retirer un fragment', 'data-champ="1"')}${b('spectre', 'En faire un spectre', `data-champ="1" ${w ? '' : 'disabled'}`)}</div>
      <div class="mdl">Préparer</div><div class="row">${b('fill', 'Remplir l\'équipe')}${b('blade', run?.blade ? 'Désactiver la Lame' : 'Activer la Lame')}${b('free', 'Libérer les prisonniers', captives ? '' : 'disabled')}</div></section>`;
  }
  return { panel, badge, onFx, dev };
}
