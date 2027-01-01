// The keys used to enter darts. Each game gets the smallest set that it needs.
import { checkout, totalError } from '../engine/checkout.ts';
import { range, segText } from '../engine/util.ts';
import type { Game, GameEvent, Mult, Pad, State } from '../engine/types.ts';
import { T } from '../i18n/index.ts';
import { render } from './app.ts';
import { cx, h, type Child } from './dom.ts';
import { ask } from './parts.ts';

type Push = (event: GameEvent) => void;
const color = (m: Mult): string => (m === 2 ? 'key-d' : m === 3 ? 'key-t' : '');

/** Double or triple, held for the next dart. */
let held: Mult = 1;
/** Total being typed. */
let typed = '';
export const resetPads = (): void => {
  held = 1;
  typed = '';
};
export const hasTyped = (): boolean => typed !== '';

// Numbers keep the same place in every language, right-to-left ones included.
const PAD = 'pad grid gap-1';
const columns = (n: number): string => `grid-template-columns:repeat(${n},minmax(0,1fr))`;

function dartKey(push: Push, s: number, m: Mult, text: Child = segText(s, m), extra = '', off = false): HTMLElement {
  return h('button', { class: cx('key', color(m), extra), disabled: off, 'data-k': `k${s}-${m}`, onclick: () => push({ s, m }) }, text);
}

/** The whole board, or part of it with the other numbers off. */
function fullPad(push: Push, pad: Pad): HTMLElement {
  const { ui } = T();
  const forced = pad.mults.length === 1 ? pad.mults[0] : undefined;
  const m = forced ?? held;
  const ok = (s: number): boolean => (!pad.nums || pad.nums.includes(s)) && !pad.off?.includes(s);
  const toggle = (k: 2 | 3, text: string): HTMLElement =>
    h('button', {
      class: cx('key text-base', held === k ? color(k) : k === 2 ? 'text-red' : 'text-blue'), 'aria-pressed': String(held === k), 'data-k': `m${k}`,
      onclick: () => { held = held === k ? 1 : k; render(); },
    }, text);
  return h('div', { dir: 'ltr', class: PAD },
    h('div', { class: 'grid gap-1', style: columns(4) },
      forced
        ? h('div', { class: cx('col-span-2 flex items-center ps-1 text-lg font-bold', forced === 3 ? 'text-blue' : 'text-red') }, forced === 3 ? ui.triples : ui.doubles)
        : [toggle(2, ui.double), toggle(3, ui.triple)],
      dartKey(push, 25, 1, '25', '', !ok(25) || (forced ?? 1) !== 1),
      dartKey(push, 25, 2, '50', '', !ok(25) || forced === 3)),
    h('div', { class: 'grid gap-1', style: columns(5) }, range(1, 20).map((s) => dartKey(push, s, m, segText(s, m), '', !ok(s)))));
}

/** A few numbers: one row per ring, so a single tap is enough. */
const matrixPad = (push: Push, pad: Pad, nums: number[]): HTMLElement =>
  h('div', { dir: 'ltr', class: PAD }, pad.mults.map((m) => h('div', { class: 'grid gap-1', style: columns(nums.length) },
    nums.map((s) => (s === 25 && m === 3 ? h('span') : dartKey(push, s, m, segText(s, m), 'text-lg'))))));

function singlePad(push: Push, pad: Pad, s: number): HTMLElement {
  const big = 'h-[calc(var(--spacing-key)*2.2)] text-4xl';
  const keys = pad.any
    ? [dartKey(push, s, 1, s === 25 ? T().bull : String(s), cx(big, 'key-ink'))]
    : pad.mults.filter((m) => s !== 25 || m < 3).map((m) => dartKey(push, s, m, segText(s, m), big));
  return h('div', { dir: 'ltr', class: PAD, style: columns(keys.length) }, keys);
}

/** Killer: each number belongs to somebody. */
function namesPad(push: Push, pad: Pad, nums: number[], st: State): HTMLElement {
  const m = pad.mults[0] ?? 2;
  return h('div', { dir: 'ltr', class: PAD, style: columns(nums.length > 8 ? 4 : 2) }, nums.map((s) =>
    dartKey(push, s, m, [segText(s, m), h('bdi', { class: 'max-w-full truncate text-sm font-medium', dir: 'auto' }, st.p.find((p) => p.num === s)?.name)], 'h-[calc(var(--spacing-key)*1.25)] flex-col gap-1')));
}

/** Tic-tac-toe. */
function squaresPad(push: Push, pad: Pad, st: State): HTMLElement {
  const m = pad.mults[0] ?? 1;
  return h('div', { dir: 'ltr', class: cx(PAD, 'grid-cols-3') }, st.grid?.map(({ n, owner }) => {
    if (owner != null) {
      return h('div', { class: cx('flex h-[calc(var(--spacing-key)*1.5)] items-center justify-center px-1 text-center font-semibold text-white', owner ? 'bg-blue' : 'bg-red') },
        h('bdi', { class: 'truncate' }, st.p[owner]?.name));
    }
    const ring: Mult = n === 25 && m === 3 ? 2 : m;
    return dartKey(push, n, ring, n === 25 && pad.any ? T().bull : segText(n, ring), 'h-[calc(var(--spacing-key)*1.5)] text-2xl');
  }));
}

export function dartsPad(push: Push, pad: Pad, st: State): HTMLElement {
  const { nums } = pad;
  if (st.grid) return squaresPad(push, pad, st);
  if (nums && pad.who) return namesPad(push, pad, nums, st);
  if (nums?.length === 1) return singlePad(push, pad, nums[0]!);
  if (nums && nums.length <= 7) return matrixPad(push, pad, nums);
  return fullPad(push, pad);
}

/** The total of a whole turn. */
export function totalPad(push: Push, game: Game, st: State): HTMLElement {
  const { ui } = T();
  const error = typed ? totalError(st, game, Number(typed)) : null;
  const digit = (d: number): HTMLElement =>
    h('button', { class: 'key', 'data-k': `n${d}`, onclick: () => { if (typed.length < 3) typed = String(Number(typed + d)); render(); } }, d);
  const send = (): void => {
    const t = Number(typed);
    if (game.mode !== 'x01' || t !== st.p[st.cur]!.score) return push({ t, n: 3 });
    // A finish: averages need the number of darts, when it is not obvious.
    const possible = [1, 2, 3].filter((n) => checkout(t, n, game.opts.out));
    if (possible.length > 1) ask(ui.finishedIn, null, possible.map((n) => [String(n), () => push({ t, n })]));
    else push({ t, n: possible[0] ?? 3 });
  };
  return h('div', { dir: 'ltr', class: PAD },
    h('div', { class: cx('typed flex h-key items-center justify-center border-b-4 text-center leading-tight', error ? 'border-red font-medium text-red' : typed ? 'border-ink text-3xl font-bold' : 'border-ink text-ink/60'), role: 'status', dir: 'auto' },
      error ?? (typed || ui.total3)),
    h('div', { class: 'grid grid-cols-3 gap-1' }, range(1, 9).map(digit),
      h('button', { class: 'key text-base', disabled: !typed, 'data-k': 'erase', onclick: () => { typed = typed.slice(0, -1); render(); } }, ui.erase),
      digit(0),
      h('button', { class: 'ok key key-ink text-base disabled:bg-transparent', disabled: !typed || !!error, 'data-k': 'ok', onclick: send }, ui.ok)));
}
