import { T } from '../i18n/index.ts';
import type { Mult, Segment, Throw } from './types.ts';

export const MISS: Throw = { s: 0, m: 0 };
export const val = (d: Throw): number => d.t ?? d.s * d.m;

export function label(d: Throw): string {
  if (d.t != null) return String(d.t);
  if (!d.s) return T().miss;
  if (d.s === 25) return d.m === 2 ? '50' : '25';
  return ['', '', 'D', 'T'][d.m] + String(d.s);
}
export const segText = (s: number, m: Mult): string => label({ s, m });

export const range = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i);

export function shuffle<T>(list: readonly T[]): T[] {
  const r = [...list];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j]!, r[i]!];
  }
  return r;
}

/** Numbers in their order around the board. */
export const BOARD = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];

/**
 * One number per player, drawn at random but as far apart as possible on the board, so that a dart
 * that misses one player does not land on another. Up to 10 players, nobody has a neighbour.
 */
export function spreadNumbers(players: number): number[] {
  const from = Math.floor(Math.random() * BOARD.length);
  const gap = Math.floor(BOARD.length / players);
  const wider = BOARD.length % players;
  let at = from;
  const list = shuffle(range(1, players)).map((k) => {
    const n = BOARD[at % BOARD.length]!;
    at += k <= wider ? gap + 1 : gap;
    return n;
  });
  return shuffle(list);
}

export const hearts = (n: number): string => (n > 3 ? `${n} ♥` : '♥'.repeat(n));
export const numName = (n: number): string => (n === 25 ? T().bull : String(n));
export const segOk = (seg: Segment, d: Throw): boolean =>
  seg === 'any' || (seg === 'double' ? d.m === 2 : d.m === 3 || (d.s === 25 && d.m === 2));

/** Keeps "T20 D16" in reading order inside right-to-left text. */
export const ltr = (text: string): string => `\u2066${text}\u2069`;
