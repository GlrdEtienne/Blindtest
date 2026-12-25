# Soirée jeux

Des jeux entre amis, à jouer en soirée sur vos téléphones (iPhone et Android) :
**Blindtest** et **Time's Up**. À l'accueil, on choisit son profil puis un jeu.
C'est une appli web installable (PWA) : https://glrdetienne.github.io/Blindtest/

## Blindtest

- **L'hôte** (compte Spotify Premium) se connecte à Spotify et crée une salle.
  La musique sort de l'appareil choisi dans « Où sort le son ? » : son téléphone par défaut,
  jamais une enceinte sans l'avoir choisie. On peut en changer pendant la partie.
- **Les joueurs** scannent le QR code ou tapent le code à 4 lettres. Pas besoin de compte.
- Les téléphones communiquent directement entre eux (WebRTC via PeerJS) :
  le téléphone de l'hôte garde l'état de la partie. Aucun serveur à héberger.
- Si le lien direct ne passe pas (fréquent en 4G/5G), le jeu bascule au bout de quelques
  secondes sur un relais : un serveur MQTT public et gratuit (EMQX, puis HiveMQ), sans compte
  ni garantie de service. Les messages y sont chiffrés avec une clé tirée du code de la salle.
  Vaut pour tous les jeux (`src/relay.js`).

### Modes

- **Classique** : morceaux tirés au hasard dans une playlist de l'hôte (ou ses titres likés).
- **Chacun son tour** : chaque joueur choisit à son tour un morceau, les autres devinent.
- **Buzzer** : le premier qui buzze coupe la musique et écrit sa réponse (10 s), corrigée
  automatiquement. Titre ou artiste juste : il gagne les points. Raté : la musique reprend
  et il ne peut plus buzzer avant qu'un autre joueur ait buzzé. Pas besoin d'arbitre.

Musique, pour chaque mode : **Mes playlists** (une playlist de l'hôte ou ses titres likés)
ou **Recherche Spotify** (tirage au hasard parmi les résultats d'une ou plusieurs recherches,
avec filtres par décennie ; en « Chacun son tour », chaque joueur cherche dans tout Spotify).

Option **Intro** (tous modes) : seulement les 5 premières secondes du morceau.

### Barème

| Élément | Points |
| --- | --- |
| Titre | 10 |
| Artiste principal | 5 |
| Chaque artiste en featuring | 2 |
| Année exacte / à ±2 ans | 5 / 2 |
| Rapidité (si titre ou artiste juste) | jusqu'à 10 |

Les réponses sont en saisie libre et corrigées avec tolérance aux fautes.
L'hôte vérifie et peut corriger chaque réponse avant de valider les points.

### Profils et palmarès

Chaque joueur garde ses stats d'une partie à l'autre (parties, victoires, podiums,
moyenne, record, titres trouvés) tant qu'il rejoint avec le même prénom.
Les profils sont enregistrés sur le téléphone de l'hôte : on peut les sauvegarder
dans un fichier et les restaurer, et fusionner deux profils d'une même personne.

## Time's Up

- L'hôte crée une salle (sans Spotify), les autres scannent le QR code. Un joueur sans
  téléphone peut être ajouté : son tour se joue sur le téléphone de l'hôte.
- 2 à 4 équipes d'au moins 2 joueurs, et de 5 à 200 mots par partie, au choix.
- Les mêmes cartes servent à toutes les manches. Chaque tour dure 45 secondes, ou la durée choisie (10 à 300 s) :
  1. autant de mots qu'on veut, interdit de passer ;
  2. un seul mot, on peut passer ;
  3. mime (optionnel), on peut passer.
- Celui qui fait deviner voit la carte et valide sur son écran. À la fin du temps,
  il vérifie la liste avant de compter les points.
- Paquet de base dans `src/timesup/words.js`, écrit pour ce jeu (pas la liste officielle).
- **Cartes perso et stats** : chaque téléphone en garde une copie. Les copies sont fusionnées
  à chaque fois qu'on se retrouve dans une salle, sans serveur.

Code : règles dans `engine.js`, fusion des cartes et stats dans `library.js`,
écrans dans `host.jsx`, `player.jsx` et `view.jsx`.

### Mode 1v1

À 2 joueurs exactement, mêmes manches et mêmes cartes : chacun son tour fait deviner l'autre,
et chaque carte trouvée rapporte 1 point à celui qui fait deviner.

### Mode entraînement

Sur un seul téléphone, sans salle, équipes ni réseau : on choisit la manche à travailler, la
durée d'un tour et les thèmes, puis on enchaîne. Rien ne compte dans les stats.

## Installer sur le téléphone

- **iPhone** : ouvrir le lien dans Safari → Partager → « Sur l'écran d'accueil ».
- **Android** : ouvrir dans Chrome → menu ⋮ → « Installer l'application ».

## Configuration (une seule fois)

1. Appli Spotify développeur sur https://developer.spotify.com/dashboard
   avec la Redirect URI `https://glrdetienne.github.io/Blindtest/` et l'API « Web API ».
   Son Client ID est dans `src/config.js` (il n'est pas secret).
2. GitHub Pages : Settings → Pages → Source « GitHub Actions ».
   Chaque push sur `main` remet le site en ligne.

Limites Spotify (appli en mode personnel) : seul le propriétaire de l'appli
(et jusqu'à 5 utilisateurs ajoutés dans le dashboard) peut être hôte, avec Premium.
Seules les playlists de l'hôte sont lisibles.

## Développement

```bash
npm install
npm test        # tests des règles et du barème
npm run dev     # http://127.0.0.1:5173/Blindtest/
```

Pour la connexion Spotify en local, ajouter `http://127.0.0.1:5173/Blindtest/`
dans les Redirect URIs de l'appli Spotify.
