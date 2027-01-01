// Finished games, one short line each, and what they say about each player.
// Pure functions: storage itself is in ui/store.ts.
import { isMode, replay } from './engine/game.ts';
import type { Gate, ModeId } from './engine/types.ts';
import type { SavedGame } from './games.ts';
import { LANGS } from './i18n/index.ts';

/** What is stored. The format is persisted in browsers: do not change it. */
export interface Result {
  /** Id of the game: finishing it again after an undo replaces the line instead of adding one. */
  id: string;
  at: number;
  mode: ModeId;
  /** X01 only: games with another start or another way in have separate averages. */
  start?: number;
  in?: Gate;
  /** An erased player keeps their place, with an empty name. */
  players: ResultPlayer[];
  winners: number[];
}
export interface ResultPlayer {
  name: string;
  /** Points and darts, only in games where every turn aims for the highest score. */
  pts?: number;
  nd?: number;
  n180?: number;
}

export const MAX_RESULTS = 2000;

/** Names are the only identity: "tom" and "Tom" are the same player. */
const key = (name: string): string => name.normalize('NFC').toLowerCase();
export const sameName = (a: string, b: string): boolean => key(a) === key(b);

/** "Player 1" and the like, in any language, are not people. */
const GUESTS = new Set(Object.values(LANGS).flatMap((d) => [1, 2].map((n) => key(d.ui.player(n)))));
export const isPerson = (name: string): boolean => name !== '' && !GUESTS.has(key(name));

/* ---------- Writing ---------- */

/** The line of a finished game. Nothing if it is not over, or if nobody gave a name. */
export function resultOf(game: SavedGame): Result | null {
  if (!game.players.some(isPerson)) return null;
  const st = replay(game);
  if (!st.over) return null;
  return {
    id: game.id, at: game.at, mode: game.mode,
    ...(game.mode === 'x01' && { start: game.opts.start, in: game.opts.in }),
    players: st.p.map((p) => ({
      name: p.name,
      ...(p.nd > 0 && { pts: p.pts, nd: p.nd }),
      ...(p.n180 > 0 && { n180: p.n180 }),
    })),
    winners: st.winners,
  };
}

export const without = (list: readonly Result[], id: string): Result[] => list.filter((r) => r.id !== id);
export const withResult = (list: readonly Result[], r: Result): Result[] => [...without(list, r.id), r].slice(-MAX_RESULTS);

const isText = (x: unknown): x is string => typeof x === 'string';
const isCount = (x: unknown): boolean => x === undefined || Number.isFinite(x);
function isResult(x: unknown): x is Result {
  const r = x as Result | null;
  return !!r && isText(r.id) && isText(r.mode) && isMode(r.mode) && Number.isFinite(r.at) && isCount(r.start)
    && Array.isArray(r.winners) && Array.isArray(r.players)
    && r.players.every((p) => !!p && isText(p.name) && isCount(p.pts) && isCount(p.nd) && isCount(p.n180));
}
export const readResults = (x: unknown): Result[] => (Array.isArray(x) ? x.filter(isResult) : []);

/** Two names found in the same game are two people: they cannot become one. */
export const playedTogether = (games: readonly (readonly string[])[], a: string, b: string): boolean =>
  games.some((names) => names.some((n) => sameName(n, a)) && names.some((n) => sameName(n, b)));

export const renameIn = (list: readonly Result[], from: string, to: string): Result[] =>
  list.map((r) => ({ ...r, players: r.players.map((p) => (sameName(p.name, from) ? { ...p, name: to } : p)) }));

/** Opponents keep their own results. A game with nobody left goes. */
export const eraseIn = (list: readonly Result[], name: string): Result[] =>
  renameIn(list, name, '').filter((r) => r.players.some((p) => isPerson(p.name)));

/* ---------- Reading ---------- */

export interface Tally {
  games: number;
  /** Games played alone: nobody to beat, so never a win. */
  solo: number;
  /** A shared first place is not a win. */
  wins: number;
}
export interface GameTally extends Tally {
  mode: ModeId;
  start?: number;
  in?: Gate;
  /** Average of a 3-dart turn, over all the darts of this game. */
  average: number | null;
  n180: number;
}
export interface Duel {
  name: string;
  won: number;
  lost: number;
  drawn: number;
}
export interface PlayerStats extends Tally {
  name: string;
  byGame: GameTally[];
  /** Games between two players only. */
  duels: Duel[];
}

type Totals = GameTally & { pts: number; nd: number };
interface Draft extends Tally {
  name: string;
  byGame: Map<string, Totals>;
  duels: Map<string, Duel>;
}

const tally = (): Tally => ({ games: 0, solo: 0, wins: 0 });
function entry<V>(map: Map<string, V>, k: string, create: () => V): V {
  const found = map.get(k);
  if (found) return found;
  const made = create();
  map.set(k, made);
  return made;
}

/** Everybody's figures, the latest to play first. */
export function playerStats(list: readonly Result[]): PlayerStats[] {
  const all = new Map<string, Draft>();
  // From the latest to the oldest: names show their latest spelling.
  for (const r of [...list].sort((a, b) => b.at - a.at)) {
    const solo = r.players.length === 1;
    r.players.forEach((p, i) => {
      if (!isPerson(p.name)) return;
      const won = !solo && r.winners.length === 1 && r.winners[0] === i;
      const me = entry(all, key(p.name), () => ({ ...tally(), name: p.name, byGame: new Map(), duels: new Map() }));
      const game = entry(me.byGame, [r.mode, r.start, r.in].join(), () => ({
        ...tally(), mode: r.mode, start: r.start, in: r.in, average: null, n180: 0, pts: 0, nd: 0,
      }));
      for (const x of [me, game]) {
        x.games++;
        if (solo) x.solo++;
        if (won) x.wins++;
      }
      game.pts += p.pts ?? 0;
      game.nd += p.nd ?? 0;
      game.n180 += p.n180 ?? 0;
      const other = r.players.length === 2 ? r.players[1 - i]! : null;
      if (!other || !isPerson(other.name)) return;
      const duel = entry(me.duels, key(other.name), () => ({ name: other.name, won: 0, lost: 0, drawn: 0 }));
      if (won) duel.won++;
      else if (r.winners.length === 1) duel.lost++;
      else duel.drawn++;
    });
  }
  const count = (d: Duel): number => d.won + d.lost + d.drawn;
  return [...all.values()].map((me) => ({
    ...me,
    byGame: [...me.byGame.values()]
      .map(({ pts, nd, ...g }) => ({ ...g, average: nd ? (pts / nd) * 3 : null }))
      .sort((a, b) => b.games - a.games),
    duels: [...me.duels.values()].sort((a, b) => count(b) - count(a)),
  }));
}
