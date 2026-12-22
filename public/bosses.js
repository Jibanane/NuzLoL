// Les World Boss en pixel art, et l'ambiance de chaque World Event sur la montagne.
// Un caractère = un pixel, « . » = vide. Les couleurs sont dans la palette juste en dessous.
import { VIEGO, VIEGO_PAL } from '/viego.js';

const LISSANDRA = [
  '....c...c...c....', '....cc.ccc.cc....', '.....cciiicc.....', '.....ciiiiic.....', '.....iiiiiii.....', '.....sskkkss.....', '......sssss......', '.......sss.......',
  '....cddddddddc...', '...cddbbbbbddc...', '...ddbbbibbbdd...', '..sd.bbbibbb.ds..', '..c..bbbibbb..c..', '.....bbbbbbb.....', '....bbbbbbbbb....', '...bbbdbbbdbbb...', '..cbbddbbbddbbc..', '.ccc.cccccccccccc'];
const KINDRED = [
  '................kk...', '..w.w.........kkkkk..', '..w.w........kkwwwkk.', '..www........kwbwbwk.', '..wkkk.......kwwwwwk.', '..kbkbk......kkwwwkk.', '..kkkkk.......kkkkk..', '...www.......kkkkkk..',
  '..wwwwwb....kkkkkkk..', '.www.ww.b..kkkkkkk...', '.ww..ww.b.kkkkkkk....', '.....www.bkkkkkk.....', '....wwwwwb.kkkk......', '....ww.ww...kkk......', '....ww.ww....kk......', '....dd.dd.....k......'];
const MORDE = [
  '.....g...g...g.....', '.....aa.aaa.aa.....', '.....aaaaaaaaa.....', '.....akkakkaka.....', '.....agkkkgkaa.....', '......aaaaaaa......', '..aaa..akaka..aaa..', '.aaaaaaaaaaaaaaaaa.', '.aagaaaddaddaaagaa.',
  '.aaa.addddddda.aaa.', '..aa..ddgggdd..aa..', '.kk...ddgggdd...kk.', '.mmm..adddddda.....', 'mmgmm.aaaaaaaa.....', 'mgggm.aaa..aaa.....', 'mmgmm.aaa..aaa.....', '.mmm.aaaa..aaaa....'];
const TAHM = [
  '......hhhhhh.......', '......hhhhhh.......', '......hrrrrh.......', '....hhhhhhhhhh.....', '....gggggggggg.....', '...ggyggggggygg....', '...gggggggggggg....', '..gmmmmmmmmmmmmg...', '..gtmmmmmmmmmmtg...', '...ggggggggggggg...',
  '..vvvvwwwwwwvvvv...', '.vvvvvwwbwwwvvvvv..', '.gv.vvwwwwwwvv.vg..', '.g..vvwwbwwwvv..g..', '....vvvvvvvvvv.....', '....pppp..pppp.....'];
const BOAT = ['...........l.........', '...........o.........', '..........lol........', '...........p.........', '...........p.........', 'bb.........p.......bb', '.bbbbbbbbbbbbbbbbbbb.', '..bddbddbddbddbddbb..', '...bbbbbbbbbbbbbbb...'];
const PYKE = [
  '......rrrrr......', '.....rrrrrrr.....', '.....rkkkkkr.....', '.....kgkkkgk.....', '.....rrrrrrr.....', '......rrrrr......', '....ssrrrrrss....', '...ssssrrrssss.b.', '...ss.sssss.ss.b.',
  '..ss..sskss..sbbb', '..s...sskss...sb.', '......kkkkk....b.', '.....kkkkkkk...b.', '.....kkk.kkk...b.', '.....sk...ks.....', '.....kk...kk.....'];
const RHAAST = [
  '..rrrrrrr........', '.rrkkkkkrrr......', '.rk......krr..h..', '.k....hh..krrhh..', '......shhh.kr....', '......sesh..kd...', '......ssss..d....', '.....kkkkk.d.....', '....rkkrkkkd.....', '....rkrrrkd......',
  '....r.krk.ds.....', '....s.kkkd.......', '......kkdk.......', '.....kkd.kk......', '.....kk...kk.....', '.....rr...rr.....'];
const XERATH = [
  '........y........', '...y...yby...y...', '...yy.ybbby.yy...', '....y.bbwbb.y....', '......bwwwb......', '..y...bbwbb...y..', '.ygg...bbb...ggy.', '.ggg.bgbbbgb.ggg.', '..gg.bbbwbbb.gg..', '...b.gbbwbbg.b...',
  '..b..ggbbbgg..b..', '.bb...gbbbg...bb.', '......bbbbb......', '.....gg.b.gg.....', '.....gb...bg.....', '.....b.....b.....', '......b...b......'];
const ZILEAN = [
  '...yyyyyyyyy.....', '..yy.......yy....', '.yy..ccccc..yy...', '.y..ccccccc..y...', '.y..csssssc..y...', '.y..cskskc...y...', '.yy.csssss..yy...', '..yywwwwwwwyy....', '...yywwwwwyy.....', '....ywwwwwy......',
  '....bbwwwbb......', '...bbbbwbbbb.....', '..sbb.bbb.bbs....', '.....bbbbb.......', '.....ybbby.......', '......bbb........', '.......b.........'];
const SWAIN = [
  '................kk...', '.....wwwww.....kkrk..', '....wwwwwww...kkkkk..', '....wsssssw..kkkkk...', '....wsrsrsw..kkk.....', '....sssssss.kk.......', '.....swwws...........', '...kkkswskkk.........', '..kkkrrkrrkkk........', '.kkkkrrgrrkkkkk......',
  '.kk.krrgrrk.krrk.....', '.kk.krrgrrk..rrr.....', '.ss.kkrrrkk..r.r.....', '....kkkkkkk..........', '...kkkk.kkkk.........', '...kkk...kkk.........', '...ggg...ggg.........'];

const MORDE_PAL = { a: '#64748b', k: '#0f172a', g: '#2ee6d0', d: '#334155', m: '#475569' };
export const BOSSES = {
  mist: { rows: VIEGO, pal: VIEGO_PAL },
  ice: { rows: LISSANDRA, pal: { c: '#e0f2fe', i: '#38bdf8', s: '#cbd5e1', k: '#0c1d3a', d: '#1e3a5f', b: '#16305a' } },
  masks: { rows: KINDRED, pal: { w: '#f1f5f9', k: '#312e5e', b: '#7dd3fc', d: '#1e1b3a' } },
  death: { rows: MORDE, pal: MORDE_PAL },
  market: { rows: TAHM, pal: { h: '#1f2937', r: '#f59e0b', g: '#4d8b57', y: '#fde047', m: '#7f1d3a', t: '#fef3c7', v: '#5b2a4e', w: '#f5e6c8', b: '#f59e0b', p: '#3b1f33' } },
  list: { rows: PYKE, pal: { r: '#b91c1c', k: '#111827', g: '#5eead4', s: '#6b7f8c', b: '#cbd5e1' } },
  scythe: { rows: RHAAST, pal: { r: '#dc2626', k: '#1f1720', h: '#312e42', s: '#e7c9b3', e: '#f43f5e', d: '#57534e' } },
  sun: { rows: XERATH, pal: { y: '#fbbf24', b: '#38bdf8', w: '#f0f9ff', g: '#b7791f' } },
  time: { rows: ZILEAN, pal: { y: '#d6a53a', c: '#1d4ed8', s: '#e7c9b3', k: '#0b1020', w: '#f1f5f9', b: '#2563eb' } },
  conquest: { rows: SWAIN, pal: { k: '#1c1917', w: '#d6d3d1', s: '#e7c9b3', r: '#b91c1c', g: '#a16207' } },
};
// les deux moitiés de Kindred, en petit, qui courent autour de la montagne
export const KIN_LAMB = ['.w.w.....', '.w.w.....', 'kkkww....', 'kbkwww...', 'kkkwwwww.', '..wwwwwww', '..w.ww.w.', '.w..w...w'];
export const KIN_WOLF = ['.k.k.......', 'kkkkk......', 'kbwkkkkkk..', 'wwwkkkkkkkk', '..kkkkkkkk.', '..kk.kk.kkk', '.k..k...k..'];
// Mordekaiser sur son trône : le dossier hérissé, puis lui, assis, la masse posée contre sa jambe
export const MORDE_THRONE = { rows: [
  '..t.......t.......t..', '..t...t..ttt..t...t..', '.ttt..t..tgt..t..ttt.', '.tgt.ttt.ttt.ttt.tgt.', '.ttttttttttttttttttt.', '.tsssssssssssssssstt.', '.tsssg..g..g..gsssst.', '.tsssaa.aaa.aassssst.', '.tsssaaaaaaaaassssst.', '.tsssakkakkakassssst.', '.tsssagkkkgkaassssst.', '.tssssaaaaaaasssssst.',
  '.taaassakakassaaasst.', '.taaaaaaaaaaaaaaasst.', '.taagaaaddaddaaagast.', '.taaasaddddddasaaast.', 'ttkkssddgggddsskksttt', 'tttaaaddgggddaaaatttt', 'tstaaaaaaaaaaaaaatsts', 'tstaaaaddddaaaaaatsts', '.tsaaaass.saaaasmmst.', '.tsaaasssssaaasmmgmt.', '.tsaaasssssaaasmgggm.', '.ttkkktttttkkktmmgmt.', 'ttttttttttttttttmmttt', 'tstststststststststst'],
  pal: { ...MORDE_PAL, t: '#1a2036', s: '#0d1122' } };
export const MARKET_BOAT = { rows: BOAT, pal: { b: '#7c4a24', d: '#4a2a14', p: '#a16207', l: '#fde68a', o: '#fbbf24' } };

// Ambiance : color (interface), puff (trois teintes de la nappe, de la plus claire à la plus sombre),
// tint (voile posé sur la montagne ; veil : sa force), thick (épaisseur des nappes), snow (temps qu'il fait), mood (musique).
// land : couleur que prend le sol (amt : à quel point) et celle des arbres (dead : arbres morts).
export const THEMES = {
  mist: { color: '#34d399', puff: ['110,231,183', '45,150,120', '13,78,66'], tint: ['3,34,31', '52,211,153'], thick: 1, snow: null, mood: ['mist', 'boss'] },
  ice: { color: '#7dd3fc', puff: ['240,249,255', '125,185,225', '50,90,140'], tint: ['12,34,70', '186,230,253'], thick: 0.5, veil: 0.14, snow: 'blizzard', mood: ['ice', 'iceBoss'], land: { top: [236, 245, 255], amt: 0.94, side: [176, 196, 224], ice: true, tree: ['#dbeafe', '#f8fafc'] } },
  masks: { color: '#c4b5fd', puff: ['221,214,254', '110,95,180', '45,36,95'], tint: ['24,18,58', '167,139,250'], thick: 0.45, snow: 'petals', mood: ['masks', 'masksBoss'], land: { top: [96, 76, 158], amt: 0.46, tree: ['#c05fae', '#8f4aa3'] } },
  death: { color: '#2ee6d0', puff: ['150,240,232', '44,104,132', '14,24,46'], tint: ['8,12,30', '60,190,210'], thick: 0.3, snow: 'souls', mood: ['death', 'deathBoss'], land: { top: [66, 68, 104], amt: 0.86, side: [40, 44, 66], dead: true } },
  market: { color: '#fbbf24', puff: ['190,200,150', '90,110,95', '40,55,55'], tint: ['22,24,16', '200,150,60'], thick: 0.16, snow: 'fireflies', mood: ['market', 'marketBoss'], land: { top: [84, 100, 62], amt: 0.4, tree: ['#4f7a35', '#3c6130'] } },
  list: { color: '#f87171', puff: ['150,170,185', '62,84,104', '20,34,50'], tint: ['8,18,34', '120,30,40'], thick: 0.7, snow: 'rain', mood: ['mist', 'boss'] },
  scythe: { color: '#fb7185', puff: ['254,150,150', '150,40,55', '60,14,26'], tint: ['34,6,14', '244,63,94'], thick: 0.55, snow: 'embers', mood: ['boss', 'boss'] },
  sun: { color: '#fcd34d', puff: ['254,240,170', '210,160,70', '120,80,30'], tint: ['40,24,4', '251,191,36'], thick: 0.35, snow: 'sand', mood: ['sun', 'sun'] },
  time: { color: '#38bdf8', puff: ['190,225,255', '80,130,190', '28,55,100'], tint: ['8,22,46', '96,165,250'], thick: 0.35, snow: 'frozen', mood: ['time', 'time'] },
  conquest: { color: '#ef4444', puff: ['170,150,145', '85,62,60', '34,22,22'], tint: ['24,8,8', '185,28,28'], thick: 0.75, snow: 'embers', mood: ['boss', 'boss'] },
};
export const bossSvg = (type, cls = '') => {
  const { rows, pal } = BOSSES[type]; const w = Math.max(...rows.map((r) => r.length)), h = rows.length;
  return `<svg class="bossart ${cls}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true">${rows.map((r, y) => [...r].map((ch, x) => (ch === '.' ? '' : `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${pal[ch]}"/>`)).join('')).join('')}</svg>`;
};
