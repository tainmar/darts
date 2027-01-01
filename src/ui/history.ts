// Finished games: everybody, then one player.
import { playerStats, type Duel, type GameTally, type PlayerStats, type Tally } from '../history.ts';
import { ltr } from '../engine/util.ts';
import { T } from '../i18n/index.ts';
import { HISTORY, HOME, go, historyUrl, render } from './app.ts';
import { h, type Child } from './dom.ts';
import { ask, average, backButton, closeDialog, inSafariTab, modeName, shape } from './parts.ts';
import { MODES } from '../engine/modes.ts';
import { NAME_LENGTH, allResults, erasePlayer, renameIssue, renamePlayer } from './store.ts';

const counts = (x: Tally): string => {
  const t = T().history;
  return [t.games(x.games), x.solo < x.games && t.wins(x.wins), x.solo > 0 && t.solo(x.solo)].filter(Boolean).join(' · ');
};

const page = (title: string, back: string, ...kids: Child[]): HTMLElement =>
  h('main', { class: 'history mx-auto max-w-xl px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-10' },
    h('header', { class: '-mx-2 flex items-center' },
      backButton(T().ui.back, () => go(back)),
      h('h1', { class: 'min-w-0 flex-1 truncate px-1 text-2xl leading-tight font-extrabold' }, h('bdi', null, title))),
    kids);

const section = (title: string, rows: HTMLElement[]): HTMLElement | false =>
  rows.length > 0 && h('section', { class: 'mt-7' },
    h('h2', { class: 'mb-2 text-lg font-bold' }, title),
    h('ul', { class: 'border-b-2 border-ink' }, rows));
const ROW = 'flex min-h-14 w-full items-center gap-3 border-t-2 border-ink py-2 text-start';

/* ---------- Everybody ---------- */

const personRow = (p: PlayerStats): HTMLElement =>
  h('li', null, h('button', { class: `person ${ROW} active:bg-white`, 'data-k': `p${p.name}`, onclick: () => go(historyUrl(p.name)) },
    h('span', { class: 'min-w-0 flex-1' },
      h('strong', { class: 'block truncate text-xl leading-tight font-bold' }, h('bdi', null, p.name)),
      h('span', { class: 'block leading-snug text-ink/70' }, counts(p)))));

export function historyList(): HTMLElement {
  const t = T().history;
  const people = playerStats(allResults());
  return page(t.title, HOME,
    h('p', { class: 'mt-1 leading-snug text-ink/70' }, people.length ? t.local : t.empty),
    inSafariTab && h('p', { class: 'safari mt-4 border-s-8 border-blue bg-white px-4 py-3 leading-snug' }, t.safari),
    people.length > 0 && h('ul', { class: 'mt-5 border-b-2 border-ink' }, people.map(personRow)));
}

/* ---------- One player ---------- */

const gameLabel = (g: GameTally): string =>
  g.mode !== 'x01' ? modeName(g.mode)
    : [g.start, g.in && g.in !== 'simple' && `${T().opt.in} ${T().val[g.in === 'double' ? 'double' : 'dblTrp']}`].filter(Boolean).join(' · ');

const gameRow = (g: GameTally): HTMLElement =>
  h('li', { class: `by-game ${ROW}` },
    shape(MODES[g.mode].group),
    h('span', { class: 'min-w-0 flex-1' },
      h('strong', { class: 'block leading-tight font-bold' }, gameLabel(g)),
      h('span', { class: 'block text-sm leading-snug text-ink/70' }, counts(g))),
    g.average != null && h('span', { class: 'shrink-0 text-end' },
      h('b', { class: 'block leading-tight tabular-nums' }, T().sub.avg(average(g.average))),
      g.n180 > 0 && h('span', { class: 'block text-sm leading-snug text-ink/70' }, ltr(`180 ×${g.n180}`))));

const duelRow = (d: Duel): HTMLElement =>
  h('li', { class: `duel ${ROW}` },
    h('bdi', { class: 'min-w-0 flex-1 truncate font-bold' }, d.name),
    d.drawn > 0 && h('span', { class: 'shrink-0 text-sm text-ink/70' }, `${T().ui.draw} `, ltr(`×${d.drawn}`)),
    h('b', { class: 'shrink-0 text-xl tabular-nums' }, ltr(`${d.won}–${d.lost}`)));

/** Shows another address without adding a step to the browser's history. */
const show = (hash: string): void => {
  history.replaceState(null, '', hash);
  render();
};

function askName(from: string): void {
  const t = T().history;
  const input = h('input', { class: 'min-h-12 w-full border-2 border-ink bg-white px-3', 'aria-label': t.rename, maxlength: NAME_LENGTH, autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done', dir: 'auto' });
  input.value = from;
  const apply = (): void => {
    const to = input.value;
    const rename = (): void => show(historyUrl(renamePlayer(from, to)));
    const issue = renameIssue(from, to);
    if (issue === 'together') ask(t.rename, t.together(from, to.trim()), [[T().ui.gotIt]]);
    else if (issue === 'merge') ask(t.rename, t.merge(from, to.trim()), [[t.cancel], [t.rename, rename]]);
    else rename();
  };
  const submit = (e: Event): void => {
    e.preventDefault();
    closeDialog();
    apply();
  };
  ask(t.rename, h('form', { onsubmit: submit }, input), [[t.cancel], [T().ui.ok, apply]]);
  input.select();
}

export function playerHistory(p: PlayerStats): HTMLElement {
  const t = T().history;
  const erase = (): void => ask(t.erase, t.eraseAsk(p.name), [[t.cancel], [t.erase, () => { erasePlayer(p.name); show(HISTORY); }]]);
  return page(p.name, HISTORY,
    h('p', { class: 'mt-1 text-lg leading-snug' }, counts(p)),
    section(t.byGame, p.byGame.map(gameRow)),
    section(t.duels, p.duels.map(duelRow)),
    h('div', { class: 'mt-7 grid grid-cols-2 gap-2' },
      h('button', { class: 'rename btn', onclick: () => askName(p.name) }, t.rename),
      h('button', { class: 'erase btn border-red text-red', onclick: erase }, t.erase)));
}
