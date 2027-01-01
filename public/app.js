import { MODES, MISS, val, label, createGame, replay, view, ranking, defaults, totalError, checkout, cricketNums } from './engine.js';

/* ---------- Outils ---------- */
const $app = document.getElementById('app');
const $live = document.getElementById('live');
const $dialog = document.getElementById('dialog');

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(3).filter((x) => x != null && x !== false && x !== ''));
  return el;
}
const load = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* navigation privée */ } };
const go = (hash) => { location.hash = hash; };

/* ---------- Données gardées dans le navigateur ---------- */
let names = load('joueurs', []);
let lineup = load('equipe', []).filter((n) => names.includes(n));
let opts = load('options', {});
let entry = load('saisie', 'dart');
let game = load('partie', null);
if (game && !MODES[game.mode]) game = null;

const saveNames = () => { save('joueurs', names); save('equipe', lineup); };

/* ---------- Dialogues ---------- */
function ask(title, body, actions) {
  $dialog.replaceChildren(
    h('h2', null, title), ...[body].flat(),
    h('div', { class: 'dlg-actions' }, actions.map(([text, fn, cls]) =>
      h('button', { class: `btn ${cls ?? ''}`, onclick: () => { $dialog.close(); fn?.(); } }, text))));
  $dialog.showModal();
}
$dialog.addEventListener('click', (e) => { if (e.target === $dialog) $dialog.close(); });
const showRules = (id) => ask(MODES[id].name, h('ul', { class: 'rules' }, MODES[id].rules.map((r) => h('li', null, r))), [['Compris', null, 'main']]);

/* ---------- Accueil ---------- */
// Safari peut effacer les données d'un site après 7 jours sans visite, sauf s'il est
// sur l'écran d'accueil. L'icône a son propre stockage, d'où « avant de saisir les noms ».
const iosTab = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
const tip = () => iosTab && !load('astuce', false) && h('aside', { class: 'tip' },
  h('p', null, 'Ajoute l’appli à l’écran d’accueil (Partager, puis « Sur l’écran d’accueil ») avant de saisir les noms. Sinon, Safari peut les effacer après 7 jours sans visite.'),
  h('button', { class: 'link', onclick: () => { save('astuce', true); render(); } }, 'Masquer'));
function home() {
  const groups = Object.groupBy
    ? Object.groupBy(Object.entries(MODES), ([, m]) => m.group)
    : Object.entries(MODES).reduce((a, e) => ((a[e[1].group] ??= []).push(e), a), {});
  let resume = null;
  if (game?.log.length && !replay(game).over) {
    resume = h('button', { class: 'resume', onclick: () => go('#/partie') },
      h('strong', null, 'Reprendre la partie'),
      h('span', null, `${MODES[game.mode].name} · ${game.players.join(', ')}`));
  }
  return h('main', { class: 'home' },
    h('h1', null, 'Fléchettes'), resume, tip(),
    Object.entries(groups).map(([g, list]) => h('section', null,
      h('h2', null, g),
      h('div', { class: 'modes' }, list.map(([id, m]) =>
        h('button', { class: 'mode', onclick: () => go(`#/regler/${id}`) },
          h('strong', null, m.name), h('span', null, m.tag)))))));
}

/* ---------- Réglages d'une partie ---------- */
let editing = false;
let draft = '';
function addName(raw) {
  const n = raw.trim().slice(0, 16);
  if (!n) return;
  const known = names.find((x) => x.toLowerCase() === n.toLowerCase()) ?? n;
  if (!names.includes(known)) names = [...names, known].slice(-40);
  if (!lineup.includes(known)) lineup.push(known);
  draft = '';
  saveNames();
}
function setup(id) {
  const M = MODES[id];
  const max = M.max ?? 12;
  const o = { ...defaults(id), ...opts[id] };
  const chosen = lineup.slice(0, max);
  const fallback = Array.from({ length: M.min }, (_, i) => `Joueur ${i + 1}`);
  const input = h('input', {
    class: 'field', placeholder: 'Ajouter un joueur', 'aria-label': 'Nom du joueur', maxlength: 16, 'data-k': 'nom',
    autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done', value: draft, oninput: (e) => { draft = e.target.value; },
  });
  const start = () => {
    if (draft.trim()) addName(draft);
    const sel = lineup.slice(0, max);
    const players = sel.length ? sel : fallback;
    if (players.length < M.min) { render(); return; }
    const launch = () => {
      names = [...sel, ...names.filter((n) => !sel.includes(n))];
      saveNames();
      newGame(id, o, players);
    };
    if (game?.log.length && !replay(game).over) {
      ask('Abandonner la partie en cours\u00a0?', h('p', null, `${MODES[game.mode].name} · ${game.players.join(', ')}`),
        [['Garder', null], ['Abandonner', launch, 'main']]);
    } else launch();
  };
  const missing = chosen.length && chosen.length < M.min;
  const capacity = M.max === M.min ? `${M.min} joueurs` : M.min > 1 ? `${M.min} joueurs minimum` : 'Seul ou à plusieurs';

  return h('main', { class: 'setup' },
    h('header', { class: 'bar' },
      h('button', { class: 'icon', 'aria-label': 'Retour', onclick: () => go('#/') }, '‹'),
      h('h1', null, M.name),
      h('button', { class: 'icon', 'aria-label': 'Règles', onclick: () => showRules(id) }, '?')),
    h('section', null,
      h('div', { class: 'row' }, h('h2', null, 'Joueurs'),
        names.length > 0 && h('button', { class: 'link', onclick: () => { editing = !editing; render(); } }, editing ? 'Terminé' : 'Gérer')),
      names.length > 0 && h('div', { class: 'chips' }, names.map((n) => {
        const i = chosen.indexOf(n);
        if (editing) {
          return h('button', { class: 'chip del', 'aria-label': `Supprimer ${n}`, onclick: () => {
            names = names.filter((x) => x !== n); lineup = lineup.filter((x) => x !== n);
            if (!names.length) editing = false;
            saveNames(); render();
          } }, n, h('b', null, '×'));
        }
        return h('button', { class: 'chip', 'aria-pressed': String(i >= 0), 'data-k': `j${n}`, disabled: i < 0 && chosen.length >= max, onclick: () => {
          lineup = i >= 0 ? chosen.filter((x) => x !== n) : [...chosen, n];
          save('equipe', lineup); render();
        } }, i >= 0 && h('b', null, String(i + 1)), n);
      })),
      h('form', { class: 'add', onsubmit: (e) => { e.preventDefault(); lineup = lineup.slice(0, max - 1).concat(lineup.slice(max)); addName(draft); render(); document.querySelector('.field')?.focus(); } },
        input, h('button', { class: 'btn', type: 'submit' }, 'Ajouter')),
      h('div', { class: 'row small' },
        h('span', null, chosen.length ? `${capacity}. Les numéros donnent l’ordre de jeu.` : `${capacity}. Sans nom, on joue avec ${fallback.join(' et ')}.`),
        chosen.length > 1 && h('button', { class: 'link', onclick: () => {
          lineup = chosen.map((n) => [Math.random(), n]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
          save('equipe', lineup); render();
        } }, 'Mélanger'))),
    M.opts.map((x) => h('fieldset', null,
      h('legend', null, x.name),
      h('div', { class: 'seg' }, x.values.map(([v, text]) =>
        h('button', { type: 'button', 'aria-pressed': String(o[x.key] === v), 'data-k': `${x.key}${v}`, onclick: () => {
          opts[id] = { ...o, [x.key]: v }; save('options', opts); render();
        } }, text))))),
    h('footer', null, h('button', { class: 'btn main big', disabled: !!missing && !draft, onclick: start },
      missing ? `Il manque ${M.min - chosen.length} joueur` : 'Jouer')));
}

/* ---------- Partie ---------- */
let mult = 1;
let typed = '';
function newGame(id, o, players) {
  game = createGame(id, o, players);
  mult = 1; typed = '';
  save('partie', game);
  if (location.hash === '#/partie') render(); else go('#/partie');
}
function push(ev) {
  const before = replay(game);
  const who = before.p[before.cur];
  game.log.push(ev);
  mult = 1; typed = '';
  save('partie', game);
  render();
  const st = replay(game);
  const next = st.p[st.cur];
  $live.textContent = [st.note, st.over ? 'Partie terminée' : next !== who && next.i !== who.i ? `${who.name} ${st.p[who.i].last?.text ?? ''}. À ${next.name}` : ''].filter(Boolean).join('. ');
}
function undo() {
  if (typed) typed = '';
  else if (!game.log.length) return;
  else game.log.pop();
  mult = 1;
  save('partie', game);
  render();
}

function key(text, ev, cls = '', off = false) {
  return h('button', { class: `key ${cls}`, disabled: off, 'data-k': `k${ev.s}-${ev.m}`, onclick: () => push(ev) }, text);
}
const segText = (s, m) => label({ s, m });
const cls = (m) => ['', '', 'd', 't'][m];

function padFull(pad) {
  const forced = pad.mults.length === 1 ? pad.mults[0] : null;
  const m = forced ?? mult;
  const ok = (s) => (!pad.nums || pad.nums.includes(s)) && !pad.off?.includes(s);
  const toggle = (k, text) => h('button', { class: `key ${cls(k)}`, 'aria-pressed': String(mult === k), 'data-k': `m${k}`, onclick: () => { mult = mult === k ? 1 : k; render(); } }, text);
  return h('div', { class: 'pad' },
    h('div', { class: 'grid g4' },
      forced ? h('div', { class: `forced ${cls(forced)}` }, { 1: 'Simples', 2: 'Doubles', 3: 'Triples' }[forced]) : [toggle(2, 'Double'), toggle(3, 'Triple')],
      key('25', { s: 25, m: 1 }, '', !ok(25) || !!forced && forced !== 1), key('50', { s: 25, m: 2 }, 'd', !ok(25) || forced === 3)),
    h('div', { class: 'grid g5' }, Array.from({ length: 20 }, (_, i) => i + 1).map((s) =>
      key(segText(s, m), { s, m }, m > 1 ? cls(m) : '', !ok(s)))));
}
function padMatrix(pad) {
  return h('div', { class: 'pad matrix', style: `--n:${pad.nums.length}` }, pad.mults.map((m) => h('div', { class: 'grid' },
    pad.nums.map((s) => (s === 25 && m === 3 ? h('span') : key(segText(s, m), { s, m }, cls(m)))))));
}
function padSingle(pad) {
  const s = pad.nums[0];
  const keys = pad.any
    ? [key(s === 25 ? 'Bulle' : String(s), { s, m: 1 }, 'hit')]
    : pad.mults.filter((m) => s !== 25 || m < 3).map((m) => key(segText(s, m), { s, m }, cls(m)));
  return h('div', { class: 'pad single' }, h('div', { class: 'grid', style: `--n:${keys.length}` }, keys));
}
function padWho(pad, st) {
  const m = pad.mults[0];
  return h('div', { class: 'pad' }, h('div', { class: `grid who ${pad.nums.length > 8 ? 'g4' : 'g2'}` }, pad.nums.map((s) => {
    const b = key(segText(s, m), { s, m }, cls(m));
    b.append(h('small', null, st.p.find((p) => p.num === s).name));
    return b;
  })));
}
function padGrid(pad, st) {
  const m = pad.mults[0];
  return h('div', { class: 'pad ttt' }, st.grid.map((c) => {
    const s = c.n, mm = s === 25 && m === 3 ? 2 : m;
    return c.owner == null ? key(s === 25 && pad.any ? 'Bulle' : segText(s, mm), { s, m: mm }, cls(mm))
      : h('div', { class: `cell o${c.owner}` }, h('small', null, st.p[c.owner].name));
  }));
}
function padTotal(st) {
  const digit = (d) => h('button', { class: 'key', 'data-k': `n${d}`, onclick: () => { if (typed.length < 3) typed = String(+(typed + d)); render(); } }, String(d));
  const err = typed ? totalError(st, game, +typed) : null;
  const send = () => {
    if (!typed || err) return;
    const t = +typed, rest = st.p[st.cur].score;
    if (game.mode === 'x01' && t === rest) {
      const can = [1, 2, 3].filter((n) => checkout(t, n, game.opts.out));
      if (can.length > 1) return ask('Fini en combien de fléchettes\u00a0?', [], can.map((n) => [String(n), () => push({ t, n }), 'main']));
      return push({ t, n: can[0] });
    }
    push({ t, n: 3 });
  };
  return h('div', { class: 'pad' },
    h('div', { class: `typed ${err ? 'err' : ''}`, role: 'status' }, err ?? (typed || 'Total des 3 fléchettes')),
    h('div', { class: 'grid g3' }, [1, 2, 3, 4, 5, 6, 7, 8, 9].map(digit),
      h('button', { class: 'key soft', disabled: !typed, onclick: () => { typed = typed.slice(0, -1); render(); } }, 'Effacer'),
      digit(0),
      h('button', { class: 'key ok', disabled: !typed || !!err, 'data-k': 'ok', onclick: send }, 'Valider')));
}

const markEl = (n) => h('span', { class: `mark m${n}`, role: 'img', 'aria-label': `${n} sur 3` }, n > 0 && h('i'), n > 1 && h('i'), n > 2 && h('b'));

function board(st, v) {
  const M = MODES[game.mode];
  const duo = v.players.length <= 2 && !M.cricket;
  const nums = M.cricket ? cricketNums(game.opts) : [];
  return h('div', { class: `board ${duo ? 'duo' : 'list'} ${M.cricket ? 'cricket' : ''} ${v.players.length > 5 ? 'many' : ''}`, style: `--n:${nums.length}` },
    M.cricket && h('div', { class: 'marks heads' }, nums.map((n) => h('span', null, n === 25 ? 'B' : String(n)))),
    v.players.map((p) => h('div', { class: `player ${p.i === st.cur && !st.over ? 'on' : ''} ${p.out ? 'out' : ''} ${st.winners.includes(p.i) ? 'won' : ''}`, 'aria-current': p.i === st.cur && !st.over ? 'true' : null },
      h('div', { class: 'who-line' },
        h('div', { class: 'id' }, h('strong', null, p.name), h('span', null, p.sub)),
        h('div', { class: 'last' }, p.last?.text ?? ''),
        h('div', { class: `main ${p.main.length > 4 ? 'long' : ''}` }, p.main)),
      M.cricket && h('div', { class: 'marks' }, nums.map((n) => markEl(p.marks[n] ?? 0))))));
}

function play() {
  if (!game) { go('#/'); return h('main'); }
  const M = MODES[game.mode];
  const st = replay(game), v = view(game, st), p = st.p[st.cur];
  const canTotal = M.total && !st.over;
  const totalOk = canTotal && !st.darts.length && !(game.mode === 'x01' && !p.isIn);
  const useTotal = totalOk && entry === 'total';
  const sum = st.darts.reduce((a, d) => a + val(d), 0);
  const pad = v.pad;

  let zone;
  if (st.over) zone = ending(st);
  else if (useTotal) zone = padTotal(st);
  else if (st.grid) zone = padGrid(pad, st);
  else if (pad.who) zone = padWho(pad, st);
  else if (pad.nums?.length === 1) zone = padSingle(pad);
  else if (pad.nums && pad.nums.length <= 7) zone = padMatrix(pad);
  else zone = padFull(pad);

  return h('main', { class: 'play' },
    h('header', { class: 'bar' },
      h('button', { class: 'icon', 'aria-label': 'Accueil', onclick: () => go('#/') }, '‹'),
      h('h1', null, game.mode === 'x01' ? String(game.opts.start) : M.name, h('span', null, `Tour ${v.round}`)),
      canTotal && h('button', { class: 'mini', disabled: !totalOk, onclick: () => { entry = entry === 'total' ? 'dart' : 'total'; typed = ''; save('saisie', entry); render(); } },
        useTotal ? 'Par fléchette' : 'Par total'),
      h('button', { class: 'icon', 'aria-label': 'Règles', onclick: () => showRules(game.mode) }, '?')),
    board(st, v),
    !st.over && h('div', { class: 'turn' },
      h('div', { class: 'hint' }, st.note && !st.darts.length ? h('em', null, st.note) : null, v.hint),
      !useTotal && h('div', { class: 'darts' }, [0, 1, 2].map((i) => h('span', { class: st.darts[i] ? 'in' : '' }, st.darts[i] ? label(st.darts[i]) : '')),
        h('b', null, st.darts.length ? String(sum) : ''))),
    zone,
    !st.over && h('div', { class: 'actions' },
      h('button', { class: 'key soft', disabled: !game.log.length && !typed, 'data-k': 'undo', onclick: undo }, 'Annuler'),
      !useTotal && h('button', { class: 'key miss', 'data-k': 'miss', onclick: () => push(MISS) }, 'Raté'),
      !useTotal && h('button', { class: 'key soft', disabled: M.stop && !st.darts.length, 'data-k': 'stop', onclick: () => push({ stop: 1 }) }, M.stop ? 'Je m’arrête' : 'Fin de volée')));
}

function ending(st) {
  const w = st.winners.map((i) => st.p[i].name);
  const title = !w.length ? (st.p.length === 1 ? 'Perdu' : 'Match nul') : st.p.length === 1 ? 'Terminé' : w.length > 1 ? `Égalité : ${w.join(' et ')}` : `${w[0]} gagne`;
  const again = game.players.length > 1 ? [...game.players.slice(1), game.players[0]] : game.players;
  const v = view(game, st);
  return h('div', { class: 'ending' },
    h('h2', null, title), st.note && h('p', null, st.note),
    st.p.length > 2 && h('ol', null, ranking(game, st).map((p) => h('li', null, h('span', null, p.name), h('b', null, v.players[p.i].main)))),
    h('button', { class: 'btn main big', 'data-k': 'revanche', onclick: () => newGame(game.mode, game.opts, again) }, game.players.length > 1 ? `Revanche, ${again[0]} commence` : 'Rejouer'),
    h('div', { class: 'two' },
      h('button', { class: 'btn', onclick: undo }, 'Annuler la dernière'),
      h('button', { class: 'btn', onclick: () => go('#/') }, 'Autre jeu')));
}

/* ---------- Écran allumé pendant la partie ---------- */
let lock = null;
async function keepAwake() {
  const want = location.hash === '#/partie' && document.visibilityState === 'visible';
  try {
    if (want && (!lock || lock.released)) lock = await navigator.wakeLock?.request('screen');
    else if (!want && lock && !lock.released) await lock.release();
  } catch { /* refusé, par exemple batterie faible */ }
}
document.addEventListener('visibilitychange', keepAwake);

/* ---------- Affichage ---------- */
let lastHash = null;
function render() {
  const [, page, id] = location.hash.split('/');
  const focus = document.activeElement?.dataset?.k;
  const scroll = scrollY;
  const view = page === 'partie' ? play() : page === 'regler' && MODES[id] ? setup(id) : home();
  $app.replaceChildren(view);
  const same = lastHash === location.hash;
  lastHash = location.hash;
  scrollTo(0, same ? scroll : 0);
  if (same && focus) $app.querySelector(`[data-k="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
  const on = $app.querySelector('.player.on'), list = on?.parentElement;
  if (on && list.scrollHeight > list.clientHeight) list.scrollTop = on.offsetTop - list.clientHeight / 2 + on.offsetHeight / 2;
}
addEventListener('hashchange', () => { editing = false; draft = ''; mult = 1; typed = ''; $dialog.close(); render(); keepAwake(); });
// Deux onglets ouverts : le dernier qui joue fait foi.
addEventListener('storage', (e) => { if (e.key === 'partie') { game = load('partie', null); render(); } });
document.addEventListener('pointerdown', () => { if (!lock || lock.released) keepAwake(); });

render();
keepAwake();
navigator.storage?.persist?.().catch(() => {});
navigator.serviceWorker?.register('/sw.js').catch(() => {});
