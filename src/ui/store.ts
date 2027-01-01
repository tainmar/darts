// Everything lives in the browser. The French keys come from version 1: renaming them would lose people's data.
import { defaults, replay } from '../engine/game.ts';
import { MODES } from '../engine/modes.ts';
import type { Game, GameEvent, ModeId, Options } from '../engine/types.ts';
import { eraseIn, isPerson, playedTogether, playerStats, readResults, renameIn, resultOf, sameName, withResult, without, type PlayerStats, type Result } from '../history.ts';
import { addGame, readGames, trim, type SavedGame } from '../games.ts';
import { isLang, pickLang, type Lang } from '../i18n/index.ts';

function load(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}
function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing or full storage: the app still works, without memory.
  }
}
const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((n) => typeof n === 'string') : []);

/* ---------- Players ---------- */

const MAX_NAMES = 40;
export const NAME_LENGTH = 16;
const clean = (raw: string): string => raw.trim().slice(0, NAME_LENGTH).trim();
const names = strings(load('joueurs'));
export const players = {
  names,
  /** Who plays next, in order. */
  lineup: strings(load('equipe')).filter((n) => names.includes(n)),
  save(): void {
    save('joueurs', this.names);
    save('equipe', this.lineup);
  },
  add(raw: string): void {
    const name = clean(raw);
    if (!name) return;
    const known = this.names.find((x) => sameName(x, name)) ?? name;
    if (!this.names.includes(known)) this.names = [...this.names, known].slice(-MAX_NAMES);
    if (!this.lineup.includes(known)) this.lineup.push(known);
    this.save();
  },
  remove(name: string): void {
    this.names = this.names.filter((x) => x !== name);
    this.lineup = this.lineup.filter((x) => x !== name);
    this.save();
  },
};

/* ---------- Options of each game ---------- */

const saved = (load('options') ?? {}) as Partial<Record<ModeId, Partial<Options>>>;
/** Last options used. A value that no longer exists falls back to the standard one. */
export function optionsOf(mode: ModeId): Partial<Options> {
  const mine = saved[mode] ?? {};
  const kept = MODES[mode].opts.filter((x) => x.values.some(([v]) => v === mine[x.key])).map((x) => [x.key, mine[x.key]]);
  return { ...defaults(mode), ...Object.fromEntries(kept) };
}
export function saveOptions(mode: ModeId, options: Partial<Options> | undefined): void {
  saved[mode] = options;
  save('options', saved);
}

/* ---------- Preferences ---------- */

let byTotal = load('saisie') === 'total';
export const prefs = {
  get byTotal(): boolean {
    return byTotal;
  },
  set byTotal(x: boolean) {
    byTotal = x;
    save('saisie', x ? 'total' : 'dart');
  },
  get tipHidden(): boolean {
    return load('astuce') === true;
  },
  hideTip: (): void => save('astuce', true),
  /** The language picked by hand, otherwise the browser's. */
  get lang(): Lang {
    const picked = load('langue');
    return isLang(picked) ? picked : pickLang(navigator.languages);
  },
  set lang(x: Lang) {
    save('langue', x);
  },
};

/* ---------- Games ---------- */

let games = readGames(load('parties'), load('partie'));
const keep = (list: SavedGame[]): void => {
  games = list;
  save('parties', games);
  try {
    localStorage.removeItem('partie');
  } catch {
    // See save().
  }
};
export const allGames = (): readonly SavedGame[] => games;
export const findGame = (id: string | undefined): SavedGame | undefined => games.find((g) => g.id === id);
export const reloadGames = (): void => {
  games = readGames(load('parties'), null);
};
export function startGame(game: Game): SavedGame {
  const at = Date.now();
  const entry: SavedGame = { ...game, id: at.toString(36), at };
  keep(addGame(games, entry));
  return entry;
}
/** Every dart is written at once, so a refresh loses nothing. */
export function record(game: SavedGame, event: GameEvent | 'undo'): void {
  // The history is only touched when a game ends, or when its end is undone.
  const wasOver = event === 'undo' && replay(game).over;
  if (event === 'undo') game.log.pop();
  else game.log.push(event);
  keep(trim(games, game.id));
  const result = resultOf(game);
  if (result) saveResults(withResult(allResults(), result));
  else if (wasOver) saveResults(without(allResults(), game.id));
}
export const deleteGame = (id: string): void => keep(games.filter((g) => g.id !== id));

/* ---------- History ---------- */

// Read again each time: it is rarely needed, never at launch, and another tab may have added to it.
export const allResults = (): Result[] => readResults(load('historique'));
const saveResults = (list: Result[]): void => save('historique', list);
// First launch with a history: a game that is over but still on screen counts.
if (load('historique') === null) saveResults(games.map(resultOf).filter((r) => r !== null));

/** From an address: the name may be badly encoded. */
export function findStats(encoded: string): PlayerStats | undefined {
  try {
    const name = decodeURIComponent(encoded);
    return playerStats(allResults()).find((p) => sameName(p.name, name));
  } catch {
    return undefined;
  }
}

/** `merge`: the new name already has a history. `together`: both played the same game, so they are two people. */
export function renameIssue(from: string, raw: string): 'merge' | 'together' | null {
  const to = clean(raw);
  if (!isPerson(to) || sameName(from, to)) return null;
  const results = allResults();
  if (playedTogether([...results.map((r) => r.players.map((p) => p.name)), ...games.map((g) => g.players)], from, to)) return 'together';
  return results.some((r) => r.players.some((p) => sameName(p.name, to))) ? 'merge' : null;
}
/** Renames everywhere: history, games in progress and list of players. Returns the name in use. */
export function renamePlayer(from: string, raw: string): string {
  const to = clean(raw);
  if (!isPerson(to)) return from;
  const swap = (list: string[]): string[] => [...new Set(list.map((n) => (sameName(n, from) || sameName(n, to) ? to : n)))];
  saveResults(renameIn(allResults(), from, to));
  keep(games.map((g) => ({ ...g, players: g.players.map((n) => (sameName(n, from) ? to : n)) })));
  players.names = swap(players.names);
  players.lineup = swap(players.lineup);
  players.save();
  return to;
}
export const erasePlayer = (name: string): void => saveResults(eraseIn(allResults(), name));
