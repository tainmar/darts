export type Child = Node | string | number | null | undefined | false | Child[];
type Props = Record<string, string | number | boolean | null | undefined | ((e: never) => void)>;

const fill = (el: Element, kids: Child[]): void => {
  for (const kid of kids) {
    if (Array.isArray(kid)) fill(el, kid);
    else if (kid != null && kid !== false && kid !== '') el.append(kid instanceof Node ? kid : String(kid));
  }
};

const assign = (el: Element, props: Props | null): void => {
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
};

/** Creates an element. `onclick` and the like add a listener. Text is always set as text, never as HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Props | null, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  assign(el, props ?? null);
  fill(el, kids);
  return el;
}

export function svg(tag: keyof SVGElementTagNameMap, props: Props, ...kids: Child[]): SVGElement {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  assign(el, props);
  fill(el, kids);
  return el;
}

/** Joins class names, skipping the empty ones. */
export const cx = (...list: (string | false | null | undefined)[]): string => list.filter(Boolean).join(' ');

export const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
