# Fléchettes

Compteur de points pour fléchettes, pensé pour le téléphone posé à côté de la cible. Pas de compte, pas de base de données.

- `public/engine.js` : règles des 21 jeux, sans accès à la page. Une partie est une liste de fléchettes ; l'état est recalculé en la rejouant, donc « Annuler » marche partout.
- `public/app.js` : interface.
- `server.js` : fichiers statiques et route `/api/joueurs`, qui pose les noms dans un cookie. Safari peut effacer `localStorage` après 7 jours d'utilisation sans visite ; le cookie prend le relais. Le serveur ne garde rien.

```
npm start   # http://localhost:3000
npm test
```

Node 22 ou plus, aucune dépendance. Police : Barlow Condensed (licence OFL, `public/fonts/LICENSE.txt`).

## Ajouter un jeu

Ajouter une entrée dans `MODES` (`public/engine.js`) : `init`, `dart` (chaque fléchette), `turn` (fin de volée), `round` (fin de tour), `pad` (touches affichées). Le test de parties simulées le couvre automatiquement.
