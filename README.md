# Index.html

Prototype de course 3D jouable dans le navigateur avec Three.js et WebXR.

## Lancer le prototype

Depuis la racine du dépôt :

```bash
python3 -m http.server 8080
```

Ouvrir `http://localhost:8080`. Three.js est chargé depuis un CDN, une connexion Internet est donc nécessaire.

## Contrôles

- `W` ou flèche haut : accélérer
- `S` ou flèche bas : freiner / reculer
- `A` et `D` ou flèches gauche/droite : diriger
- `R` : recommencer

## VR

Utiliser le bouton VR de la page avec un navigateur compatible WebXR. La VR nécessite un contexte sécurisé, comme `localhost` ou HTTPS. Les sticks et gâchettes des contrôleurs sont pris en charge.

## Contenu

- Circuit fermé avec barrières et marquages
- Voiture joueur et adversaire IA
- Physique de conduite arcade
- Détection de sortie de piste et retour automatique
- Chrono, meilleur tour, tours et position
- Rendu PBR, ombres et tone mapping
