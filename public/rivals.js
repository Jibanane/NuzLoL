// Fiche d'un rival : une petite fenêtre accrochée au-dessus de son personnage sur la montagne.
// L'équipe, le bilan et le numéro de run viennent du salon. Un ami qui n'y est pas n'a que son rang LoL.

const short = (name) => String(name || '').split('#')[0].trim().toLowerCase();
// Joueur du salon qui correspond à un ami de la liste LoL : par son compte, sinon par son nom (ancienne version de l'app, client LoL fermé).
export function playerOf(friend, room) {
  const list = (room?.players || []).filter((p) => p.id !== room.me && p.view);
  const same = list.find((p) => p.view.puuid && p.view.puuid === friend.puuid);
  if (same) return same;
  const named = list.filter((p) => !p.view.puuid && short(p.name) && short(p.name) === short(friend.name));
  return named.length === 1 ? named[0] : null;
}

export function createRivals({ S, esc, ico, img, cname, tiers, shinyMark, loadSkins, art, skinNum, skinName }) {
  let open = null; // { id, vx, el, html }
  const player = (f) => playerOf(f, S()?.room);

  function find(id) {
    const s = S(); const run = s?.run; if (!run || !id) return null;
    if (id === 'ghost') return run.rival ? { name: run.rival.name, ghost: true } : null;
    if (id.startsWith('friend:')) { const f = (run.friendRivals || []).find((x) => `friend:${x.puuid}` === id); const p = f && player(f); return f ? { name: f.name.split('#')[0], rank: f.rank, view: p?.view, online: p?.online, pid: p?.id } : null; }
    if (id.startsWith('room:')) { const p = (s.room?.players || []).find((x) => `room:${x.id}` === id); return p ? { name: p.name, rank: p.view?.lastRank, view: p.view, online: p.online, pid: p.id } : null; }
    return null;
  }
  const teamOf = (r) => (r?.view?.champions || []).filter((c) => c.status === 'team');

  function html(r) {
    const s = S(); const v = r.view; const team = teamOf(r); const k = r.rank;
    const rank = r.ghost ? 'Rival fantôme' : k ? `${s.tiers[k.tier] || k.tier}${k.division && !['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(k.tier) ? ` ${k.division}` : ''} · ${k.leaguePoints} LP` : 'Pas classé';
    const n = v?.counters || {}; const total = n.wins + n.losses;
    return `<div class="rc-head">${v ? `<i class="dot ${r.online ? 'on' : ''}" title="${r.online ? 'En ligne' : 'Hors ligne'}"></i>` : ''}<div class="grow"><b class="nickfont">${esc(r.name)}</b><span style="color:${tiers[k?.tier] || 'var(--muted)'}">${esc(rank)}</span></div>${v?.runNo ? `<em>Run n° ${v.runNo}</em>` : ''}<button class="rc-x" data-action="rivalCard" aria-label="Fermer la fiche">${ico('close')}</button></div>
      ${v ? `<div class="rc-score"><b class="w">${n.wins}</b> victoire${n.wins > 1 ? 's' : ''}<b class="l">${n.losses}</b> défaite${n.losses > 1 ? 's' : ''}${total ? `<span>${Math.round((100 * n.wins) / total)} %</span>` : ''}</div>
      ${v.status === 'over' ? '<div class="rc-note">Run terminée</div>' : ''}
      ${team.length ? `<div class="rc-team">${team.map((c) => `<button type="button" class="${c.shiny ? 'shiny' : ''}" data-tip="rival:${esc(c.key)}" aria-label="${esc(`${c.nickname || cname(c.key)}, ${cname(c.key)}, niveau ${c.level}`)}"><img src="${img(c.key)}" alt=""><i>${c.level}</i></button>`).join('')}</div>` : v.status === 'over' ? '' : '<div class="rc-note">Personne dans l\'équipe pour le moment.</div>'}<button class="small" data-action="profile" data-id="${esc(r.pid)}">Voir le profil</button>`
        : `<div class="rc-note">${r.ghost ? 'Il grimpe tout seul à côté de toi, sans équipe.' : 'Son équipe et sa run s\'affichent quand vous êtes dans le même salon.'}</div>${r.ghost ? '' : `<button class="small" data-action="goTab" data-t="multi">${s.room ? 'Voir le salon' : 'Ouvrir un salon'}</button>`}`}`;
  }

  function place() {
    if (!open) return;
    const p = open.vx.where(open.id); const el = open.el;
    el.classList.toggle('off', !p); if (!p) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    const x = Math.max(8, Math.min(p.w - w - 8, p.x - w / 2)), y = Math.max(8, Math.min(p.h - h - 8, p.top - h - 10));
    el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
    el.style.setProperty('--ax', `${Math.max(16, Math.min(w - 16, p.x - x))}px`); // la pointe vise le personnage
  }
  function close() {
    if (!open) return false;
    const { el, vx } = open; open = null; vx.onFrame = null;
    el.classList.add('out'); setTimeout(() => el.remove(), 160);
    return true;
  }
  function refresh() {
    if (!open) return;
    const r = find(open.id); if (!r) { close(); return; }
    const h = html(r); if (h !== open.html) { open.html = h; open.el.firstElementChild.innerHTML = h; }
    place();
  }
  return {
    player, close, refresh,
    has: (id) => !!find(id),
    open(id, vx) {
      const r = find(id); if (!r) { close(); return; }
      if (open?.id !== id) {
        close();
        const el = document.createElement('div'); el.className = 'rivalcard'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', `Fiche de ${r.name}`); el.innerHTML = '<div class="rc-box"></div>';
        vx.canvas.append(el); open = { id, vx, el, html: null }; vx.onFrame = place;
      }
      refresh();
      for (const c of teamOf(r)) loadSkins(c.key); // les noms des skins, prêts avant le survol
    },
    // bulle au survol d'un champion : son illustration, son surnom et son skin
    tip(key) {
      const c = teamOf(open && find(open.id)).find((x) => x.key === key); if (!c) return null;
      const num = skinNum(c), name = skinName(key, num) || `Skin n° ${num}`;
      return { rival: true, html: `<img src="${art(key, num)}" alt=""><div><b class="nickfont">${c.shiny ? shinyMark : ''}${esc(c.nickname || cname(key))}</b>${c.nickname ? `<span>${esc(cname(key))}</span>` : '<span>Pas de surnom</span>'}<small>${ico('palette')} ${esc(name)}</small></div>` };
    },
  };
}
