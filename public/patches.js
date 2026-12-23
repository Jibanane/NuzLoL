// Historique des versions, de la plus récente à la plus ancienne. Rien d'autre à modifier pour publier une version :
//   X.0.0  grosse mise à jour   1.X.0  petit ajout   1.0.X  correction de bugs seulement
// La version complète est aussi celle de package.json (un test vérifie qu'elles sont égales).
//   Bug corrigé  : monter `version` de la première entrée et ajouter { in: '2.0.1', text } en tête de ses `fixes`.
//                  Le patchnote ne s'ouvre pas tout seul, le bouton du haut affiche seulement une pastille.
//   Retouche     : trop petite pour être un ajout, mais pas un bug : monter le Z et réécrire la phrase concernée, sans nouvelle ligne.
//   Ajout        : nouvelle entrée en tête de liste. Le patchnote s'ouvre tout seul au premier lancement.
// theme : couleurs du décor (sky : haut et bas du ciel, land : montagne, color : accent).
// stars : ce qui se tient sur la crête. { world } reprend un event (nom, texte et couleur), sinon { ico, name, text }.
export const PATCHES = [
  {
    version: '2.5.0', date: '22 décembre 2026', name: 'Un tour de plus',
    theme: { sky: ['#0d1830', '#b4532a'], land: '#1b1a33', color: '#fdba74' },
    stars: [
      { ico: 'wheel', name: 'La roulette tourne plus souvent', text: 'Une roulette toutes les 2 victoires, et une à chacune de tes 5 premières parties, même perdues.' },
      { ico: 'rules', name: 'À ton rythme', text: 'Le nombre de victoires et de premières parties se règle en haut de l\'onglet Règles.' },
    ],
    news: [
      'Pendant les 5 premières parties, la roue tourne avant la mort du champion. Perdre ton dernier champion ne termine donc plus la run.',
      'Les runs en cours passent au nouveau rythme, sauf si tu avais changé ces règles.',
      'En classée aussi, ce sont les victoires qui comptent. Le palier de 100 LP peut se remettre dans les Règles.',
      'Les objets sont bloqués pendant une partie, jusqu\'à ce que son résultat soit compté.',
    ],
    better: [
      'Chaque kill peut capturer le champion tué : 2 % au premier, 3 % au deuxième, 4 % au troisième, et ainsi de suite.',
      'Un petit bandeau t\'annonce la capture en pleine partie. Le champion est gardé, même si tu perds.',
      'En mode Casu, ton rang LoL ne s\'affiche plus sur l\'overlay en partie.',
      'Une fois un petit event passé, chaque partie a 20 % de chances d\'amener un World Event, au lieu de 40 %.',
      'Les World Events demandent 4 champions vivants, PC compris. Tahm Kench peut venir n\'importe quand.',
      'La roulette attend que tu sois revenu sur NuzLoL pour tourner.',
      'Le préréglage Splinter garde son rythme d\'origine.',
    ],
    fixes: ['Viego prend l\'apparence de ceux qu\'il achève : ses morts ne sont plus comptées comme celles de tes alliés.', 'L\'overlay ne devient plus minuscule en sélection quand tu relances NuzLoL avec le client ouvert.', 'Une roue restée en attente à la fermeture de NuzLoL tourne toute seule au lancement suivant.'],
  },
  {
    version: '2.4.0', date: '22 décembre 2026', name: 'Prêt au combat',
    theme: { sky: ['#160f33', '#6d3fb8'], land: '#1d1540', color: '#c4b5fd' },
    stars: [
      { ico: 'shield', name: 'Ton build dans LoL', text: 'Verrouille ton champion : ses runes sont déjà prêtes, et son build t\'attend dans la boutique.' },
      { ico: 'bag', name: 'La Capsule Technique', text: 'Un nouvel objet qui débloque un build pour un champion qui n\'en a pas, comme ton starter.' },
    ],
    news: [
      'Les runes du champion s\'importent toutes seules quand tu le verrouilles, dans une page NuzLoL.',
      'Le build de chaque champion de l\'équipe apparaît dans la boutique en partie.',
      'La Capsule Technique trouve son build chez un joueur croisé dans tes dernières parties, sinon elle prend des objets conseillés.',
      'Tu la reçois au palier 10 du dresseur, ou en Cadeau du Prof.',
      'Un bouton « Importer dans LoL » sur la fiche de chaque champion.',
    ],
    better: [
      'Les nouvelles captures gardent toutes les runes de l\'adversaire, pas seulement la rune clé.',
      'Tes pages de runes et tes ensembles d\'objets à toi ne sont jamais modifiés. L\'import se coupe dans l\'onglet Règles.',
    ],
    fixes: ['La fiche entoure les bons objets à construire à la première partie : les bottes ne prennent plus une place.'],
  },
  {
    version: '2.3.0', date: '22 décembre 2026', name: 'Une victoire, un pas',
    theme: { sky: ['#0b1a33', '#2f7a6b'], land: '#12263a', color: '#86efac' },
    stars: [
      { ico: 'mountain', name: 'La montée Casu', text: 'Chaque victoire de ta run te fait grimper. Le camp Fer est à 5 victoires, le camp Maître à 80.' },
      { ico: 'swords', name: 'Casu ou Ranked', text: 'Un slider en haut de l\'Aventure branche la montagne sur ton rang.' },
    ],
    news: [
      'La montagne se grimpe maintenant aux victoires, même sans jouer en classée. Les camps sont à 5, 10, 20, 30, 40, 50, 60 et 80 victoires.',
      'Le mode Casu est activé pour tout le monde, runs en cours comprises. Pour retrouver ton rang et tes LP, passe le slider sur Ranked : ton choix est gardé pour tes prochaines runs.',
      'En Casu, les arènes s\'ouvrent quand tu atteins un camp avec tes victoires. Les camps que tu avais déjà dépassés n\'en ouvrent pas.',
    ],
    better: [
      'Les joueurs du salon et ton rival fantôme se comparent à toi en victoires. Tes amis LoL restent placés selon leur rang.',
      'L\'ancien « Mode Casu » de l\'onglet Dresseur s\'appelle maintenant « Montée au niveau 30 ».',
      'Les succès Or, Diamant et Maître demandent toujours le vrai rang en classée.',
    ],
    fixes: [],
  },
  {
    version: '2.2.0', date: '22 décembre 2026', name: 'Profils et salon',
    theme: { sky: ['#10122b', '#7a2f4f'], land: '#1c1730', color: '#f9a8d4' },
    stars: [
      { ico: 'multi', name: 'Le salon en un clic', text: 'NuzLoL l\'ouvre sur ton PC. Tu copies l\'invitation, ton ami la colle, et vous vous voyez.' },
      { ico: 'trainer', name: 'Ton profil', text: 'Ton champion favori en photo, un de tes skins en fond. Tu le modifies dans Dresseur.' },
      { ico: 'swords', name: 'La fiche des rivaux', text: 'Clique sur un rival : son équipe et son bilan s\'affichent au-dessus de son personnage.' },
    ],
    news: [
      'Dans Multijoueur, chaque joueur du salon a sa carte. Un clic ouvre son profil : ses stats, ses champions, leurs titres, leurs surnoms et leurs skins.',
      'Plus besoin de Lancer_Serveur.bat : le salon tourne dans NuzLoL, tant que son créateur le garde ouvert.',
      'Un clic sur un rival, dans la liste ou sur la montagne, ouvre sa fiche. Son équipe s\'affiche si vous êtes dans le même salon.',
    ],
    better: [
      'Un ami qui est aussi dans ton salon n\'apparaît plus en double dans les rivaux et sur la montagne.',
      'Un rival pas encore classé attend au camp de base au lieu d\'être invisible.',
    ],
    fixes: [],
  },
  {
    version: '2.1.3', date: '22 décembre 2026', name: 'Entrée en scène',
    theme: { sky: ['#0c0a1f', '#4a2c6e'], land: '#1a1430', color: '#c4b5fd' },
    stars: [
      { ico: 'mountain', name: 'L\'arrivée des World Boss', text: 'La montagne gèle, la brume s\'abat sur elle comme une vague, ou un château sort du sol.' },
      { ico: 'star', name: 'Une vraie fenêtre de tutoriel', text: 'Survole les mots surlignés pour savoir ce qu\'ils veulent dire.' },
      { world: 'masks' },
    ],
    news: [
      'Chaque World Event arrive et repart dans une animation, dans la fenêtre de la montagne, avec sa propre musique. Elle t\'attend si tu es encore sur LoL.',
      'Le World Boss lâche une dernière réplique quand il s\'en va.',
      'Le tutoriel s\'ouvre dans une vraie fenêtre, avec les objets et les mécaniques surlignés.',
      'Un clic sur un World Boss de la montagne t\'amène à la fenêtre de son event.',
      'Un bateau au loin annonce Tahm Kench une partie avant son arrivée.',
    ],
    better: [
      'Les events s\'appellent maintenant Le Royaume des Morts, Le Marché et Le Pacte de Glace.',
      'La lune de Kindred est partagée entre Agneau et Loup.',
      'Le Marché s\'ouvre directement sous la montagne, sans fenêtre en plus.',
      'L\'overlay ne montre que ton équipe, et aucun event ne s\'affiche pendant tes parties.',
      'Les champions réanimés courent sur la montagne jusqu\'à ta prochaine partie seulement.',
      'La barre d\'event grandit un peu au survol.',
    ],
    fixes: [
      { in: '2.1.3', text: 'Une sauvegarde abîmée est récupérée au lieu d\'être effacée.' },
      { in: '2.1.3', text: 'Une mise à jour interrompue ne casse plus l\'app.' },
      { in: '2.1.3', text: 'Une run ne reste plus bloquée avec une équipe vide ou un seul champion fatigué.' },
      { in: '2.1.3', text: 'Annuler ne peut plus effacer une partie terminée.' },
      { in: '2.1.3', text: 'La Partie rapide (Swiftplay) compte bien.' },
      { in: '2.1.3', text: 'La carte Prochaine roulette affiche le bon nombre de LP.' },
      { in: '2.1.3', text: 'Un joueur du salon ne peut plus faire planter l\'app des autres.' },
      { in: '2.1.3', text: 'Tahm Kench ne dévore plus sans te demander le champion que tu viens de jouer.' },
      { in: '2.1.2', text: 'La lueur qui suit la souris dans le tutoriel n\'est plus coupée.' },
      { in: '2.1.1', text: 'Les points du tutoriel sont centrés.' },
      { in: '2.1.1', text: 'Les noms des champions réanimés se cachent derrière la montagne.' },
      'Les musiques de Lissandra et de Kindred n\'ont plus de notes trop aiguës.',
      'Le patchnote se ferme sans saccade.',
      'Le ruban affiche « niveau 10 » au lieu de « au niveau 10 ».',
    ],
  },
  {
    version: '2.0.0', date: '22 décembre 2026', name: 'World Events',
    theme: { sky: ['#0a0f24', '#2b2a5c'], land: '#151a36', color: '#a5b4fc' },
    stars: [{ world: 'mist' }, { world: 'ice' }, { world: 'masks' }, { world: 'death' }, { world: 'market', quote: 'Tout a un prix.' }],
    news: [
      'Quatre World Events prennent possession de ta montagne pendant plusieurs parties, chacun avec ses règles et son World Boss.',
      'Le Marché accoste parfois entre deux events.',
      'Chaque event change le décor, la musique, les sons et les fenêtres du jeu.',
      'Les World Boss parlent quand ils arrivent, et ils peuvent rejoindre ton équipe.',
      'De nouveaux succès récompensent les runs parfaites de chaque event.',
      'De nouveaux objets, à donner d\'un clic : l\'objet suit ta souris jusqu\'au champion.',
      'Le cimetière est refait : chaque tombe porte la raison et la date de la mort, et son allure dépend de ce qui a tué le champion.',
      'Le cimetière change de décor pendant les events, et les âmes exilées par Mordekaiser y errent.',
      'Ce patchnote, avec un bouton en haut à droite pour le retrouver.',
    ],
    better: [
      'L\'overlay est plus petit et plus discret, en sélection comme en partie.',
      'Dans le client, tes victoires et tes défaites s\'affichent en couleur.',
      'Ton rang se met à jour en direct, même quand le suivi est coupé.',
      'Les parties jouées sans suivi apparaissent dans le résumé de fin de session.',
      'Les légendaires ont un halo bleu platine.',
      'Renommer un champion ou graver une épitaphe s\'ouvre dans une vraie fenêtre du jeu.',
      'La tente Maître reste grise tant que tu ne l\'as pas atteinte.',
    ],
    fixes: [
      'L\'overlay est plus léger : il ne sollicite plus la carte graphique.',
      'NuzLoL tourne au ralenti quand tu es sur LoL.',
      'Mordekaiser, son trône et son château restent en place quand la montagne tourne.',
      'Les tombes sont plantées dans le sol et apparaissent toutes ensemble.',
      'La roue ne dévoile plus le champion avant de s\'arrêter.',
      'Les animations de fin de partie passent l\'une après l\'autre, sans se chevaucher.',
      'Les hautes herbes et le ballon passent bien derrière la montagne.',
      'Le reset du Pokédex oublie aussi les champions de la run en cours.',
    ],
  },
  {
    version: '1.7.0', date: '21 décembre 2026', name: 'La Team One',
    theme: { sky: ['#1a0b16', '#5b1a2c'], land: '#241019', color: '#fb7185' },
    stars: [{ ico: 'wheel', name: 'Roue joker', text: 'Tous tes champions sont bannis ou pris ? Une roue t\'en prête un du bon poste, le temps d\'une partie.' }, { ico: 'chain', name: 'Team One', text: 'Elle kidnappe un de tes champions, et le rend à ta prochaine victoire.' }, { ico: 'camera', name: 'Overlay automatique', text: 'Il s\'installe et se lance tout seul avec NuzLoL.' }],
    news: ['La roue joker, quand plus aucun de tes champions n\'est jouable.', 'La Team One remplace la Team Rocket.', 'L\'overlay se lance avec NuzLoL et suit la fenêtre du client.', 'Un bouton met en pause le suivi des parties.', 'Le résumé de fin de session devient interactif.'],
    better: ['L\'équipe est limitée à 6 champions.', 'Les niveaux demandent deux fois plus d\'XP.', 'Les rubans et les récompenses de niveau sont plus lisibles.', 'Un skin déjà gagné ne retombe plus.'],
    fixes: ['L\'installation de l\'overlay se répare toute seule.', 'La flèche de la roue s\'anime de nouveau.', 'Les halos des anneaux ne sont plus coupés.', 'L\'ancien écran de choix du starter n\'apparaît plus avant l\'intro.'],
  },
  {
    version: '1.6.0', date: '21 décembre 2026', name: 'La montagne vivante',
    theme: { sky: ['#0b2238', '#c2703d'], land: '#1c2f2b', color: '#fdba74' },
    stars: [{ ico: 'mountain', name: 'L\'ascension', text: 'Ton personnage grimpe ou glisse à chaque partie, avec un altimètre.' }, { ico: 'grave', name: 'Le cimetière', text: 'Les morts ont leur tombe en pixel art, sur la montagne aussi.' }, { ico: 'idle', name: 'Bilan de la soirée', text: 'Tout ce que tu as fait, quand tu fermes LoL.' }],
    news: ['Montée et glissade animées sur la montagne.', 'Bilan de la soirée quand LoL se ferme.', 'Récap d\'après-partie sur l\'overlay.', 'Glisser-déposer dans l\'équipe, et Ctrl+Z pour annuler.'],
    better: ['Volumes séparés pour la musique, les sons et les cinématiques.', 'Le cimetière passe en pixel art.'],
    fixes: ['Les noms des rivaux se cachent derrière la montagne.', 'Le survol des balls fonctionne de nouveau.'],
  },
  {
    version: '1.5.0', date: '21 décembre 2026', name: 'Le Professeur Claude',
    theme: { sky: ['#10243f', '#3b7fb0'], land: '#17324a', color: '#7dd3fc' },
    stars: [{ ico: 'runner', name: 'L\'intro', text: 'Le Professeur Claude t\'accueille et te fait choisir ton premier champion parmi trois balls.' }, { ico: 'trainer', name: 'Le dresseur', text: 'Sa jauge avance de ball en ball.' }],
    news: ['L\'intro du Professeur Claude, avec sa musique et ses trois starters.', 'La mascotte de Claude Code devient ton avatar par défaut.', 'Un clic sur un ami fait tourner la montagne jusqu\'à lui.'],
    better: ['Bilan, meilleur champion et titres dans l\'équipe.', 'L\'app propose de passer LoL en Sans bordure.', 'Le choix de l\'écran pour l\'overlay, avec Ctrl+Maj+P.'],
    fixes: ['La cinématique de mort finale s\'affiche dans l\'overlay.', 'La barre d\'onglets ne déborde plus.', 'Plus de lignes entre les pixels des sprites.'],
  },
  {
    version: '1.4.0', date: '21 décembre 2026', name: 'L\'Aventure',
    theme: { sky: ['#0b1d33', '#2f7d6b'], land: '#15332f', color: '#6ee7b7' },
    stars: [{ ico: 'mountain', name: 'La page Aventure', text: 'La montagne devient la page principale, plus grande, avec du zoom.' }, { ico: 'star', name: 'Champion favori', text: 'Il s\'affiche sur ton profil et grimpe à ta place.' }, { ico: 'multi', name: 'Rivaux', text: 'Tes amis LoL grimpent sur la même montagne que toi.' }],
    news: ['La montagne devient la page principale.', 'Un camp par rang, avec ses divisions et ses LP.', 'Champion favori et page de stats.', 'Rivaux choisis dans ta liste d\'amis, avec leurs montées et leurs chutes.'],
    better: ['Le décor change selon l\'event en cours.', 'Équipe compacte, sac plus clair.', 'Les boutons du haut répondent au survol et au clic.'],
    fixes: ['La montagne n\'est plus coupée sur les bords.', 'Le halo des shiny et le reset fonctionnent correctement.'],
  },
  {
    version: '1.3.0', date: '21 décembre 2026', name: 'Les skins',
    theme: { sky: ['#1c1036', '#7c3aa8'], land: '#25174a', color: '#d8b4fe' },
    stars: [{ ico: 'palette', name: 'Tickets skin', text: 'Un ticket ouvre une roue de skins pour ton champion.' }, { ico: 'pension', name: 'PC et Pension', text: 'De la place pour ceux qui ne jouent pas.' }],
    news: ['Tickets skin et roue des skins.', 'PC et Pension.', 'Capture à suspense pour les shiny.', 'Le Pokédex s\'ouvre au clic.'],
    better: ['Les objets s\'expliquent au survol.', 'Onglets en ligne ou en barre latérale.'],
    fixes: ['La montagne ne s\'affiche plus en double.'],
  },
  {
    version: '1.2.0', date: '20 décembre 2026', name: 'La roulette',
    theme: { sky: ['#1d0f0f', '#a3441f'], land: '#2c1614', color: '#fbbf24' },
    stars: [{ ico: 'wheel', name: 'La roulette', text: 'Douze champions, et plus de chances pour ceux que tu as tués.' }, { ico: 'arena', name: 'Les arènes', text: 'Un défi à chaque nouveau rang, un badge à la clé.' }, { ico: 'shield', name: 'Ceinture Force', text: 'Elle sauve ton champion d\'une défaite.' }],
    news: ['La roulette, façon Splinter.', 'Arènes, badges, rival et saisons.', 'Progression de dresseur.', 'Légendaires, classes et échanges.', 'Champions shiny et surnoms.', 'Mode streamer, thèmes et tutoriel.'],
    better: ['Des icônes dessinées remplacent les émojis.', 'L\'overlay rappelle ton champion dans le client.'],
    fixes: ['« Ignorer cette partie » ignore vraiment la partie.'],
  },
  {
    version: '1.1.0', date: '20 décembre 2026', name: 'Pokédex et succès',
    theme: { sky: ['#0d1533', '#4058b8'], land: '#17204a', color: '#93c5fd' },
    stars: [{ ico: 'dex', name: 'Pokédex', text: 'Tous les champions croisés, run après run.' }, { ico: 'trophy', name: 'Succès', text: 'Des trophées pour tes exploits.' }, { ico: 'sound', name: 'Musique', text: 'Une ambiance lofi et de nouveaux sons.' }],
    news: ['Pokédex, succès et classement.', 'Musique lofi et nouveaux sons.', 'La montagne en pixel art.', 'Mode Hardcore.', 'Récap à partager et annonces Discord.'],
    better: [], fixes: ['Les onglets s\'affichent toujours correctement.'],
  },
  {
    version: '1.0.0', date: '20 décembre 2026', name: 'Le début de l\'aventure',
    theme: { sky: ['#101a38', '#b03a3a'], land: '#1a2145', color: '#fca5a5' },
    stars: [{ ico: 'team', name: 'Ton équipe', text: 'Une défaite, et le champion joué meurt.' }, { ico: 'multi', name: 'À plusieurs', text: 'Équipes, captures et morts partagées dans un salon.' }],
    news: ['Le Nuzlocke, branché sur le client LoL.', 'Parties, kills, objets et LP lus tout seuls.', 'Salon multijoueur.', 'Mises à jour automatiques.'],
    better: [], fixes: [],
  },
];
export const VERSION = PATCHES[0].version;
export const minor = (v) => String(v || '').split('.').slice(0, 2).join('.');
// la dernière grosse mise à jour (X.0) : c'est elle que le bouton ouvre
export const majorIndex = (list = PATCHES) => Math.max(0, list.findIndex((p) => /^\d+\.0\./.test(p.version)));
// ce qui s'ouvre au lancement. Une seule version de retard : elle seule. Plusieurs : la grosse mise à jour, puis la dernière.
export function catchUp(seen, list = PATCHES) {
  if (announce(seen, list[0].version) !== 'open') return [];
  const at = list.findIndex((p) => minor(p.version) === minor(seen)); const big = majorIndex(list);
  return big === 0 || at === 1 ? [0] : [big, 0];
}
// au lancement : une version avec des ajouts s'annonce seule, une version de bugs se contente d'une pastille
export const announce = (seen, now = VERSION) => (seen === now ? null : minor(seen) === minor(now) ? 'dot' : 'open');
