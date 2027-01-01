import { isMode } from './engine/game.ts';
import { T, isRtl, setLang } from './i18n/index.ts';
import { HISTORY, HOME, onRender, render } from './ui/app.ts';
import { byId } from './ui/dom.ts';
import { historyList, playerHistory } from './ui/history.ts';
import { home } from './ui/home.ts';
import { resetPads } from './ui/pads.ts';
import { closeDialog } from './ui/parts.ts';
import { play } from './ui/play.ts';
import { resetSetup, setup } from './ui/setup.ts';
import { findGame, findStats, prefs, reloadGames } from './ui/store.ts';

const $app = byId('app');

/** `#/`, `#/new/<mode>`, `#/game/<id>`, `#/history` or `#/history/<name>`. */
function screen(): HTMLElement {
  const [, page, id] = location.hash.split('/');
  if (page === 'new' && isMode(id)) return setup(id);
  if (page === 'history') {
    const player = id && findStats(id);
    if (player) return playerHistory(player);
    if (id) history.replaceState(null, '', HISTORY);
    return historyList();
  }
  const game = page === 'game' && findGame(id);
  if (game) return play(game);
  if (page) history.replaceState(null, '', HOME);
  return home();
}

// The whole screen is redrawn after each action, and the focus is put back where it was.
let lastHash: string | null = null;
onRender(() => {
  const language = prefs.lang;
  setLang(language);
  document.documentElement.lang = language;
  document.documentElement.dir = isRtl(language) ? 'rtl' : 'ltr';
  document.title = T().app;

  const focus = (document.activeElement as HTMLElement | null)?.dataset.k;
  const scroll = scrollY;
  $app.replaceChildren(screen());
  const same = lastHash === location.hash;
  lastHash = location.hash;
  scrollTo(0, same ? scroll : 0);
  if (same && focus) $app.querySelector<HTMLElement>(`[data-k="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });

  // With many players, keep the one who throws in sight.
  const now = $app.querySelector<HTMLElement>('.current');
  const board = now?.closest<HTMLElement>('.board');
  if (now && board) board.scrollTop = now.offsetTop - (board.clientHeight - now.offsetHeight) / 2;
});

/* ---------- Keep the screen on during a game ---------- */

let lock: WakeLockSentinel | undefined;
async function keepAwake(): Promise<void> {
  const wanted = location.hash.startsWith('#/game/') && document.visibilityState === 'visible';
  try {
    if (wanted && (!lock || lock.released)) lock = await navigator.wakeLock?.request('screen');
    else if (!wanted && lock && !lock.released) await lock.release();
  } catch {
    // Refused, for instance on low battery.
  }
}

addEventListener('hashchange', () => {
  resetSetup();
  resetPads();
  closeDialog();
  render();
  void keepAwake();
});
// Two tabs open: the last one to play wins.
addEventListener('storage', (e) => {
  if (e.key !== 'parties' && e.key !== 'historique') return;
  reloadGames();
  render();
});
document.addEventListener('visibilitychange', () => void keepAwake());
document.addEventListener('pointerdown', () => void keepAwake());

render();
void keepAwake();
navigator.storage?.persist?.().catch(() => {});
if (import.meta.env.PROD) navigator.serviceWorker?.register('/sw.js').catch(() => {});
