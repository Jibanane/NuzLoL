// Postes habituels de chaque champion (clés Data Dragon), pour la roue joker de la sélection.
// Un champion absent de la liste (sorti après) est classé d'après ses tags Riot.
const R = {
  top: 'Aatrox Akali Ambessa Camille Chogath Darius DrMundo Fiora Gangplank Garen Gnar Gragas Gwen Heimerdinger Illaoi Irelia Jax Jayce Kayle Kennen Kled KSante Malphite Mordekaiser Nasus Olaf Ornn Pantheon Poppy Quinn Renekton Riven Rumble Sett Shen Singed Sion Sylas TahmKench Teemo Trundle Tryndamere Urgot Vayne Vladimir Volibear Warwick MonkeyKing Yasuo Yone Yorick Zaahen Aurora Cassiopeia Ryze Gragas Varus Smolder',
  jungle: 'Amumu Belveth Briar Diana Ekko Elise Evelynn Fiddlesticks Gragas Graves Gwen Hecarim Ivern JarvanIV Karthus Kayn Khazix Kindred LeeSin Lillia MasterYi Naafiri Nidalee Nocturne Nunu Olaf Poppy Rammus RekSai Rengar Sejuani Shaco Shyvana Skarner Sylas Taliyah Talon Trundle Udyr Vi Viego Volibear Warwick MonkeyKing XinZhao Zac Zed Qiyana Brand Zyra Jax Mordekaiser Pantheon',
  middle: 'Ahri Akali Akshan Anivia Annie AurelionSol Aurora Azir Cassiopeia Corki Diana Ekko Fizz Galio Hwei Irelia Kassadin Katarina Leblanc Lissandra Lux Malzahar Mel Naafiri Neeko Orianna Qiyana Ryze Smolder Swain Sylas Syndra Taliyah Talon TwistedFate Veigar Velkoz Vex Viktor Vladimir Xerath Yasuo Yone Zed Ziggs Zoe Heimerdinger Tristana Brand Pantheon Lucian',
  bottom: 'Aphelios Ashe Caitlyn Corki Draven Ezreal Jhin Jinx Kaisa Kalista KogMaw Lucian MissFortune Nilah Samira Senna Seraphine Sivir Smolder Tristana Twitch Varus Vayne Xayah Yunara Zeri Ziggs Hwei Karthus Swain Yasuo Mel',
  utility: 'Alistar Bard Blitzcrank Brand Braum Janna Karma Leona Lulu Lux Milio Morgana Nami Nautilus Neeko Pantheon Pyke Rakan Rell Renata Senna Seraphine Sona Soraka Swain TahmKench Taric Thresh Velkoz Xerath Yuumi Zilean Zyra Maokai Poppy Hwei Mel Shaco Camille Elise',
};
const TAG_ROLE = { Fighter: ['top', 'jungle'], Tank: ['top', 'jungle', 'utility'], Mage: ['middle'], Assassin: ['middle', 'jungle'], Marksman: ['bottom'], Support: ['utility'] };
const SETS = Object.fromEntries(Object.entries(R).map(([k, v]) => [k, new Set(v.split(/\s+/))]));
const KNOWN = new Set(Object.values(SETS).flatMap((s) => [...s]));

// position LCU : top | jungle | middle | bottom | utility ('' en partie sans postes)
export function fitsRole(champ, position) {
  if (!SETS[position]) return true;
  if (KNOWN.has(champ.key)) return SETS[position].has(champ.key);
  return (champ.tags || []).some((t) => (TAG_ROLE[t] || []).includes(position));
}
export const ROLE_FR = { top: 'Top', jungle: 'Jungle', middle: 'Mid', bottom: 'ADC', utility: 'Support' };
