// Small pieces used by several screens.
import type { Game, Group, ModeId } from '../engine/types.ts';
import { T } from '../i18n/index.ts';
import { byId, cx, h, svg, type Child } from './dom.ts';

export const modeName = (id: ModeId): string => T().modes[id][0] ?? id;
export const gameName = (g: Game): string => (g.mode === 'x01' ? String(g.opts.start) : modeName(g.mode));
export const nameList = (names: readonly string[]): string => names.join(', ');

/* ---------- Dialogs ---------- */

const $dialog = byId<HTMLDialogElement>('dialog');
$dialog.className = 'm-auto w-[min(92vw,26rem)] border-4 border-ink bg-paper p-5 text-ink';
$dialog.addEventListener('click', (e) => {
  if (e.target === $dialog) $dialog.close();
});
export const closeDialog = (): void => $dialog.close();

type Action = [text: string, run?: () => void, quiet?: boolean];
export function ask(title: string, body: Child, actions: Action[]): void {
  $dialog.replaceChildren(
    h('h2', { class: 'mb-3 text-2xl leading-tight font-bold' }, title),
    h('div', { class: 'max-h-[60dvh] overflow-auto text-lg leading-snug' }, body),
    h('div', { class: 'mt-5 flex gap-2' }, actions.map(([text, run, quiet]) =>
      h('button', { class: cx('btn flex-1', !quiet && 'btn-ink'), onclick: () => { $dialog.close(); run?.(); } }, text))),
  );
  $dialog.showModal();
}
export const showRules = (id: ModeId): void =>
  ask(modeName(id), h('ul', { class: 'space-y-3' }, T().modes[id].slice(2).map((r) => h('li', null, r))), [[T().faq.short, showFaq, true], [T().ui.gotIt]]);

/** Frequent questions, one open at a time. A dialog, so it can be read during a game. */
export function showFaq(): void {
  const { faq, ui } = T();
  ask(faq.title, faq.items.map(([question, answer]) =>
    h('details', { class: 'group border-t-2 border-ink', name: 'faq' },
      h('summary', { class: 'flex min-h-12 cursor-pointer list-none items-center gap-3 py-2 leading-tight font-semibold' },
        h('span', { class: 'flex-1' }, question),
        h('span', { class: 'text-2xl leading-none group-open:rotate-45', 'aria-hidden': 'true' }, '+')),
      h('p', { class: 'pb-4' }, answer))), [[ui.gotIt]]);
}

/* ---------- Top bar ---------- */

export const iconButton = (text: string, title: string, onclick: () => void, extra = ''): HTMLElement =>
  h('button', { class: cx('flex size-11 shrink-0 items-center justify-center text-2xl leading-none font-bold', extra), 'aria-label': title, onclick }, text);

export const backButton = (title: string, onclick: () => void): HTMLElement =>
  h('button', { class: 'flex size-11 shrink-0 items-center justify-center rtl:-scale-x-100', 'aria-label': title, onclick },
    svg('svg', { viewBox: '0 0 20 20', class: 'size-5', 'aria-hidden': 'true' },
      svg('path', { d: 'M12 3 5 10l7 7', fill: 'none', stroke: 'currentColor', 'stroke-width': 3 })));

export const rulesButton = (id: ModeId): HTMLElement =>
  iconButton('?', T().ui.rules, () => showRules(id));

/* ---------- Ratings and shapes ---------- */

export function stars(title: string, n: number, color: string): HTMLElement {
  const star = (on: boolean): SVGElement =>
    svg('svg', { viewBox: '0 0 20 20', class: cx('size-3.5', on ? color : 'text-ink/15') },
      svg('path', { d: 'm10 1 2.7 6 6.5.7-4.9 4.4 1.4 6.4L10 15.2l-5.7 3.3 1.4-6.4L.8 7.7 7.3 7z', fill: 'currentColor' }));
  return h('span', { class: 'flex gap-px', role: 'img', 'aria-label': `${title} ${n}/4` }, [1, 2, 3, 4].map((i) => star(i <= n)));
}

/** One shape and colour per family of games. */
export function shape(group: Group): SVGElement {
  const draw: Record<Group, [d: string, color: string]> = {
    classic: ['M10 0a10 10 0 1 0 0 20a10 10 0 0 0 0-20', 'text-blue'],
    friends: ['M0 0h20v20H0z', 'text-red'],
    duels: ['M10 1 20 19H0z', 'text-yellow'],
    training: ['M0 20V0a20 20 0 0 1 20 20z', 'text-ink'],
  };
  const [d, color] = draw[group];
  return svg('svg', { viewBox: '0 0 20 20', class: cx('size-5 shrink-0', color), 'aria-hidden': 'true' }, svg('path', { d, fill: 'currentColor' }));
}

/** "2–4 players", or "Any number". */
export const bestFor = (best: [number, number] | null): string => {
  const { info } = T();
  if (!best) return info.any;
  return info.players(best[0] === best[1] ? String(best[0]) : `\u2066${best[0]}–${best[1]}\u2069`);
};
