# Darts

A darts score counter, designed for a phone lying next to the board. No account, no database. The app's interface is in French.

- `public/engine.js`: rules for the 21 games, with no access to the page. A game is a list of darts, and its state is recomputed by replaying that list, so undo works everywhere.
- `public/app.js`: user interface.
- `public/_headers`: HTTP headers applied by the static host.

This is a static site: Railway publishes the `public/` folder on every push to `main`. All data stays in the browser (`localStorage`). Safari can erase it after 7 days without a visit, unless the app is on the home screen. The home page shows a reminder on iPhone.

```
python3 -m http.server -d public 3000   # http://localhost:3000
node --test test/*.test.js              # Node 22.7 or later
```

No dependencies. Font: Barlow Condensed (OFL license, `public/fonts/LICENSE.txt`).

## Adding a game

Add an entry to `MODES` in `public/engine.js`: `init`, `dart` (each dart), `turn` (end of a player's turn), `round` (end of a round) and `pad` (keys to show). The simulated games test covers it automatically.
