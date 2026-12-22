// World Events côté interface : panneau, tutoriel, décisions, cinématiques, étiquettes et console admin.
// Les textes des events viennent de src/engine/worlds-info.js et du moteur : ici, seulement la mise en scène.
// La Brume noire garde son propre panneau (mist.js) ; tous les autres events passent par ce fichier.
import { ico, itemIco } from '/icons.js';
import { bossSvg, THEMES } from '/bosses.js';
import { tutoWindow, FOG } from '/mist.js';
import { voiceline } from '/voice.js';
import { stage, factsLeft, hasStage, edge, skinOf, wheelTurns } from '/stages.js';

const pl = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
// l'effet qui fait entrer un event en scène
export const isFirst = (e, run) => e.step === 'arrive' || !!e.first || (e.step === 'ask' && run?.world?.turns?.length === 0 && e.tone === 'boss' && e.world !== 'death' && !(e.keys || []).length);
export const isWorld = (w) => !!w && w.type !== 'mist' && w.phase !== 'horizon';
// l'avertissement de Tahm Kench : il prévient, sans dire ce que ça coûte
const PRICE = '<p class="wprice"><mark>Tout a un prix.</mark></p>';
// la crête de la frise, comme pour la Brume noire ; les étapes s'y répartissent
const RIDGE = [[0, 222], [70, 206], [140, 196], [215, 204], [300, 176], [395, 182], [480, 158], [560, 168], [660, 130], [745, 138], [835, 112], [905, 140], [1000, 172]];
const STOPS = [2, 6, 10];
const NIGHTS = { ice: ['Premier froid', 'Deuxième froid', 'Le sacrifice'], masks: ['Première danse', 'Deuxième danse', 'Dernière danse'], death: ['Première âme', 'Deuxième âme', 'Dernière âme'], list: ['Premier nom', 'Deuxième nom', 'Dernier nom'], scythe: ['Première moisson', 'Deuxième moisson', 'Le verdict'], sun: ['Premier cran', 'Deuxième cran', 'La Transcendance'], time: ['Première heure', 'Deuxième heure', 'Troisième heure'], conquest: ['Premier assaut', 'Deuxième assaut', 'Dernier assaut'] };

export function createWorlds({ esc, img, cname, champId, cine, sfx, burst, toast, api, S, play, visit }) {
  const info = (type) => S().worlds[type];
  const vars = (type) => `--wc:${THEMES[type].color}`;
  // petit event (Le Marché) : même mise en scène, mais il ne s'appelle ni World Event ni World Boss
  const label = (type) => (info(type).small ? 'Event' : 'World Event'); const chief = (type) => (info(type).small ? info(type).boss : `${info(type).boss}, World Boss`);
  const own = (type) => ({ ...sfx, ...Object.fromEntries([['mistPage', 'page'], ['mistHover', 'hover'], ['mistClose', 'close'], ['click', 'pick']].map(([a, b]) => [a, () => sfx.we(type, b)])) }); // les sons de cet event
  // ses succès, avec l'explication au survol
  const trophies = (type) => { const got = S().run?.achievements || {}; const l = (S().achievements || []).filter((a) => a.world === type); return l.length ? `<div class="wach">${l.map((a) => `<span class="${got[a.id] ? 'got' : ''}" tabindex="0" data-mtip="we" data-tip="ach:${a.id}">${ico('trophy')}${esc(a.name)}</span>`).join('')}</div>` : ''; };
  const pic = (k, cls = '', tag = '') => `<span class="mpic ${cls}" data-action="detail" data-key="${esc(k)}"><img src="${img(k)}" alt=""><b>${esc(cname(k))}</b>${tag ? `<small>${esc(tag)}</small>` : ''}</span>`;
  const faces = (ks) => `<div class="mfaces">${ks.slice(0, 6).map((k, i) => `<figure style="--i:${i}"><img src="${img(k)}" alt=""><figcaption>${esc(cname(k))}</figcaption></figure>`).join('')}</div>`;

  // ---------- panneau de suivi ----------
  function trail(w, view) {
    const names = view.steps || NIGHTS[w.type]; const market = !!view.steps;
    const now = market ? view.step : Math.min(2, w.turns.length); const done = !market && w.turns.length >= 3;
    const pts = (a) => a.map((p) => p.join(' ')).join(' L');
    const nodes = names.map((n, i) => {
      const [x, y] = RIDGE[STOPS[i]]; const t = market ? null : w.turns[i]; const st = t ? (t.win ? 'won' : 'lost') : i === now && !done ? 'on' : i < now ? 'won' : 'next';
      const sub = t ? `${esc(cname(t.key))} a ${t.win ? 'gagné' : 'perdu'}` : i === now && !done ? 'C\'est maintenant' : i < now ? 'Fait' : 'À venir';
      const lamp = i === 2 ? bossSvg(w.type, i === now ? 'here' : 'far') : `<span class="mt-lamp">${t ? `<img src="${img(t.key)}" alt="">` : ico(w.type)}</span>`;
      return `<li class="${st} ${i === 2 ? 'boss' : ''}" style="left:${x / 10}%;top:${y}px">${lamp}<b>${n}</b><small>${sub}</small></li>`;
    }).join('');
    return `<div class="mtrail" style="--thick:.35"><svg class="mt-land" viewBox="0 0 1000 260" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 150 L120 110 L230 138 L370 70 L470 104 L610 44 L720 92 L860 30 L1000 96 L1000 260 L0 260Z" class="wl-far"/><path d="M${pts(RIDGE)} L1000 260 L0 260Z" class="wl-near"/><path d="M${pts(RIDGE)}" class="mt-path"/><path d="M${pts(RIDGE.slice(0, STOPS[now] + 1))}" class="mt-path lit"/></svg>${FOG}<ol>${nodes}</ol></div>`;
  }
  const when = (t) => { const h = Math.max(0, Math.round((t - Date.now()) / 3600000)); return h >= 1 ? `dans ${h} h` : 'dans moins d\'une heure'; };
  // un fait : une étiquette, puis des portraits, une valeur, un duel ou une date
  function fact(f, w) {
    if (f.duel) { const [b, r] = f.duel; const sum = b + r || 1; return `<div class="wfact wide"><span>${esc(f.label)}</span><div class="wduel" role="img" aria-label="${b} bleues, ${r} rouges"><i style="width:${b + r ? (100 * b) / sum : 50}%"></i><b>${b} bleue${b > 1 ? 's' : ''}</b><b>${r} rouge${r > 1 ? 's' : ''}</b></div></div>`; }
    const val = f.until ? when(f.until) : f.value; const tag = (k, i) => (f.turns ? (w.turns[i]?.win ? 'victoire' : 'défaite') : '');
    const ks = f.keys?.length ? `<div class="mpics">${f.keys.map((k, i) => pic(k, f.bad ? 'ko' : '', tag(k, i))).join('')}</div>` : f.keys && f.none && !f.text ? `<b>${esc(f.none)}</b>` : '';
    return `<div class="wfact ${f.keys?.length > 1 ? 'wide' : ''}"><span>${esc(f.label)}</span>${ks}${val ? `<b class="${f.bad ? 'bad' : ''}">${esc(val)}</b>` : ''}${f.text ? `<b>${esc(f.text)}</b>` : ''}</div>`;
  }
  function panel(run, { compact = false } = {}) {
    const w = run.world; const view = S().world; if (!isWorld(w) || !view?.facts) return '';
    const I = info(w.type); const ask = w.ask;
    if (compact) return `<button class="mistbar we ${skinOf(w.type)}" style="${vars(w.type)}" data-action="${ask && w.type !== 'market' ? 'worldAsk' : 'goEvent'}">${edge(w.type)}${FOG}${bossSvg(w.type)}<b>${label(w.type)}</b><span>${esc(I.name)}${ask ? ' : une décision t\'attend' : ''}</span><em>${ask ? 'Décider' : w.type === 'market' ? 'Voir' : `${Math.min(3, w.turns.length)} sur 3`}</em></button>`;
    const st = w.story || { title: I.tagline, text: '' };
    return `<section class="panel mistpanel we ${skinOf(w.type)}" style="${vars(w.type)}">${edge(w.type)}${FOG}<div class="mhead"><div class="mtitle">${I.small ? `<h2>${esc(I.name)}</h2><p>${label(w.type)}</p>` : `<h2>${label(w.type)}</h2><p>${esc(I.name)}</p>`}</div>
        <div class="wside"><span>${esc(chief(w.type))}</span><button class="mhelp" data-action="worldTuto" data-type="${w.type}" aria-label="Revoir l'explication du World Event" title="Comment ça marche ?">?</button></div></div>
      ${hasStage(w.type) ? stage(w.type, { w, view, cname, img, esc }) : trail(w, view)}
      <div class="mfoot"><div class="mstory"><p>${esc(st.title)}</p><p>${esc(st.text)}</p>${w.type === 'market' ? PRICE : ''}${w.phase === 'wait' ? '<p>Tes 3 parties sont jouées. Ta run continue normalement en attendant les autres.</p>' : ''}</div>
      <div class="mside">${ask?.id === 'market' ? `<div class="wcall"><div><b>${esc(ask.title)}</b><span>${esc(ask.text)}</span></div>${ask.ops.map((o, i) => `<button class="wt-b ${i ? '' : 'main'}" data-action="marketOp" data-op="${o.op}">${esc(o.label)}</button>`).join('')}</div>` : ask ? `<div class="wcall"><div><b>${esc(ask.title === st.title ? 'Une décision t\'attend' : ask.title)}</b><span>Sinon, choix automatique à ta prochaine partie</span></div><button class="wt-b main" data-action="worldAsk">Décider</button></div>` : ''}<div class="wfacts">${factsLeft(w.type, view.facts).map((f) => fact(f, w)).join('')}</div>${trophies(w.type)}</div></div></section>`;
  }

  // ---------- tutoriel ----------
  const tuto = (type) => {
    const I = info(type); const items = Object.keys(S().items).filter((k) => S().items[k].world === type);
    const big = (html) => `<div class="wt-ico">${html}</div>`;
    const vis = I.tuto.map((_, i) => (i === 0 ? big(bossSvg(type)) : i === I.tuto.length - 1 && items.length ? big(items.map((k) => itemIco(k)).join('')) : big(ico(i === 1 ? type : { ice: 'grave', masks: 'masks', death: 'grave', market: i === 2 ? 'star' : 'lock', list: 'chain', scythe: i === 2 ? 'grave' : 'shield', sun: i === 2 ? 'star' : 'grave', time: 'idle', conquest: i === 2 ? 'multi' : 'chain' }[type]))));
    return tutoWindow({ sfx: own(type), esc, vis, type, color: THEMES[type].color, terms: I.terms, steps: I.tuto.map(([title, text], i) => ({ title: i ? title : `${I.name} : ${title[0].toLowerCase()}${title.slice(1)}`, text })) });
  };

  // ---------- décision ----------
  // Fermable à tout moment : elle se rouvre depuis le panneau de la montagne ou le bandeau.
  const sig = (w) => (w?.ask ? `${w.since}:${w.ask.id}:${w.game}:${w.spins ?? ''}` : null);
  let shown = null;
  function open(force = false) {
    const run = S().run; const w = run?.status === 'active' ? run.world : null; const a = isWorld(w) ? w.ask : null;
    if (!a || (!force && shown === sig(w))) return;
    if (a.id === 'market') { shown = sig(w); if (force) visit(); return; } // la roue se lance depuis la fenêtre du marché
    shown = sig(w); document.getElementById('weAsk')?.remove();
    const m = document.createElement('div'); m.id = 'weAsk'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', a.title); m.style.cssText = vars(w.type);
    const snd = own(w.type); const picked = new Set(a.keys.length === a.n && a.keys.length ? a.keys : []);
    const lvl = (k) => run.champions[k]; const where = { pc: 'PC', pension: 'Pension', dead: 'mort' };
    m.innerHTML = `<div tabindex="-1" class="wa-box ${skinOf(w.type)} ${a.danger ? 'danger' : ''}">${edge(w.type)}${FOG}<button class="wa-x" data-wa="close" aria-label="Fermer, décider plus tard">${ico('close')}</button><div class="wa-head">${bossSvg(w.type)}<div>${a.id === 'market' ? `<strong class="wa-name">${esc(info(w.type).name)}</strong>` : ''}<h3>${esc(a.title)}</h3><p>${esc(a.text)}</p>${a.id === 'market' ? PRICE : ''}</div></div>
      ${a.keys.length ? `<div class="wa-picks n${Math.min(6, a.keys.length)}">${a.keys.map((k) => { const c = lvl(k); return `<button data-wk="${esc(k)}" aria-pressed="false"><img src="${img(k)}" alt=""><b>${esc(c?.nickname || cname(k))}</b><small>${esc([c ? `niv. ${c.level}` : '', a.notes?.[k] || where[c?.status] || ''].filter(Boolean).join(' · '))}</small></button>`; }).join('')}</div>` : ''}
      ${a.id === 'market' ? wheelTurns(w, { view: S().world, cname, img, esc }) : ''}
      <div class="wa-act">${a.n > 1 ? '<div class="wa-n"></div>' : ''}${a.ops ? a.ops.map((o, i) => `<button class="wt-b ${i ? '' : 'main'}" data-wo="${o.op}">${esc(o.label)}</button>`).join('') : `${a.skip ? `<button class="wt-b" data-wa="skip">${esc(a.skip)}</button>` : ''}<button class="wt-b main" data-wa="ok">${esc(a.ok || 'Valider')}</button>`}</div></div>`;
    const sync = () => { m.querySelectorAll('[data-wk]').forEach((b) => { const on = picked.has(b.dataset.wk); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); const ok = m.querySelector('[data-wa="ok"]'); if (ok) ok.disabled = picked.size !== a.n; const n = m.querySelector('.wa-n'); if (n) n.textContent = `${picked.size} sur ${a.n} choisis`; };
    let sent = false;
    const close = () => { removeEventListener('keydown', key); m.classList.add('out'); setTimeout(() => m.remove(), 260); };
    const send = async (body) => { if (sent) return; sent = true; try { await api('/api/run/world', body); snd.click(); close(); } catch { sent = false; } };
    const key = (e) => { if (e.key === 'Escape' && !document.getElementById('detail')) { snd.mistClose(); close(); } };
    m.addEventListener('click', (e) => {
      if (e.target.closest('[data-action="detail"]')) return; // sa page s'ouvre par-dessus la décision
      e.stopPropagation(); // la fenêtre répond elle-même : pas de double envoi avec les boutons du panneau
      const b = e.target.closest('button'); if (!b) { if (e.target === m) { snd.mistClose(); close(); } return; }
      if (b.dataset.wk) { const k = b.dataset.wk; if (picked.has(k)) picked.delete(k); else { if (a.n === 1) picked.clear(); if (picked.size < a.n) picked.add(k); else return sfx.warn(); } snd.click(); sync(); }
      else if (b.dataset.wo) send({ op: b.dataset.wo });
      else if (b.dataset.wa === 'ok') send({ keys: [...picked] });
      else if (b.dataset.wa === 'skip') send({ skip: true });
      else { snd.mistClose(); close(); }
    });
    addEventListener('keydown', key); sync(); document.body.append(m); sfx.we(w.type, 'ask'); m.querySelector('.wa-box').focus({ preventScroll: true });
  }
  // une décision réglée ailleurs (partie jouée, console) ferme la fenêtre
  function refresh() { const m = document.getElementById('weAsk'); if (m && !m.classList.contains('out') && shown !== sig(S().run?.world)) { m.classList.add('out'); setTimeout(() => m.remove(), 260); } }

  // ---------- étiquettes des cartes ----------
  const tag = (type, cls, icon, title, text, extra = '') => `<span class="mbadge we ${cls}" style="${vars(type)}" data-tip="info:${esc(title)}|${esc(text)}">${ico(icon)}${extra}</span>`;
  function badge(c) {
    if (c.frozen) return tag('ice', '', 'ice', 'Glace noire', 'Lissandra le retient. Il ne peut ni jouer, ni bouger, jusqu\'au sacrifice.');
    if (c.status === 'kidnapped' && S().worlds[c.kidnappedBy] && c.kidnappedBy !== 'mist') { const I = info(c.kidnappedBy); return tag(c.kidnappedBy, '', 'chain', `Prisonnier : ${I.boss}`, c.kidnapLeft ? `Il revient dans ${pl(c.kidnapLeft, 'partie')}.` : 'Un ami du salon peut le libérer en gagnant avec un champion de la même classe.', c.kidnapLeft ? ` ${c.kidnapLeft} p.` : ''); }
    if (c.status === 'revenant') return tag('death', '', 'death', 'Réanimé par Mordekaiser', `Il peut encore jouer ${pl(c.revenantLeft, 'partie')}, puis il retourne parmi les morts. Une défaite l'y renvoie tout de suite.`, ` ${c.revenantLeft} p.`);
    if (c.status === 'dead') return c.exiled ? tag('death', 'ko', 'lock', 'Âme exilée', 'Son âme reste dans le Royaume des Morts. Rien ne peut la ramener.') : '';
    if (c.darkin) return tag('scythe', '', 'scythe', 'Darkin', 'Il gagne le double d\'XP. À sa prochaine défaite, il dévorera ton champion le plus faible au lieu de mourir.');
    if (c.ice > 0) return tag('ice', '', 'ice', 'Glace pure', `Il survivra encore à ${pl(c.ice, 'défaite')}, mais ne gagne plus de niveau.`, ` ${c.ice}`);
    if (c.ascended) return tag('sun', '', 'sun', 'Transcendé', 'Il peut dépasser le niveau 10, jusqu\'au niveau 15.');
    const w = S().run?.world; const has = (k) => isWorld(w) && (w[k] === c.key || (Array.isArray(w[k]) && w[k].includes(c.key)));
    if (has('bearer')) return tag('scythe', '', 'scythe', 'Porteur de la faux', 'Joue-le pendant l\'event : il ne peut pas mourir.');
    if (has('elu')) return tag('sun', '', 'sun', 'L\'élu', 'Joue-le pendant l\'event : il ne peut pas mourir.');
    if (has('marks') && !w.struck.includes(c.key)) return tag('list', '', 'list', 'Sur la liste de Pyke', 'Remplis un contrat pour rayer son nom.');
    return '';
  }

  // ---------- cinématiques ----------
  const scene = (type, cls, html, ms) => cine(`${edge(type)}<div class="mfog"><i></i><i></i><i></i></div><div class="reveal">${html}</div>`, `mist we ${skinOf(type)} ${cls}`, ms, THEMES[type].color);
  const GOOD = { colors: ['#ffffff', '#fde68a'] };
  async function onFx(e) {
    const T = e.world; const I = info(T); if (!I || e.step === 'help') return;
    if (e.step === 'horizon') return; // l'approche reste silencieuse
    if (isFirst(e, S().run)) {
      const shut = await play(T, 'arrive');
      sfx.world(T); if (!I.small) setTimeout(() => voiceline(champId(I.champ), { bus: 'cine' }), 1100); // le World Boss prend la parole
      await scene(T, 'viego', `${bossSvg(T)}<div class="mboss">${I.small ? '' : 'World Boss : '}${esc(I.boss)}</div><div class="txt">${esc(e.title)}</div><div class="muted">${esc(e.text)}</div>${e.keys?.length ? faces(e.keys) : ''}`, 4600);
      if (S().run?.world?.type === T) await tuto(T);
      shut(); if (I.small) visit(); // on arrive devant son étal
      return;
    }
    if (e.step === 'chosen' || e.step === 'target' || e.step === 'freed') { (e.step === 'freed' ? sfx.capture : sfx.corrupt)(); toast(e.title, e.keys?.[0], e.step === 'freed' ? 'gold' : e.step === 'target' ? 'death' : '', e.text); return; }
    if (e.step === 'end') {
      setTimeout(() => voiceline(champId(I.champ), { bus: 'cine', kind: e.perfect ? 'angry' : 'ban', champ: I.champ }), 900);
      const good = e.tone === 'good' || e.items?.length; if (good) { sfx.we(T, 'good'); if (e.perfect) sfx.shinyCapture(); burst({ n: 150, star: true, colors: [THEMES[T].color, ...GOOD.colors] }); } else sfx.we(T, 'bad');
      const its = [...new Set(e.items || [])];
      await scene(T, `end ${good ? 'win' : e.tone === 'bad' ? 'lose' : ''}`, `${bossSvg(T)}<div class="txt">${esc(e.title)}</div><div class="muted">${esc(e.text)}</div>
        ${its.length ? `<div class="rcards">${its.map((k, i) => `<div class="rcard" style="animation-delay:${0.6 + i * 0.3}s">${itemIco(k, S().items[k]?.icon)}<b>${esc(S().items[k]?.name || k)}</b><span>${k === 'honorBall' ? 'légendaire déjà chez toi' : 'dans ton sac'}</span></div>`).join('')}</div>` : ''}${e.keys?.length ? faces(e.keys) : ''}`, 4800);
      (await play(T, 'leave'))();
      return;
    }
    if (e.tone === 'good') { sfx.we(T, 'good'); burst({ n: 60, star: true, colors: [THEMES[T].color, ...GOOD.colors] }); } else if (e.tone === 'boss') sfx.we(T, 'ask'); else sfx.we(T, 'bad');
    await scene(T, e.tone === 'good' ? 'win' : e.tone === 'bad' ? 'lose' : '', `${e.step === 'ask' ? bossSvg(T) : `<div class="mking">${ico(T)}</div>`}<div class="txt">${esc(e.title)}</div>${e.keys?.length ? faces(e.keys) : ''}<div class="muted">${esc(e.text)}</div>`, 3800);
  }
  // effets propres aux objets et aux états laissés par les events
  const small = (type, icon, key, title, text, ms = 2600) => scene(type, '', `<div class="sash"><img src="${img(key)}" alt="">${icon ? `<span class="fragico">${icon}</span>` : ''}</div><div class="txt">${esc(title)}</div><div class="muted">${esc(text)}</div>`, ms);
  const FX = {
    revive: (e) => { sfx.evolution(); burst({ n: 110, star: true, colors: ['#bef264', ...GOOD.colors] }); return small('masks', '', e.key, `${cname(e.key)} revient à la vie`, e.how, 3000); },
    revenantEnd: (e) => { sfx.we('death', 'bad'); return small('death', ico('death'), e.key, `Le sursis de ${cname(e.key)} est terminé`, 'Il retourne parmi les morts.'); },
    wolfMask: (e) => { sfx.we('masks', 'bad'); return small('masks', itemIco('wolfMask'), e.key, 'Loup refuse que ça finisse', `Le Masque de Loup se brise : ${cname(e.key)} revient et ta run continue.`, 3600); },
    iceCrack: (e) => { sfx.we('ice', 'bad'); return small('ice', itemIco('trueIce'), e.key, `${cname(e.key)} tient bon`, e.left ? `La Glace pure se fissure : encore ${pl(e.left, 'défaite')}.` : 'La Glace pure a volé en éclats. La prochaine défaite sera la bonne.'); },
    darkin: (e) => { sfx.corrupt(); return small('scythe', ico('scythe'), e.key, e.prey ? `${cname(e.key)} a dévoré ${cname(e.prey)}` : `${cname(e.key)} devient un Darkin`, e.prey ? 'Rassasié, il redevient lui-même.' : 'Double XP, mais à sa prochaine défaite il dévorera ton champion le plus faible.', 3200); },
    rewind: () => { sfx.world('time'); return scene('time', '', `<div class="mking">${itemIco('hourglass')}</div><div class="txt">Ta dernière partie n'a jamais eu lieu</div><div class="muted">Le Sablier brisé tombe en poussière.</div>`, 3200); },
  };

  // ---------- console admin ----------
  function dev(sel, champ) {
    const s = S(); const run = s.run; const w = run?.world; const cur = w && w.type !== 'mist' ? w : null; const type = cur?.type || (s.worlds[sel] && sel !== 'mist' ? sel : 'ice'); const I = info(type);
    const b = (op, label, extra = '') => `<button class="small" data-action="worldDev" data-op="${op}" ${extra}>${label}</button>`;
    const g = (who, win, label, extra = '') => `<button class="small ${win ? 'ok' : 'ko'}" data-action="worldGame" data-who="${who}" data-win="${win}" ${extra}>${label}</button>`;
    const on = cur && cur.phase !== 'horizon'; const off = on ? '' : 'disabled'; const wait = cur && !on; // à l'horizon, une partie jouée fait venir le boss
    const all = run ? Object.values(run.champions).sort((x, y) => x.link - y.link) : [];
    const items = Object.entries(s.items).filter(([, it]) => it.world && it.world !== 'mist');
    const phase = !w ? 'Aucun event en cours' : w.type === 'mist' ? 'La Brume noire est en cours (section du dessus)' : { horizon: `${I.name} à l'horizon (le joueur ne voit rien)`, wait: `${I.name} : en attente des autres joueurs` }[w.phase] || `${I.name} · ${pl(w.turns.length, 'partie')} sur 3`;
    const row = (who, label, extra = '') => `<div class="mdr"><span>${label}</span>${g(who, 1, 'Victoire', `${off} ${extra}`)}${g(who, 0, 'Défaite', `${off} ${extra}`)}</div>`;
    const main = { scythe: 'Le porteur de la faux', sun: 'L\'élu', death: 'Un champion mort' }[type] || 'Un champion autorisé';
    const NOTE = { ice: ['0', '1', '2', '3'], market: ['3 tours sans shiny', '3 tours dont 1 shiny'], scythe: ['Le rouge gagne', null, 'Le bleu gagne'], list: ['0 nom rayé', '1', '2', '3 noms rayés'], sun: ['0 cran', '1', '2', '3 crans'] }[type] || ['0 victoire', '1', '2', '3 victoires'];
    return `<section class="mdev we" style="${vars(type)}"><h4>${ico(type)} World Events · les autres</h4>
      <div class="mdstate"><b>${phase}</b>${cur?.ask ? '<button class="small" data-action="worldAsk">Répondre à la décision</button>' : ''}</div>
      <div class="mdl">Tirage normal après la prochaine partie : <b>${s.odds?.missing.length ? 'aucun' : `${Math.round(s.odds.chance * 100)} %`}</b>. ${esc(s.odds?.missing.join(' ') || `À parts égales : ${s.odds.types.map((t) => s.worlds[t].boss).join(', ')}.`)}</div>
      <div class="wdpick">${Object.keys(s.worlds).filter((t) => t !== 'mist').map((t) => `<button class="small ${t === type ? 'on' : ''}" style="${vars(t)}" data-action="worldPick" data-type="${t}" ${cur && t !== type ? 'disabled' : ''}>${ico(t)} ${esc(s.worlds[t].name)}${s.worlds[t].draft ? ' <small>pas en jeu</small>' : ''}</button>`).join('')}</div>
      <div class="mdl">Aller à <span>(l'équipe et les morts nécessaires sont ajoutés tout seuls)</span></div><div class="row">${b('start', 'Horizon', `data-type="${type}" ${w ? 'disabled' : ''}`)}${b('arrive', `Arrivée de ${esc(I.boss)}`, `data-type="${type}" ${w && cur?.phase !== 'horizon' ? 'disabled' : ''}`)}${b('stop', 'Annuler tout', cur ? '' : 'disabled')}<button class="small" data-action="worldTuto" data-type="${type}">Voir le tutoriel</button></div>
      ${`<div class="mdl">Voix de ${esc(I.boss)}</div><div class="row"><button class="small" data-action="worldVoice" data-type="${type}" data-kind="pick">Réplique de sélection (celle de l'arrivée)</button><button class="small" data-action="worldVoice" data-type="${type}" data-kind="ban">Réplique de ban (départ)</button><button class="small" data-action="worldVoice" data-type="${type}" data-kind="angry">Réplique de colère (run parfaite)</button></div>`}
      <div class="mdl">Jouer une partie avec</div>
      ${wait ? `<div class="mdr"><span>N'importe qui (${esc(I.boss)} arrive juste après)</span>${g('main', 1, 'Victoire')}${g('main', 0, 'Défaite')}</div>` : type === 'list' ? `<div class="mdr"><span>Victoire</span>${g('main', 1, 'Contrat rempli', `data-contract="1" ${off}`)}${g('main', 1, 'Contrat raté', `data-contract="0" ${off}`)}</div><div class="mdr"><span>Défaite</span>${g('main', 0, 'Contrat rempli', `data-contract="1" ${off}`)}${g('main', 0, 'Contrat raté', `data-contract="0" ${off}`)}</div>` : row('main', main) + (['scythe', 'sun', 'ice', 'death'].includes(type) ? row('other', type === 'ice' ? 'Un champion gelé (partie à vide)' : type === 'death' ? 'Un vivant (partie à vide)' : 'Un autre champion') : '')}
      <div class="mdl">Terminer tout de suite avec</div><div class="row">${type === 'ice' ? b('end', 'Aller au sacrifice', 'data-n="0"') : NOTE.map((n, i) => (n == null ? '' : b('end', n, `data-n="${i}" ${off}`))).join('')}</div>
      ${type === 'market' ? `<div class="mdl">Le Marché</div><div class="row">${b('lucky', cur?.lucky ? 'Prochain tour shiny : oui' : 'Rendre le prochain tour shiny', off)}</div>` : ''}
      ${type === 'conquest' ? `<div class="mdl">Conquête</div><div class="row">${b('freed', 'Un ami gagne avec la bonne classe', off)}</div>` : ''}
      <div class="mdl">Champion</div><select id="worldChamp">${all.map((c) => `<option value="${esc(c.key)}" ${c.key === champ ? 'selected' : ''}>${esc(cname(c.key))}${c.status === 'dead' ? ' · mort' : c.status === 'revenant' ? ' · réanimé' : ''}${c.exiled ? ' · exilé' : ''}${c.darkin ? ' · Darkin' : ''}${c.ice > 0 ? ' · Glace pure' : ''}${c.ascended ? ' · Transcendé' : ''}</option>`).join('')}</select>
      <div class="row">${[['ice', 'Glace pure'], ['darkin', 'Darkin'], ['ascended', 'Transcendé'], ['revenant', 'Réanimé (mort)'], ['exiled', 'Âme exilée (mort)']].map(([f, l]) => b('flag', l, `data-flag="${f}"`)).join('')}</div>
      <div class="mdl">Objets des World Events</div><div class="row">${items.map(([k, it]) => `<button class="small" data-action="devGive" data-item="${k}">${itemIco(k, it.icon)} ${esc(it.name)}</button>`).join('')}</div>
      <div class="mdl">Divers</div><div class="row">${b('release', 'Libérer tous les prisonniers')}${b('forget', 'Remettre le tirage et les masques à zéro')}</div></section>`;
  }
  return { trophies, panel, tuto, open, refresh, badge, onFx, fx: FX, dev };
}
