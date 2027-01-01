// What the screens share: navigation and redrawing.
let draw = (): void => {};
export const onRender = (fn: () => void): void => {
  draw = fn;
};
export const render = (): void => draw();
export const go = (hash: string): void => {
  location.hash = hash;
};
export const HOME = '#/';
export const HISTORY = '#/history';
export const historyUrl = (name: string): string => `${HISTORY}/${encodeURIComponent(name)}`;
export const setupUrl = (mode: string): string => `#/new/${mode}`;
export const gameUrl = (id: string): string => `#/game/${id}`;
