# Fléchettes

Compteur de points pour fléchettes, pensé pour le téléphone posé à côté de la cible. Pas de compte, pas de base de données.

- `public/engine.js` : règles des 21 jeux, sans accès à la page. Une partie est une liste de fléchettes ; l'état est recalculé en la rejouant, donc « Annuler » marche partout.
- `public/app.js` : interface.
- `public/_headers` : en-têtes HTTP appliqués par l'hébergement statique.

Site statique : Railway publie le dossier `public/` à chaque push sur `main`. Tout est gardé dans le navigateur (`localStorage`). Safari peut l'effacer après 7 jours sans visite, sauf si l'appli est sur l'écran d'accueil ; l'accueil le rappelle sur iPhone.

```
python3 -m http.server -d public 3000   # http://localhost:3000
node --test test/*.test.js              # Node 22.7 ou plus
```

Aucune dépendance. Police : Barlow Condensed (licence OFL, `public/fonts/LICENSE.txt`).

## Ajouter un jeu

Ajouter une entrée dans `MODES` (`public/engine.js`) : `init`, `dart` (chaque fléchette), `turn` (fin de volée), `round` (fin de tour), `pad` (touches affichées). Le test de parties simulées le couvre automatiquement.
