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

export const hearts = (n: number): string => (n > 3 ? `${n} ♥` : '♥'.repeat(n));
export const numName = (n: number): string => (n === 25 ? T().bull : String(n));
export const segOk = (seg: Segment, d: Throw): boolean =>
  seg === 'any' || (seg === 'double' ? d.m === 2 : d.m === 3 || (d.s === 25 && d.m === 2));

/** Keeps "T20 D16" in reading order inside right-to-left text. */
export const ltr = (text: string): string => `\u2066${text}\u2069`;
