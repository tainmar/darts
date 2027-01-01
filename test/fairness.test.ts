// Whose turn it is, and equal chances for everyone.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createGame, replay, view } from '../src/engine/game.ts';
import { MODES } from '../src/engine/modes.ts';
import type { GameEvent, ModeId, Mult, Options, State } from '../src/engine/types.ts';
import { BOARD, spreadNumbers } from '../src/engine/util.ts';

const parse = (s: string): GameEvent[] => s.trim().split(/\s+/).map((w): GameEvent => {
  if (w === 'x') return { s: 0, m: 0 };
  if (w === '/') return { stop: 1 };
  if (w[0] === '=') return { t: Number(w.slice(1)), n: 3 };
  const m: Mult = w[0] === 'D' ? 2 : w[0] === 'T' ? 3 : 1;
  return { s: Number(m > 1 ? w.slice(1) : w), m };
});
const names = ['A', 'B', 'C', 'D', 'E', 'F'];
const play = (mode: ModeId, n: number, darts: string, opts: Partial<Options> = {}, fixed: Partial<Options> = {}): State => {
  const game = createGame(mode, opts, names.slice(0, n));
  Object.assign(game.opts, fixed);
  return replay({ ...game, log: parse(darts) });
};
const turn = (st: State): string => st.p[st.cur]!.name;
const outs = (st: State): string => st.p.filter((p) => p.out).map((p) => p.name).join('');

/* ---------- Turns after an elimination ---------- */

// A has 1, B 2, C 3, D 4.
const killer = (darts: string, lives = 1): State => play('killer', 4, darts, {}, { nums: [1, 2, 3, 4], lives });

test('Killer: the next player is out, the turn goes to the one after', () => {
  const st = killer('D1 D2 x');
  assert.equal(outs(st), 'B');
  assert.equal(turn(st), 'C');
});
test('Killer: two players out in one turn', () => {
  const st = killer('D1 D2 D3');
  assert.equal(outs(st), 'BC');
  assert.equal(turn(st), 'D');
});
test('Killer: the last player in the order is out', () => {
  const st = killer('D1 D4 x x x x x x x');
  assert.equal(outs(st), 'D');
  assert.equal(turn(st), 'A');
  assert.equal(st.round, 2);
});
test('Killer: the first player is out, the next round starts with the second', () => {
  const st = killer('x x x D2 D1 x x x x x x x');
  assert.equal(outs(st), 'A');
  assert.equal(turn(st), 'B');
  assert.equal(st.round, 2);
});
test('Killer: out on your own number, the turn stops there', () => {
  const st = killer('D1 D1');
  assert.equal(outs(st), 'A');
  assert.equal(turn(st), 'B');
  assert.equal(st.darts.length, 0);
});
test('Killer: the last player puts themselves out', () => {
  const st = killer('x x x x x x x x x D4 D4');
  assert.equal(outs(st), 'D');
  assert.equal(turn(st), 'A');
});
test('Sudden Death and Knockout: turns skip those who are out', () => {
  let st = play('sudden', 4, '=10 =60 =60 =60');
  assert.equal(outs(st), 'A');
  assert.equal(turn(st), 'B');
  st = play('sudden', 4, '=60 =60 =60 =10 =60 =10');
  assert.equal(turn(st), 'C');
  st = play('sudden', 4, '=60 =60 =60 =10 =60 =10 =50');
  assert.equal(outs(st), 'BD');
  assert.equal(turn(st), 'A');
  st = play('knockout', 3, '=60 =10 =60 =10 =5 =60 =60', { lives: 3 });
  assert.equal(turn(st), 'B');
});

/** Random darts, aimed at the keys on the pad. */
function randomDart(mode: ModeId, st: State, game: ReturnType<typeof createGame>, rnd: () => number): GameEvent {
  const pick = <X>(list: readonly X[]): X => list[Math.floor(rnd() * list.length)]!;
  const pad = view(game, st).pad!;
  if (rnd() < 0.35) return { s: 0, m: 0 };
  if (rnd() < 0.04 && !(MODES[mode].stop && !st.darts.length)) return { stop: 1 };
  if (MODES[mode].total && !st.darts.length && rnd() < 0.3) return { t: Math.floor(rnd() * 100), n: 3 };
  const s = pick(pad.nums ?? BOARD);
  return { s, m: s === 25 ? 1 : pick(pad.mults) };
}

test('in every game: the turn goes to the next player still in, undo and reload change nothing', () => {
  let seed = 11;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const mode of Object.keys(MODES) as ModeId[]) {
    for (let k = 0; k < 12; k++) {
      const n = Math.max(MODES[mode].min, MODES[mode].max ?? 2 + (k % 5));
      const game = createGame(mode, mode === 'x01' ? { start: 101, out: 'simple' } : {}, names.slice(0, n));
      let st = replay(game);
      for (let i = 0; i < 400 && !st.over; i++) {
        const before = JSON.stringify(st);
        const { cur, start } = st;
        const swaps = st.inning;
        game.log.push(randomDart(mode, st, game, rnd));
        st = replay(game);
        assert.equal(JSON.stringify(replay({ ...game, log: game.log.slice(0, -1) })), before, `${mode}: undo`);
        assert.equal(JSON.stringify(replay(JSON.parse(JSON.stringify(game)))), JSON.stringify(st), `${mode}: reload`);
        if (st.over) break;
        assert.ok(!st.p[st.cur]!.out, `${mode}: an eliminated player throws`);
        if (st.darts.length || st.start !== start || st.inning !== swaps) continue;
        let next = (cur + 1) % n;
        while (st.p[next]!.out) next = (next + 1) % n;
        assert.equal(st.cur, next, `${mode}: wrong player`);
      }
    }
  }
});

/* ---------- Equal chances ---------- */

test('Killer: numbers are all different and never side by side up to 10 players', () => {
  for (let n = 2; n <= 12; n++) {
    for (let k = 0; k < 200; k++) {
      const list = spreadNumbers(n);
      const at = list.map((x) => BOARD.indexOf(x)).sort((a, b) => a - b);
      assert.equal(new Set(at).size, n);
      const gaps = at.map((x, i) => ((at[i + 1] ?? at[0]! + 20) - x));
      assert.ok(Math.min(...gaps) >= Math.floor(20 / n) && Math.max(...gaps) <= Math.ceil(20 / n), `${n}: ${list}`);
    }
  }
});

test('race games: everyone finishes the round', () => {
  const ready = '1 2 3 x x x 4 5 6 1 2 3 7 8 9 4 5 6 10 11 12 7 8 9 13 14 15 10 11 12 16 17 18 13 14 15 19 20 x 16 17 18 25';
  const clock = (end: string): State => play('clock', 2, `${ready} ${end}`);
  const st = clock('');
  assert.ok(!st.over);
  assert.equal(turn(st), 'B');
  assert.match(st.note, /^A/);
  assert.deepEqual(clock('19 x x').winners, [0]);
  assert.deepEqual(clock('19 20 25').winners, [0], 'fewest darts in the last turn');
  const far = play('clock', 2, `${ready.replace('16 17 18 25', 'x x x 25')}`);
  assert.deepEqual(far.winners, [0], 'no useless turn when nobody can catch up');
});
test('Fives: the highest score of the last round wins', () => {
  const close = '=180 =175 =60';
  assert.ok(!play('fives', 2, close).over);
  assert.deepEqual(play('fives', 2, `${close} =0`).winners, []);
  assert.deepEqual(play('fives', 2, '=180 =175 =75 =180').winners, [1]);
  assert.deepEqual(play('fives', 2, '=180 =175 =75 =80').winners, [0, 1]);
});
test('Nine Lives: the round ends when one is home and another loses the last life', () => {
  const st = play('ninelives', 2, '1 2 3 x x x 4 5 6 x x x 7 8 9 x x x', { lives: 3 });
  assert.deepEqual(st.winners, [0]);
});
test('Tic-Tac-Toe: one dart only for the very first turn', () => {
  const st = play('tictactoe', 2, '1', {}, { grid: [1, 2, 3, 4, 25, 6, 7, 8, 9] });
  assert.equal(turn(st), 'B');
  assert.equal(st.p[0]!.score, 1);
});
test('games stored before these rules keep their result', () => {
  const grid = [1, 2, 3, 4, 25, 6, 7, 8, 9];
  assert.deepEqual(play('tictactoe', 2, '1 2 3', {}, { grid, even: false }).winners, [0]);
  assert.deepEqual(play('fives', 2, '=180 =180 =75', {}, { even: false }).winners, [0]);
});
