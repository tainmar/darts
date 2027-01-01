// Game engine: no dependency, no access to the page.
//
// The log is the only source of truth: the state is always recomputed by replaying it.
// Undo = drop the last event, so nothing can get out of sync.
import { T } from '../i18n/index.ts';
import { FULL, MODES } from './modes.ts';
import { MISS, label, val } from './util.ts';
import type { Game, GameEvent, GameView, Mode, ModeId, Options, Player, State, Throw, TurnSummary } from './types.ts';

export const isMode = (id: string | undefined): id is ModeId => id != null && Object.hasOwn(MODES, id);

export const defaults = (mode: ModeId): Partial<Options> =>
  Object.fromEntries(MODES[mode].opts.map((x) => [x.key, x.def])) as Partial<Options>;

export function createGame(mode: ModeId, opts: Partial<Options>, players: readonly string[]): Game {
  const M = MODES[mode];
  const o = { ...defaults(mode), ...opts, even: true } as Options;
  return { mode, opts: M.prepare ? M.prepare(o, players.length) : o, players: [...players], log: [] };
}

const newPlayer = (name: string, i: number): Player => ({
  i, name, score: 0, out: false, outAt: 0, outRound: 0, last: null, from: 0, t: 0, marks: {}, isIn: false,
  legs: 0, pts: 0, nd: 0, n180: 0, high: 0, num: 0, hits: 0, hit: false,
});

export function replay(game: Game): State {
  const M = MODES[game.mode];
  const st: State = {
    p: game.players.map(newPlayer),
    cur: 0, start: 0, pos: 0, round: 1, darts: [], played: [], over: false, winners: [],
    note: '', bust: false, turnText: '', n: 0,
    toBeat: null, grid: null, stopper: 0, closed: [], ball: null, batter: 1, left: 0, inning: 1, home: [],
  };
  M.init(st, game.opts);
  for (const ev of game.log) {
    if (st.over) break;
    st.n++;
    st.note = '';
    step(st, M, game.opts, ev);
  }
  return st;
}

function step(st: State, M: Mode, o: Options, ev: GameEvent): void {
  const p = st.p[st.cur]!;
  if ('stop' in ev) {
    if (M.stop) {
      if (st.darts.length) endTurn(st, M, o, p);
      return;
    }
    while (st.darts.length < 3) {
      st.darts.push(MISS);
      if (M.dart?.(st, o, p, MISS) === 'end') break;
    }
    endTurn(st, M, o, p);
    return;
  }
  const d: Throw = 't' in ev ? { ...MISS, ...ev } : ev;
  st.darts.push(d);
  const r = M.dart?.(st, o, p, d);
  if (st.over) {
    p.last = summary(st, M);
    return;
  }
  if (typeof r === 'object') {
    for (const q of st.p) q.last = null;
    Object.assign(st, { start: r.restart, cur: r.restart, pos: 0, round: 1, darts: [], played: [], note: r.note });
    return;
  }
  if (r === 'end' || d.t != null || st.darts.length === 3) endTurn(st, M, o, p);
}

function summary(st: State, M: Mode): TurnSummary {
  const sum = st.darts.reduce((a, d) => a + val(d), 0);
  const text = st.bust ? T().bust : st.turnText || (M.total ? T().turnTotal(sum) : st.darts.map(label).join(' '));
  return { darts: st.darts, bust: st.bust, sum, text };
}

function endTurn(st: State, M: Mode, o: Options, p: Player): void {
  st.turnText = '';
  M.turn?.(st, o, p, st.darts);
  p.last = summary(st, M);
  st.turnText = '';
  st.bust = false;
  if (st.over) return;
  st.darts = [];
  st.played.push(p.i);
  do {
    st.pos++;
    if (st.pos >= st.p.length) {
      M.round?.(st, o);
      if (st.over) return;
      st.pos = 0;
      st.round++;
      st.played = [];
    }
    st.cur = (st.start + st.pos) % st.p.length;
  } while (st.p[st.cur]!.out);
}

/* ---------- Read the state, for the interface ---------- */

export function view(game: Game, st: State): GameView {
  const M = MODES[game.mode];
  const o = game.opts;
  const p = st.p[st.cur]!;
  const total = M.rounds ? M.rounds(o) : M.opts.some((x) => x.key === 'rounds') ? o.rounds : 0;
  return {
    pad: st.over ? null : (M.pad?.(st, o, p) ?? FULL),
    hint: st.over ? '' : (M.hint?.(st, o, p) ?? ''),
    round: total ? `${st.round}/${Math.max(total, st.round)}` : String(st.round),
    players: st.p.map((q) => ({
      ...q,
      main: String(M.main ? M.main(st, o, q) : q.score),
      sub: M.sub?.(st, o, q) ?? '',
    })),
  };
}

export function ranking(game: Game, st: State): Player[] {
  const M = MODES[game.mode];
  const key = (p: Player): number => (M.rank ? M.rank(p, game.opts) : p.score);
  return [...st.p].sort((a, b) =>
    Number(st.winners.includes(b.i)) - Number(st.winners.includes(a.i))
    || Number(a.out) - Number(b.out)
    || (a.out && b.out ? b.outAt - a.outAt : 0)
    || key(b) - key(a));
}
