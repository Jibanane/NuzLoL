// Brume noire côté interface : panneau de suivi, tutoriel, cinématiques et section de la console admin.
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

export function createMist({ esc, img, cname, cine, sfx, burst, showWheel, toast, state }) {
  const pic = (k, cls = '', tag = '') => `<span class="mpic ${cls}" data-action="detail" data-key="${esc(k)}"><img src="${img(k)}" alt=""><b>${esc(cname(k))}</b>${tag ? `<small>${esc(tag)}</small>` : ''}</span>`;
  const list = (ks) => { const n = ks.map(cname); return n.length > 1 ? `${n.slice(0, -1).join(', ')} et ${n.at(-1)}` : n[0] || ''; };

  // ---------- panneau de suivi ----------
  // à l'horizon, rien ne s'affiche : c'est au joueur de remarquer la brume
  function panel(run, { compact = false } = {}) {
    const w = run.world; if (w?.type !== 'mist' || w.phase === 'horizon') return '';
    const cs = Object.values(run.champions).filter((c) => c.status === 'team').sort((a, b) => a.link - b.link);
    const bad = cs.filter((c) => c.corrupted);
    const now = w.phase === 'viego' ? 2 : Math.min(1, w.game);
    const steps = ['Partie 1', 'Partie 2', 'World Boss'].map((n, i) => {
      const tr = w.turns[i];
      return `<li class="${i < now ? 'done' : i === now ? 'on' : ''}"><i></i><b>${n}</b>${tr ? `<small class="${tr.win ? 'w' : 'l'}">${tr.win ? 'Victoire' : 'Défaite'}${tr.gain ? ` · +${tr.gain}` : ''}</small>` : i === now ? '<small>maintenant</small>' : ''}</li>`;
    }).join('');
    const title = { mist: 'La montagne est sous la brume', viego: 'World Boss : Viego est sur la montagne' }[w.phase];
    if (compact) return `<div class="mistbar" data-action="goTab" data-t="mountain">${ico('mist')}<b>World Event · Brume noire</b><span>${esc(title)}</span><em>Jauge ${w.gauge}</em></div>`;
    const must = w.choice && w.choice.mode !== 'free' ? (w.choice.mode === 'corrupted' ? bad.map((c) => c.key) : w.choice.keys) : [];
    const cost = (a, b, cls) => `<div class="${cls}"><span>${a}</span><b>${b}</b></div>`;
    const body = w.phase === 'mist'
        ? `<div class="mcosts">${cost('Gagner avec un corrompu', 'Il guérit et gagne un fragment d\'Isolde', 'w')}${cost('Perdre avec un corrompu', 'Il meurt, jauge +1, 2 nouveaux corrompus', 'l')}${cost('Gagner avec un autre', 'Jauge +1, 2 nouveaux corrompus', 'm')}${cost('Perdre avec un autre', 'Il meurt, jauge +2, 2 nouveaux corrompus', 'l')}</div>`
        : `<div class="mviego"><div><b>Dernière partie</b><span>${MODE_TXT[w.choice.mode]}</span></div>${must.length ? `<div class="mpics">${must.map((k) => pic(k, 'bad')).join('')}</div>` : ''}</div>`;
    return `<div class="panel mistpanel ph-${w.phase}"><div class="mhead"><span class="mico">${ico('mist')}</span><div class="grow"><small>World Event</small><h2>Brume noire</h2><span>${esc(title)}</span></div>
        <div class="mgauge g${Math.min(3, w.gauge)}"><small>Jauge de brume</small><b>${w.gauge}</b><div>${Array.from({ length: Math.max(5, w.gauge) }, (_, i) => `<i class="${i < w.gauge ? 'on' : ''}"></i>`).join('')}</div></div>
        <button class="mhelp" data-action="mistTuto" aria-label="Revoir l'explication du World Event" title="Comment ça marche ?">?</button></div>
      <ol class="msteps">${steps}</ol>${body}</div>`;
  }

  // ---------- tutoriel ----------
  // S'ouvre à l'arrivée de la brume, et depuis le bouton « ? » du panneau. La promesse se résout à la fermeture.
  function tuto(run) {
    document.getElementById('weTuto')?._close();
    const bad = Object.values(run?.champions || {}).filter((c) => c.status === 'team' && c.corrupted).map((c) => c.key);
    const cards = (list) => `<div class="wt-cards">${list.map(([cls, t, x]) => `<div class="${cls}"><b>${t}</b><span>${x}</span></div>`).join('')}</div>`;
    const steps = [
      { t: 'World Event : la Brume noire', v: `<div class="wt-ico">${ico('mist')}</div>`, x: 'Viego, le World Boss, s\'empare de la montagne pour 3 parties. Le PC est fermé jusqu\'à son départ.' },
      { t: 'Tes champions corrompus', v: bad.length ? faces(bad, 'bad') : `<div class="wt-ico">${ico('fragment')}</div>`, x: `${bad.length ? `${esc(list(bad))} ${bad.length > 1 ? 'sont corrompus' : 'est corrompu'}. ` : ''}Gagne avec un corrompu pour le guérir. Il reçoit un fragment d'Isolde, qui le sauvera de sa prochaine défaite.` },
      { t: 'La jauge de brume', v: '<div class="wt-gauge"><i class="on"></i><i class="on"></i><i></i><i></i><i></i></div>', x: 'Elle monte quand tu perds, et quand tu joues un champion qui n\'est pas corrompu. Garde-la le plus bas possible.' },
      { t: 'Le World Boss', v: `<div class="wt-ico king">${ico('crown')}</div>`, x: 'Viego débarque pour la 3e partie. Plus la jauge est haute, moins tu choisis ton champion.', c: cards([['w', 'Jauge 0', 'Tu joues qui tu veux'], ['m', 'Jauge 1', 'Un corrompu, au choix'], ['m', 'Jauge 2', 'Un corrompu parmi deux'], ['l', 'Jauge 3 et plus', 'Un corrompu imposé']]) },
      { t: 'La récompense', v: `<div class="wt-ico">${itemIco('ruinedBlade')}</div>`, x: 'Les World Events sont le moyen d\'obtenir des champions légendaires.', c: cards([['w', 'Jauge 0', 'La Lame du roi déchu et un légendaire'], ['m', 'Jauge 1', 'Pareil, mais Viego enlève 1 champion pour 1 partie'], ['l', 'Jauge 2 et plus', 'Rien, et Viego enlève autant de champions que la jauge, pour autant de parties']]) },
    ];
    return new Promise((done) => {
      const m = document.createElement('div'); m.id = 'weTuto'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
      let i = 0;
      const key = (e) => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); };
      const close = () => { removeEventListener('keydown', key); m.remove(); done(); };
      const go = (d) => { if (i + d >= steps.length) return close(); i = Math.max(0, i + d); draw(); };
      const draw = () => {
        const s = steps[i];
        m.innerHTML = `<div class="wt-box"><div class="tstep">${steps.map((_, n) => `<i class="${n === i ? 'on' : n < i ? 'done' : ''}"></i>`).join('')}</div><div class="wt-vis">${s.v}</div><h3>${s.t}</h3><p>${s.x}</p>${s.c || ''}
          <div class="row"><button class="small" data-wt="end">Passer</button><span class="grow"></span>${i ? '<button data-wt="prev">Retour</button>' : ''}<button class="primary" data-wt="next">${i === steps.length - 1 ? 'Compris' : 'Suivant'}</button></div></div>`;
        m.querySelector('[data-wt="next"]').focus({ preventScroll: true });
      };
      m.addEventListener('click', (e) => { const a = e.target.closest('[data-wt]')?.dataset.wt; if (!a) return; sfx.click(); if (a === 'end') close(); else go(a === 'next' ? 1 : -1); });
      addEventListener('keydown', key); m._close = close; draw(); document.body.append(m); m.querySelector('[data-wt="next"]').focus();
    });
  }

  // ---------- étiquettes des cartes ----------
  const badge = (c) => (c.status === 'kidnapped' && c.kidnappedBy === 'viego' ? `<span class="mbadge bad" data-tip="info:Prisonnier de Viego|Il erre, corrompu, sur la montagne. Il revient guéri dans ${pl(c.kidnapLeft, 'partie')}.">${ico('mist')} ${c.kidnapLeft} p.</span>`
    : c.status !== 'dead' && c.corrupted ? `<span class="mbadge bad" data-tip="info:Corrompu|Corrompu par Viego. Gagne une partie avec lui pour le guérir et obtenir un fragment d'Isolde.">${ico('mist')}</span>`
      : c.fragment && c.status !== 'dead' ? `<span class="mbadge frag" data-tip="info:Fragment d'Isolde|Immunisé contre la corruption et les enlèvements. À sa prochaine défaite, le fragment disparaît à sa place.">${ico('fragment')}</span>` : '');

  // ---------- cinématiques ----------
  const scene = (cls, html, ms) => cine(`<div class="mfog"><i></i><i></i><i></i></div><div class="reveal">${html}</div>`, `mist ${cls}`, ms);
  const faces = (ks, cls = '') => `<div class="mfaces">${ks.map((k, i) => `<figure class="${cls}" style="--i:${i}"><img src="${img(k)}" alt=""><figcaption>${esc(cname(k))}</figcaption></figure>`).join('')}</div>`;
  async function onFx(e) {
    if (e.step === 'arrive') { sfx.mist(); await scene('', `<div class="txt">La brume recouvre la montagne</div>${faces(e.keys, 'bad')}<div class="muted">${esc(list(e.keys))} ${e.keys.length > 1 ? 'sont corrompus' : 'est corrompu'} par Viego.</div>`, 4200); await tuto(state()); }
    else if (e.step === 'turn') {
      if (e.healed) { sfx.evolution(); burst({ n: 90, star: true, colors: ['#a7f3d0', '#67e8f9', '#fff'] }); await scene('heal', `${faces([e.key], 'frag')}<div class="txt">${esc(cname(e.key))} est guéri</div><div class="muted">Il porte un fragment d'Isolde : immunisé, et sauvé de sa prochaine défaite.</div>`, 3200); }
      if (e.gain || e.corrupted.length) { sfx.corrupt(); await scene('', `<div class="mbig">${e.gain ? `Jauge +${e.gain}` : `Jauge ${e.gauge}`}</div>${e.corrupted.length ? `${faces(e.corrupted, 'bad')}<div class="muted">${e.corrupted.length > 1 ? 'Nouveaux corrompus' : 'Nouveau corrompu'} : ${esc(list(e.corrupted))}</div>` : `<div class="muted">La jauge de brume est à ${e.gauge}.</div>`}`, 3200); }
    } else if (e.step === 'viego') {
      sfx.viego(); await scene('viego', `<div class="mking">${ico('crown')}</div><div class="mboss">World Boss</div><div class="txt">Viego débarque</div><div class="muted">Jauge de brume : ${e.gauge}. ${MODE_TXT[e.mode]}</div>`, 3400);
      await draw(e);
    } else if (e.step === 'redraw') { toast('Champion imposé banni ou pris', e.keys[0], 'death', `Viego désigne ${list(e.keys)}.`); sfx.warn(); }
    else if (e.step === 'end') await ending(e);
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
    const phase = !w ? 'Pas de brume' : { horizon: 'À l\'horizon (le joueur ne voit rien)', mist: `Sur la montagne · partie ${w.game + 1} sur 3`, viego: 'Viego est là · partie 3 sur 3' }[w.phase];
    const row = (who, label) => `<div class="mdr"><span>${label} <i>${n[who]}</i></span>${g(who, 1, 'Victoire', !n[who])}${g(who, 0, 'Défaite', !n[who])}</div>`;
    return `<section class="mdev"><h4>${ico('mist')} World Event · Brume noire</h4>
      <div class="mdstate"><b>${phase}</b>${w && w.phase !== 'horizon' ? `<span>Jauge <button class="small" data-action="mist" data-op="gauge" data-n="${w.gauge - 1}" ${w.gauge ? '' : 'disabled'}>−</button><b>${w.gauge}</b><button class="small" data-action="mist" data-op="gauge" data-n="${w.gauge + 1}">+</button></span>` : ''}${captives ? `<span>${pl(captives, 'prisonnier')}</span>` : ''}</div>
      <div class="mdl">Aller à</div><div class="row">${b('start', 'Horizon', w ? 'disabled' : '')}${b('arrive', 'Arrivée de la brume', w && w.phase !== 'horizon' ? 'disabled' : '')}${b('viego', w?.phase === 'viego' ? 'Refaire le tirage' : 'Arrivée de Viego')}${b('stop', 'Annuler tout', w ? '' : 'disabled')}</div>
      <div class="mdl">Jouer une partie avec</div>
      ${!w || w.phase === 'horizon' ? `<div class="mdr"><span>N'importe qui</span>${g('any', 1, 'Victoire', !cs.length)}${g('any', 0, 'Défaite', !cs.length)}</div>` : row('corrupted', 'Un corrompu') + row('healthy', 'Un autre') + row('fragment', 'Un porteur de fragment')}
      <div class="mdl">Terminer tout de suite avec une jauge de</div><div class="row">${[0, 1, 2, 3, 4].map((x) => b('end', String(x), `data-n="${x}" title="${esc(mistEnding(x).text)}"`)).join('')}</div>
      <div class="mdl">Champion</div><select id="mistChamp">${cs.map((c) => `<option value="${esc(c.key)}" ${c.key === sel ? 'selected' : ''}>${esc(cname(c.key))}${c.corrupted ? ' · corrompu' : c.fragment ? ' · fragment' : ''}</option>`).join('')}</select>
      <div class="row">${b('corrupt', 'Corrompre / guérir', `data-champ="1" ${w && w.phase !== 'horizon' ? '' : 'disabled'}`)}${b('fragment', 'Donner / retirer un fragment', 'data-champ="1"')}${b('spectre', 'En faire un spectre', `data-champ="1" ${w ? '' : 'disabled'}`)}</div>
      <div class="mdl">Préparer</div><div class="row">${b('fill', 'Remplir l\'équipe')}${b('blade', run?.blade ? 'Désactiver la Lame' : 'Activer la Lame')}${b('free', 'Libérer les prisonniers', captives ? '' : 'disabled')}</div></section>`;
  }
  return { panel, badge, onFx, dev, tuto };
}
