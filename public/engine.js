// Moteur de jeu : aucune dépendance, aucun accès au DOM.
//
// Une partie = { mode, opts, players, log }. Le journal `log` est la seule source
// de vérité : l'état est toujours recalculé en rejouant le journal depuis le début.
// Annuler = retirer le dernier évènement. Rien ne peut donc se désynchroniser.
//
// Évènements : { s, m }  une fléchette (s: 1-20, 25 pour la bulle, 0 raté ; m: 1, 2, 3)
//              { t, n }  le total d'une volée entière (n: nombre de fléchettes)
//              { stop }  fin de volée anticipée

export const val = (d) => d.s * d.m;
export const MISS = { s: 0, m: 0 };

export function label(d) {
  if (d.t != null) return String(d.t);
  if (!d.s) return 'Raté';
  if (d.s === 25) return d.m === 2 ? '50' : '25';
  return ['', '', 'D', 'T'][d.m] + d.s;
}

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const shuffle = (a, rnd = Math.random) => {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
};
const hearts = (n) => (n > 3 ? `${n} ♥` : '♥'.repeat(n));
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
const numName = (n) => (n === 25 ? 'Bulle' : String(n));
const segOk = (seg, d) => seg === 'any' || (seg === 'double' ? d.m === 2 : d.m === 3 || (d.s === 25 && d.m === 2));

const alive = (st) => st.p.filter((p) => !p.out);
const win = (st, players) => { st.over = true; st.winners = players.map((p) => p.i); };
const best = (list, low) => {
  const x = (low ? Math.min : Math.max)(...list.map((p) => p.score));
  return list.filter((p) => p.score === x);
};
const kill = (st, p) => { p.out = true; p.outAt = st.n; };
const lastStanding = (st) => {
  const a = alive(st);
  if (a.length === 1) win(st, a);
  return st.over;
};

/* ---------- X01 : finitions ---------- */

const SEGS = [
  ...range(1, 20).map((s) => ({ s, m: 1 })), { s: 25, m: 1 },
  ...range(1, 20).map((s) => ({ s, m: 2 })), { s: 25, m: 2 },
  ...range(1, 20).map((s) => ({ s, m: 3 })),
];
const DOUBLES = [20, 16, 8, 12, 10, 18, 4, 6, 14, 2, 1, 9, 5, 7, 11, 13, 15, 17, 19, 3];
const setupCost = (d, n) => {
  if (d.s === 25) return d.m === 2 ? 24 : 18;
  return 10 + [0, 0, 9, 4][d.m] + (20 - d.s) * 0.04 * n + (d.m === 3 ? (20 - d.s) * 0.1 + (3 - n) * 0.6 : 0);
};
const finishCost = (d) => {
  if (d.m === 1) return d.s === 25 ? 16 : 8;
  if (d.s === 25) return 26;
  if (d.m === 3) return 15 + (20 - d.s) * 0.1;
  return 10 + DOUBLES.indexOf(d.s) * 0.35;
};
export const outOk = (out, d) => d.m > 0 && (out === 'simple' || d.m === 2 || (out === 'master' && d.m === 3));

const coCache = new Map();
/** Meilleure finition connue pour `rest` points en `n` fléchettes au plus, ou null. */
export function checkout(rest, n, out) {
  const key = `${rest}/${n}/${out}`;
  if (coCache.has(key)) return coCache.get(key);
  let found = null;
  const consider = (path, cost) => { if (!found || cost < found.cost) found = { path, cost }; };
  if (rest > 0 && rest <= 180 && n > 0) {
    for (const d of SEGS) {
      const v = val(d);
      if (v === rest && outOk(out, d)) consider([d], finishCost(d));
      else if (v < rest && n > 1) {
        const next = checkout(rest - v, n - 1, out);
        if (next) consider([d, ...next.path], setupCost(d, n) + next.cost);
      }
    }
  }
  coCache.set(key, found);
  return found;
}
export const minDarts = (rest, out) => [1, 2, 3].find((n) => checkout(rest, n, out)) ?? null;

const IMPOSSIBLE = new Set([163, 166, 169, 172, 173, 175, 176, 178, 179]);
/** Vérifie un total de volée saisi d'un coup. Renvoie un message d'erreur ou null. */
export function totalError(st, game, t) {
  if (!(t >= 0 && t <= 180)) return 'Maximum 180 points par volée';
  if (IMPOSSIBLE.has(t)) return `${t} est impossible en 3 fléchettes`;
  if (game.mode === 'x01' && st.p[st.cur].score === t && !minDarts(t, game.opts.out)) {
    return `On ne peut pas finir ${t} en une volée`;
  }
  return null;
}

/* ---------- Définition des modes ---------- */

const FULL = { nums: null, mults: [1, 2, 3] };
const opt = (key, name, values, def) => ({ key, name, values, def });
const ROUNDS = (values, def) => opt('rounds', 'Tours', values.map((v) => [v, String(v)]), def);
const SEG = (def = 'any') => opt('seg', 'Zone à toucher', [['any', 'Toute la zone'], ['double', 'Double'], ['triple', 'Triple']], def);

const clockSeq = (o) => (o.bull === false ? range(1, 20) : [...range(1, 20), 25]);
const HALVE = [15, 16, 'D', 17, 18, 'T', 19, 20, 25];
const halveHit = (t, d) => (t === 'D' ? d.m === 2 : t === 'T' ? d.m === 3 : d.s === t);
const halveName = (t) => (t === 'D' ? 'un double' : t === 'T' ? 'un triple' : t === 25 ? 'la bulle' : `le ${t}`);
const halveShort = (t) => (t === 25 ? 'Bulle' : String(t));
const DRAGON = [...range(10, 20).map((s) => ({ s, m: 3 })), { s: 25, m: 1 }, { s: 25, m: 2 }];
const bobTarget = (round) => (round > 20 ? 25 : round);
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];


export const cricketNums = (o) => [...range(o.low, 20).reverse(), 25];

const seqMode = (base) => ({
  rank: (p) => p.t,
  ...base,
});

export const MODES = {
  x01: {
    name: 'X01', group: 'Classiques', tag: '301, 501, 701… descendre à zéro pile',
    min: 1, total: true,
    opts: [
      opt('start', 'Départ', [[101, '101'], [301, '301'], [501, '501'], [701, '701'], [901, '901'], [1001, '1001']], 501),
      opt('in', 'Entrée', [['simple', 'Libre'], ['double', 'Double'], ['master', 'Double ou triple']], 'simple'),
      opt('out', 'Sortie', [['simple', 'Libre'], ['double', 'Double'], ['master', 'Double ou triple']], 'double'),
      opt('legs', 'Manches gagnantes', [[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [7, '7']], 1),
    ],
    rules: [
      'Chaque joueur part du même total et soustrait ses points. Le premier à zéro pile gagne la manche.',
      'Sortie « Double » : la dernière fléchette doit être un double (ou le 50).',
      'Dépasser zéro, ou laisser un reste impossible à finir, annule toute la volée.',
      'Le joueur qui commence change à chaque manche.',
    ],
    init(st, o) { for (const p of st.p) Object.assign(p, { score: o.start, isIn: o.in === 'simple', legs: 0, pts: 0, nd: 0, n180: 0, high: 0 }); },
    dart(st, o, p, d) {
      if (d.t == null && st.darts.length === 1) p.from = p.score;
      if (d.t != null) p.from = p.score;
      if (!p.isIn) {
        if (d.m === 2 || (o.in === 'master' && d.m === 3)) p.isIn = true;
        else return;
      }
      const v = d.t ?? val(d);
      const ns = p.score - v;
      const min = o.out === 'simple' ? 1 : 2;
      const finishes = ns === 0 && (d.t != null ? !!minDarts(v, o.out) : outOk(o.out, d));
      if (ns < 0 || (ns === 0 && !finishes) || (ns > 0 && ns < min)) {
        p.score = p.from;
        st.bust = true;
        return 'end';
      }
      p.score = ns;
      if (ns === 0) {
        p.pts += p.from;
        p.nd += d.n ?? st.darts.length;
        if (p.from > p.high) p.high = p.from;
        p.legs++;
        if (p.legs >= o.legs) return win(st, [p]);
        for (const q of st.p) { q.score = o.start; q.isIn = o.in === 'simple'; }
        return { restart: (st.start + 1) % st.p.length, note: `Manche pour ${p.name}` };
      }
    },
    turn(st, o, p, darts) {
      p.nd += darts[0].n ?? darts.length;
      if (st.bust) return;
      const sum = p.from - p.score;
      p.pts += sum;
      if (sum === 180) p.n180++;
    },
    sub(st, o, p) {
      const a = [];
      if (o.legs > 1) a.push(plural(p.legs, 'manche'));
      if (!p.isIn) a.push('pas entré');
      if (p.nd) a.push(`moy. ${((p.pts / p.nd) * 3).toFixed(1).replace('.', ',')}`);
      if (p.n180) a.push(`180 ×${p.n180}`);
      return a.join(' · ');
    },
    hint(st, o, p) {
      if (!p.isIn) return o.in === 'double' ? 'Entrée sur un double' : 'Entrée sur un double ou un triple';
      const c = checkout(p.score, 3 - st.darts.length, o.out);
      return c ? `Finition : ${c.path.map(label).join('  ')}` : '';
    },
    rank: (p) => p.legs * 1e5 - p.score,
  },

  cricket: {
    name: 'Cricket', group: 'Classiques', tag: 'Fermer 15 à 20 et la bulle',
    min: 1, cricket: true,
    opts: [
      opt('style', 'Variante', [['score', 'Classique'], ['cut', 'Cut-throat'], ['none', 'Sans points']], 'score'),
      opt('low', 'Numéros', [[15, '15 à 20'], [12, '12 à 20'], [10, '10 à 20']], 15),
    ],
    rules: [
      'Chaque numéro se ferme avec 3 touches : simple 1, double 2, triple 3. La bulle 25 vaut 1 touche, le 50 en vaut 2.',
      'Classique : une fois un numéro fermé, il te rapporte des points tant qu’un adversaire ne l’a pas fermé. Pour gagner : tout fermer et avoir au moins autant de points que les autres.',
      'Cut-throat : les points vont aux adversaires qui n’ont pas fermé. Il faut tout fermer avec le total le plus bas.',
      'Sans points : le premier à tout fermer gagne.',
      'Les numéros peuvent se fermer dans n’importe quel ordre. « 12 à 20 » est la série du Mickey Mouse, « 10 à 20 » celle du Tactics, sans leurs cases Doubles et Triples.',
    ],
    init(st) { for (const p of st.p) { p.marks = {}; p.score = 0; } },
    dart(st, o, p, d) {
      const nums = cricketNums(o);
      if (!nums.includes(d.s)) return;
      for (let k = 0; k < d.m; k++) {
        const m = p.marks[d.s] || 0;
        if (m < 3) { p.marks[d.s] = m + 1; continue; }
        const open = st.p.filter((q) => q !== p && (q.marks[d.s] || 0) < 3);
        if (o.style === 'score' && open.length) p.score += d.s;
        if (o.style === 'cut') for (const q of open) q.score += d.s;
      }
      const done = st.p.filter((q) => nums.every((n) => q.marks[n] === 3));
      const w = done.filter((q) => o.style === 'none'
        || st.p.every((r) => (o.style === 'cut' ? q.score <= r.score : q.score >= r.score)));
      if (w.length) win(st, w.includes(p) ? [p] : w);
    },
    main: (st, o, p) => (o.style === 'none' ? `${cricketNums(o).filter((n) => p.marks[n] === 3).length}/${cricketNums(o).length}` : p.score),
    pad: (st, o) => ({ nums: cricketNums(o), mults: [1, 2, 3] }),
    rank: (p, o) => {
      const m = Object.values(p.marks).reduce((a, b) => a + b, 0);
      return o.style === 'none' ? m : (o.style === 'cut' ? -p.score : p.score) + m / 100;
    },
  },

  clock: seqMode({
    name: 'Tour de l’horloge', group: 'Classiques', tag: 'Toucher 1, 2, 3… jusqu’à 20',
    min: 1,
    opts: [
      SEG(),
      opt('jump', 'Doubles et triples', [[false, 'Avancent de 1'], [true, 'Avancent de 2 et 3']], false),
      opt('bull', 'Finir sur', [[true, 'La bulle'], [false, 'Le 20']], true),
    ],
    rules: [
      'Touche les numéros dans l’ordre, de 1 à 20, puis la bulle. Le premier arrivé au bout gagne.',
      'Si doubles et triples font avancer plus vite, la dernière cible reste obligatoire.',
      'En « Triple », la bulle finale se valide au 50, puisqu’elle n’a pas de triple.',
    ],
    init(st) { for (const p of st.p) p.t = 0; },
    dart(st, o, p, d) {
      const q = clockSeq(o);
      if (d.s !== q[p.t] || !segOk(o.seg, d)) return;
      if (p.t === q.length - 1) { p.t++; return win(st, [p]); }
      p.t = Math.min(p.t + (o.jump && o.seg === 'any' ? d.m : 1), q.length - 1);
    },
    main: (st, o, p) => (p.t >= clockSeq(o).length ? 'Fini' : numName(clockSeq(o)[p.t])),
    sub: (st, o, p) => `${p.t} sur ${clockSeq(o).length}`,
    hint: (st, o, p) => `Vise ${{ any: '', double: 'le double : ', triple: 'le triple : ' }[o.seg]}${numName(clockSeq(o)[p.t])}`,
    pad(st, o, p) {
      const n = clockSeq(o)[p.t];
      if (o.seg === 'any') return { nums: [n], mults: o.jump && p.t < clockSeq(o).length - 1 ? [1, 2, 3] : [1] , any: !o.jump || p.t === clockSeq(o).length - 1 };
      return { nums: [n], mults: [o.seg === 'double' || n === 25 ? 2 : 3] };
    },
  }),

  killer: {
    name: 'Killer', group: 'Entre amis', tag: 'Éliminer les autres sur leur numéro',
    min: 2, max: 20,
    opts: [
      opt('lives', 'Vies', [[3, '3'], [5, '5'], [7, '7']], 3),
      SEG('double'),
      opt('need', 'Touches pour devenir tueur', [[1, '1'], [3, '3']], 1),
      opt('self', 'Toucher son propre numéro', [[true, 'Coûte une vie'], [false, 'Sans effet']], true),
    ],
    prepare: (o, n) => ({ ...o, nums: shuffle(range(1, 20)).slice(0, n) }),
    rules: [
      'Un numéro est tiré au sort pour chacun. Touche d’abord le tien pour devenir tueur.',
      'Une fois tueur, chaque touche sur le numéro d’un adversaire lui retire une vie.',
      'Un tueur qui touche son propre numéro perd une vie (réglable). Le dernier en vie gagne.',
    ],
    init(st, o) { st.p.forEach((p, i) => Object.assign(p, { num: o.nums[i], score: o.lives, hits: 0 })); },
    dart(st, o, p, d) {
      if (!d.s || !segOk(o.seg, d)) return;
      const q = st.p.find((x) => x.num === d.s && !x.out);
      if (!q) return;
      if (q === p) {
        if (p.hits < o.need) { p.hits++; return; }
        if (!o.self) return;
      } else if (p.hits < o.need) return;
      q.score--;
      if (q.score > 0) return;
      kill(st, q);
      if (lastStanding(st)) return;
      if (q === p) return 'end';
    },
    main: (st, o, p) => (p.out ? 'Éliminé' : hearts(p.score)),
    sub: (st, o, p) => `n° ${p.num}${p.out ? '' : p.hits >= o.need ? ' · tueur' : o.need > 1 ? ` · ${p.hits}/${o.need}` : ''}`,
    hint: (st, o, p) => (p.hits >= o.need ? 'Tu es tueur : vise les autres' : `Touche ton numéro : ${o.seg === 'double' ? 'D' : o.seg === 'triple' ? 'T' : ''}${p.num}`),
    pad: (st, o) => ({ nums: alive(st).map((p) => p.num).sort((a, b) => a - b), mults: [{ any: 1, double: 2, triple: 3 }[o.seg]], any: o.seg === 'any', who: true }),
    rank: (p) => p.score,
  },

  shanghai: {
    name: 'Shanghai', group: 'Entre amis', tag: 'Un numéro par tour, coup fatal possible',
    min: 1,
    opts: [ROUNDS([7, 9, 15, 20], 7)],
    rules: [
      'Au tour 1 on vise le 1, au tour 2 le 2, et ainsi de suite. Seul le numéro du tour rapporte des points.',
      'Simple, double et triple du numéro dans la même volée : c’est un Shanghai, victoire immédiate.',
      'Sinon, le plus haut total gagne.',
    ],
    init(st) { for (const p of st.p) p.score = 0; },
    dart(st, o, p, d) {
      if (d.s !== st.round) return;
      p.score += val(d);
      if (new Set(st.darts.filter((x) => x.s === st.round).map((x) => x.m)).size === 3) {
        st.note = `Shanghai pour ${p.name} !`;
        win(st, [p]);
      }
    },
    round(st, o) { if (st.round >= o.rounds) win(st, best(st.p)); },
    hint: (st) => `Vise le ${st.round}`,
    pad: (st) => ({ nums: [st.round], mults: [1, 2, 3] }),
  },

  halve: {
    name: 'Halve-It', group: 'Entre amis', tag: 'Rate la cible, perds la moitié',
    min: 1,
    opts: [opt('start', 'Points de départ', [[0, '0'], [40, '40']], 40)],
    rules: [
      `Cibles dans l’ordre : ${HALVE.map((t) => (t === 'D' ? 'un double' : t === 'T' ? 'un triple' : numName(t).toLowerCase())).join(', ')}.`,
      'Chaque touche sur la cible du tour ajoute ses points. Aucune touche en 3 fléchettes : ton total est divisé par deux, arrondi au supérieur.',
      'Le plus haut total à la fin gagne. L’ordre des cibles varie selon les bars, celui-ci est fixe.',
    ],
    init(st, o) { for (const p of st.p) p.score = o.start; },
    dart(st, o, p, d) { if (d.s && halveHit(HALVE[st.round - 1], d)) p.score += val(d); },
    turn(st, o, p, darts) {
      if (!darts.some((d) => d.s && halveHit(HALVE[st.round - 1], d))) { p.score = Math.ceil(p.score / 2); st.note = `${p.name} : divisé par deux`; }
    },
    round(st) { if (st.round >= HALVE.length) win(st, best(st.p)); },
    rounds: () => HALVE.length,
    hint: (st) => `Vise ${halveName(HALVE[st.round - 1])}`,
    pad(st) {
      const t = HALVE[st.round - 1];
      if (t === 'D') return { nums: null, mults: [2] };
      if (t === 'T') return { nums: null, mults: [3] };
      return { nums: [t], mults: [1, 2, 3] };
    },
    targetName: (st) => halveShort(HALVE[st.round - 1]),
  },

  countup: {
    name: 'Count Up', group: 'Classiques', tag: 'Le plus de points possible',
    min: 1, total: true,
    opts: [ROUNDS([5, 8, 10, 15], 8)],
    rules: ['Tous les points comptent, sans restriction. Le plus haut total après le dernier tour gagne.'],
    init(st) { for (const p of st.p) p.score = 0; },
    dart(st, o, p, d) { p.score += d.t ?? val(d); },
    round(st, o) { if (st.round >= o.rounds) win(st, best(st.p)); },
  },

  gotcha: {
    name: 'Gotcha', group: 'Entre amis', tag: 'Monter à 301 et renvoyer les autres à zéro',
    min: 2,
    opts: [opt('target', 'Objectif', [[101, '101'], [201, '201'], [301, '301'], [501, '501']], 301)],
    rules: [
      'On part de zéro et on monte. Le premier à tomber pile sur l’objectif gagne.',
      'Si une fléchette t’amène exactement au total d’un adversaire, il retombe à zéro.',
      'Dépasser l’objectif annule tes points de la volée. Les adversaires déjà renvoyés à zéro y restent.',
    ],
    init(st) { for (const p of st.p) p.score = 0; },
    dart(st, o, p, d) {
      if (st.darts.length === 1) p.from = p.score;
      if (!d.s) return;
      const ns = p.score + val(d);
      if (ns > o.target) { p.score = p.from; st.bust = true; return 'end'; }
      p.score = ns;
      if (ns === o.target) return win(st, [p]);
      for (const q of st.p) if (q !== p && q.score === ns) { q.score = 0; st.note = `${q.name} retombe à zéro`; }
    },
    hint(st, o, p) {
      const t = st.p.filter((q) => q !== p && q.score > p.score).map((q) => [q.name, q.score - p.score])
        .filter(([, x]) => SEGS.some((d) => val(d) === x)).sort((a, b) => a[1] - b[1])[0];
      const rest = o.target - p.score;
      return t ? `${t[1]} pour renvoyer ${t[0]} à zéro` : `Encore ${rest}`;
    },
  },

  baseball: {
    name: 'Baseball', group: 'Entre amis', tag: '9 manches, des points de 1 à 3',
    min: 1, opts: [],
    rules: [
      'Manche 1 on vise le 1, manche 2 le 2, jusqu’à 9. Simple 1 point, double 2, triple 3.',
      'En cas d’égalité en tête, les ex æquo jouent des manches supplémentaires (10, 11…).',
    ],
    init(st) { for (const p of st.p) p.score = 0; },
    dart(st, o, p, d) { if (d.s === st.round) p.score += d.m; },
    round(st) {
      if (st.round < 9) return;
      const top = best(alive(st));
      if (top.length === 1 || st.round >= 20) return win(st, top);
      for (const p of alive(st)) if (!top.includes(p)) kill(st, p);
      st.note = 'Égalité : manche supplémentaire';
    },
    rounds: () => 9,
    hint: (st) => `Vise le ${st.round}`,
    pad: (st) => ({ nums: [st.round], mults: [1, 2, 3] }),
  },

  golf: {
    name: 'Golf', group: 'Entre amis', tag: 'Le plus petit score gagne',
    min: 1, low: true, stop: true,
    opts: [opt('rounds', 'Trous', [[9, '9'], [18, '18']], 9)],
    rules: [
      'Au trou 1 on vise le 1, et ainsi de suite. Double : 1 coup. Triple : 2. Simple : 3. À côté : 5.',
      'Seule la dernière fléchette lancée compte. Tu peux t’arrêter après une ou deux si elle te convient, avec « Je m’arrête ».',
      'Le total le plus bas gagne. Les barèmes varient selon les clubs, celui-ci est le plus simple.',
    ],
    init(st) { for (const p of st.p) p.score = 0; },
    dart(st, o, p, d) { if (d.s === st.round && d.m === 2) return 'end'; },
    turn(st, o, p, darts) {
      const d = darts[darts.length - 1];
      p.pts = d.s === st.round ? { 1: 3, 2: 1, 3: 2 }[d.m] : 5;
      p.score += p.pts;
      st.turnText = plural(p.pts, 'coup');
    },
    round(st, o) { if (st.round >= o.rounds) win(st, best(st.p, true)); },
    hint: (st) => `Trou ${st.round} : double 1, triple 2, simple 3`,
    pad: (st) => ({ nums: [st.round], mults: [1, 2, 3] }),
    rank: (p) => -p.score,
  },

  sudden: {
    name: 'Mort subite', group: 'Entre amis', tag: 'Le plus petit score du tour sort',
    min: 2, total: true, opts: [],
    rules: [
      'Chacun lance 3 fléchettes. À la fin du tour, le plus petit total est éliminé.',
      'Ex æquo en bas : tous éliminés, sauf si cela éliminait tout le monde, auquel cas on rejoue. Le dernier en jeu gagne.',
    ],
    init(st) { for (const p of st.p) p.score = 0; },
    dart(st, o, p, d) { p.score = (st.darts.length === 1 ? 0 : p.score) + (d.t ?? val(d)); },
    round(st) {
      const a = alive(st), low = best(a, true);
      if (low.length === a.length) { st.note = 'Égalité parfaite : on rejoue'; return; }
      low.forEach((p) => kill(st, p));
      st.note = `Éliminé : ${low.map((p) => p.name).join(', ')}`;
      lastStanding(st);
    },
    hint(st, o, p) {
      const done = alive(st).filter((q) => q.i !== p.i && st.played.includes(q.i));
      return done.length ? `À battre : ${Math.min(...done.map((q) => q.score))}` : '';
    },
  },

  knockout: {
    name: 'Knockout', group: 'Entre amis', tag: 'Battre le score du joueur précédent',
    min: 2, total: true,
    opts: [opt('lives', 'Vies', [[3, '3'], [5, '5'], [7, '7']], 3)],
    rules: [
      'Ta volée doit faire strictement plus que celle du joueur précédent, sinon tu perds une vie.',
      'Ton total devient ensuite le score à battre, même s’il est mauvais. Le dernier en vie gagne.',
    ],
    init(st, o) { st.toBeat = null; for (const p of st.p) p.score = o.lives; },
    turn(st, o, p, darts) {
      const sum = darts.reduce((a, d) => a + (d.t ?? val(d)), 0);
      if (st.toBeat != null && sum <= st.toBeat) {
        p.score--;
        st.note = `${p.name} perd une vie`;
        if (!p.score) { kill(st, p); lastStanding(st); }
      }
      st.toBeat = sum;
    },
    main: (st, o, p) => (p.out ? 'Éliminé' : hearts(p.score)),
    hint: (st) => (st.toBeat == null ? 'Tu fixes le score à battre' : `À battre : ${st.toBeat}`),
  },

  fives: {
    name: 'Fives', group: 'Entre amis', tag: 'Seuls les multiples de 5 comptent',
    min: 1, total: true,
    opts: [opt('target', 'Objectif', [[51, '51'], [100, '100']], 51)],
    rules: [
      'Si le total de ta volée est divisible par 5, tu marques ce total divisé par 5. Sinon, rien.',
      'Exemple : 20 + 20 + 5 = 45, donc 9 points. Le premier à atteindre l’objectif gagne.',
    ],
    init(st) { for (const p of st.p) p.score = 0; },
    turn(st, o, p, darts) {
      const sum = darts.reduce((a, d) => a + (d.t ?? val(d)), 0);
      const pts = sum % 5 ? 0 : sum / 5;
      p.score += pts;
      st.turnText = `${sum} : ${pts ? '+' + pts : 'rien'}`;
      if (p.score >= o.target) win(st, [p]);
    },
    hint(st) {
      if (!st.darts.length) return 'Total de la volée divisible par 5';
      const sum = st.darts.reduce((a, d) => a + val(d), 0);
      return sum % 5 ? `${sum} : il manque ${5 - (sum % 5)}` : `${sum} : divisible par 5`;
    },
  },

  tictactoe: {
    name: 'Morpion', group: 'Duels', tag: 'Aligner trois cases',
    min: 2, max: 2,
    opts: [SEG()],
    prepare(o) { const n = shuffle(range(1, 20)).slice(0, 8); n.splice(4, 0, 25); return { ...o, grid: n }; },
    rules: [
      'La grille est tirée au sort, avec la bulle au centre. Toucher un numéro libre prend la case.',
      'Le premier à aligner trois cases gagne. Grille pleine sans alignement : match nul.',
    ],
    init(st, o) { st.grid = o.grid.map((n) => ({ n, owner: null })); for (const p of st.p) p.score = 0; },
    dart(st, o, p, d) {
      const c = st.grid.find((x) => x.n === d.s && x.owner == null);
      if (!c || !segOk(o.seg, d)) return;
      c.owner = p.i; p.score++;
      if (LINES.some((l) => l.every((k) => st.grid[k].owner === p.i))) win(st, [p]);
      else if (st.grid.every((x) => x.owner != null)) win(st, []);
    },
    sub: () => 'cases',
    hint: (st, o) => (o.seg === 'any' ? 'Prends une case libre' : `Prends une case libre, au ${o.seg}`),
    pad: (st, o) => ({ nums: st.grid.filter((c) => c.owner == null).map((c) => c.n).sort((a, b) => a - b), mults: [{ any: 1, double: 2, triple: 3 }[o.seg]], any: o.seg === 'any' }),
  },

  scram: {
    name: 'Scram', group: 'Duels', tag: 'Un bloque, l’autre marque',
    min: 2, max: 2, opts: [],
    rules: [
      'Le bloqueur ferme les numéros, une touche suffit. Le marqueur gagne les points de tous les numéros encore ouverts.',
      'Quand tout est fermé (1 à 20 et la bulle), on échange les rôles. Le meilleur marqueur gagne.',
    ],
    init(st) { st.stopper = 0; st.closed = []; for (const p of st.p) p.score = 0; },
    dart(st, o, p, d) {
      if (!d.s || st.closed.includes(d.s)) return;
      if (p.i !== st.stopper) { p.score += val(d); return; }
      st.closed = [...st.closed, d.s];
      if (st.closed.length < 21) return;
      if (st.stopper === 1) return win(st, best(st.p));
      st.stopper = 1; st.closed = [];
      return { restart: 1, note: 'Tout est fermé : on échange les rôles' };
    },
    sub: (st, o, p) => (p.i === st.stopper ? 'bloqueur' : 'marqueur'),
    hint: (st, o, p) => (p.i === st.stopper ? `Ferme des numéros : ${21 - st.closed.length} ouverts` : 'Marque sur les numéros ouverts'),
    pad: (st) => ({ nums: null, mults: [1, 2, 3], off: st.closed }),
  },

  football: {
    name: 'Football', group: 'Duels', tag: 'Prendre la balle, marquer sur les doubles',
    min: 2, max: 2,
    opts: [opt('goals', 'Buts', [[3, '3'], [5, '5'], [10, '10']], 10)],
    rules: [
      'Touche la bulle (25 ou 50) pour prendre la balle. Avec la balle, chaque double vaut un but, le 50 aussi.',
      'Tu gardes la balle jusqu’à ce que l’adversaire touche la bulle à son tour.',
    ],
    init(st) { st.ball = null; for (const p of st.p) p.score = 0; },
    dart(st, o, p, d) {
      if (st.ball === p.i) {
        if (d.m === 2 && ++p.score >= o.goals) win(st, [p]);
      } else if (d.s === 25) st.ball = p.i;
    },
    sub: (st, o, p) => (st.ball === p.i ? 'a la balle' : ''),
    hint: (st, o, p) => (st.ball === p.i ? 'Tu as la balle : vise les doubles' : 'Touche la bulle pour prendre la balle'),
    pad: (st, o, p) => (st.ball === p.i ? { nums: null, mults: [2] } : { nums: [25], mults: [1, 2] }),
  },

  english: {
    name: 'Cricket anglais', group: 'Duels', tag: 'Batteur contre lanceur, 10 guichets',
    min: 2, max: 2,
    opts: [opt('wickets', 'Guichets', [[5, '5'], [10, '10']], 10)],
    rules: [
      'Le lanceur commence et vise la bulle : 25 fait tomber un guichet, 50 en fait tomber deux.',
      'Le batteur marque tout ce qui dépasse 40 dans sa volée : 65 rapporte 25 points.',
      'Quand tous les guichets sont tombés, on échange les rôles. Le second batteur gagne dès qu’il dépasse le premier.',
    ],
    init(st, o) { st.batter = 1; st.left = o.wickets; st.inning = 1; for (const p of st.p) p.score = 0; },
    dart(st, o, p, d) {
      if (p.i === st.batter || d.s !== 25) return;
      st.left = Math.max(0, st.left - d.m);
      if (st.left) return;
      if (st.inning === 2) return win(st, best(st.p));
      st.inning = 2; st.batter = 0; st.left = o.wickets;
      return { restart: 1, note: 'Tous les guichets sont tombés : on échange les rôles' };
    },
    turn(st, o, p, darts) {
      if (p.i !== st.batter) return;
      const sum = darts.reduce((a, d) => a + val(d), 0);
      const runs = Math.max(0, sum - 40);
      p.score += runs;
      st.turnText = `${sum} : ${runs ? '+' + runs : 'rien'}`;
      if (st.inning === 2 && p.score > st.p[1 - p.i].score) win(st, [p]);
    },
    sub: (st, o, p) => (p.i === st.batter ? 'batteur' : 'lanceur'),
    hint: (st, o, p) => (p.i === st.batter ? 'Marque au-delà de 40' : `Vise la bulle : ${plural(st.left, 'guichet')} debout`),
    pad: (st, o, p) => (p.i === st.batter ? FULL : { nums: [25], mults: [1, 2] }),
  },

  bob: {
    name: 'Bob’s 27', group: 'Entraînement', tag: 'Travailler tous les doubles',
    min: 1, opts: [],
    rules: [
      'Tu pars avec 27 points. Trois fléchettes sur D1, puis D2, jusqu’à D20, puis le 50.',
      'Chaque double touché ajoute sa valeur. Aucun touché sur les trois : tu perds cette valeur une fois.',
      'À zéro ou moins, c’est terminé pour toi.',
    ],
    init(st) { for (const p of st.p) p.score = 27; },
    turn(st, o, p, darts) {
      const t = bobTarget(st.round);
      const hits = darts.filter((d) => d.s === t && d.m === 2).length;
      const delta = hits ? hits * 2 * t : -2 * t;
      p.score += delta;
      st.turnText = `${delta > 0 ? '+' : '−'}${Math.abs(delta)}`;
      if (p.score <= 0) {
        kill(st, p); p.outRound = st.round;
        if (!alive(st).length) {
          const r = Math.max(...st.p.map((q) => q.outRound));
          win(st, st.p.length === 1 ? [] : best(st.p.filter((q) => q.outRound === r)));
        }
      }
    },
    round(st) { if (st.round >= 21) win(st, best(alive(st))); },
    rounds: () => 21,
    sub: (st, o, p) => (p.out ? 'éliminé' : ''),
    hint: (st) => `Vise ${bobTarget(st.round) === 25 ? 'le 50' : 'D' + st.round}`,
    pad: (st) => ({ nums: [bobTarget(st.round)], mults: [2] }),
  },

  clock180: {
    name: 'Horloge 180', group: 'Entraînement', tag: '20 tours, 180 points possibles',
    min: 1, opts: [],
    rules: ['Trois fléchettes sur le 1, puis trois sur le 2, jusqu’à 20. Simple 1 point, double 2, triple 3. Maximum 180.'],
    init(st) { for (const p of st.p) p.score = 0; },
    dart(st, o, p, d) { if (d.s === st.round) p.score += d.m; },
    round(st) { if (st.round >= 20) win(st, best(st.p)); },
    rounds: () => 20,
    hint: (st) => `Vise le ${st.round}`,
    pad: (st) => ({ nums: [st.round], mults: [1, 2, 3] }),
  },

  dragon: seqMode({
    name: 'Chase the Dragon', group: 'Entraînement', tag: 'Triples de 10 à 20, puis bulle',
    min: 1, opts: [],
    rules: ['Touche dans l’ordre les triples de 10 à 20, puis le 25, puis le 50. Le premier au bout gagne.'],
    init(st) { for (const p of st.p) p.t = 0; },
    dart(st, o, p, d) {
      const t = DRAGON[p.t];
      if (d.s === t.s && d.m === t.m && ++p.t === DRAGON.length) win(st, [p]);
    },
    main: (st, o, p) => (p.t < DRAGON.length ? label(DRAGON[p.t]) : 'Fini'),
    sub: (st, o, p) => `${p.t} sur ${DRAGON.length}`,
    hint: (st, o, p) => `Vise ${label(DRAGON[p.t])}`,
    pad: (st, o, p) => ({ nums: [DRAGON[p.t].s], mults: [DRAGON[p.t].m] }),
  }),

  ninelives: seqMode({
    name: 'Neuf vies', group: 'Entraînement', tag: 'L’horloge, avec des vies à perdre',
    min: 1,
    opts: [opt('lives', 'Vies', [[3, '3'], [5, '5'], [9, '9']], 9)],
    rules: [
      'Touche les numéros de 1 à 20 dans l’ordre. Une volée sans toucher ta cible coûte une vie.',
      'Gagne le premier arrivé au bout du 20, ou le dernier en vie.',
    ],
    init(st, o) { for (const p of st.p) { p.t = 0; p.score = o.lives; } },
    dart(st, o, p, d) {
      if (st.darts.length === 1) p.hit = false;
      if (d.s !== p.t + 1) return;
      p.hit = true;
      if (++p.t === 20) win(st, [p]);
    },
    turn(st, o, p) {
      if (p.hit) return;
      p.score--;
      st.note = `${p.name} perd une vie`;
      if (p.score) return;
      kill(st, p);
      if (st.p.length === 1) win(st, []); else lastStanding(st);
    },
    main: (st, o, p) => (p.out ? 'Éliminé' : p.t >= 20 ? 'Fini' : p.t + 1),
    sub: (st, o, p) => (p.out ? '' : plural(p.score, 'vie')),
    hint: (st, o, p) => `Vise le ${p.t + 1}`,
    pad: (st, o, p) => ({ nums: [p.t + 1], mults: [1], any: true }),
  }),
};

export const defaults = (mode) => Object.fromEntries(MODES[mode].opts.map((x) => [x.key, x.def]));

export function createGame(mode, opts, players) {
  const M = MODES[mode];
  const o = { ...defaults(mode), ...opts };
  return { mode, opts: M.prepare ? M.prepare(o, players.length) : o, players: [...players], log: [] };
}

/* ---------- Rejouer le journal ---------- */

export function replay(game) {
  const M = MODES[game.mode], o = game.opts;
  const st = {
    p: game.players.map((name, i) => ({ i, name, score: 0, out: false, last: null })),
    cur: 0, start: 0, pos: 0, round: 1, darts: [], played: [], over: false, winners: [],
    note: '', bust: false, turnText: '', n: 0,
  };
  M.init?.(st, o);
  for (const ev of game.log) {
    if (st.over) break;
    st.n++;
    st.note = '';
    step(st, M, o, ev);
  }
  return st;
}

function step(st, M, o, ev) {
  const p = st.p[st.cur];
  if (ev.stop) {
    if (M.stop) { if (st.darts.length) endTurn(st, M, o, p); return; }
    while (st.darts.length < 3) {
      st.darts.push(MISS);
      if (M.dart?.(st, o, p, MISS) === 'end') break;
    }
    return endTurn(st, M, o, p);
  }
  st.darts.push(ev);
  const r = M.dart?.(st, o, p, ev);
  if (st.over) { p.last = summary(st, M); return; }
  if (r?.restart != null) {
    for (const q of st.p) q.last = null;
    Object.assign(st, { start: r.restart, cur: r.restart, pos: 0, round: 1, darts: [], played: [], note: r.note });
    return;
  }
  if (r === 'end' || ev.t != null || st.darts.length === 3) endTurn(st, M, o, p);
}

function summary(st, M) {
  const sum = st.darts.reduce((a, d) => a + (d.t ?? val(d)), 0);
  return { darts: st.darts, bust: st.bust, sum, text: st.bust ? 'Dépassé' : st.turnText || (M.total ? `volée ${sum}` : st.darts.map(label).join(' ')) };
}

function endTurn(st, M, o, p) {
  st.turnText = '';
  if (!M.stop || st.darts.length) M.turn?.(st, o, p, st.darts);
  p.last = summary(st, M);
  st.turnText = '';
  st.bust = false;
  if (st.over) return;
  st.darts = [];
  st.played.push(p.i);
  const n = st.p.length;
  do {
    st.pos++;
    if (st.pos >= n) {
      M.round?.(st, o);
      if (st.over) return;
      st.pos = 0;
      st.round++;
      st.played = [];
    }
    st.cur = (st.start + st.pos) % n;
  } while (st.p[st.cur].out);
}

/* ---------- Lecture de l'état, pour l'interface ---------- */

export function view(game, st) {
  const M = MODES[game.mode], o = game.opts, p = st.p[st.cur];
  const total = M.rounds ? M.rounds(o) : o.rounds;
  return {
    pad: st.over ? null : M.pad?.(st, o, p) ?? FULL,
    hint: st.over ? '' : M.hint?.(st, o, p) ?? '',
    round: total ? `${Math.min(st.round, Math.max(total, st.round))}/${total}` : String(st.round),
    players: st.p.map((q) => ({
      ...q,
      main: String(M.main ? M.main(st, o, q) : q.score),
      sub: M.sub?.(st, o, q) ?? '',
    })),
  };
}

export function ranking(game, st) {
  const M = MODES[game.mode];
  const key = (p) => (M.rank ? M.rank(p, game.opts) : p.score);
  return [...st.p].sort((a, b) =>
    st.winners.includes(b.i) - st.winners.includes(a.i)
    || a.out - b.out
    || (a.out && b.out ? b.outAt - a.outAt : 0)
    || key(b) - key(a));
}
