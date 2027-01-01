import { createGame, ranking, replay, view } from '../engine/game.ts';
import { MODES, cricketNums } from '../engine/modes.ts';
import { MISS, label, val } from '../engine/util.ts';
import type { GameEvent, GameView, PlayerView, State } from '../engine/types.ts';
import type { SavedGame } from '../games.ts';
import { T } from '../i18n/index.ts';
import { HOME, gameUrl, go, render } from './app.ts';
import { byId, cx, h, svg } from './dom.ts';
import { dartsPad, hasTyped, resetPads, totalPad } from './pads.ts';
import { backButton, gameName, nameList, rulesButton } from './parts.ts';
import { prefs, record, startGame } from './store.ts';

const $live = byId('live');

/* ---------- Scoreboard ---------- */

/** Cricket marks: a stroke, a cross, then a circle around it. */
const mark = (n: number, size: string): SVGElement =>
  svg('svg', { viewBox: '0 0 20 20', class: cx('mx-auto', size, n > 2 && 'text-red'), role: 'img', 'aria-label': `${n}/3`, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.5 },
    n === 0 && svg('circle', { cx: 10, cy: 10, r: 1, fill: 'currentColor', stroke: 'none', opacity: 0.35 }),
    n > 0 && svg('path', { d: 'M5 15 15 5' }),
    n > 1 && svg('path', { d: 'M5 5l10 10' }),
    n > 2 && svg('circle', { cx: 10, cy: 10, r: 8.5 }));

const tone = (p: PlayerView, st: State): string => {
  if (st.winners.includes(p.i)) return 'won bg-blue text-white';
  if (p.i === st.cur && !st.over) return 'current bg-yellow';
  return p.out ? 'text-ink/40' : '';
};
const current = (p: PlayerView, st: State): 'true' | null => (p.i === st.cur && !st.over ? 'true' : null);
const playerName = (p: PlayerView, extra: string): HTMLElement => h('strong', { class: cx('block truncate font-bold', extra), dir: 'auto' }, p.name);
const SUB = 'block truncate text-sm leading-tight opacity-75';

/** Two players at most: one large panel each. */
const panels = (v: GameView, st: State): HTMLElement =>
  h('div', { class: 'board flex min-h-28 flex-1 divide-x-2 divide-ink border-y-2 border-ink' }, v.players.map((p) =>
    h('div', { class: cx('player @container flex min-w-0 flex-1 basis-0 flex-col items-center justify-center overflow-hidden px-2 py-1 text-center', tone(p, st)), 'aria-current': current(p, st) },
      playerName(p, 'max-w-full text-xl leading-tight'),
      h('div', { class: cx('score leading-none font-bold tabular-nums', p.main.length > 4 || p.main.includes('♥') ? 'my-2 text-[min(18cqw,3rem)]' : p.main.length > 3 ? 'text-[min(16dvh,36cqw)]' : 'text-[min(16dvh,46cqw)]') }, h('bdi', null, p.main)),
      h('span', { class: cx(SUB, 'max-w-full') }, p.sub || '\u00a0'),
      h('span', { class: cx(SUB, 'max-w-full') }, h('bdi', null, p.last?.text ?? '\u00a0')))));

function rows(v: GameView, st: State, nums: number[] | null): HTMLElement {
  const count = v.players.length;
  const many = count > 5;
  const size = count > (nums ? 4 : 5) ? 'text-2xl' : 'text-4xl';
  const grid = nums ? `grid-template-columns:repeat(${nums.length},minmax(0,1fr))` : null;
  return h('div', { class: 'board relative flex flex-col min-h-28 flex-1 overflow-y-auto border-y-2 border-ink' },
    nums && h('div', { class: 'sticky top-0 z-1 grid bg-ink py-0.5 text-center text-sm font-bold text-white', style: grid, dir: 'ltr' }, nums.map((n) => h('span', null, n === 25 ? 'B' : n))),
    h('div', { class: 'flex flex-1 flex-col divide-y-2 divide-ink/15' }, v.players.map((p) =>
      h('div', { class: cx('player flex shrink-0 grow flex-col justify-center px-3', many || nums ? 'py-0.5' : 'py-1.5', tone(p, st)), 'aria-current': current(p, st) },
        h('div', { class: 'flex items-center gap-3' },
          h('div', { class: 'min-w-0 flex-1' }, playerName(p, 'leading-tight'), p.sub && h('span', { class: SUB }, p.sub)),
          h('div', { class: 'max-w-[40%] truncate text-sm opacity-75' }, h('bdi', null, p.last?.text)),
          h('div', { class: cx('score leading-tight font-bold tabular-nums', p.main.length > 4 ? 'text-xl' : size) }, h('bdi', null, p.main))),
        nums && h('div', { class: 'grid pb-0.5', style: grid, dir: 'ltr' }, nums.map((n) => mark(p.marks[n] ?? 0, count > 4 ? 'size-5' : 'size-6')))))));
}

/* ---------- Moves ---------- */

function push(game: SavedGame, event: GameEvent): void {
  const before = replay(game);
  record(game, event);
  resetPads();
  render();
  const st = replay(game);
  const thrower = st.p[before.cur]!;
  const next = st.p[st.cur]!;
  const changed = next.i !== thrower.i && `${thrower.name} ${thrower.last?.text ?? ''}. ${T().ui.turnOf(next.name)}`;
  $live.textContent = [st.note, st.over ? T().ui.over : changed].filter(Boolean).join('. ');
}
function undo(game: SavedGame): void {
  if (!hasTyped() && game.log.length) record(game, 'undo');
  resetPads();
  render();
}

/* ---------- End ---------- */

function ending(game: SavedGame, st: State, v: GameView): HTMLElement {
  const { ui } = T();
  const won = st.winners.map((i) => st.p[i]!.name);
  const solo = st.p.length === 1;
  const title = !won.length ? (solo ? ui.lost : ui.draw) : solo ? ui.over : won.length > 1 ? ui.tie(nameList(won)) : ui.wins(won[0]!);
  const [first = '', ...rest] = game.players;
  const order = [...rest, first];
  const rematch = (): void => {
    resetPads();
    go(gameUrl(startGame(createGame(game.mode, game.opts, order)).id));
  };
  return h('div', { class: 'ending grid shrink-0 content-end gap-2 pt-3 wide:w-1/2' },
    h('h2', { class: 'text-3xl leading-tight font-extrabold break-words' }, title),
    st.note && h('p', null, st.note),
    st.p.length > 2 && h('ol', { class: 'max-h-[30dvh] overflow-auto border-t-2 border-ink' }, ranking(game, st).map((p, i) =>
      h('li', { class: 'flex gap-3 border-b-2 border-ink/15 py-1' }, h('b', { class: 'w-5' }, i + 1), h('bdi', { class: 'min-w-0 flex-1 truncate' }, p.name), h('b', { class: 'tabular-nums' }, h('bdi', null, v.players[p.i]!.main))))),
    h('button', { class: 'rematch btn mt-1 border-red bg-red text-lg text-white', 'data-k': 'rematch', onclick: rematch }, solo ? ui.again : ui.rematch(order[0]!)),
    h('div', { class: 'grid grid-cols-2 gap-2' },
      h('button', { class: 'undo btn', onclick: () => undo(game) }, ui.undoLast),
      h('button', { class: 'btn', onclick: () => go(HOME) }, ui.other)));
}

/* ---------- Screen ---------- */

const turnLine = (st: State, hint: string, slots: boolean): HTMLElement =>
  h('div', { class: 'turn flex min-h-12 items-center gap-3 py-1.5' },
    h('div', { class: 'hint min-w-0 flex-1 leading-tight' },
      st.note && !st.darts.length && h('b', { class: 'block text-red' }, st.note), hint),
    slots && h('div', { class: 'flex shrink-0 items-center gap-1', dir: 'ltr' },
      [0, 1, 2].map((i) => {
        const d = st.darts[i];
        return h('span', { class: cx('slot flex h-9 min-w-11 items-center justify-center border-2 px-1 font-semibold', d ? 'border-ink bg-white' : 'border-ink/20') }, d && label(d));
      }),
      h('b', { class: 'min-w-9 text-end text-xl tabular-nums' }, st.darts.length > 0 && st.darts.reduce((a, d) => a + val(d), 0))));

export function play(game: SavedGame): HTMLElement {
  const M = MODES[game.mode];
  const { ui } = T();
  const st = replay(game);
  const v = view(game, st);
  const canTotal = M.total && !st.over;
  const totalNow = canTotal && !st.darts.length && (game.mode !== 'x01' || st.p[st.cur]!.isIn);
  const useTotal = totalNow && prefs.byTotal;
  const send = (event: GameEvent): void => push(game, event);

  return h('main', { class: 'play mx-auto flex h-dvh max-w-xl flex-col px-3 pt-[env(safe-area-inset-top)] pb-[max(0.5rem,env(safe-area-inset-bottom))] wide:max-w-none wide:ps-[max(0.75rem,env(safe-area-inset-left))] wide:pe-[max(0.75rem,env(safe-area-inset-right))]' },
    h('header', { class: '-mx-2 flex shrink-0 items-center' },
      backButton(ui.home, () => go(HOME)),
      h('h1', { class: 'min-w-0 flex-1 px-1 text-lg leading-[1.15] font-extrabold' }, h('span', { class: 'block truncate' }, gameName(game)),
        h('span', { class: 'block text-sm leading-none font-medium opacity-70' }, ui.round(`\u2066${v.round}\u2069`))),
      canTotal && h('button', { class: 'toggle min-h-11 px-2 text-sm leading-tight font-semibold underline decoration-2 underline-offset-4 disabled:opacity-30', disabled: !totalNow, onclick: () => { prefs.byTotal = !prefs.byTotal; resetPads(); render(); } },
        useTotal ? ui.byDart : ui.byTotal),
      rulesButton(game.mode)),
    h('div', { class: 'flex min-h-0 flex-1 flex-col wide:flex-row wide:gap-3' },
      M.cricket ? rows(v, st, cricketNums(game.opts)) : v.players.length > 2 ? rows(v, st, null) : panels(v, st),
      st.over || !v.pad
        ? ending(game, st, v)
        : h('div', { class: 'shrink-0 wide:flex wide:w-1/2 wide:flex-col wide:justify-end' },
          turnLine(st, v.hint, !useTotal),
          useTotal ? totalPad(send, game, st) : dartsPad(send, v.pad, st),
          h('div', { class: cx('actions mt-1 grid gap-1', useTotal ? 'grid-cols-1' : 'grid-cols-3') },
            h('button', { class: 'undo key border-ink/30 bg-transparent text-base', disabled: !game.log.length && !hasTyped(), 'data-k': 'undo', onclick: () => undo(game) }, ui.undo),
            !useTotal && h('button', { class: 'miss key key-ink text-base', 'data-k': 'miss', onclick: () => send({ s: MISS.s, m: MISS.m }) }, T().miss),
            !useTotal && h('button', { class: 'stop key border-ink/30 bg-transparent text-base', disabled: M.stop && !st.darts.length, 'data-k': 'stop', onclick: () => send({ stop: 1 }) }, M.stop ? ui.stop : ui.endTurn)))));
}
