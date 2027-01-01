import { T } from '../i18n/index.ts';
import { range, val } from './util.ts';
import type { Game, Gate, State, Throw } from './types.ts';

export const SEGS: Throw[] = [
  ...range(1, 20).map((s): Throw => ({ s, m: 1 })), { s: 25, m: 1 },
  ...range(1, 20).map((s): Throw => ({ s, m: 2 })), { s: 25, m: 2 },
  ...range(1, 20).map((s): Throw => ({ s, m: 3 })),
];
const DOUBLES = [20, 16, 8, 12, 10, 18, 4, 6, 14, 2, 1, 9, 5, 7, 11, 13, 15, 17, 19, 3];
const setupCost = (d: Throw, n: number): number => {
  if (d.s === 25) return d.m === 2 ? 24 : 18;
  return 10 + [0, 0, 9, 4][d.m]! + (20 - d.s) * 0.04 * n + (d.m === 3 ? (20 - d.s) * 0.1 + (3 - n) * 0.6 : 0);
};
const finishCost = (d: Throw): number => {
  if (d.m === 1) return d.s === 25 ? 16 : 8;
  if (d.s === 25) return 26;
  if (d.m === 3) return 15 + (20 - d.s) * 0.1;
  return 10 + DOUBLES.indexOf(d.s) * 0.35;
};
export const outOk = (out: Gate, d: Throw): boolean => d.m > 0 && (out === 'simple' || d.m === 2 || (out === 'master' && d.m === 3));

export interface Checkout { path: Throw[]; cost: number }
const coCache = new Map<string, Checkout | null>();
/** Best known finish for `rest` points in at most `n` darts, or null. */
export function checkout(rest: number, n: number, out: Gate): Checkout | null {
  const key = `${rest}/${n}/${out}`;
  const cached = coCache.get(key);
  if (cached !== undefined) return cached;
  let found: Checkout | null = null;
  const consider = (path: Throw[], cost: number): void => {
    if (!found || cost < found.cost) found = { path, cost };
  };
  if (rest > 0 && rest <= 180 && n > 0) {
    for (const d of SEGS) {
      const v = val(d);
      if (v === rest && outOk(out, d)) consider([d], finishCost(d));
      else if (v < rest && n > 1) {
        const next = checkout(rest - v, n - 1, out);
        if (next) consider([d, ...next.path], setupCost(d, n) + next.cost);
      }
    }
  }
  coCache.set(key, found);
  return found;
}
export const minDarts = (rest: number, out: Gate): number | null => [1, 2, 3].find((n) => checkout(rest, n, out)) ?? null;

const IMPOSSIBLE = new Set([163, 166, 169, 172, 173, 175, 176, 178, 179]);
/** Checks a turn total entered at once. Returns an error message, or null. */
export function totalError(st: State, game: Game, t: number): string | null {
  if (!(t >= 0 && t <= 180)) return T().err.max;
  if (IMPOSSIBLE.has(t)) return T().err.impossible(t);
  if (game.mode === 'x01' && st.p[st.cur]!.score === t && !minDarts(t, game.opts.out)) {
    return T().err.noFinish(t);
  }
  return null;
}
