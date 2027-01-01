// History by player.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createGame } from '../src/engine/game.ts';
import type { GameEvent, ModeId, Options } from '../src/engine/types.ts';
import type { SavedGame } from '../src/games.ts';
import { MAX_RESULTS, eraseIn, isPerson, playedTogether, playerStats, readResults, renameIn, resultOf, withResult, without, type Result } from '../src/history.ts';

const t = (n: number, darts = 3): GameEvent => ({ t: n, n: darts });
let clock = 0;
const game = (mode: ModeId, opts: Partial<Options>, players: string[], log: GameEvent[]): SavedGame =>
  ({ ...createGame(mode, opts, players), id: `g${++clock}`, at: clock, log });
const result = (...args: Parameters<typeof game>): Result => resultOf(game(...args))!;
/** The first player wins 101 in two turns; the other scores 30. */
const win101 = (a: string, b: string): Result => result('x01', { start: 101 }, [a, b], [t(61), t(30), t(40, 1)]);
const of = (list: Result[], name: string) => playerStats(list).find((p) => p.name === name)!;

test('a game in progress has no line', () => {
  assert.equal(resultOf(game('x01', { start: 101 }, ['A', 'B'], [t(61)])), null);
});

test('average, wins and head to head', () => {
  const list = [win101('A', 'B'), win101('A', 'B'), win101('B', 'A')];
  const a = of(list, 'A');
  assert.deepEqual([a.games, a.wins, a.solo], [3, 2, 0]);
  assert.deepEqual(a.duels, [{ name: 'B', won: 2, lost: 1, drawn: 0 }]);
  // (101 + 101 + 30) points with (4 + 4 + 3) darts: weighted by darts, not an average of averages.
  assert.equal(a.byGame[0]!.average, (232 / 11) * 3);
});

test('games never share an average', () => {
  const list = [
    win101('A', 'B'),
    result('x01', { start: 101, in: 'double' }, ['A', 'B'], [{ s: 20, m: 2 }, { s: 1, m: 1 }, { s: 20, m: 1 }, t(0), t(40, 1)]),
    result('countup', { rounds: 5 }, ['A', 'B'], Array.from({ length: 10 }, (_, i) => t(i % 2 ? 20 : 60))),
    result('shanghai', { rounds: 7 }, ['A', 'B'], [{ s: 1, m: 1 }, { s: 1, m: 2 }, { s: 1, m: 3 }]),
  ];
  const rows = of(list, 'A').byGame;
  assert.equal(rows.length, 4);
  assert.equal(rows.find((g) => g.mode === 'countup')!.average, 60);
  assert.equal(rows.find((g) => g.mode === 'shanghai')!.average, null, 'no average where turns do not aim for the top score');
});

test('undo after the win, then finish again: counted once', () => {
  const g = game('x01', { start: 101 }, ['A', 'B'], [t(61), t(30), t(40, 1)]);
  let list = withResult([], resultOf(g)!);
  g.log.pop();
  assert.equal(resultOf(g), null);
  list = without(list, g.id);
  assert.deepEqual(list, []);
  g.log.push(t(0), t(20), { s: 0, m: 0 });
  assert.equal(resultOf(g), null);
  g.log.pop();
  g.log.push(t(40, 1));
  list = withResult(withResult(list, resultOf(g)!), resultOf(g)!);
  assert.equal(of(list, 'A').games, 1);
});

test('alone is never a win, a draw is nobody’s win', () => {
  const list = [
    result('x01', { start: 101 }, ['A'], [t(61), t(40, 1)]),
    result('countup', { rounds: 5 }, ['A', 'B'], Array.from({ length: 10 }, () => t(50))),
  ];
  const a = of(list, 'A');
  assert.deepEqual([a.games, a.solo, a.wins], [2, 1, 0]);
  assert.deepEqual(a.duels, [{ name: 'B', won: 0, lost: 0, drawn: 1 }]);
});

test('head to head ignores games with three players', () => {
  const list = [result('x01', { start: 101 }, ['A', 'B', 'C'], [t(61), t(30), t(30), t(40, 1)])];
  assert.deepEqual(of(list, 'A').duels, []);
  assert.equal(of(list, 'A').wins, 1);
});

test('default names are not people', () => {
  assert.equal(isPerson('Joueur 1'), false);
  assert.equal(isPerson('プレイヤー2'), false);
  assert.equal(resultOf(game('x01', { start: 101 }, ['Player 1', 'Player 2'], [t(61), t(30), t(40, 1)])), null);
  assert.deepEqual(playerStats([win101('A', 'Player 2')]).map((p) => p.name), ['A']);
});

test('same name whatever the case, with its latest spelling', () => {
  const list = [win101('tom', 'B'), win101('Tom', 'B')];
  assert.deepEqual(playerStats(list).map((p) => [p.name, p.games]), [['Tom', 2], ['B', 2]]);
});

test('rename, merge and erase', () => {
  const list = [win101('Tmo', 'B'), win101('Tom', 'B')];
  assert.equal(of(renameIn(list, 'Tmo', 'Tom'), 'Tom').wins, 2);
  const names = list.map((r) => r.players.map((p) => p.name));
  assert.equal(playedTogether(names, 'Tmo', 'Tom'), false);
  assert.equal(playedTogether(names, 'tom', 'b'), true);
  const erased = eraseIn(list, 'B');
  assert.deepEqual(playerStats(erased).map((p) => [p.name, p.wins]), [['Tom', 1], ['Tmo', 1]], 'opponents keep their results');
  assert.deepEqual(eraseIn(eraseIn(erased, 'Tom'), 'Tmo'), []);
});

test('reads what the browser holds, whatever its state', () => {
  const good = win101('A', 'B');
  assert.deepEqual(readResults(JSON.parse(JSON.stringify([good]))), [good]);
  for (const junk of [null, 3, 'x', {}, [null, 1, {}, { ...good, mode: 'nope' }, { ...good, players: [null] }, { ...good, winners: 1 }]]) assert.deepEqual(readResults(junk), []);
});

test('the oldest games go beyond the limit', () => {
  const r = win101('A', 'B');
  const full = Array.from({ length: MAX_RESULTS }, (_, i) => ({ ...r, id: String(i) }));
  const list = withResult(full, { ...r, id: 'new' });
  assert.deepEqual([list.length, list[0]!.id, list.at(-1)!.id], [MAX_RESULTS, '1', 'new']);
});
