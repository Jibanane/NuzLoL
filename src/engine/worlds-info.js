// Textes et réglages des World Events : noms, tutoriels, couleurs. Aucune règle ici (voir worlds.js).
// L'interface et l'overlay les reçoivent tels quels : changer un texte ici le change partout.
//   brief  l'event en deux phrases (succès, règles)     when   sa condition, en plus de celles communes à tous
//   small  un petit event, tiré avec les events ordinaires (il n'occupe pas la place d'un World Event)
//   draft  pas encore en jeu : visible et jouable seulement dans la console admin. Enlève la ligne pour l'activer.
export const WORLDS = {
  mist: {
    name: 'La Brume noire', boss: 'Viego', champ: 'Viego', icon: '🌫', color: '#34d399', when: '',
    brief: 'Viego corrompt tes champions. Gagne avec eux pour les guérir avant qu\'il ne monte sur la montagne, à la troisième partie.',
  },

  ice: {
    name: 'Le Pacte de glace', boss: 'Lissandra', champ: 'Lissandra', icon: '❄', color: '#7dd3fc', when: '',
    brief: 'Lissandra gèle un champion par partie. Au bout de 3 parties, tu lui en abandonnes un et elle te laisse un morceau de Glace pure.',
    tagline: 'La Sorcière de glace réclame un sacrifice.',
    tuto: [
      ['La glace avance', 'Lissandra emprisonne un de tes champions dans la glace noire dès son arrivée, puis un autre après chacune des deux parties suivantes.'],
      ['Impossible de les jouer', 'Un champion gelé reste dans ton équipe, mais tu ne peux ni le jouer, ni le déplacer. Il t\'en restera toujours au moins un de libre.'],
      ['Le prix du pacte', 'Après 3 parties, tu choisis un des champions gelés : il meurt, et tous les autres sont libérés.'],
      ['Ce que tu y gagnes', 'Un morceau de Glace pure : il protège un champion de 2 défaites, mais il ne gagne plus de niveau tant qu\'il est gelé. Et une chance sur cinq que Lissandra rejoigne ton équipe.'],
    ],
  },
  masks: {
    name: 'Le Festival des Masques', boss: 'Kindred', champ: 'Kindred', icon: '🎭', color: '#c4b5fd', when: 'au moins 6 champions vivants',
    brief: 'Pendant 3 parties, chaque victoire peut ramener un mort, et chaque défaite en réclame un deuxième.',
    tagline: 'Agneau et Loup dansent autour de ta montagne.',
    tuto: [
      ['Trois parties, deux masques', 'Le festival dure 3 parties. À chacune, soit Agneau est clémente, soit Loup a faim.'],
      ['Une victoire apaise Agneau', 'Tu peux ramener à la vie le dernier champion mort. Si Loup en a emporté deux d\'un coup, tu choisis lequel des deux revient.'],
      ['Une défaite nourrit Loup', 'Le champion joué meurt, comme d\'habitude, et tu dois en offrir un autre à Loup. Il peut venir de ton PC.'],
      ['Les masques', 'Trois victoires donnent le Masque d\'Agneau, trois défaites le Masque de Loup. Réunis les deux dans la même run, même à des festivals différents, et Kindred te rejoint.'],
    ],
  },
  death: {
    name: 'Return of the Death Realm', boss: 'Mordekaiser', champ: 'Mordekaiser', icon: '💀', color: '#4ade80', when: 'au moins 3 champions morts',
    brief: 'Pendant 3 parties, seuls tes champions morts peuvent jouer. Ceux qui gagnent reviennent, ceux qui perdent sont exilés.',
    tagline: 'Les morts ont une dernière bataille à livrer.',
    tuto: [
      ['Seuls les morts combattent', 'Pendant 3 parties, tu ne peux jouer que tes champions morts, et chacun une seule fois.'],
      ['Une victoire arrache une âme', 'Le champion joué reviendra à la fin de l\'event, pour autant de parties que tu auras gagné de combats. Il porte alors l\'icône « réanimé par Mordekaiser », ne prend pas de place dans l\'équipe et se joue quand tu veux.'],
      ['Une défaite l\'exile pour toujours', 'Son âme reste dans le Royaume des morts. Plus aucun objet ni event ne pourra la ramener.'],
      ['Trois victoires', 'Mordekaiser rejoint ton équipe et te laisse sa Masse du Royaume spirituel : elle échange l\'âme d\'un champion vivant contre celle d\'un mort.'],
    ],
  },
  market: {
    name: 'Le Frog Market', boss: 'Tahm Kench', champ: 'TahmKench', icon: '🐸', color: '#fbbf24', small: true, when: '',
    brief: 'Tahm Kench offre jusqu\'à 3 tours de roue. Après ta prochaine partie, il réclame un champion par tour, sauf pour les shiny.',
    tagline: 'Un bateau accoste au pied de la montagne.',
    tuto: [
      ['Une offre alléchante', 'Tahm Kench t\'offre jusqu\'à 3 tours de roue gratuits, avec 10 fois plus de chances de tomber sur un shiny. Tu peux aussi refuser, sans conséquence.'],
      ['Tout se paie', 'Après ta prochaine partie, il réclame la vie d\'autant de champions de ton équipe que tu as pris de tours. C\'est toi qui choisis lesquels.'],
      ['Un shiny ne compte pas', 'Trois tours dont un shiny : tu ne dois que deux champions.'],
      ['Pas de tricherie', 'Dès le premier tour, ton équipe est bloquée jusqu\'au paiement : ni PC, ni pension, ni échange.'],
      ['Le gros lot', 'Prends les 3 tours et tombe sur au moins un shiny : Tahm Kench te rejoint et te laisse une Pièce d\'or, à échanger contre l\'objet de ton choix.'],
    ],
  },
  list: {
    name: 'La Liste de Pyke', boss: 'Pyke', champ: 'Pyke', icon: '🩸', color: '#f87171', draft: true,
    tagline: 'Trois de tes champions sont sur la liste.',
    tuto: [
      ['Trois noms sur la liste', 'Pyke a noté trois champions de ton équipe. Chaque partie, tu peux en rayer un, même si ce n\'est pas lui que tu joues.'],
      ['Un contrat par partie', 'Il désigne un adversaire au début de la partie. Participe à 3 kills sur lui, en le tuant ou en assistant, et le nom est rayé. Une défaite n\'annule pas le contrat.'],
      ['Ceux qui restent', 'À la fin, Pyke emporte les champions encore sur la liste, pour autant de parties qu\'il reste de noms.'],
      ['Ce que tu y gagnes', 'Un nom ou moins : le Carnet du noyé, où tu écris le nom d\'un champion pour le capturer dès que tu le tueras. Aucun nom : un champion légendaire en plus.'],
    ],
  },
  scythe: {
    name: 'La Faux de Rhaast', boss: 'Rhaast', champ: 'Kayn', icon: '☄', color: '#fb7185', draft: true,
    tagline: 'La faux murmure. Quelqu\'un doit la porter.',
    tuto: [
      ['Choisis un porteur', 'Confie la faux à un champion de ton équipe et joue-le pendant 3 parties. Il ne peut pas mourir tant qu\'il la tient.'],
      ['Rouge ou bleu', 'Tuer un Tank ou un Combattant nourrit Rhaast d\'une âme rouge. Tuer un Mage, un Tireur, un Assassin ou un Support renforce ton champion d\'une âme bleue.'],
      ['Les faux pas', 'Une défaite, ou une partie jouée avec un autre champion, donne 5 âmes rouges.'],
      ['Si le bleu l\'emporte', 'Tu gardes la faux et un champion légendaire te rejoint.'],
      ['Si le rouge l\'emporte', 'Tu gardes la faux, mais le porteur devient un Darkin : il gagne le double d\'XP, et à sa prochaine défaite il dévore ton champion le plus faible au lieu de mourir.'],
    ],
  },
  sun: {
    name: 'Le Disque solaire', boss: 'Xerath', champ: 'Xerath', icon: '☀', color: '#fde047', draft: true,
    tagline: 'Shurima cherche un champion à élever.',
    tuto: [
      ['Désigne un élu', 'Chaque autre champion de ton équipe lui prête un niveau. Ceux de niveau 1 ne prêtent rien.'],
      ['Trois parties pour s\'élever', 'Chaque victoire avec l\'élu fait monter le disque d\'un cran. L\'élu ne meurt pas pendant l\'event.'],
      ['Trois crans : la Transcendance', 'L\'élu garde tous les niveaux prêtés. C\'est le seul moyen de dépasser le niveau 10. Tu reçois aussi un Éclat solaire et un champion légendaire.'],
      ['Deux crans', 'Chacun récupère son niveau et tu reçois un Éclat solaire.'],
      ['Moins de deux crans', 'Les niveaux prêtés sont perdus et Xerath enferme l\'élu, une partie par cran manquant.'],
    ],
  },
  time: {
    name: 'L\'Heure brisée', boss: 'Zilean', champ: 'Zilean', icon: '⏳', color: '#38bdf8', draft: true,
    tagline: 'Le temps n\'avance plus tout à fait droit.',
    tuto: [
      ['Le temps est suspendu', 'Pendant 3 parties, rien ne s\'applique tout de suite : ni mort, ni XP, ni capture. Zilean note tout. Chaque champion ne se joue qu\'une fois.'],
      ['Efface une partie', 'À la fin, tu peux effacer une des trois parties comme si elle n\'avait jamais eu lieu. Tes LP, eux, ne bougent pas. Les autres parties s\'appliquent d\'un coup.'],
      ['Le prix', 'Le champion de la partie effacée se perd dans le temps pendant 2 parties.'],
      ['Ce que tu y gagnes', 'Deux victoires conservées : le Sablier brisé, qui annule une partie entière, une seule fois. Trois victoires sans rien effacer : un champion légendaire en plus.'],
    ],
  },
  conquest: {
    name: 'La Conquête de Noxus', boss: 'Swain', champ: 'Swain', icon: '🦅', color: '#ef4444', draft: true,
    tagline: 'L\'armée de Noxus encercle toutes les montagnes du salon.',
    tuto: [
      ['Tout le salon est attaqué', 'Chaque joueur doit jouer 3 parties, en 48 heures au maximum.'],
      ['Une défaite enchaîne', 'Le champion joué ne meurt pas : il devient prisonnier du camp de Swain.'],
      ['Seul un ami peut le libérer', 'Quand un autre joueur gagne avec un champion de la même classe, un de tes prisonniers est libéré.'],
      ['Le bilan se fait ensemble', 'Quand tout le monde a fini, les derniers prisonniers restent enfermés pour autant de parties qu\'il reste de prisonniers dans le salon (5 au plus).'],
      ['Ce que vous y gagnez', 'Un prisonnier ou moins : chacun reçoit un Étendard de Noxus, qui prête un champion à un ami pour une partie. Aucun prisonnier : un champion légendaire pour chacun.'],
    ],
  },
};
export const WORLD_IDS = Object.keys(WORLDS);
export const LIVE_WORLDS = WORLD_IDS.filter((t) => !WORLDS[t].draft && !WORLDS[t].small); // ceux du tirage
