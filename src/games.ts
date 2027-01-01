// The games kept in the browser. Pure functions: storage itself is in ui/store.ts.
import { isMode, replay } from './engine/game.ts';
import type { Game } from './engine/types.ts';

export interface SavedGame extends Game {
  id: string;
  /** When the game was started. */
  at: number;
}

export const MAX_ONGOING = 3;

const isOngoing = (g: Game): boolean => g.log.length > 0 && !replay(g).over;

/** Games that can be continued, latest first. */
export const ongoing = (games: readonly SavedGame[]): SavedGame[] => games.filter(isOngoing).sort((a, b) => b.at - a.at);

/** Adds a new game and forgets those that are over or were never played. */
export const addGame = (games: readonly SavedGame[], game: SavedGame): SavedGame[] => [...games.filter(isOngoing), game];

/** First in, first out: beyond three, the oldest games go. The one being played always stays. */
export function trim(games: readonly SavedGame[], playing: string): SavedGame[] {
  const others = ongoing(games).filter((g) => g.id !== playing);
  const gone = new Set(others.slice(MAX_ONGOING - 1).map((g) => g.id));
  return games.filter((g) => !gone.has(g.id));
}

function isReadable(x: unknown): x is Game {
  try {
    const g = x as Game;
    if (!isMode(g.mode) || !g.players.length) return false;
    replay(g);
    return true;
  } catch {
    return false;
  }
}

/** Reads what is stored: the list, plus the single game that version 1 kept. */
export function readGames(list: unknown, single: unknown): SavedGame[] {
  const games = (Array.isArray(list) ? list : []).filter((g): g is SavedGame => isReadable(g) && typeof (g as SavedGame).id === 'string');
  if (isReadable(single)) games.unshift({ ...single, id: 'v1', at: 0 });
  return games;
}
