import type { Dict } from '../i18n/en.ts';

export type Mult = 0 | 1 | 2 | 3;

/** One dart (`s`: 1-20, 25 for the bull, 0 for a miss), or a whole turn when `t` is set. */
export interface Throw {
  s: number;
  m: Mult;
  /** Total of a whole turn, entered at once. */
  t?: number;
  /** Number of darts used for that total. */
  n?: number;
}

/** What is stored in the log. The format is persisted in browsers: do not change it. */
export type GameEvent = { s: number; m: Mult } | { t: number; n: number } | { stop: 1 };

export type Gate = 'simple' | 'double' | 'master';
export type Segment = 'any' | 'double' | 'triple';
export type OptionValue = string | number | boolean;

/** Union of every game's options. Each game only reads the ones it declares in `opts`. */
export interface Options {
  start: number;
  in: Gate;
  out: Gate;
  legs: number;
  style: 'score' | 'cut' | 'none';
  low: number;
  seg: Segment;
  jump: boolean;
  bull: boolean;
  lives: number;
  need: number;
  self: boolean;
  rounds: number;
  target: number;
  goals: number;
  wickets: number;
  /** Drawn at random when the game starts. */
  nums: number[];
  grid: number[];
  /**
   * Fair play for whoever does not start: see `settle` and tic-tac-toe in modes.ts.
   * Set on every new game. Games stored before this rule lack it, and must keep their result.
   */
  even?: boolean;
}

export type HelpKey = keyof Dict['help'];

export interface OptionDef {
  key: keyof Options;
  name: keyof Dict['opt'];
  /** A label is a dictionary key, or a number or range shown as is. */
  values: [OptionValue, keyof Dict['val'] | number | `${number}–${number}`, HelpKey?][];
  def: OptionValue;
  /** Explains the whole option, when its values are plain numbers. */
  help?: HelpKey;
}

export interface TurnSummary {
  darts: Throw[];
  bust: boolean;
  sum: number;
  text: string;
}

export interface Player {
  i: number;
  name: string;
  score: number;
  out: boolean;
  outAt: number;
  outRound: number;
  last: TurnSummary | null;
  /** Score at the start of the turn. */
  from: number;
  /** Position in a sequence of targets. */
  t: number;
  marks: Record<number, number>;
  isIn: boolean;
  legs: number;
  pts: number;
  nd: number;
  n180: number;
  high: number;
  num: number;
  hits: number;
  hit: boolean;
}

export interface Cell {
  n: number;
  owner: number | null;
}

export interface State {
  p: Player[];
  cur: number;
  start: number;
  pos: number;
  round: number;
  darts: Throw[];
  played: number[];
  over: boolean;
  winners: number[];
  note: string;
  bust: boolean;
  turnText: string;
  n: number;
  toBeat: number | null;
  grid: Cell[] | null;
  stopper: number;
  closed: number[];
  ball: number | null;
  batter: number;
  left: number;
  inning: number;
  /** Players who reached the goal, with the number of darts of their last turn. */
  home: { i: number; darts: number }[];
}

/** Which keys to show. `nums: null` means the whole board. */
export interface Pad {
  nums: number[] | null;
  mults: Mult[];
  /** Singles, doubles and triples all count the same: show one key. */
  any?: boolean;
  /** Numbers that are closed. */
  off?: number[];
  /** Label the keys with the players' names. */
  who?: boolean;
}

/** `'end'` ends the turn, `restart` starts a new leg or innings. */
export type DartResult = void | 'end' | { restart: number; note: string };

export type Stars = 1 | 2 | 3 | 4;
export type Group = keyof Dict['group'];

export interface Mode {
  group: Group;
  /** Our own estimates, shown when choosing a game. `best: null` means any number of players. */
  info: { best: [number, number] | null; minutes: number; fun: Stars; difficulty: Stars };
  min: number;
  max?: number;
  /** A whole turn can be entered as one total. */
  total?: boolean;
  /** The player may stop before the third dart. */
  stop?: boolean;
  /** Scoreboard with marks. */
  cricket?: boolean;
  opts: OptionDef[];
  prepare?(o: Options, players: number): Options;
  init(st: State, o: Options): void;
  dart?(st: State, o: Options, p: Player, d: Throw): DartResult;
  turn?(st: State, o: Options, p: Player, darts: Throw[]): void;
  round?(st: State, o: Options): void;
  rounds?(o: Options): number;
  main?(st: State, o: Options, p: Player): string | number;
  sub?(st: State, o: Options, p: Player): string;
  hint?(st: State, o: Options, p: Player): string;
  pad?(st: State, o: Options, p: Player): Pad;
  rank?(p: Player, o: Options): number;
}

export type ModeId =
  | 'x01' | 'cricket' | 'clock' | 'killer' | 'shanghai' | 'halve' | 'countup' | 'gotcha' | 'baseball' | 'golf'
  | 'sudden' | 'knockout' | 'fives' | 'tictactoe' | 'scram' | 'football' | 'english' | 'bob' | 'clock180'
  | 'dragon' | 'ninelives';

export interface Game {
  mode: ModeId;
  opts: Options;
  players: string[];
  log: GameEvent[];
}

export interface PlayerView extends Player {
  main: string;
  sub: string;
}

export interface GameView {
  pad: Pad | null;
  hint: string;
  round: string;
  players: PlayerView[];
}
