import test from 'node:test';
import assert from 'node:assert/strict';
import { checkout, minDarts, totalError } from '../src/engine/checkout.ts';
import { createGame, ranking, replay, view } from '../src/engine/game.ts';
import { MODES } from '../src/engine/modes.ts';
import type { Game, GameEvent, Mode, ModeId, Mult, Options, State } from '../src/engine/types.ts';
import { label } from '../src/engine/util.ts';

// "T20 D5 25 50 7 x" ; "=85" total de volée ; "/" fin de volée
const parse = (s: string): GameEvent[] => s.trim().split(/\s+/).filter(Boolean).map((w): GameEvent => {
  if (w === 'x') return { s: 0, m: 0 };
  if (w === '/') return { stop: 1 };
  if (w === '50') return { s: 25, m: 2 };
  if (w[0] === '=') return { t: +w.slice(1), n: 3 };
  const m: Mult | undefined = w[0] === 'D' ? 2 : w[0] === 'T' ? 3 : undefined;
  return m ? { s: +w.slice(1), m } : { s: +w, m: 1 };
});
const run = (mode: Game['mode'], opts: Partial<Options>, n: number, darts: string, fixed: Partial<Options> = {}) => {
  const g = createGame(mode, opts, ['A', 'B', 'C', 'D'].slice(0, n));
  Object.assign(g.opts, fixed);
  g.log = parse(darts);
  return { g, st: replay(g) };
};
const scores = (st: State) => st.p.map((p) => p.score);

test('501 parfait en 9 fléchettes', () => {
  const { st } = run('x01', {}, 1, 'T20 T20 T20 T20 T20 T20 T20 T19 D12');
  assert.ok(st.over); assert.deepEqual(st.winners, [0]);
  assert.equal(st.p[0]!.nd, 9); assert.equal(st.p[0]!.pts, 501); assert.equal(st.p[0]!.n180, 2); assert.equal(st.p[0]!.high, 141);
});
test('X01 : dépassement, reste de 1 et sortie non double annulent la volée', () => {
  let r = run('x01', { start: 101 }, 2, 'T20 T20');
  assert.deepEqual(scores(r.st), [101, 101]); assert.equal(r.st.cur, 1); assert.equal(r.st.p[0]!.last?.bust, true);
  r = run('x01', { start: 101 }, 2, 'T20 D20'); assert.equal(r.st.p[0]!.score, 101); assert.equal(r.st.cur, 1);
  r = run('x01', { start: 101 }, 2, 'T20 1 D20'); assert.ok(r.st.over);
  r = run('x01', { start: 101 }, 2, 'T17 50'); assert.deepEqual(r.st.winners, [0]);
  r = run('x01', { start: 101 }, 2, 'T20 T7 20'); assert.equal(r.st.p[0]!.score, 101); assert.ok(!r.st.over);
  r = run('x01', { start: 101, out: 'simple' }, 2, 'T20 T7 20'); assert.ok(r.st.over);
});
test('X01 : entrée double', () => {
  const { st } = run('x01', { in: 'double' }, 1, '20 D10 20');
  assert.equal(st.p[0]!.score, 461);
});
test('X01 : total de volée, manches et alternance du premier joueur', () => {
  const { st } = run('x01', { start: 101, legs: 2 }, 2, '=61 =60 =40');
  assert.equal(st.p[0]!.legs, 1); assert.equal(st.cur, 1); assert.deepEqual(scores(st), [101, 101]);
  const g = createGame('x01', { start: 170 }, ['A']); const s = replay(g);
  assert.ok(totalError(s, g, 179)); assert.equal(totalError(s, g, 170), null);
  g.opts.start = 169; assert.ok(totalError(replay(g), g, 169));
  assert.equal(minDarts(40, 'double'), 1); assert.equal(minDarts(41, 'double'), 2); assert.equal(minDarts(159, 'double'), null);
});
test('finitions', () => {
  const c = (n: number, k = 3) => checkout(n, k, 'double')?.path.map(label).join(' ');
  assert.equal(c(170), 'T20 T20 50'); assert.equal(c(167), 'T20 T19 50'); assert.equal(c(40), 'D20'); assert.equal(c(100), 'T20 D20');
  assert.equal(c(60), '20 D20'); assert.equal(c(1), undefined); assert.equal(c(50, 1), '50');
  for (const n of [169, 168, 166, 165, 163, 162, 159]) assert.equal(c(n), undefined, String(n));
  for (let n = 2; n <= 158; n++) assert.ok(c(n), `finition ${n}`);
});
test('Cricket classique, cut-throat et sans points', () => {
  let r = run('cricket', {}, 2, 'T20 T20 20');
  assert.deepEqual(scores(r.st), [80, 0]);
  r = run('cricket', {}, 2, 'T20 x x T20 20 x 20'); assert.deepEqual(scores(r.st), [0, 0]);
  r = run('cricket', { style: 'cut' }, 3, 'T20 20 x'); assert.deepEqual(scores(r.st), [0, 20, 20]);
  r = run('cricket', { style: 'none' }, 2, 'T20 T20 T19 x x x T18 T17 T16 x x x T15 50 25'); assert.deepEqual(r.st.winners, [0]); assert.deepEqual(scores(r.st), [0, 0]);
  // Tout fermé mais derrière aux points : la partie continue.
  r = run('cricket', {}, 2, 'T20 T20 T20 T19 T18 T17 x x x T16 T15 50 x x x 25 T20 x');
  assert.ok(!r.st.over); assert.deepEqual(scores(r.st), [120, 0]);
});
test('Horloge', () => {
  let r = run('clock', {}, 1, '1 2 2'); assert.equal(r.st.p[0]!.t, 2);
  r = run('clock', { jump: true }, 1, 'T1 D4 x'); assert.equal(r.st.p[0]!.t, 5);
  r = run('clock', { jump: true }, 1, 'T1 T4 T7 T10 T13 T16 T19'); assert.ok(!r.st.over); assert.equal(r.st.p[0]!.t, 20);
  r = run('clock', { jump: true }, 1, 'T1 T4 T7 T10 T13 T16 T19 25'); assert.ok(r.st.over);
});
test('Killer', () => {
  const f = { nums: [5, 9, 12] };
  let r = run('killer', {}, 3, 'D9 D5 D9', f); assert.deepEqual(scores(r.st), [3, 2, 3]);
  r = run('killer', {}, 3, 'D5 D5 9', f); assert.deepEqual(scores(r.st), [2, 3, 3]);
  r = run('killer', { lives: 3 }, 2, 'D5 D9 D9 x x x D9', f); assert.deepEqual(r.st.winners, [0]);
  r = run('killer', {}, 3, 'D5 D9 D9 x x x x x x D9 x x', f); assert.equal(r.st.p[1]!.out, true); assert.equal(r.st.cur, 2);
  r = run('killer', {}, 3, 'D5 D5 D5 x x x x x x D5', f); assert.equal(r.st.p[0]!.out, true); assert.equal(r.st.cur, 1);
});
test('Shanghai', () => {
  let r = run('shanghai', {}, 2, 'T1 1 D1'); assert.deepEqual(r.st.winners, [0]);
  r = run('shanghai', {}, 2, '1 1 1 2 2 2 2'); assert.deepEqual(scores(r.st), [5, 0]);
});
test('Halve-It', () => {
  const { st } = run('halve', {}, 1, '15 x x x x x D3 x x 17 x x x x x');
  // 40+15=55 → 28 → 34 → 51 → 26
  assert.equal(st.p[0]!.score, 26);
});
test('Gotcha', () => {
  let r = run('gotcha', { target: 101 }, 2, '20 20 x D20 x x'); assert.deepEqual(scores(r.st), [0, 40]);
  r = run('gotcha', { target: 101 }, 2, 'T20 1 T20'); assert.equal(r.st.p[0]!.score, 0); assert.equal(r.st.cur, 1);
  r = run('gotcha', { target: 101 }, 2, 'T20 1 D20'); assert.ok(!r.st.over); assert.equal(r.st.cur, 1);
  r = run('gotcha', { target: 101 }, 2, 'T20 1 D20 x x x'); assert.deepEqual(r.st.winners, [0]);
});
test('Baseball : prolongations réservées aux ex æquo', () => {
  const inning = (n: number) => `x x x ${n} x x ${n} x x `;
  let r = run('baseball', {}, 3, [1, 2, 3, 4, 5, 6, 7, 8, 9].map(inning).join('')); assert.ok(!r.st.over); assert.equal(r.st.round, 10); assert.equal(r.st.cur, 1); assert.ok(r.st.p[0]!.out);
  r = run('baseball', {}, 3, [1, 2, 3, 4, 5, 6, 7, 8, 9].map(inning).join('') + '10 x x x x x'); assert.deepEqual(r.st.winners, [1]);
});
test('Golf : la dernière fléchette compte', () => {
  const { st } = run('golf', {}, 2, 'D1 1 / T1 5 2 T2 /');
  assert.deepEqual(scores(st), [4, 5]);
});
test('Mort subite', () => {
  let r = run('sudden', {}, 3, '=60 =40 =50'); assert.ok(r.st.p[1]!.out); assert.equal(r.st.cur, 0);
  r = run('sudden', {}, 3, '=60 =60 =60'); assert.ok(!r.st.p.some((p) => p.out));
  r = run('sudden', {}, 3, '=60 =40 =40'); assert.deepEqual(r.st.winners, [0]);
});
test('Knockout', () => {
  const { st } = run('knockout', {}, 2, '=60 =60 =61 =62'); assert.deepEqual(scores(st), [3, 2]);
});
test('Fives', () => {
  const { st } = run('fives', {}, 2, '20 20 5 20 20 1'); assert.deepEqual(scores(st), [9, 0]);
});
test('Morpion', () => {
  const f = { grid: [1, 2, 3, 4, 25, 6, 7, 8, 9] };
  let r = run('tictactoe', {}, 2, '1 25 9 x 2', f); assert.ok(!r.st.over);
  r = run('tictactoe', {}, 2, '1 x x x 2 3', f); assert.deepEqual(r.st.winners, [0]);
  r = run('tictactoe', {}, 2, '1 3 25 x 2 7 x 6 8 x 4 9', f); assert.ok(r.st.over);
});
test('Scram', () => {
  const all = Array.from({ length: 20 }, (_, i) => i + 1);
  let s = ''; for (let i = 0; i < 18; i += 3) s += `${all.slice(i, i + 3).join(' ')} T20 1 x `;
  const r = run('scram', {}, 2, s + '19 20 25');
  assert.equal(r.st.stopper, 1); assert.equal(r.st.cur, 1); assert.equal(r.st.p[1]!.score, 360);
});
test('Football et cricket anglais', () => {
  let r = run('football', { goals: 3 }, 2, 'D20 25 D20 25 x x D5'); assert.deepEqual(scores(r.st), [1, 0]); assert.equal(r.st.ball, 1);
  r = run('english', { wickets: 5 }, 2, 'x x x T20 5 x 50 50 25 20 x x T20 x x'); assert.deepEqual(scores(r.st), [20, 25]); assert.equal(r.st.cur, 1);
  r = run('english', { wickets: 5 }, 2, 'x x x T20 5 x 50 50 25 x x x T20 20 x'); assert.deepEqual(r.st.winners, [0]);
});
test('Bob’s 27', () => {
  let r = run('bob', {}, 1, 'D1 D1 x x x x'); assert.equal(r.st.p[0]!.score, 27);
  r = run('bob', {}, 1, '/ / / / / /'); assert.ok(r.st.over); assert.deepEqual(r.st.winners, []); assert.ok(r.st.p[0]!.score <= 0);
});
test('Neuf vies, Dragon, Horloge 180, Count Up', () => {
  let r = run('ninelives', { lives: 3 }, 2, 'x x x 1 x x x x x 2 x x x x x'); assert.deepEqual(r.st.winners, [1]);
  r = run('dragon', {}, 1, 'T10 T11 T12 T13 T14 T15 T16 T17 T18 T19 T20 50 25 50'); assert.ok(r.st.over);
  r = run('clock180', {}, 1, Array.from({ length: 20 }, (_, i) => `T${i + 1} T${i + 1} T${i + 1}`).join(' ')); assert.equal(r.st.p[0]!.score, 180); assert.ok(r.st.over);
  r = run('countup', { rounds: 5 }, 2, '=100 =60 =100 =60 =100 =60 =100 =60 =100 =60'); assert.deepEqual(r.st.winners, [0]);
});

// Parties aléatoires : toutes les options de tous les modes, jusqu'au bout.
test('parties simulées : jamais d’erreur, toujours une fin, saisie possible', () => {
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = <X>(a: readonly X[]): X => a[Math.floor(rnd() * a.length)]!;
  for (const [id, M] of Object.entries(MODES) as [ModeId, Mode][]) for (let k = 0; k < 40; k++) {
    const opts = Object.fromEntries(M.opts.map((o) => [o.key, pick(o.values)[0]])) as Partial<Options>;
    const n = Math.min(M.max ?? 5, Math.max(M.min, 1 + Math.floor(rnd() * 5)));
    const g = createGame(id, opts, ['A', 'B', 'C', 'D', 'E'].slice(0, n));
    let st = replay(g), i = 0;
    while (!st.over) {
      const v = view(g, st), pad = v.pad;
      assert.ok(pad && (pad.nums === null || pad.nums.length) && pad.mults.length, id);
      assert.ok(!st.p[st.cur]!.out, `${id} : joueur éliminé au tir`);
      let d: GameEvent;
      if (rnd() < 0.05) d = { stop: 1 };
      else if (rnd() < 0.25) d = { s: 0, m: 0 };
      else {
        const nums = (pad.nums ?? [...Array.from({ length: 20 }, (_, x) => x + 1), 25]).filter((x) => !pad.off?.includes(x));
        const s = pick(nums); let m: Mult = pick(pad.mults); if (s === 25 && m === 3) m = 2; d = { s, m };
        if (id === 'x01' && st.p[st.cur]!.score <= 180 && rnd() < 0.7) { const c = checkout(st.p[st.cur]!.score, 3 - st.darts.length, g.opts.out); if (c) d = c.path[0]!; }
      }
      g.log.push(d); st = replay(g);
      assert.ok(++i < 4000, `${id} ${JSON.stringify(opts)} ne finit pas`);
    }
    const r = ranking(g, st); assert.equal(r.length, n);
    if (st.winners.length) assert.ok(st.winners.includes(r[0]!.i));
    view(g, st);
  }
});
