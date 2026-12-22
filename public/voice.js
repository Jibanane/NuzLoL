// Répliques officielles des champions, lues depuis CommunityDragon : en français, sinon en anglais.
//   pick : la réplique de sélection     ban : la réplique de bannissement
const BASE = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global';
let now = null;
export function voiceline(id, { kind = 'pick', bus = 'sfx' } = {}) {
  if (!id || localStorage.getItem('nuzlol-mute') === '1') return;
  const dir = kind !== 'pick' ? 'champion-ban-vo' : 'champion-choose-vo';
  const urls = ['fr_fr', 'default'].map((l) => `${BASE}/${l}/v1/${dir}/${id}.ogg`);
  const vol = Number(localStorage.getItem(`nuzlol-vol-${bus}`) ?? (bus === 'cine' ? 0.8 : 0.7)); if (!vol) return;
  now?.pause(); now = null; // une seule voix à la fois
  const tryAt = (i) => {
    if (i >= urls.length) return;
    const a = now = new Audio(urls[i]); a.volume = Math.min(1, 0.4 + vol * 0.6);
    let failed = false; const next = () => { if (failed || now !== a) return; failed = true; tryAt(i + 1); };
    a.addEventListener('error', next, { once: true }); a.play().catch(next);
  };
  tryAt(0);
}
