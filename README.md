# Darts

A darts scorer for the phone. No sign-up, no server, no tracking. It keeps working offline.

**[darts.procrastination.land](https://darts.procrastination.land)**

## What it does

- **21 games**, each with its rules, a suggested number of players, an average length, and ratings for fun and difficulty:
  - Classics: X01, Cricket (standard, cut-throat, no points), Around the Clock, Count Up
  - With friends: Killer, Shanghai, Halve-It, Gotcha, Baseball, Golf, Sudden Death, Knockout, Fives
  - Duels: Tic-Tac-Toe, Scram, Football, English Cricket
  - Practice: Bob's 27, 180 Clock, Chase the Dragon, Nine Lives
- **Ready to play**: every game starts with its most common settings. A "?" next to each option explains it.
- **Fast input**: dart by dart, or the total of a turn. Each game only shows the keys it needs.
- **Undo** as far back as you want, even after the winning dart.
- **Checkout suggestions** in X01.
- **Three games in progress**: every dart is saved at once, so a refresh loses nothing. Beyond three, the oldest game goes.
- **Equal chances**: in race games everyone gets the same number of turns, and Killer spreads the players' numbers around the board.
- **FAQ** on the home page and next to the rules during a game.
- **10 languages**: English, Chinese, Spanish, Arabic, French, Portuguese, German, Japanese, Italian, Dutch. The browser's language is used by default.

Names, settings and games stay in the browser's local storage. On iPhone, add the app to the home screen: Safari may erase a site's data after 7 days without a visit.

The lengths and ratings are estimates, set in `src/engine/modes.ts`.

## Development

Requires Node.js 22.18 or later.

```sh
npm install
npm run dev     # local server
npm test        # rules, turn order, fairness, languages and saved games
npm run build   # type check, then build into dist/
```

TypeScript, Tailwind CSS and Vite. No framework and no runtime dependency.

| Path | Content |
| --- | --- |
| `src/engine/` | Rules of the games, without any access to the page |
| `src/i18n/` | One dictionary per language. A missing text fails the type check |
| `src/games.ts` | Games in progress: reading, limit of three |
| `src/ui/` | Screens: home, setup, play |
| `src/sw.ts` | Service worker, for offline use |
| `static/` | Files copied as is: icons, manifest, HTTP headers |

A game is a list of events (`{ mode, opts, players, log }`). The score is always recomputed by replaying the log, so undo only drops the last event.

### Add a game

Add its rules to `MODES` in `src/engine/modes.ts`, its id to `ModeId` in `src/engine/types.ts`, and its texts to each dictionary.

### Add a language

Copy `src/i18n/en.ts`, translate it, and add it to `LANGS` in `src/i18n/index.ts`.

## Hosting

Railway builds and publishes `dist/` as a static website on each push to `main`. There is no start command on purpose: with one, Railway would run a server.

## Credits

Font: [Jost*](https://indestructibletype.com/Jost.html), SIL Open Font License (`src/fonts/OFL.txt`).
