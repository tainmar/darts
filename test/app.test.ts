// Everything around the engine: languages and games in progress.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createGame } from '../src/engine/game.ts';
import { MODES } from '../src/engine/modes.ts';
import type { GameEvent } from '../src/engine/types.ts';
import { addGame, ongoing, readGames, trim, type SavedGame } from '../src/games.ts';
import { LANGS, pickLang } from '../src/i18n/index.ts';

const dart: GameEvent = { s: 20, m: 1 };
const saved = (id: string, at: number, log: GameEvent[] = [dart]): SavedGame => ({ ...createGame('x01', {}, ['A', 'B']), id, at, log });
const ids = (games: SavedGame[]): string[] => games.map((g) => g.id);

test('browser language', () => {
  assert.equal(pickLang(['pt-BR', 'en-US']), 'pt');
  assert.equal(pickLang(['sv-SE', 'zh-Hant-TW', 'en']), 'zh', 'first supported language of the list');
  assert.equal(pickLang(['sv-SE']), 'en');
  assert.equal(pickLang([]), 'en');
});

test('all 10 languages are complete, with the same number of rules', () => {
  assert.equal(Object.keys(LANGS).length, 10);
  const shape = (x: unknown): unknown => (x && typeof x === 'object' ? Object.entries(x).map(([k, v]) => [k, shape(v)]).sort() : typeof x);
  for (const [id, dict] of Object.entries(LANGS)) {
    assert.deepEqual(shape(dict), shape(LANGS.en), id);
    assert.ok(!/""|undefined/.test(JSON.stringify(dict)), id);
  }
});

test('the standard value of each option is one of its values', () => {
  for (const [id, mode] of Object.entries(MODES)) for (const x of mode.opts) assert.ok(x.values.some(([v]) => v === x.def), `${id} ${x.key}`);
});

test('every option is explained', () => {
  for (const [id, mode] of Object.entries(MODES)) for (const x of mode.opts) assert.ok(x.help || x.values.every((v) => v[2]), `${id} ${x.key}`);
});

test('three games in progress at most: the oldest one goes', () => {
  const games = [saved('a', 1), saved('b', 2), saved('c', 3), saved('d', 4)];
  assert.deepEqual(ids(trim(games, 'd')), ['b', 'c', 'd']);
  assert.deepEqual(ids(trim(games, 'a')), ['a', 'c', 'd'], 'never the one being played');
  assert.deepEqual(ids(ongoing(games)), ['d', 'c', 'b', 'a'], 'latest first');
});

test('opening a fourth game erases nothing before its first dart', () => {
  const games = addGame([saved('a', 1), saved('b', 2), saved('c', 3)], saved('d', 4, []));
  assert.deepEqual(ids(ongoing(games)), ['c', 'b', 'a']);
});

test('finished games do not count and go when a new one starts', () => {
  const over = { ...saved('a', 1), log: Array.from({ length: 200 }, (_, i): GameEvent => (i % 2 ? { t: 0, n: 3 } : { t: [180, 180, 101, 40][i / 2] ?? 0, n: 3 })) };
  assert.deepEqual(ongoing([over]), []);
  assert.deepEqual(ids(addGame([over, saved('b', 2)], saved('c', 3, []))), ['b', 'c']);
});

test('reads what the browser holds, whatever its state', () => {
  const v1 = { mode: 'cricket', opts: { style: 'score', low: 15 }, players: ['Léa', 'Tom'], log: [dart] };
  assert.deepEqual(ids(readGames(null, v1)), ['v1'], 'game left open in version 1');
  assert.deepEqual(ids(readGames([saved('a', 1)], v1)), ['v1', 'a']);
  for (const junk of [null, 3, 'x', {}, [null, 1, {}, { id: 'z', mode: 'nope', players: ['A'], log: [] }, { id: 'y', mode: 'x01' }]]) assert.deepEqual(readGames(junk, junk), []);
});
