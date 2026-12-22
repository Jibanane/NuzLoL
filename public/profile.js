// Profils des joueurs et fenêtre du salon : la carte de chacun, son profil complet au clic, et la modification du sien (onglet Dresseur).
const GONE = ['traded', 'gone'];

// Fond du profil : le splashart choisi, sinon celui du favori, sinon celui du plus haut niveau.
export function backdropOf(view, skinNum) {
  const list = (view?.champions || []).filter((c) => !GONE.includes(c.status));
  const has = (k) => list.find((c) => c.key === k);
  if (view?.backdrop && has(view.backdrop.key)) return { key: view.backdrop.key, num: view.backdrop.num };
  const c = has(view?.favorite) || [...list].sort((a, b) => b.level - a.level)[0];
  return c ? { key: c.key, num: skinNum(c) } : null;
}
export const favoriteOf = (view) => (view?.champions || []).find((c) => c.key === view.favorite && !GONE.includes(c.status)) || null;

export function createProfiles({ S, esc, ico, img, cname, tiers, shinyMark, loadSkins, art, splash, skinNum, skinName, ownedSkins, chips, statusFr, titleOf, leaderboard, trades, render }) {
  let open = null; let edit = null; // edit : { key } champion dont on montre les skins
  const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
  const HIGH = ['MASTER', 'GRANDMASTER', 'CHALLENGER'];
  const rankFr = (k) => (k ? `${S().tiers[k.tier] || k.tier}${k.division && !HIGH.includes(k.tier) ? ` ${k.division}` : ''} · ${k.leaguePoints} LP` : 'Pas classé');

  const me = () => ({ id: S().room?.me || 'me', name: S().run?.trainer || S().trainer || 'Dresseur', view: S().me, online: true, me: true });
  const people = () => { const R = S().room; if (!R) return [me()]; return (R.players || []).map((p) => (p.id === R.me ? { ...p, ...me() } : p)).map((p) => ({ ...p, host: p.id === R.host })).sort((a, b) => !!b.me - !!a.me || b.online - a.online); };
  const find = (id) => people().find((p) => p.id === id) || null;

  const avatar = (v) => { const f = favoriteOf(v); return `<span class="pf-av ${f?.shiny ? 'shiny' : ''}">${f ? `<img src="${img(f.key)}" alt="">` : ico('trainer')}</span>`; };
  const back = (v) => { const b = backdropOf(v, skinNum); return `<div class="pf-bg">${b ? `<img src="${splash(b.key, b.num)}" alt="">` : ''}</div>`; };
  const head = (p) => { const v = p.view; const T = v ? titleOf(v.trainerLevel) : null;
    return `${back(v)}<div class="pf-head">${avatar(v)}<div class="grow"><div class="pf-name"><b class="nickfont ${p.me ? 'priv' : ''}">${esc(p.name)}</b><i class="dot ${p.online ? 'on' : ''}" title="${p.online ? 'En ligne' : 'Hors ligne'}"></i>${p.host ? '<span class="tag">Hôte</span>' : ''}${p.me ? '<span class="tag">Toi</span>' : ''}</div>
      ${v ? `<div class="pf-sub"><span class="gold">${esc(T)}</span> · niv. ${v.trainerLevel}</div><div class="pf-sub" style="color:${tiers[v.lastRank?.tier] || 'inherit'}">${esc(rankFr(v.lastRank))}</div>` : '<div class="pf-sub">Pas encore de run</div>'}</div>${v?.runNo ? `<em class="pf-run">Run n° ${v.runNo}</em>` : ''}</div>`; };

  // ---------- fenêtre du salon ----------
  function member(p) {
    const v = p.view; const team = (v?.champions || []).filter((c) => c.status === 'team');
    return `<button type="button" class="gcard ${p.online ? '' : 'away'}" ${v ? `data-action="profile" data-id="${esc(p.id)}" aria-label="Voir le profil de ${esc(p.name)}"` : 'disabled'}>${head(p)}
      ${v ? `<span class="gc-foot"><span class="gc-team">${team.map((c) => `<span class="${c.shiny ? 'shiny' : ''}"><img src="${img(c.key)}" alt="${esc(cname(c.key))}"><i>${c.level}</i></span>`).join('') || `<span class="muted small">${v.status === 'over' ? 'Run terminée' : 'Équipe vide'}</span>`}</span><span class="gc-score"><b class="w">${v.counters.wins}V</b> <b class="l">${v.counters.losses}D</b></span></span>` : ''}</button>`;
  }
  const copyBtn = (i, label) => `<button type="button" class="small primary" data-action="roomCopy" data-text="${esc(i.text)}">${label}</button>`;
  function lobby(server) {
    return `<div class="panel"><h2>Jouer à plusieurs</h2>
      <div class="gjoin">
        <div class="gbox"><span class="gb-ico">${ico('multi')}</span><h3>Créer un salon</h3><p class="muted">NuzLoL l'ouvre sur ton PC. Tu copies l'invitation et tu l'envoies à tes amis.</p><button class="primary" data-action="roomCreate">Créer mon salon</button></div>
        <form class="gbox" id="joinForm"><span class="gb-ico">${ico('chain')}</span><h3>Rejoindre un ami</h3><p class="muted">Colle l'invitation qu'on t'a envoyée.</p><input name="invite" required autocomplete="off" spellcheck="false" placeholder="ABC123@192.168.1.20:8787" aria-label="Invitation"><button class="primary" type="submit">Rejoindre</button></form>
      </div>
      <p class="muted small">Le salon reste ouvert tant que NuzLoL tourne chez la personne qui l'a créé. Si vous n'êtes pas sur le même Wi-Fi, installez tous Tailscale, Hamachi ou Radmin VPN avant de créer le salon. Si Windows demande une autorisation réseau, accepte.</p>
      <details class="gserv"><summary>J'ai un serveur en ligne</summary><div class="row"><input id="srv" class="grow" placeholder="https://mon-serveur.fr" aria-label="Adresse du serveur" value="${esc(server)}"><button data-action="roomCreateOn">Créer le salon dessus</button></div></details></div>
      <div class="gcards">${member(me())}</div>`;
  }
  function roomView(R) {
    const list = people(); const host = R.host === R.me; const inv = R.invites || [];
    const feed = [...(R.feed || [])].reverse().slice(0, 80).map((f) => `<div class="item ${esc(f.type)}"><time>${new Date(f.t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</time><span><b>${esc(f.name)}</b> ${esc(f.msg)}${f.conflict ? ` <span class="conflict">(déjà possédé par ${esc(f.conflict)})</span>` : ''}</span></div>`).join('');
    return `<div class="panel gwin"><div class="row"><h2 style="margin:0">${esc(R.name || 'Salon')}</h2><span class="muted">${R.online ? `${list.filter((p) => p.online).length} en ligne sur ${list.length}` : 'Reconnexion au salon…'}</span><span class="grow"></span>
        ${host ? '<button class="small" data-action="roomPushRules">Appliquer mes règles au salon</button>' : '<span class="muted small">Règles fixées par l\'hôte</span>'}<button class="small" data-action="roomLeave">Quitter</button></div>
      <div class="gcards">${list.map(member).join('')}
        <div class="gcard ginvite"><span class="gb-ico">${ico('multi')}</span><b>Inviter un ami</b>${inv.length ? `<div class="row">${inv.map((i) => copyBtn(i, i.net ? `Copier · ${esc(i.net)}` : 'Copier l\'invitation')).join('')}</div><span class="muted small priv">${esc(inv[0].text)}</span>` : '<span class="muted small">Aucun réseau trouvé sur ce PC.</span>'}</div></div></div>
      ${trades(R)}${leaderboard(R)}
      <div class="panel"><h2>Fil du salon</h2><div class="log">${feed || '<div class="muted">Rien pour l\'instant.</div>'}</div></div>`;
  }

  // ---------- profil complet ----------
  function champ(c, v) {
    const num = skinNum(c); const wr = c.games ? Math.round((100 * c.wins) / c.games) : null; const t = chips(c, v.champions);
    return `<div class="pfc ${c.shiny ? 'shiny' : ''} ${c.status === 'dead' ? 'dead' : ''}"><img class="pc-art" src="${art(c.key, num)}" alt="" loading="lazy"><span class="pc-lv">${c.level}</span>
      <div class="pc-in"><b class="nickfont">${c.shiny ? shinyMark : ''}${esc(c.nickname || cname(c.key))}</b><small>${esc([c.nickname && cname(c.key), !['team', 'dead'].includes(c.status) && statusFr(c)].filter(Boolean).join(' · '))}</small><small class="pc-skin">${ico('palette')} ${esc(skinName(c.key, num) || `Skin n° ${num}`)}</small>
      <small>${plural(c.games, 'partie')}${wr == null ? '' : ` · ${wr} % de victoires`} · ${plural(c.kills, 'kill')}</small>${t ? `<div class="ttls">${t}</div>` : ''}</div></div>`;
  }
  function html(p) {
    const v = p.view; const all = v.champions; const n = v.counters; const total = n.wins + n.losses;
    const count = (f) => all.filter(f).length;
    const tile = (x, label, c) => `<div style="--c:${c}"><b>${x}</b><span>${label}</span></div>`;
    const by = (st) => all.filter((c) => st.includes(c.status)).sort((a, b) => b.level - a.level);
    const part = (title, icon, list) => (list.length ? `<h3>${ico(icon)} ${title} <span class="muted">${list.length}</span></h3><div class="pcs">${list.map((c) => champ(c, v)).join('')}</div>` : '');
    return `<div class="pf-top">${head(p)}<button class="close" data-action="profileClose" aria-label="Fermer le profil">${ico('close')}</button>${p.me ? '<button class="small pf-edit" data-action="profileMine">Modifier mon profil</button>' : ''}</div>
      <div class="pf-body">${v.status === 'over' ? '<p class="muted">Run terminée</p>' : ''}<div class="pf-stats">${tile(n.wins, n.wins > 1 ? 'victoires' : 'victoire', '#34d399')}${tile(n.losses, n.losses > 1 ? 'défaites' : 'défaite', '#f87171')}${tile(total ? `${Math.round((100 * n.wins) / total)} %` : '—', 'de victoires', '#a3e635')}${tile(all.reduce((a, c) => a + c.kills, 0), 'kills', '#f5c542')}${tile(count((c) => c.source !== 'starter'), 'captures', '#a78bfa')}${tile(count((c) => c.status === 'dead'), 'morts', '#ef4444')}${tile(v.badges.length, 'badges', '#fb923c')}${tile(v.achievements, 'succès', '#60a5fa')}</div>
      ${part('Équipe', 'team', by(['team']))}${part('PC, Pension et absents', 'pc', by(['pc', 'pension', 'kidnapped', 'revenant']))}${part('Cimetière', 'grave', by(['dead']))}${all.length ? '' : '<p class="muted">Aucun champion pour l\'instant.</p>'}</div>`;
  }
  function refresh() {
    if (!open) return;
    const p = find(open.id); if (!p?.view) { close(); return; }
    const h = html(p); if (h !== open.html) { open.html = h; const box = open.el.firstElementChild, y = box.scrollTop; box.innerHTML = h; box.scrollTop = y; }
  }
  function close() { if (!open) return false; open.el.remove(); open = null; return true; }
  function show(id) {
    const p = find(id); if (!p?.view) return false;
    close();
    const el = document.createElement('div'); el.id = 'profileModal'; el.className = 'modal'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', `Profil de ${p.name}`); el.innerHTML = '<div class="box pfbox"></div>';
    document.body.append(el); open = { id, el, html: null }; refresh();
    for (const c of p.view.champions) if (!GONE.includes(c.status) && (c.stage || c.skin)) loadSkins(c.key);
    return true;
  }

  // ---------- modifier le sien (onglet Dresseur) ----------
  function editor() {
    const p = me(); const v = p.view; if (!v) return '';
    const list = v.champions.filter((c) => !GONE.includes(c.status)).sort((a, b) => b.level - a.level);
    const now = backdropOf(v, skinNum); const cur = edit && (list.find((c) => c.key === edit.key) || list.find((c) => c.key === now?.key) || list[0]);
    const pick = (action, c, on) => `<button type="button" class="pe-c ${on ? 'on' : ''}" data-action="${action}" data-key="${esc(c.key)}" aria-pressed="${on}" title="${esc(c.nickname || cname(c.key))}"><img src="${img(c.key)}" alt="${esc(cname(c.key))}"></button>`;
    return `<div class="panel pf-mine"><div class="pf-top">${head(p)}<button class="small pf-edit" data-action="profileEdit" ${list.length ? '' : 'disabled'}>${edit ? 'Terminer' : 'Modifier mon profil'}</button></div>
      ${cur ? `<div class="pe"><h3>Photo de profil <span class="muted small">ton champion favori, aussi sur la montagne</span></h3><div class="pe-row">${list.map((c) => pick('profilePic', c, v.favorite === c.key)).join('')}</div>
        <h3>Fond du profil <span class="muted small">un splashart parmi les skins que tu as</span></h3><div class="pe-row">${list.map((c) => pick('profileChamp', c, c.key === cur.key)).join('')}</div>
        <div class="pe-skins">${ownedSkins(cur).map((num) => { const on = now?.key === cur.key && now.num === num; return `<button type="button" class="${on ? 'on' : ''}" data-action="profileBg" data-key="${esc(cur.key)}" data-num="${num}" aria-pressed="${on}"><img src="${splash(cur.key, num)}" alt="" loading="lazy"><span>${esc(skinName(cur.key, num) || `Skin n° ${num}`)}</span></button>`; }).join('')}</div>
        ${v.backdrop ? '<button type="button" class="small" data-action="profileBgReset">Suivre mon favori</button>' : ''}</div>` : ''}</div>`;
  }
  return { show, close, refresh, editor, me,
    view: (server) => (S().room ? roomView(S().room) : lobby(server)),
    toggleEdit(on = !edit) { edit = on ? { key: null } : null; const b = on && backdropOf(S().me, skinNum); if (b) this.pickChamp(b.key); else render(); },
    pickChamp(key) { edit = { key }; loadSkins(key); render(); } };
}
