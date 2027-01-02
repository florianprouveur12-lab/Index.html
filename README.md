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
- `Espace` : drift
- `Shift` : nitro
- `R` : recommencer

## VR

Utiliser le bouton VR de la page avec un navigateur compatible WebXR. La VR nécessite un contexte sécurisé, comme `localhost` ou HTTPS. Les sticks et gâchettes des contrôleurs sont pris en charge ; les poignées activent le drift et le nitro.

## Contenu

- Circuit fermé avec barrières, marquages, arbres et montagnes
- Voiture joueur avec flames de nitro et adversaire IA dynamique
- Physique de conduite arcade avec drift et nitro rechargeable
- Compte à rebours au départ
- Détection de sortie de piste et retour automatique
- Chrono, meilleur tour, tours, position et minimap
- Rendu PBR, ombres, tone mapping et effet de vitesse sur la caméra
