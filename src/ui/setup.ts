import { createGame, defaults } from '../engine/game.ts';
import { MODES } from '../engine/modes.ts';
import { shuffle } from '../engine/util.ts';
import type { ModeId, OptionDef, OptionValue, Options } from '../engine/types.ts';
import { MAX_ONGOING, ongoing } from '../games.ts';
import { T } from '../i18n/index.ts';
import { HOME, gameUrl, go, render } from './app.ts';
import { cx, h } from './dom.ts';
import { ask, backButton, bestFor, gameName, modeName, nameList, rulesButton, stars } from './parts.ts';
import { NAME_LENGTH, allGames, optionsOf, players, saveOptions, startGame } from './store.ts';

const MAX_PLAYERS = 12;
let managing = false;
let draft = '';
export const resetSetup = (): void => {
  managing = false;
  draft = '';
};

const title = (text: string): HTMLElement => h('h2', { class: 'text-lg font-bold' }, text);

/* ---------- Players ---------- */

function chip(name: string, chosen: string[], max: number): HTMLElement {
  const base = 'flex min-h-11 max-w-full items-center gap-2 border-2 border-ink px-3 font-medium';
  if (managing) {
    return h('button', { class: cx(base, 'chip'), 'aria-label': T().ui.remove(name), onclick: () => {
      players.remove(name);
      if (!players.names.length) managing = false;
      render();
    } }, h('bdi', { class: 'truncate' }, name), h('b', { class: 'text-xl leading-none text-red' }, '×'));
  }
  const i = chosen.indexOf(name);
  return h('button', {
    class: cx(base, 'chip bg-white disabled:opacity-40 on:bg-yellow'), 'aria-pressed': String(i >= 0), 'data-k': `j${name}`, disabled: i < 0 && chosen.length >= max,
    onclick: () => {
      players.lineup = i >= 0 ? chosen.filter((x) => x !== name) : [...chosen, name];
      players.save();
      render();
    },
  }, i >= 0 && h('b', { class: '-ms-1 flex size-6 shrink-0 items-center justify-center rounded-full bg-ink text-sm text-white' }, i + 1), h('bdi', { class: 'truncate' }, name));
}

function playersSection(chosen: string[], min: number, max: number, fallback: string[]): HTMLElement {
  const { ui } = T();
  const capacity = max === min ? ui.two : min > 1 ? ui.more : ui.solo;
  const add = (e: Event): void => {
    e.preventDefault();
    // When the game is full, the new name takes the last place.
    players.lineup = [...players.lineup.slice(0, max - 1), ...players.lineup.slice(max)];
    players.add(draft);
    draft = '';
    render();
    document.querySelector<HTMLInputElement>('#name')?.focus();
  };
  const input = h('input', {
    id: 'name', class: 'min-h-12 min-w-0 flex-1 border-2 border-ink bg-white px-3 text-lg placeholder:text-ink/50', placeholder: ui.addPlayer, 'aria-label': ui.addPlayer,
    maxlength: NAME_LENGTH, autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done', dir: 'auto', 'data-k': 'name',
    oninput: (e: Event) => { draft = (e.target as HTMLInputElement).value; },
  });
  input.value = draft;
  return h('section', { class: 'mt-7' },
    h('div', { class: 'flex min-h-11 items-center justify-between gap-3' }, title(ui.players),
      players.names.length > 0 && h('button', { class: 'link', onclick: () => { managing = !managing; render(); } }, managing ? ui.finished : ui.manage)),
    players.names.length > 0 && h('div', { class: 'mb-3 flex flex-wrap gap-2' }, players.names.map((n) => chip(n, chosen, max))),
    h('form', { class: 'flex', onsubmit: add }, input, h('button', { class: 'btn btn-ink', type: 'submit' }, ui.add)),
    h('div', { class: 'mt-2 flex items-start justify-between gap-3 text-ink/70' },
      h('p', { class: 'py-1 leading-snug' }, `${capacity} ${chosen.length ? ui.order : ui.noNames(nameList(fallback))}`),
      chosen.length > 1 && h('button', { class: 'link -mt-1 shrink-0 text-ink', onclick: () => { players.lineup = shuffle(chosen); players.save(); render(); } }, ui.shuffle)));
}

/* ---------- Options ---------- */

const explain = (heading: string, text: string): void => ask(heading, h('p', null, text), [[T().ui.gotIt]]);

function optionField(mode: ModeId, x: OptionDef, current: Partial<Options>): HTMLElement {
  const t = T();
  const name = t.opt[x.name];
  const text = (v: OptionDef['values'][number][1]): string => (typeof v === 'string' && v in t.val ? t.val[v as keyof typeof t.val] : String(v));
  const pick = (v: OptionValue): void => {
    saveOptions(mode, { ...current, [x.key]: v });
    render();
  };
  const help = (heading: string, key: keyof typeof t.help, extra: string): HTMLElement =>
    h('button', { type: 'button', class: cx('help flex items-center justify-center text-lg font-bold', extra), 'aria-label': `${t.info.explain} ${heading}`, onclick: () => explain(heading, t.help[key]) }, '?');
  // Plain numbers line up on a grid: six long ones take two rows.
  const columns = x.values.length > 5 && x.def !== 1 ? 3 : x.values.length;
  return h('fieldset', { class: 'mt-6 min-w-0' },
    h('legend', { class: 'float-start flex min-h-11 w-full items-center gap-1 text-lg font-bold' }, name,
      x.help && help(name, x.help, 'size-11')),
    h('div', { class: x.help ? 'clear-both grid gap-2' : 'clear-both flex flex-wrap gap-2', style: x.help && `grid-template-columns:repeat(${columns},minmax(0,1fr))` }, x.values.map(([v, label, key]) => {
      const on = current[x.key] === v;
      return h('div', { class: cx('flex min-h-12 grow border-2 border-ink', on ? 'bg-ink text-white' : 'bg-white') },
        h('button', { type: 'button', class: cx('option grow px-3 py-2 leading-tight font-semibold', key ? 'text-start' : 'text-center'), 'aria-pressed': String(on), 'data-k': `${x.key}${v}`, onclick: () => pick(v) }, h('bdi', null, text(label))),
        key && help(`${name} · ${text(label)}`, key, cx('w-11 shrink-0 border-s-2', on ? 'border-white/30' : 'border-ink/15')));
    })));
}

/* ---------- Screen ---------- */

export function setup(mode: ModeId): HTMLElement {
  const M = MODES[mode];
  const { ui, info } = T();
  const max = M.max ?? MAX_PLAYERS;
  const current = optionsOf(mode);
  const chosen = players.lineup.slice(0, max);
  const fallback = Array.from({ length: M.min }, (_, i) => ui.player(i + 1));
  const missing = chosen.length > 0 && chosen.length < M.min;
  const standard = defaults(mode);
  const changed = M.opts.some((x) => current[x.key] !== standard[x.key]);
  const games = ongoing(allGames());
  const oldest = games.length >= MAX_ONGOING ? games.at(-1) : undefined;

  const start = (): void => {
    // A name typed but not added counts too.
    if (draft.trim()) players.add(draft);
    draft = '';
    const selected = players.lineup.slice(0, max);
    const list = selected.length ? selected : fallback;
    if (list.length < M.min) return render();
    players.names = [...selected, ...players.names.filter((n) => !selected.includes(n))];
    players.save();
    go(gameUrl(startGame(createGame(mode, current, list)).id));
  };
  const fact = (name: string, value: string | HTMLElement): HTMLElement =>
    h('div', { class: 'flex flex-col justify-between gap-1 border-t-2 border-ink pt-1.5 pb-3' }, h('dt', { class: 'text-sm leading-tight text-ink/70' }, name), h('dd', { class: 'leading-tight font-semibold' }, value));

  return h('main', { class: 'mx-auto flex min-h-dvh max-w-xl flex-col px-4 pt-[max(0.5rem,env(safe-area-inset-top))]' },
    h('header', { class: '-mx-2 flex items-center' },
      backButton(ui.back, () => go(HOME)),
      h('h1', { class: 'min-w-0 flex-1 px-1 text-2xl leading-tight font-extrabold' }, modeName(mode)),
      rulesButton(mode)),
    h('p', { class: 'mt-1 mb-4 text-lg leading-snug' }, T().modes[mode][1]),
    h('dl', { class: 'grid grid-cols-2 gap-x-4 sm:grid-cols-4' },
      fact(info.best, bestFor(M.info.best)), fact(info.duration, info.minutes(M.info.minutes)),
      fact(info.fun, stars(info.fun, M.info.fun, 'text-red')), fact(info.difficulty, stars(info.difficulty, M.info.difficulty, 'text-blue'))),
    playersSection(chosen, M.min, max, fallback),
    M.opts.map((x) => optionField(mode, x, current)),
    changed && h('button', { class: 'link mt-3 self-start', onclick: () => { saveOptions(mode, undefined); render(); } }, info.reset),
    h('footer', { class: 'sticky bottom-0 mt-auto bg-paper pt-5 pb-[max(1rem,env(safe-area-inset-bottom))]' },
      oldest && h('p', { class: 'mb-2 border-s-8 border-yellow ps-3 leading-snug' }, ui.full(`${gameName(oldest)} (${nameList(oldest.players)})`)),
      h('button', { class: 'play btn w-full border-red bg-red text-xl text-white', disabled: missing && !draft, onclick: start }, missing ? ui.missing : ui.play)));
}
