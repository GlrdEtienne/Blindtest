# Blindtest

Blindtest entre amis, à jouer en soirée sur vos téléphones (iPhone et Android).
Le jeu est une appli web installable (PWA) : https://glrdetienne.github.io/Blindtest/

## Comment ça marche

- **L'hôte** (compte Spotify Premium) se connecte à Spotify et crée une salle.
  La musique sort de son appli Spotify (ou d'une enceinte Spotify Connect).
- **Les joueurs** scannent le QR code ou tapent le code à 4 lettres. Pas besoin de compte.
- Les téléphones communiquent directement entre eux (WebRTC via PeerJS) :
  le téléphone de l'hôte garde l'état de la partie. Aucun serveur à héberger.

### Modes

- **Classique** : morceaux tirés au hasard dans une playlist de l'hôte (ou ses titres likés).
- **Chacun son tour** : chaque joueur choisit à son tour un morceau, les autres devinent.
- **Buzzer** : le premier qui buzze coupe la musique et écrit sa réponse (20 s), corrigée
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
npm test        # tests du barème
npm run dev     # http://127.0.0.1:5173/Blindtest/
```

Pour la connexion Spotify en local, ajouter `http://127.0.0.1:5173/Blindtest/`
dans les Redirect URIs de l'appli Spotify.
