// Répliques officielles des champions, lues depuis CommunityDragon : en français, sinon en anglais.
//   pick : la réplique de sélection     ban : la réplique de bannissement
const BASE = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global';
// Quand une run parfaite chasse le boss, il part furieux. Répliques en anglais (wiki de League of Legends) : le client n'a pas de réplique de colère.
// La première qui existe est jouée ; sinon, sa réplique de bannissement.
const WIKI = 'https://wiki.leagueoflegends.com/en-us/images';
const ANGRY = {
  Viego: ['Viego_Original_Attack_5'], Lissandra: ['Lissandra_Original_Taunt_3'], Kindred: ['Kindred_Original_Attack_17', 'Kindred_ChosenoftheWolf_Attack_17'],
  Mordekaiser: ['Mordekaiser_Original_Taunt', 'Mordekaiser_Original_Taunt_0', 'Mordekaiser_Original_Attack_0'], TahmKench: ['Tahm_Kench_Original_AttackBaron_1', 'Tahm_Kench_Original_Taunt_1'],
};
let now = null;
export function voiceline(id, { kind = 'pick', bus = 'sfx', champ = null } = {}) {
  if (!id || localStorage.getItem('nuzlol-mute') === '1') return;
  const dir = kind !== 'pick' ? 'champion-ban-vo' : 'champion-choose-vo';
  const urls = ['fr_fr', 'default'].map((l) => `${BASE}/${l}/v1/${dir}/${id}.ogg`);
  if (kind === 'angry') urls.unshift(...(ANGRY[champ] || []).map((f) => `${WIKI}/${f}.ogg`));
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
