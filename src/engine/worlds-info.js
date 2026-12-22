// Textes et réglages des World Events : noms, tutoriels, couleurs. Aucune règle ici (voir worlds.js).
// L'interface et l'overlay les reçoivent tels quels : changer un texte ici le change partout.
//   brief  l'event en deux phrases (succès, règles)     when   sa condition, en plus de celles communes à tous
//   small  un petit event, tiré avec les events ordinaires (il n'occupe pas la place d'un World Event)
//   terms  les mots surlignés du tutoriel : [mots, explication]. L'explication est un objet du jeu (son nom de code) ou 'Titre|texte'
//   draft  pas encore en jeu : visible et jouable seulement dans la console admin. Enlève la ligne pour l'activer.
export const WORLDS = {
  mist: {
    name: 'La Brume noire', boss: 'Viego', champ: 'Viego', icon: '🌫', color: '#34d399', when: '',
    brief: 'Viego corrompt tes champions. Gagne avec eux pour les guérir avant qu\'il ne monte sur la montagne, à la troisième partie.',
    terms: [
      ['fragment d\'Isolde', 'Fragment d\'Isolde|La brume ne peut ni corrompre ni emporter celui qui le porte. S\'il perd, le fragment se brise à sa place.'],
      ['sont corrompus', 'Corrompu|Viego murmure à son oreille. Une victoire avec lui brise l\'emprise.'], ['est corrompu', 'Corrompu|Viego murmure à son oreille. Une victoire avec lui brise l\'emprise.'], ['un corrompu', 'Corrompu|Viego murmure à son oreille. Une victoire avec lui brise l\'emprise.'], ['champion corrompu', 'Corrompu|Viego murmure à son oreille. Une victoire avec lui brise l\'emprise.'],
      ['Lame du roi déchu', 'ruinedBlade'], ['jauge', 'Jauge de brume|Elle mesure l\'épaisseur de la brume. Elle s\'affiche en haut de la fenêtre de l\'event.'],
      ['Le PC est fermé', 'PC|C\'est là qu\'attendent les champions qui ne sont pas dans ton équipe. Fermé, tu ne peux échanger personne.'],
    ],
  },

  ice: {
    name: 'Le Pacte de Glace', boss: 'Lissandra', champ: 'Lissandra', icon: '❄', color: '#7dd3fc', when: '',
    brief: 'Lissandra gèle un champion par partie. Au bout de 3 parties, tu lui en abandonnes un et elle te laisse un morceau de Glace pure.',
    tagline: 'La Sorcière de glace réclame un sacrifice.',
    terms: [['glace noire', 'Glace noire|Le champion est bloqué dans ton équipe : ni parties, ni échanges, jusqu\'à la fin du pacte.'], ['Glace pure', 'trueIce'], ['champion gelé', 'Champion gelé|Il est pris dans la glace noire. Tu le reconnais à son cadre de givre.'], ['il meurt', 'Mort|Il rejoint le cimetière, comme après une défaite.']],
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
    terms: [['Masque d\'Agneau', 'lambMask'], ['Masque de Loup', 'wolfMask'], ['ramener à la vie', 'Retour à la vie|Il quitte le cimetière et rejoint ton équipe, ou ton PC si elle est pleine.'], ['offrir un autre', 'Offrande|Tu choisis lequel de tes champions Loup emporte. Il meurt.'], ['PC', 'PC|C\'est là qu\'attendent les champions qui ne sont pas dans ton équipe.']],
    tuto: [
      ['Trois parties, deux masques', 'Le festival dure 3 parties. À chacune, soit Agneau est clémente, soit Loup a faim.'],
      ['Une victoire apaise Agneau', 'Tu peux ramener à la vie le dernier champion mort. Si Loup en a emporté deux d\'un coup, tu choisis lequel des deux revient.'],
      ['Une défaite nourrit Loup', 'Le champion joué meurt, comme d\'habitude, et tu dois en offrir un autre à Loup. Il peut venir de ton PC.'],
      ['Les masques', 'Trois victoires donnent le Masque d\'Agneau, trois défaites le Masque de Loup. Réunis les deux dans la même run, même à des festivals différents, et Kindred te rejoint.'],
    ],
  },
  death: {
    name: 'Le Royaume des Morts', boss: 'Mordekaiser', champ: 'Mordekaiser', icon: '💀', color: '#2ee6d0', when: 'au moins 3 champions morts',
    brief: 'Pendant 3 parties, seuls tes champions morts peuvent jouer. Ceux qui gagnent reviennent, ceux qui perdent sont exilés.',
    tagline: 'Les morts ont une dernière bataille à livrer.',
    terms: [['Masse du Royaume spirituel', 'deathMace'], ['réanimé par Mordekaiser', 'Réanimé par Mordekaiser|Une icône sur sa carte indique combien de parties il lui reste. Ensuite, il retourne parmi les morts.'], ['champions morts', 'Champions morts|Ceux de ton cimetière. Une âme déjà exilée ne peut pas combattre.'], ['Royaume des Morts', 'Âme exilée|Elle flotte au fond du cimetière. Rien ne peut la ramener.']],
    tuto: [
      ['Seuls les morts combattent', 'Pendant 3 parties, tu ne peux jouer que tes champions morts, et chacun une seule fois.'],
      ['Une victoire arrache une âme', 'Le champion joué reviendra à la fin de l\'event, pour autant de parties que tu auras gagné de combats. Il porte alors l\'icône « réanimé par Mordekaiser », ne prend pas de place dans l\'équipe et se joue quand tu veux.'],
      ['Une défaite l\'exile pour toujours', 'Son âme reste dans le Royaume des Morts. Plus aucun objet ni event ne pourra la ramener.'],
      ['Trois victoires', 'Mordekaiser rejoint ton équipe et te laisse sa Masse du Royaume spirituel : elle échange l\'âme d\'un champion vivant contre celle d\'un mort.'],
    ],
  },
  market: {
    name: 'Le Marché', boss: 'Tahm Kench', champ: 'TahmKench', icon: '🐸', color: '#fbbf24', small: true, when: '',
    brief: 'Tahm Kench offre jusqu\'à 3 tours de roue, avec 10 fois plus de chances de tomber sur un shiny.',
    tagline: 'Un bateau accoste au pied de la montagne.',
    terms: [['Pièce d\'or', 'goldCoin'], ['chances de shiny', 'Shiny|Une version rare du champion, qui scintille.'], ['un shiny', 'Shiny|Une version rare du champion, qui scintille.'], ['changer ton équipe', 'Équipe ouverte|Le PC reste ouvert tant que le bateau est à quai.']],
    // ce que la roue coûte ne se dit pas : le joueur le découvre quand Tahm Kench revient
    tuto: [
      ['La roue est gratuite', 'Prends jusqu\'à 3 tours. Chaque tour te donne un champion, avec 10 fois plus de chances de shiny. Tant que le bateau est là, tu peux aussi changer ton équipe.'],
      ['Le gros lot', 'Prends les 3 tours et tombe sur un shiny : Tahm Kench te rejoint et te laisse une Pièce d\'or.'],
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
