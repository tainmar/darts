import { T } from '../i18n/index.ts';
import { SEGS, checkout, minDarts, outOk } from './checkout.ts';
import { hearts, label, ltr, numName, range, segOk, segText, shuffle, spreadNumbers, val } from './util.ts';
import type {
  DartResult, Mode, ModeId, Mult, OptionDef, Options, Pad, Player, Segment, State, Throw,
} from './types.ts';

/* ---------- Helpers ---------- */

const alive = (st: State): Player[] => st.p.filter((p) => !p.out);
const win = (st: State, players: Player[]): void => {
  st.over = true;
  st.winners = players.map((p) => p.i);
};
const best = (list: Player[], low = false): Player[] => {
  const x = (low ? Math.min : Math.max)(...list.map((p) => p.score));
  return list.filter((p) => p.score === x);
};
const kill = (st: State, p: Player): void => {
  p.out = true;
  p.outAt = st.n;
};
const lastStanding = (st: State): boolean => {
  const a = alive(st);
  if (a.length === 1) win(st, a);
  return st.over;
};
/**
 * Everyone gets the same number of turns: when a player reaches the goal, the others finish the round.
 * Among those who get there, the fewest darts in that last turn win.
 * Called at the end of each turn. Stops as soon as nobody left to throw can catch up.
 */
function settle(st: State, canCatch: (p: Player) => boolean): void {
  if (!st.home.length) return;
  const waiting = range(st.pos + 1, st.p.length - 1).map((k) => st.p[(st.start + k) % st.p.length]!);
  if (waiting.some((p) => !p.out && canCatch(p))) {
    st.note = T().note.last(st.p[st.home[0]!.i]!.name);
    return;
  }
  const fewest = Math.min(...st.home.map((x) => x.darts));
  win(st, st.home.filter((x) => x.darts === fewest).map((x) => st.p[x.i]!));
}
/** The player reached the goal: their turn stops there. */
function reach(st: State, o: Options, p: Player): DartResult {
  if (!o.even) return win(st, [p]);
  st.home.push({ i: p.i, darts: st.darts.length });
  return 'end';
}
const total = (darts: Throw[]): number => darts.reduce((a, d) => a + val(d), 0);
const signed = (n: number): string => ltr(`${n > 0 ? '+' : '−'}${Math.abs(n)}`);
const livesOrOut = (p: Player): string => (p.out ? T().out : hearts(p.score));
const startAt = (score: (o: Options) => number) => (st: State, o: Options): void => {
  for (const p of st.p) p.score = score(o);
};
const fromZero = startAt(() => 0);

/* ---------- Keys shown on the pad ---------- */

const ALL: Mult[] = [1, 2, 3];
export const FULL: Pad = { nums: null, mults: ALL };
const SEG_MULT: Record<Segment, Mult> = { any: 1, double: 2, triple: 3 };
const roundPad = (st: State): Pad => ({ nums: [st.round], mults: ALL });
const aimRound = (st: State): string => T().hint.aim(String(st.round));

/* ---------- Options ---------- */

const nums = (list: number[]): OptionDef['values'] => list.map((n) => [n, n]);
const lives = (list: number[], def: number): OptionDef => ({ key: 'lives', name: 'lives', values: nums(list), def, help: 'lives' });
const rounds = (list: number[], def: number): OptionDef => ({ key: 'rounds', name: 'rounds', values: nums(list), def, help: 'rounds' });
const segment = (def: Segment): OptionDef => ({
  key: 'seg', name: 'zone', values: [['any', 'any', 'zoneAny'], ['double', 'double', 'zoneDouble'], ['triple', 'triple', 'zoneTriple']], def,
});

/* ---------- Targets ---------- */

const clockSeq = (o: Options): number[] => (o.bull ? [...range(1, 20), 25] : range(1, 20));
type HalveTarget = number | 'D' | 'T';
const HALVE: HalveTarget[] = [15, 16, 'D', 17, 18, 'T', 19, 20, 25];
const halveTarget = (st: State): HalveTarget => HALVE[st.round - 1] ?? 25;
const halveHit = (t: HalveTarget, d: Throw): boolean =>
  d.s > 0 && (t === 'D' ? d.m === 2 : t === 'T' ? d.m === 3 : d.s === t);
const DRAGON: Throw[] = [...range(10, 20).map((s): Throw => ({ s, m: 3 })), { s: 25, m: 1 }, { s: 25, m: 2 }];
const dragonTarget = (p: Player): Throw => DRAGON[p.t] ?? { s: 25, m: 2 };
const bobTarget = (round: number): number => (round > 20 ? 25 : round);
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
export const cricketNums = (o: Options): number[] => [...range(o.low, 20).reverse(), 25];

/* ---------- Games. Names, taglines and rules are in src/i18n. ---------- */

export const MODES: Record<ModeId, Mode> = {
  x01: {
    group: 'classic', info: { best: [2, 4], minutes: 15, fun: 3, difficulty: 3 },
    min: 1, total: true,
    opts: [
      { key: 'start', name: 'start', values: nums([101, 301, 501, 701, 901, 1001]), def: 501, help: 'start' },
      { key: 'in', name: 'in', values: [['simple', 'free', 'inFree'], ['double', 'double', 'inDouble'], ['master', 'dblTrp', 'inMaster']], def: 'simple' },
      { key: 'out', name: 'out', values: [['simple', 'free', 'outFree'], ['double', 'double', 'outDouble'], ['master', 'dblTrp', 'outMaster']], def: 'double' },
      { key: 'legs', name: 'legs', values: nums([1, 2, 3, 4, 5, 7]), def: 1, help: 'legs' },
    ],
    init(st, o) {
      for (const p of st.p) {
        p.score = o.start;
        p.isIn = o.in === 'simple';
      }
    },
    dart(st, o, p, d): DartResult {
      if (st.darts.length === 1) p.from = p.score;
      if (!p.isIn) {
        if (d.m !== 2 && !(o.in === 'master' && d.m === 3)) return;
        p.isIn = true;
      }
      const v = val(d);
      const left = p.score - v;
      const min = o.out === 'simple' ? 1 : 2;
      const finishes = left === 0 && (d.t != null ? minDarts(v, o.out) != null : outOk(o.out, d));
      if (left < 0 || (left === 0 && !finishes) || (left > 0 && left < min)) {
        p.score = p.from;
        st.bust = true;
        return 'end';
      }
      p.score = left;
      if (left > 0) return;
      p.pts += p.from;
      p.nd += d.n ?? st.darts.length;
      p.high = Math.max(p.high, p.from);
      p.legs++;
      if (p.legs >= o.legs) return win(st, [p]);
      for (const q of st.p) {
        q.score = o.start;
        q.isIn = o.in === 'simple';
      }
      return { restart: (st.start + 1) % st.p.length, note: T().note.leg(p.name) };
    },
    turn(st, o, p, darts) {
      p.nd += darts[0]?.n ?? darts.length;
      if (st.bust) return;
      const sum = p.from - p.score;
      p.pts += sum;
      if (sum === 180) p.n180++;
    },
    sub(st, o, p) {
      const t = T().sub;
      const parts: string[] = [];
      if (o.legs > 1) parts.push(t.legs(p.legs));
      if (!p.isIn) parts.push(t.notIn);
      if (p.nd) parts.push(t.avg(((p.pts / p.nd) * 3).toFixed(1).replace('.', T().decimal)));
      if (p.n180) parts.push(ltr(`180 ×${p.n180}`));
      return parts.join(' · ');
    },
    hint(st, o, p) {
      if (!p.isIn) return o.in === 'double' ? T().hint.inDouble : T().hint.inMaster;
      const c = checkout(p.score, 3 - st.darts.length, o.out);
      return c ? T().hint.finish(ltr(c.path.map(label).join(' '))) : '';
    },
    rank: (p) => p.legs * 1e5 - p.score,
  },

  cricket: {
    group: 'classic', info: { best: [2, 4], minutes: 20, fun: 4, difficulty: 3 },
    min: 1, cricket: true,
    opts: [
      { key: 'style', name: 'style', values: [['score', 'classic', 'styleClassic'], ['cut', 'cut', 'styleCut'], ['none', 'noPoints', 'styleNone']], def: 'score' },
      { key: 'low', name: 'numbers', values: [[15, '15–20', 'nums15'], [12, '12–20', 'nums12'], [10, '10–20', 'nums10']], def: 15 },
    ],
    init: fromZero,
    dart(st, o, p, d) {
      const targets = cricketNums(o);
      if (!targets.includes(d.s)) return;
      for (let k = 0; k < d.m; k++) {
        const m = p.marks[d.s] ?? 0;
        if (m < 3) {
          p.marks[d.s] = m + 1;
          continue;
        }
        const open = st.p.filter((q) => q !== p && (q.marks[d.s] ?? 0) < 3);
        if (o.style === 'score' && open.length) p.score += d.s;
        if (o.style === 'cut') for (const q of open) q.score += d.s;
      }
      const winners = st.p.filter((q) => targets.every((n) => q.marks[n] === 3)
        && (o.style === 'none' || st.p.every((r) => (o.style === 'cut' ? q.score <= r.score : q.score >= r.score))));
      if (winners.length) win(st, winners.includes(p) ? [p] : winners);
    },
    main(st, o, p) {
      const targets = cricketNums(o);
      return o.style === 'none' ? ltr(`${targets.filter((n) => p.marks[n] === 3).length}/${targets.length}`) : p.score;
    },
    pad: (st, o) => ({ nums: cricketNums(o), mults: ALL }),
    rank(p, o) {
      const m = Object.values(p.marks).reduce((a, b) => a + b, 0);
      return o.style === 'none' ? m : (o.style === 'cut' ? -p.score : p.score) + m / 100;
    },
  },

  clock: {
    group: 'classic', info: { best: null, minutes: 15, fun: 2, difficulty: 1 },
    min: 1,
    opts: [
      segment('any'),
      { key: 'jump', name: 'multi', values: [[false, 'adv1', 'adv1'], [true, 'adv23', 'adv23']], def: false },
      { key: 'bull', name: 'finishOn', values: [[true, 'bull', 'endBull'], [false, 20, 'end20']], def: true },
    ],
    init() {},
    dart(st, o, p, d): DartResult {
      const q = clockSeq(o);
      if (d.s !== q[p.t] || !segOk(o.seg, d)) return;
      if (p.t === q.length - 1) {
        p.t++;
        return reach(st, o, p);
      }
      p.t = Math.min(p.t + (o.jump && o.seg === 'any' ? d.m : 1), q.length - 1);
    },
    turn(st, o) {
      // Two darts to get to the last number, and one to hit it.
      const reachable = o.jump && o.seg === 'any' ? 6 : 2;
      settle(st, (p) => clockSeq(o).length - 1 - p.t <= reachable);
    },
    main(st, o, p) {
      const n = clockSeq(o)[p.t];
      return n == null ? T().done : numName(n);
    },
    sub: (st, o, p) => T().sub.of(p.t, clockSeq(o).length),
    hint(st, o, p) {
      const n = clockSeq(o)[p.t] ?? 25;
      if (o.seg === 'any') return T().hint.aim(numName(n));
      return T().hint.aim(ltr(segText(n, o.seg === 'double' || n === 25 ? 2 : 3)));
    },
    pad(st, o, p) {
      const q = clockSeq(o);
      const n = q[p.t] ?? 25;
      if (o.seg !== 'any') return { nums: [n], mults: [o.seg === 'double' || n === 25 ? 2 : 3] };
      return o.jump && p.t < q.length - 1 ? { nums: [n], mults: ALL } : { nums: [n], mults: [1], any: true };
    },
    rank: (p) => p.t,
  },

  countup: {
    group: 'classic', info: { best: null, minutes: 10, fun: 2, difficulty: 1 },
    min: 1, total: true,
    opts: [rounds([5, 8, 10, 15], 8)],
    init: fromZero,
    dart(st, o, p, d) {
      p.score += val(d);
    },
    round(st, o) {
      if (st.round >= o.rounds) win(st, best(st.p));
    },
  },

  killer: {
    group: 'friends', info: { best: [3, 8], minutes: 20, fun: 4, difficulty: 3 },
    min: 2,
    opts: [
      lives([3, 5, 7], 3),
      segment('double'),
      { key: 'need', name: 'need', values: nums([1, 3]), def: 1, help: 'need' },
      { key: 'self', name: 'self', values: [[true, 'costsLife', 'selfOn'], [false, 'noEffect', 'selfOff']], def: true },
    ],
    prepare: (o, players) => ({ ...o, nums: spreadNumbers(players) }),
    init(st, o) {
      for (const p of st.p) {
        p.num = o.nums[p.i] ?? 0;
        p.score = o.lives;
      }
    },
    dart(st, o, p, d): DartResult {
      if (!d.s || !segOk(o.seg, d)) return;
      const q = st.p.find((x) => x.num === d.s && !x.out);
      if (!q) return;
      if (q === p) {
        if (p.hits < o.need) {
          p.hits++;
          return;
        }
        if (!o.self) return;
      } else if (p.hits < o.need) return;
      q.score--;
      if (q.score > 0) return;
      kill(st, q);
      if (!lastStanding(st) && q === p) return 'end';
    },
    main: (st, o, p) => livesOrOut(p),
    sub(st, o, p) {
      const state = p.out ? '' : p.hits >= o.need ? T().sub.killer : o.need > 1 ? ltr(`${p.hits}/${o.need}`) : '';
      return [T().sub.number(p.num), state].filter(Boolean).join(' · ');
    },
    hint: (st, o, p) => (p.hits >= o.need ? T().hint.killer : T().hint.hitYours(ltr(segText(p.num, SEG_MULT[o.seg])))),
    pad: (st, o) => ({
      nums: alive(st).map((p) => p.num).sort((a, b) => a - b), mults: [SEG_MULT[o.seg]], any: o.seg === 'any', who: true,
    }),
  },

  shanghai: {
    group: 'friends', info: { best: [2, 6], minutes: 10, fun: 3, difficulty: 2 },
    min: 1,
    opts: [rounds([7, 9, 15, 20], 7)],
    init: fromZero,
    dart(st, o, p, d) {
      if (d.s !== st.round) return;
      p.score += val(d);
      if (new Set(st.darts.filter((x) => x.s === st.round).map((x) => x.m)).size < 3) return;
      st.note = T().note.shanghai(p.name);
      win(st, [p]);
    },
    round(st, o) {
      if (st.round >= o.rounds) win(st, best(st.p));
    },
    hint: aimRound,
    pad: roundPad,
  },

  halve: {
    group: 'friends', info: { best: [2, 6], minutes: 15, fun: 4, difficulty: 2 },
    min: 1,
    opts: [{ key: 'start', name: 'startPts', values: nums([0, 40]), def: 40, help: 'startPts' }],
    init: startAt((o) => o.start),
    dart(st, o, p, d) {
      if (halveHit(halveTarget(st), d)) p.score += val(d);
    },
    turn(st, o, p, darts) {
      if (darts.some((d) => halveHit(halveTarget(st), d))) return;
      p.score = Math.ceil(p.score / 2);
      st.note = T().note.halved(p.name);
    },
    round(st) {
      if (st.round >= HALVE.length) win(st, best(st.p));
    },
    rounds: () => HALVE.length,
    hint(st) {
      const t = halveTarget(st);
      return T().hint.aim(t === 'D' ? T().hint.anyDouble : t === 'T' ? T().hint.anyTriple : numName(t));
    },
    pad(st) {
      const t = halveTarget(st);
      if (t === 'D') return { nums: null, mults: [2] };
      if (t === 'T') return { nums: null, mults: [3] };
      return { nums: [t], mults: ALL };
    },
  },

  gotcha: {
    group: 'friends', info: { best: [3, 6], minutes: 15, fun: 4, difficulty: 2 },
    min: 2,
    opts: [{ key: 'target', name: 'target', values: nums([101, 201, 301, 501]), def: 301, help: 'target' }],
    init: fromZero,
    dart(st, o, p, d): DartResult {
      if (st.darts.length === 1) p.from = p.score;
      if (!d.s) return;
      const score = p.score + val(d);
      if (score > o.target) {
        p.score = p.from;
        st.bust = true;
        return 'end';
      }
      p.score = score;
      if (score === o.target) return reach(st, o, p);
      for (const q of st.p) {
        if (q === p || q.score !== score) continue;
        q.score = 0;
        st.note = T().note.zero(q.name);
      }
    },
    turn(st, o) {
      settle(st, (p) => minDarts(o.target - p.score, 'simple') != null);
    },
    hint(st, o, p) {
      const near = st.p
        .map((q) => ({ name: q.name, gap: q.score - p.score }))
        .filter(({ gap }) => gap > 0 && SEGS.some((d) => val(d) === gap))
        .sort((a, b) => a.gap - b.gap)[0];
      return near ? T().hint.sendBack(near.gap, near.name) : T().hint.left(o.target - p.score);
    },
  },

  baseball: {
    group: 'friends', info: { best: [2, 6], minutes: 15, fun: 3, difficulty: 1 },
    min: 1, opts: [],
    init: fromZero,
    dart(st, o, p, d) {
      if (d.s === st.round) p.score += d.m;
    },
    round(st) {
      if (st.round < 9) return;
      const top = best(alive(st));
      if (top.length === 1 || st.round >= 20) {
        win(st, top);
        return;
      }
      for (const p of alive(st)) if (!top.includes(p)) kill(st, p);
      st.note = T().note.extra;
    },
    rounds: () => 9,
    hint: aimRound,
    pad: roundPad,
  },

  golf: {
    group: 'friends', info: { best: [2, 6], minutes: 10, fun: 3, difficulty: 2 },
    min: 1, stop: true,
    opts: [{ key: 'rounds', name: 'holes', values: nums([9, 18]), def: 9, help: 'holes' }],
    init: fromZero,
    dart(st, o, p, d): DartResult {
      if (d.s === st.round && d.m === 2) return 'end';
    },
    turn(st, o, p, darts) {
      const d = darts.at(-1);
      const strokes = d?.s === st.round ? [5, 3, 1, 2][d.m]! : 5;
      p.score += strokes;
      st.turnText = signed(strokes);
    },
    round(st, o) {
      if (st.round >= o.rounds) win(st, best(st.p, true));
    },
    hint: (st) => T().hint.hole(st.round),
    pad: roundPad,
    rank: (p) => -p.score,
  },

  sudden: {
    group: 'friends', info: { best: [4, 8], minutes: 10, fun: 3, difficulty: 1 },
    min: 2, total: true, opts: [],
    init: fromZero,
    dart(st, o, p, d) {
      p.score = (st.darts.length === 1 ? 0 : p.score) + val(d);
    },
    round(st) {
      const a = alive(st);
      const low = best(a, true);
      if (low.length === a.length) {
        st.note = T().note.replay;
        return;
      }
      for (const p of low) kill(st, p);
      st.note = T().note.out(low.map((p) => p.name).join(', '));
      lastStanding(st);
    },
    hint(st, o, p) {
      const done = alive(st).filter((q) => q !== p && st.played.includes(q.i));
      return done.length ? T().hint.beat(Math.min(...done.map((q) => q.score))) : '';
    },
  },

  knockout: {
    group: 'friends', info: { best: [3, 8], minutes: 15, fun: 4, difficulty: 1 },
    min: 2, total: true,
    opts: [lives([3, 5, 7], 3)],
    init: startAt((o) => o.lives),
    turn(st, o, p, darts) {
      const sum = total(darts);
      if (st.toBeat != null && sum <= st.toBeat) {
        p.score--;
        st.note = T().note.life(p.name);
        if (!p.score) {
          kill(st, p);
          lastStanding(st);
        }
      }
      st.toBeat = sum;
    },
    main: (st, o, p) => livesOrOut(p),
    hint: (st) => (st.toBeat == null ? T().hint.setBeat : T().hint.beat(st.toBeat)),
  },

  fives: {
    group: 'friends', info: { best: [2, 4], minutes: 10, fun: 3, difficulty: 2 },
    min: 1, total: true,
    opts: [{ key: 'target', name: 'target', values: nums([51, 100]), def: 51, help: 'target' }],
    init: fromZero,
    turn(st, o, p, darts) {
      const sum = total(darts);
      const pts = sum % 5 ? 0 : sum / 5;
      p.score += pts;
      st.turnText = ltr(`${sum} → +${pts}`);
      if (!o.even) {
        if (p.score >= o.target) win(st, [p]);
        return;
      }
      // The round is finished, then the highest score wins.
      const top = Math.max(...st.p.map((q) => q.score));
      if (top < o.target) return;
      st.home = st.p.filter((q) => q.score === top).map((q) => ({ i: q.i, darts: 3 }));
      settle(st, (q) => q.score + 180 / 5 >= top);
    },
    hint(st) {
      if (!st.darts.length) return T().hint.fives;
      const sum = total(st.darts);
      return sum % 5 ? T().hint.fivesLeft(5 - (sum % 5)) : T().hint.fivesOk;
    },
  },

  tictactoe: {
    group: 'duels', info: { best: [2, 2], minutes: 5, fun: 3, difficulty: 2 },
    min: 2, max: 2,
    opts: [segment('any')],
    prepare(o) {
      const grid = shuffle(range(1, 20)).slice(0, 8);
      grid.splice(4, 0, 25);
      return { ...o, grid };
    },
    init(st, o) {
      st.grid = o.grid.map((n) => ({ n, owner: null }));
    },
    dart(st, o, p, d): DartResult {
      // Three darts at an empty grid would be worth too much: the first turn has only one.
      const end = o.even && st.n === 1 ? 'end' : undefined;
      const grid = st.grid ?? [];
      const cell = grid.find((c) => c.n === d.s && c.owner == null);
      if (!cell || !segOk(o.seg, d)) return end;
      cell.owner = p.i;
      p.score++;
      if (LINES.some((line) => line.every((k) => grid[k]?.owner === p.i))) win(st, [p]);
      else if (grid.every((c) => c.owner != null)) win(st, []);
      return end;
    },
    hint: (st, o) => (o.even && !st.n ? T().hint.oneDart : T().hint.square),
    pad: (st, o) => ({
      nums: (st.grid ?? []).filter((c) => c.owner == null).map((c) => c.n), mults: [SEG_MULT[o.seg]], any: o.seg === 'any',
    }),
  },

  scram: {
    group: 'duels', info: { best: [2, 2], minutes: 15, fun: 3, difficulty: 2 },
    min: 2, max: 2, opts: [],
    init: fromZero,
    dart(st, o, p, d): DartResult {
      if (!d.s || st.closed.includes(d.s)) return;
      if (p.i !== st.stopper) {
        p.score += val(d);
        return;
      }
      st.closed.push(d.s);
      if (st.closed.length < 21) return;
      if (st.stopper === 1) return win(st, best(st.p));
      st.stopper = 1;
      st.closed = [];
      return { restart: 1, note: T().note.swap };
    },
    sub: (st, o, p) => (p.i === st.stopper ? T().sub.stopper : T().sub.scorer),
    hint: (st, o, p) => (p.i === st.stopper ? T().hint.close(21 - st.closed.length) : T().hint.scoreOpen),
    pad: (st) => ({ nums: null, mults: ALL, off: st.closed }),
  },

  football: {
    group: 'duels', info: { best: [2, 2], minutes: 35, fun: 3, difficulty: 3 },
    min: 2, max: 2,
    opts: [{ key: 'goals', name: 'goals', values: nums([3, 5, 10]), def: 10, help: 'goals' }],
    init: fromZero,
    dart(st, o, p, d) {
      if (st.ball === p.i) {
        if (d.m === 2 && ++p.score >= o.goals) win(st, [p]);
      } else if (d.s === 25) st.ball = p.i;
    },
    sub: (st, o, p) => (st.ball === p.i ? T().sub.ball : ''),
    hint: (st, o, p) => (st.ball === p.i ? T().hint.goal : T().hint.getBall),
    pad: (st, o, p) => (st.ball === p.i ? { nums: null, mults: [2] } : { nums: [25], mults: [1, 2] }),
  },

  english: {
    group: 'duels', info: { best: [2, 2], minutes: 25, fun: 3, difficulty: 3 },
    min: 2, max: 2,
    opts: [{ key: 'wickets', name: 'wickets', values: nums([5, 10]), def: 10, help: 'wickets' }],
    init(st, o) {
      st.left = o.wickets;
    },
    dart(st, o, p, d): DartResult {
      if (p.i === st.batter || d.s !== 25) return;
      st.left = Math.max(0, st.left - d.m);
      if (st.left) return;
      if (st.inning === 2) return win(st, best(st.p));
      st.inning = 2;
      st.batter = 0;
      st.left = o.wickets;
      return { restart: 1, note: T().note.swap };
    },
    turn(st, o, p, darts) {
      if (p.i !== st.batter) return;
      const sum = total(darts);
      const runs = Math.max(0, sum - 40);
      p.score += runs;
      st.turnText = ltr(`${sum} → +${runs}`);
      if (st.inning === 2 && p.score > st.p[1 - p.i]!.score) win(st, [p]);
    },
    sub: (st, o, p) => (p.i === st.batter ? T().sub.batter : T().sub.bowler),
    hint: (st, o, p) => (p.i === st.batter ? T().hint.over40 : T().hint.wickets(st.left)),
    pad: (st, o, p) => (p.i === st.batter ? FULL : { nums: [25], mults: [1, 2] }),
  },

  bob: {
    group: 'training', info: { best: [1, 2], minutes: 10, fun: 2, difficulty: 4 },
    min: 1, opts: [],
    init: startAt(() => 27),
    turn(st, o, p, darts) {
      const t = bobTarget(st.round);
      const hits = darts.filter((d) => d.s === t && d.m === 2).length;
      const delta = hits ? hits * 2 * t : -2 * t;
      p.score += delta;
      st.turnText = signed(delta);
      if (p.score > 0) return;
      kill(st, p);
      p.outRound = st.round;
      if (alive(st).length) return;
      const last = Math.max(...st.p.map((q) => q.outRound));
      win(st, st.p.length === 1 ? [] : best(st.p.filter((q) => q.outRound === last)));
    },
    round(st) {
      if (st.round >= 21) win(st, best(alive(st)));
    },
    rounds: () => 21,
    sub: (st, o, p) => (p.out ? T().out : ''),
    hint: (st) => T().hint.aim(ltr(segText(bobTarget(st.round), 2))),
    pad: (st) => ({ nums: [bobTarget(st.round)], mults: [2] }),
  },

  clock180: {
    group: 'training', info: { best: [1, 4], minutes: 15, fun: 2, difficulty: 2 },
    min: 1, opts: [],
    init: fromZero,
    dart(st, o, p, d) {
      if (d.s === st.round) p.score += d.m;
    },
    round(st) {
      if (st.round >= 20) win(st, best(st.p));
    },
    rounds: () => 20,
    hint: aimRound,
    pad: roundPad,
  },

  dragon: {
    group: 'training', info: { best: [1, 2], minutes: 45, fun: 2, difficulty: 4 },
    min: 1, opts: [],
    init() {},
    dart(st, o, p, d) {
      const t = dragonTarget(p);
      if (d.s === t.s && d.m === t.m && ++p.t === DRAGON.length) win(st, [p]);
    },
    main: (st, o, p) => (p.t < DRAGON.length ? label(dragonTarget(p)) : T().done),
    sub: (st, o, p) => T().sub.of(p.t, DRAGON.length),
    hint: (st, o, p) => T().hint.aim(ltr(label(dragonTarget(p)))),
    pad: (st, o, p) => ({ nums: [dragonTarget(p).s], mults: [dragonTarget(p).m] }),
    rank: (p) => p.t,
  },

  ninelives: {
    group: 'training', info: { best: [2, 6], minutes: 15, fun: 3, difficulty: 2 },
    min: 1,
    opts: [lives([3, 5, 9], 9)],
    init: startAt((o) => o.lives),
    dart(st, o, p, d): DartResult {
      if (st.darts.length === 1) p.hit = false;
      if (d.s !== p.t + 1) return;
      p.hit = true;
      if (++p.t === 20) return reach(st, o, p);
    },
    turn(st, o, p) {
      if (!p.hit) {
        p.score--;
        st.note = T().note.life(p.name);
        if (!p.score) {
          kill(st, p);
          if (st.p.length === 1) win(st, []);
          else lastStanding(st);
        }
      }
      if (!st.over) settle(st, (q) => 20 - q.t <= 3);
    },
    main: (st, o, p) => (p.out ? T().out : p.t >= 20 ? T().done : p.t + 1),
    sub: (st, o, p) => (p.out ? '' : hearts(p.score)),
    hint: (st, o, p) => T().hint.aim(String(p.t + 1)),
    pad: (st, o, p) => ({ nums: [p.t + 1], mults: [1], any: true }),
    rank: (p) => p.t,
  },
};
