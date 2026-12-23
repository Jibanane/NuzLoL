# NuzLoL : Nuzlocke League of Legends, solo ou à plusieurs

Recréation du mode NuzLoL de Splinter (playlist « NUZLOL (Nuzlocke Lol) »), branchée directement sur le client League of Legends et jouable à plusieurs dans un salon.

- **Branché sur LoL** : l'app lit le client via ses API locales officielles (LCU et Live Client Data). Pas de clé API Riot, rien n'est injecté dans le jeu, compatible Vanguard.
- **Automatique** : sélection du champion vérifiée en direct, kills suivis pendant la partie, résultat, objets et LP lus à la fin de la partie.
- **Multijoueur** : un salon partage équipes, captures, morts et règles en temps réel, avec captures exclusives et lien d'âme en option.
- **Zéro dépendance** : Node.js 20 ou plus suffit.

## Lancer (Windows)

1. Installe [Node.js](https://nodejs.org) (version LTS).
2. Dézippe le dossier, puis double-clique sur **`Lancer_NuzLoL.bat`**.
3. L'interface s'ouvre sur http://localhost:3456 et se connecte dès que le client LoL est ouvert.

Sans LoL, **`Lancer_Demo.bat`** ouvre un mode démo qui simule des parties.

Overlay pour OBS (fond transparent) : ajoute une source navigateur sur http://localhost:3456/overlay.

## Versions et patchnote

Le bouton de version, en haut à droite, ouvre le patchnote. L'historique est dans `public/patches.js`, et la version doit rester la même dans `package.json`.

- **Bug corrigé** (2.0.0 vers 2.0.1) : la correction s'ajoute au patchnote en cours. Il ne s'ouvre pas tout seul, une pastille apparaît sur le bouton.
- **Petit ajout** (2.0.1 vers 2.1.0) et **grosse mise à jour** (2.1.0 vers 3.0.0) : une nouvelle entrée avec son décor. Le patchnote s'ouvre tout seul au premier lancement, après tous les autres pop-ups.

## Nouveautés v2

- **Mises à jour automatiques** : à chaque lancement (puis toutes les 30 min), l'app vérifie le dépôt GitHub [Jibanane/NuzLoL](https://github.com/Jibanane/NuzLoL), télécharge la nouvelle version et redémarre toute seule. Tes runs (dossier `data/`) ne sont jamais touchées. Si le dépôt passe en privé, colle un jeton GitHub (accès « Contents : Read ») dans l'onglet Règles.
- **Niveaux gratifiants** : chaque niveau donne un ruban et un objet (Super Ball, Super Bonbon, Repousse, Honor Ball), avec une animation dédiée ; évolutions aux niveaux 5 et 10, Médaille de Maître au 10.
- **Import dans LoL** : au verrouillage, les runes du champion partent dans une page « NuzLoL », et la boutique affiche le build de chaque champion de l'équipe. Tes pages et ensembles d'objets ne sont jamais modifiés. Se coupe dans l'onglet Règles. En Partie rapide, il n'y a pas de sélection : importe les runes depuis la fiche avant la file. Code dans `src/lol/loadout.js`.
- **Capsule Technique** : débloque un build pour un champion qui n'en a pas (starter, œuf…). Il vient d'un joueur croisé avec ce champion dans tes 40 dernières parties, sinon des objets conseillés par Riot (via CommunityDragon), sinon d'un champion du même genre.
- **Sac** : les objets gagnés s'utilisent depuis l'onglet Sac (Super Bonbon = +1 niveau, Super Ball = drops ×2 la partie suivante ; Honor Ball = tu choisis ta capture sur la roue ; Repousse bloque le prochain event négatif).
- **Montagne** : ton ascension de Fer à Maître et plus, avec les autres joueurs du salon dessus. Par défaut (Casu), ce sont les victoires de ta run qui te font grimper : 5, 10, 20, 30, 40, 50, 60 et 80. Le slider de l'Aventure la branche sur ton rang LoL (Ranked).
- **Événements aléatoires** : Team Rocket, Centre Pokémon, Rôle imposé, Éblouissement, Super Ball, Super Bonbon, Cadeau du Prof, Hautes herbes, Rival (XP ×2).
- **Tout est automatique** : morts, XP, level up et roue de capture (qui tourne seule après 4 s).
- **Fiches champion** : clique sur un champion pour voir son niveau, ses stats, ses rubans, son build hérité et ses récompenses à venir.
- **Console dev** : touche **F2** (ou ²) pour tuer, ressusciter, level up, rank up, simuler une victoire ou une défaite, déclencher un event, piloter chaque World Event, donner des objets… Les triches ne marchent que sur la **sauvegarde admin**.
- **Sauvegarde admin** : un clic sur « Ma run » en haut (visible dès que la console a été ouverte une fois) bascule sur une copie à part de ta run, de ton Pokédex et de tes succès. Un autre clic te ramène à ta vraie run, intacte. Une vraie partie LoL jouée pendant que tu es en admin compte sur la copie, pas sur ta vraie run.
- **Overlay en jeu** : il démarre tout seul avec NuzLoL (`Lancer_Overlay.bat` reste là en secours) et affiche ton équipe, les kills qui peuvent donner une capture et les alertes par-dessus LoL (mets le jeu en *Fenêtre sans bordure*). Ctrl+Maj+O pour le masquer. La première fois, il installe Electron (une minute).
- **Tester l'overlay sans lancer LoL** : ouvre http://localhost:3456/overlay-test et clique sur les boutons (partie simulée, kills, level up, Team Rocket, victoire…).
- **Sons et animations** : bouton 🔊 en haut pour couper le son.

## Les règles (d'après les lives de Splinter, toutes réglables dans l'onglet Règles)

| Règle | Par défaut |
|---|---|
| Starter | 3 champions au hasard, tu en gardes un, sans relance |
| Une vie | Défaite = le champion joué meurt (cimetière, épitaphe possible). Plus aucun champion en vie = run terminée |
| Équipe et PC | 6 champions dans l'équipe, seuls jouables. Les captures en trop vont au PC, accessible seulement pendant l'event « Centre Pokémon » (ou toujours, au choix) |
| Parties de capture | Les 5 premières parties donnent chacune une roulette, gagnées ou perdues : la roue tourne avant la mort du champion, donc une défaite ne termine pas la run. Ensuite, une roulette toutes les 2 victoires, classée comprise. Le tout se règle en haut de l'onglet Règles (en classée, un palier de LP peut remplacer les victoires) |
| Objets | Bloqués du chargement de la partie jusqu'à ce que son résultat soit compté |
| Roue de capture | Seulement les champions tués pendant la partie, pondérés par tes kills sur eux. Partie de capture perdue = pas de capture |
| Drops | Chaque kill peut capturer le champion tué : 2 % au premier kill sur lui, puis 1 % de plus à chaque nouveau kill dans la partie. Un petit bandeau l'annonce en jeu, et il est gardé même si la partie est perdue |
| Partie à vide | Jouer un champion hors équipe (ban, mort, PC…) : la partie ne compte pas |
| Négligence | Pas joué depuis 6 parties : mécontent. Depuis 10 : il s'en va |
| Obéissance | Joué 5 parties d'affilée : il refuse la partie suivante |
| Niveaux et évolutions | XP à chaque victoire, évolution aux niveaux 5 et 10. Au niveau 10, +1 % de drop et shiny deux fois plus fréquents |
| Shiny | 2 % par capture, purement visuel |
| Build hérité | Un champion capturé arrive avec les objets et runes de l'adversaire. Construire ses 3 premiers objets à la 1re partie rapporte de l'XP |
| Pension | 2 places : +1 niveau toutes les 3 parties, un œuf toutes les 6 parties à deux |
| Events | 20 % après chaque partie : Team Rocket (kidnapping, gagne la suivante pour le récupérer), Centre Pokémon (PC ouvert), Rôle imposé, Éblouissement (sans Flash), Super Ball (drops ×2), Super Bonbon (+1 niveau) |
| Badges | Un badge par nouvelle division de classement atteinte |
| Files comptées | Draft normale, Classée Solo/Duo, Classée Flex, Partie rapide. Remakes (moins de 4 min) ignorés |

### World Events

Les champions **légendaires** ne tombent plus sur la roue, en drop ou dans un œuf : on les obtient en réussissant un World Event (réglable dans l'onglet Règles). Pendant un World Event, aucun autre event ne tombe, et la fatigue et la négligence sont en pause.

**Quand il arrive** : 20 % de chances après chaque partie comptée, dès que tu as au moins 4 champions vivants, qu'aucun World Event n'est en cours et qu'un petit event est tombé depuis le précédent. Deux World Events ne se suivent donc jamais. Si le petit event se fait attendre, il est garanti au bout de 4 parties. Les events possibles ont la même chance, et un event déjà vu laisse passer les autres. Kindred demande en plus 6 champions vivants, Mordekaiser 3 morts. Tout cela se lit et se règle dans l'onglet Règles.

L'approche est silencieuse : un Centre Pokémon ouvre pour une partie, et quelque chose se devine au loin quand la montagne est tournée du bon côté. Puis le World Boss arrive, avec un tutoriel que le bouton « ? » du panneau rouvre à tout moment. Une décision laissée sans réponse se règle toute seule à la partie suivante, de la façon la plus douce.

| Event | World Boss | En bref | Au mieux |
|---|---|---|---|
| La Brume noire | Viego | 3 parties avec des champions corrompus (détail plus bas) | Lame du roi déchu, Viego |
| Le Pacte de Glace | Lissandra | un champion gelé par partie, un sacrifice à la fin | Glace pure, 1 chance sur 5 d'avoir Lissandra |
| Le Festival des Masques | Kindred | une victoire peut ramener un mort, une défaite en prend deux | Masques d'Agneau et de Loup, Kindred avec les deux |
| Le Royaume des Morts | Mordekaiser | 3 parties avec tes morts : ils reviennent ou sont exilés | Masse du Royaume spirituel, Mordekaiser |
| Le Marché | Tahm Kench | jusqu'à 3 tours de roue offerts | Pièce d'or, Tahm Kench |

Le Marché est un **petit event** : il est tiré avec les events ordinaires, sans aucune condition. Son bateau apparaît au loin, puis accoste après la partie suivante.

Ces cinq-là ne sont **pas encore en jeu** (`draft: true` dans `src/engine/worlds-info.js`) et se testent seulement dans la console. Pour en activer un, enlève son `draft` et ajoute-le à `world.pool` dans `src/engine/rules.js`.

| Event | World Boss | En bref | Au mieux |
|---|---|---|---|
| La Liste de Pyke | Pyke | un contrat par partie pour rayer un nom | Carnet du noyé, un légendaire |
| La Faux de Rhaast | Rhaast | âmes rouges ou bleues selon la classe tuée | Faux de Rhaast, un légendaire |
| Le Disque solaire | Xerath | un élu emprunte les niveaux de l'équipe | Transcendance (niveau 15), Éclat solaire, un légendaire |
| L'Heure brisée | Zilean | 3 parties suspendues, une à effacer | Sablier brisé, un légendaire |
| La Conquête de Noxus | Swain | tout le salon, seuls les amis libèrent les prisonniers | Étendard de Noxus, un légendaire |

Où les trouver dans le code : textes et tutoriels dans `src/engine/worlds-info.js`, règles dans `src/engine/worlds.js`, sprites et couleurs dans `public/bosses.js`, panneau et console dans `public/worlds.js`, scènes et bordures dans `public/stages.js` et `public/stages.css`, objets donnés à la souris dans `public/useitem.js`, remix dans `public/music.js` (`REMIX`), sons dans `public/fx.js` (`WE_SFX`). Tout se teste dans la console (F2) sur la sauvegarde admin.

#### La Brume noire en détail

1. **Approche** : rien n'est annoncé. Un Centre Pokémon ouvre pour une partie, et un banc de brume se devine au loin quand la montagne est tournée dans la bonne direction.
2. **Arrivée** : un tutoriel explique l'événement, la brume recouvre la montagne, la musique passe en version sombre, le PC ferme, Viego corrompt 2 champions au hasard. La jauge est à 0.
3. **Parties 1 et 2** :

| Tu joues | Victoire | Défaite |
|---|---|---|
| un corrompu | il guérit et gagne un fragment d'Isolde | il meurt, jauge +1, 2 nouveaux corrompus |
| un champion sain | jauge +1, 2 nouveaux corrompus | il meurt, jauge +2, 2 nouveaux corrompus |
| un porteur de fragment | jauge +1, 2 nouveaux corrompus | pareil, mais le fragment se brise à sa place |

4. **Viego, le World Boss, débarque**. Jauge 0 : tu joues qui tu veux. Jauge 1 : un corrompu au choix. Jauge 2 : la roue en désigne deux, tu choisis. Au-delà : elle t'en impose un. Si plus personne n'est corrompu et que la jauge est à 0, il s'empare de 2 champions en arrivant. Gagner avec un corrompu le guérit ; perdre coûte +1. **Trois victoires avec un corrompu : Viego rejoint l'équipe.**
5. **Fin**, selon la jauge : à 0, Lame du roi déchu, et les fragments restent ; à 1, mêmes récompenses mais les fragments partent et 1 champion est enlevé pour 1 partie ; à 2 ou plus, aucune récompense et autant de champions enlevés pour autant de parties, le plus fort d'abord.

**Fragment d'Isolde** : immunise contre la corruption et les enlèvements, et sauve d'une défaite. **Lame du roi déchu** : une fois activée, le premier adversaire tué que tu n'as jamais eu est capturé d'office, même en défaite.

Cas particuliers : si tous tes corrompus sont bannis ou pris, jouer un autre champion n'est pas une esquive ; si le champion imposé est banni, Viego en désigne un autre ; une partie jouée avec un joker ne fait pas avancer l'événement ; Viego laisse toujours au moins un champion jouable.

## Jouer à plusieurs

Chaque joueur lance l'app sur son PC : elle suit son propre client LoL. Dans l'onglet **Multijoueur** :

1. L'un de vous clique sur **Créer mon salon**. NuzLoL l'ouvre sur son PC (port 8787), et il reste ouvert tant que l'app tourne.
2. Il copie l'invitation (`CODE@adresse`) et l'envoie. Les autres la collent dans **Rejoindre un ami**.

À distance, il faut un réseau commun comme Tailscale, Hamachi ou Radmin VPN : l'invitation propose alors l'adresse de ce réseau. Pour un salon toujours allumé, `src/sync/relay.js` tourne aussi sur n'importe quel hébergeur Node (`npm run serveur`, variable `PORT`), ou avec `Lancer_Serveur.bat`.

L'hôte fixe les règles pour tout le monde. Un clic sur la carte d'un joueur ouvre son profil. Le tien se modifie dans l'onglet **Dresseur** : photo (champion favori) et fond (un de tes skins). On voit en direct l'équipe, le rang, les morts et les events de chacun, et un fil commun raconte la session.

Un clic sur un rival (liste de l'Aventure ou montagne) ouvre sa fiche : équipe, niveaux, victoires, défaites et numéro de run, avec surnoms et skins au survol. Un ami LoL est relié au joueur du salon par son compte, ou par son nom si le compte n'est pas connu. S'il n'est pas dans le salon, seul son rang s'affiche.

Règles multijoueur (onglet Règles) :
- **Captures exclusives** (par défaut) : un champion déjà possédé par un autre joueur du salon ne peut pas être capturé.
- **Lien d'âme** : le n-ième champion de chaque joueur est lié aux autres. Si l'un meurt, ceux des autres au même rang meurent aussi.

## Si une partie n'est pas détectée

- Lance l'app **avant** la partie : les kills par champion se suivent en direct. Si l'app a été lancée en cours de partie, elle te demande à la fin combien de fois tu as tué chaque adversaire.
- Onglet **Saisie manuelle** : ajoute une partie jouée sans l'app.
- Si le client n'est pas détecté et que LoL est installé ailleurs que `C:\Riot Games\League of Legends`, définis la variable d'environnement `LOL_PATH` vers ce dossier.

## Données

- La run est sauvegardée dans `data/nuzlocke-state.json`.
- Les noms et images des champions viennent de Data Dragon (Riot), en français, mis en cache dans `data/`.

## Développement

```bash
npm test          # moteur de règles et lecture des parties
npm run demo      # app en mode démo
npm run serveur   # serveur de salon
```

```
src/engine/   règles du jeu (fonctions pures, testées)
src/lol/      connexion au client LoL (LCU, Live Client Data)
src/sync/     serveur de salon, invitations et client multijoueur
src/app/      app locale (serveur HTTP + API)
public/       interface et overlay
```

NuzLoL n'est ni approuvé ni sponsorisé par Riot Games. Concept original : Splinter.
