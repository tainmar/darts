import ar from './ar.ts';
import de from './de.ts';
import en, { type Dict } from './en.ts';
import es from './es.ts';
import fr from './fr.ts';
import it from './it.ts';
import ja from './ja.ts';
import nl from './nl.ts';
import pt from './pt.ts';
import zh from './zh.ts';

export const LANGS = { en, zh, es, ar, fr, pt, de, ja, it, nl } satisfies Record<string, Dict>;
export type Lang = keyof typeof LANGS;
export const isLang = (x: unknown): x is Lang => typeof x === 'string' && Object.hasOwn(LANGS, x);

/** First supported language in the browser's preference list, or English. */
export const pickLang = (preferred: readonly string[]): Lang =>
  preferred.map((x) => x.toLowerCase().split('-')[0]).find(isLang) ?? 'en';

let current: Lang = 'en';
export const lang = (): Lang => current;
export const setLang = (x: Lang): void => {
  current = x;
};
export const isRtl = (x: Lang): boolean => x === 'ar';

/** Current dictionary. */
export const T = (): Dict => LANGS[current];
