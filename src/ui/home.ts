import { view, replay } from '../engine/game.ts';
import { MODES } from '../engine/modes.ts';
import type { Group, ModeId } from '../engine/types.ts';
import { ongoing, type SavedGame } from '../games.ts';
import { LANGS, T, isLang, lang } from '../i18n/index.ts';
import { gameUrl, go, render, setupUrl } from './app.ts';
import { h, svg } from './dom.ts';
import { bestFor, gameName, iconButton, modeName, shape, showFaq, stars } from './parts.ts';
import { allGames, deleteGame, prefs } from './store.ts';

const languagePicker = (): HTMLElement => {
  const change = (e: Event): void => {
    const picked = (e.target as HTMLSelectElement).value;
    if (isLang(picked)) prefs.lang = picked;
    render();
  };
  return h('label', { class: 'relative flex items-center' },
    h('select', { class: 'min-h-11 field-sizing-content appearance-none bg-transparent pe-5 font-medium', 'aria-label': T().ui.language, 'data-k': 'lang', onchange: change },
      Object.entries(LANGS).map(([id, dict]) => h('option', { value: id, lang: id, selected: id === lang() }, dict.name))),
    svg('svg', { viewBox: '0 0 10 6', class: 'pointer-events-none absolute end-0 w-2.5', 'aria-hidden': 'true' }, svg('path', { d: 'M0 0h10L5 6z', fill: 'currentColor' })));
};

/** A dartboard reduced to quarter circles. */
const hero = (): SVGElement =>
  svg('svg', { viewBox: '0 0 200 100', class: 'h-full w-auto rtl:-scale-x-100', 'aria-hidden': 'true' },
    svg('path', { d: 'M0 0h100v100H0z', fill: 'var(--color-yellow)' }),
    svg('path', { d: 'M100 0a100 100 0 0 0-100 100h100z', fill: 'var(--color-ink)' }),
    svg('path', { d: 'M100 30a70 70 0 0 0-70 70h70z', fill: 'var(--color-paper)' }),
    svg('path', { d: 'M100 60a40 40 0 0 0-40 40h40z', fill: 'var(--color-red)' }),
    svg('path', { d: 'M100 0h100v100H100z', fill: 'var(--color-blue)' }),
    svg('circle', { cx: 150, cy: 50, r: 34, fill: 'var(--color-paper)' }),
    svg('circle', { cx: 150, cy: 50, r: 13, fill: 'var(--color-red)' }));

// Safari can erase a site's data after 7 days without a visit, unless it is on the home screen.
// The icon has its own storage, hence "before entering names".
const inSafariTab = /iPhone|iPad/.test(navigator.userAgent) && !(navigator as { standalone?: boolean }).standalone;
const tip = (): HTMLElement | false =>
  inSafariTab && !prefs.tipHidden && h('aside', { class: 'mt-5 border-s-8 border-blue bg-white px-4 pt-3 pb-1' },
    h('p', { class: 'leading-snug' }, T().ui.tip),
    h('button', { class: 'link', onclick: () => { prefs.hideTip(); render(); } }, T().ui.hide));

const ongoingGame = (g: SavedGame): HTMLElement =>
  h('li', { class: 'flex items-stretch bg-yellow' },
    h('button', { class: 'ongoing min-w-0 flex-1 px-4 py-2.5 text-start', onclick: () => go(gameUrl(g.id)) },
      h('strong', { class: 'block text-xl leading-tight font-bold' }, gameName(g)),
      h('span', { class: 'flex flex-wrap gap-x-3 leading-snug' }, view(g, replay(g)).players.map((p) =>
        h('span', { class: 'max-w-full truncate' }, h('bdi', null, p.name), ' ', h('b', null, h('bdi', null, p.main)))))),
    iconButton('×', T().ui.deleteGame, () => { deleteGame(g.id); render(); }, 'h-auto border-s-2 border-ink/15'));

const modeRow = (id: ModeId): HTMLElement => {
  const { info } = MODES[id];
  const t = T().info;
  return h('button', { class: 'mode grid min-h-24 w-full grid-cols-[1fr_auto] items-center gap-x-3 border-t-2 border-ink py-2.5 text-start active:bg-white', 'data-k': id, onclick: () => go(setupUrl(id)) },
    h('span', { class: 'min-w-0' },
      h('strong', { class: 'block text-xl leading-tight font-bold' }, modeName(id)),
      h('span', { class: 'block leading-snug' }, T().modes[id][1]),
      h('span', { class: 'block text-sm leading-snug text-ink/70' }, `${bestFor(info.best)} · ${t.minutes(info.minutes)}`)),
    h('span', { class: 'grid gap-1 text-xs leading-none text-ink/70' },
      h('span', { class: 'grid gap-0.5' }, t.fun, stars(t.fun, info.fun, 'text-red')),
      h('span', { class: 'grid gap-0.5' }, t.difficulty, stars(t.difficulty, info.difficulty, 'text-blue'))));
};

export function home(): HTMLElement {
  const games = ongoing(allGames());
  const ids = Object.keys(MODES) as ModeId[];
  return h('main', { class: 'mx-auto max-w-5xl px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-10' },
    h('header', null,
      h('div', { class: 'flex justify-between' }, h('button', { class: 'faq link', onclick: showFaq }, T().faq.short), languagePicker()),
      h('div', { class: 'flex items-end justify-between gap-4 border-b-4 border-ink' },
        h('h1', { class: 'min-w-0 text-[clamp(1.75rem,10vw,4.5rem)] pb-1 leading-none font-extrabold tracking-tight lowercase' }, T().app),
        h('div', { class: 'h-20 shrink-0 sm:h-28' }, hero()))),
    tip(),
    games.length > 0 && h('section', { class: 'mt-6' },
      h('h2', { class: 'mb-2 text-lg font-bold' }, T().ui.ongoing),
      h('ul', { class: 'grid gap-2 md:grid-cols-3' }, games.map(ongoingGame))),
    (Object.keys(T().group) as Group[]).map((g) => h('section', { class: 'mt-8' },
      h('h2', { class: 'mb-2 flex items-center gap-2.5 text-lg font-bold' }, shape(g), T().group[g]),
      h('div', { class: 'border-b-2 border-ink md:grid md:grid-cols-2 md:gap-x-8 lg:grid-cols-3' }, ids.filter((id) => MODES[id].group === g).map(modeRow)))));
}
