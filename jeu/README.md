# Costa Brisa

Jeu d'action 3D en monde ouvert, original, jouable dans le navigateur (WebGL 2, Three.js embarqué, aucune compilation, aucun service payant).

```bash
cd jeu && python3 -m http.server 8000   # puis http://localhost:8000
```

Un double-clic sur `index.html` ne suffit pas : les navigateurs bloquent les modules JavaScript en `file://`.

| Touche | Action |
|---|---|
| ZQSD ou flèches | marcher, conduire |
| Maj / Espace | courir / sauter, frein à main |
| Souris | caméra, clic pour tirer, molette ou 1 à 5 pour l'arme |
| F | monter dans un véhicule, en descendre |
| E | parler, acheter, réparer |
| R, M, P | recharger, carte, pause |

Le menu Pause règle le moment de la journée, la profondeur de champ et la qualité. Sur téléphone, des commandes tactiles apparaissent automatiquement.

## Fichiers

| Fichier | Rôle |
|---|---|
| `js/main.js` | rendu, joueur, commandes, tirs, boucle |
| `js/world.js` | ville, collisions, GPS, feux, barrières |
| `js/textures.js` | textures procédurales |
| `js/vehicles.js`, `js/traffic.js` | véhicules, circulation |
| `js/body.js` | corps humains modelés et squelette |
| `js/peds.js`, `js/police.js` | piétons, poursuites, barrages |
| `js/missions.js`, `js/hud.js` | missions, interface |
| `js/state.js` | étoiles, sauvegarde locale |

## Ressources libres (CC0)

- Corps, peaux, vêtements et coiffures : [MakeHuman](http://www.makehumancommunity.org) et sa communauté (Data Collection AB, Joel Palmius, Jonas Hauquier, Margaret Toigo, Elvaerwyn, culturalibre, RehmanPolanski), données reprises du paquet `ara3d-data`. Personnages composés pour ce jeu, dans `persos/`.
- Matériaux et ciels photographiés : [Poly Haven](https://polyhaven.com), dans `textures/`.
