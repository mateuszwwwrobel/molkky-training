'use strict';
/* Mölkky – trening i mecze (PWA). Dane w localStorage tego telefonu.
   Pliki: app.js (wspólne + mecz), training.js (trening), stats.js (statystyki), main.js (ustawienia, zdarzenia, start). */
const APP_VERSION = '0.5.0';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fx = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toFixed(d);
const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '–';
const clone = o => JSON.parse(JSON.stringify(o));

/* ================= DANE ================= */
const DB_KEY = 'molkky.v1';
const defaultDb = () => ({
  version: 1, players: [], matches: [], trainings: [], current: null, training: null,
  settings: { tts: true, clock: false, clockSec: 60 },
  lastSetup: { format: 1, bestOf: 3, missRule: 'out', teams: [[], []] },
  lastTraining: { player: null, drill: 'solo', dist: 3.5, len: 20 },
});
let db;
function loadDb() {
  try { db = Object.assign(defaultDb(), JSON.parse(localStorage.getItem(DB_KEY) || '{}')); }
  catch (e) { db = defaultDb(); }
  const d = defaultDb();
  db.settings = Object.assign(d.settings, db.settings);
  db.lastSetup = Object.assign(d.lastSetup, db.lastSetup);
  db.lastTraining = Object.assign(d.lastTraining, db.lastTraining);
}
function save() {
  try { localStorage.setItem(DB_KEY, JSON.stringify(db)); }
  catch (e) { toast('Błąd zapisu: ' + e.message); }
}
const pById = id => db.players.find(p => p.id === id);
const pName = id => (pById(id) || { name: '(usunięty)' }).name;
function addPlayer(name) {
  name = name.trim();
  if (!name) return null;
  if (db.players.some(p => p.name.toLowerCase() === name.toLowerCase())) { toast('Taki gracz już istnieje'); return null; }
  const p = { id: uid(), name: name.slice(0, 20), created: Date.now() };
  db.players.push(p); save();
  return p;
}

/* ================= ZASADY MÖLKKY =================
   1 kręgiel = jego numer, kilka kręgli = ich liczba, nic = pudło.
   Dokładnie 50 wygrywa, ponad 50 → spadek na 25. 3 pudła z rzędu → odpada (albo wariant: 0 pkt / bez kary).
   Faul (przekroczenie linii itp.) liczy się jak pudło. */
const TARGET = 50, OVER_TO = 25;
// Ustawienie startowe kręgli – od tyłu (najdalej) do przodu
const PIN_ROWS = [[7, 9, 8], [5, 11, 12, 6], [3, 10, 4], [1, 2]];
const MISS_RULES = { out: '3 pudła → odpada', zero: '3 pudła → 0 pkt', none: 'bez kary' };

const newGame = starter => ({ starter, throws: [], winner: null });
const curGame = m => m.games[m.games.length - 1];
const winsNeeded = m => Math.ceil(m.bestOf / 2);
const gamesWon = (m, t) => m.games.filter(g => g.winner === t).length;
const teamName = (m, t) => m.teams[t].map(pName).join(' / ');
const teamShort = (m, t) => m.teams[t].length === 1 ? pName(m.teams[t][0]) : (t === 0 ? 'Drużyna A' : 'Drużyna B');

function newMatch(s) {
  return {
    id: uid(), type: 'match', date: Date.now(), format: s.format, bestOf: s.bestOf, missRule: s.missRule,
    teams: [s.teams[0].slice(), s.teams[1].slice()], games: [newGame(0)], winner: null, finished: false, clockAt: Date.now(),
  };
}
// Stan gry: punkty, pudła z rzędu, odpadnięcie – liczony od nowa z listy rzutów
function gameState(m, g) {
  const st = [0, 1].map(() => ({ score: 0, miss: 0, out: false, n: 0 }));
  for (const t of g.throws) applyThrow(st[t.t], t.score, m.missRule);
  return st;
}
function applyThrow(T, score, rule) {
  T.n++;
  if (score === 0) {
    T.miss++;
    if (T.miss >= 3) {
      if (rule === 'out') { T.out = true; return 'out'; }
      if (rule === 'zero') { T.score = 0; T.miss = 0; return 'zero'; }
    }
    return 'miss';
  }
  T.miss = 0; T.score += score;
  if (T.score === TARGET) return 'win';
  if (T.score > TARGET) { T.score = OVER_TO; return 'over'; }
  return 'hit';
}
// Kto rzuca: drużyny na zmianę, w drużynie gracze po kolei (w każdej grze zaczyna kolejny gracz)
function nextThrower(m) {
  const g = curGame(m), gi = m.games.length - 1;
  const t = g.throws.length ? 1 - g.throws[g.throws.length - 1].t : g.starter;
  const k = g.throws.filter(x => x.t === t).length, team = m.teams[t];
  return { t, pi: (k + gi) % team.length, p: team[(k + gi) % team.length] };
}

/* Kto zaczyna kolejną grę: zwykle na zmianę. Decydującą grę (np. przy 1:1 w Bo3, 2:2 w Bo5)
   zaczyna drużyna z większą sumą małych punktów z poprzednich gier; przy remisie null = wybór ręczny. */
function smallPoints(m) {
  const s = [0, 0];
  for (const g of m.games) if (g.winner !== null) { const st = gameState(m, g); s[0] += st[0].score; s[1] += st[1].score; }
  return s;
}
const isDecider = m => m.bestOf > 1 && gamesWon(m, 0) === winsNeeded(m) - 1 && gamesWon(m, 1) === winsNeeded(m) - 1;
function nextStarter(m, prev) {
  if (!isDecider(m)) return 1 - prev.starter;
  const p = smallPoints(m);
  return p[0] === p[1] ? null : p[0] > p[1] ? 0 : 1;
}
function chooseStarter(t) {
  const m = db.current, g = m && curGame(m);
  if (!g || g.starter !== null || g.throws.length) return;
  if (t === 'r') { t = Math.random() < 0.5 ? 0 : 1; toast(`Wylosowano: zaczyna ${teamShort(m, t)}`); }
  g.starter = t; g.chosen = 1; m.clockAt = Date.now(); clockAlarm = false;
  save(); render();
  speak(`Decydującą grę zaczyna ${teamShort(m, t)}.`);
}

function submitThrow(score, foul) {
  const m = db.current; if (!m || m.finished) return;
  const g = curGame(m); if (g.starter === null) return;
  const who = nextThrower(m);
  score = foul ? 0 : score;
  const st = gameState(m, g);
  const ev = applyThrow(st[who.t], score, m.missRule);
  const th = { t: who.t, p: who.p, foul: foul ? 1 : 0, score, ev, total: st[who.t].score };
  // licznik czasu: zapisz czas rzutu i czy był po czasie, potem odliczanie od nowa dla przeciwnika
  if (db.settings.clock) { const dt = Math.round((Date.now() - (m.clockAt || Date.now())) / 1000); th.dt = dt; if (dt > db.settings.clockSec) th.late = 1; }
  g.throws.push(th);
  m.clockAt = Date.now(); clockAlarm = false;
  let res = null;
  if (ev === 'win' || ev === 'out') {
    g.winner = ev === 'win' ? who.t : 1 - who.t;
    if (gamesWon(m, g.winner) >= winsNeeded(m)) { m.finished = true; m.winner = g.winner; m.end = Date.now(); res = 'match'; db.matches.push(clone(m)); }
    else { m.games.push(newGame(nextStarter(m, g))); res = 'game'; }
  }
  save(); render();
  announce(m, who, score, ev, res, st[who.t]);
}
function announce(m, who, score, ev, res, T) {
  const name = teamShort(m, who.t), say = [];
  if (ev === 'win') {
    buzz([80, 60, 80, 60, 250]);
    say.push(score + '.', res === 'match' ? `Mecz wygrywa ${name}!` : `Gra dla ${name}. Stan ${gamesWon(m, 0)} do ${gamesWon(m, 1)}.`);
  } else if (ev === 'out') {
    buzz([200, 100, 200]);
    say.push(`Trzecie pudło. ${name} odpada.`, res === 'match' ? `Mecz wygrywa ${teamShort(m, 1 - who.t)}!` : `Gra dla ${teamShort(m, 1 - who.t)}.`);
  } else if (ev === 'over') say.push(`${score}. Ponad pięćdziesiąt! ${name} spada na 25.`);
  else if (ev === 'zero') say.push(`Trzecie pudło. ${name} zero punktów.`);
  else if (ev === 'miss') say.push(T.miss === 2 ? `Pudło. ${name}, dwa pudła!` : 'Pudło.');
  else say.push(`${score}. ${name} ${T.score}.`);
  if (!m.finished && !res) {
    const n = nextThrower(m), ns = gameState(m, curGame(m))[n.t], need = TARGET - ns.score;
    if (need <= 12) say.push(`${pName(n.p)}, brakuje ${need}.`);
  }
  if (res === 'game') {
    const ng = curGame(m), p = smallPoints(m);
    if (!isDecider(m)) toast(`Gra dla: ${teamShort(m, m.games[m.games.length - 2].winner)} · stan ${gamesWon(m, 0)}:${gamesWon(m, 1)}`);
    else if (ng.starter === null) say.push(`Remis w małych punktach, ${p[0]} do ${p[1]}. Wybierzcie, kto zaczyna decydującą grę.`);
    else {
      toast(`Decydującą grę zaczyna ${teamShort(m, ng.starter)} – małe punkty ${p[0]}:${p[1]}`);
      say.push(`Decydującą grę zaczyna ${teamShort(m, ng.starter)}, więcej małych punktów: ${p[ng.starter]} do ${p[1 - ng.starter]}.`);
    }
  }
  speak(say.join(' '));
}

function undo() {
  const m = db.current; if (!m) return;
  if (m.finished) { m.finished = false; m.winner = null; delete m.end; db.matches = db.matches.filter(x => x.id !== m.id); }
  let g = curGame(m);
  if (!g.throws.length && m.games.length > 1) { m.games.pop(); g = curGame(m); }
  if (!g.throws.length) { toast('Nie ma czego cofać'); return; }
  const t = g.throws.pop(); g.winner = null; m.clockAt = Date.now(); clockAlarm = false;
  save(); render();
  toast(`Cofnięto: ${pName(t.p)} – ${t.foul ? 'faul' : t.score || 'pudło'}`);
}

/* ================= LEKTOR / WIBRACJE / EKRAN ================= */
let plVoice = null;
function pickVoice() { if (window.speechSynthesis) plVoice = speechSynthesis.getVoices().find(v => /^pl/i.test(v.lang)) || null; }
function speak(text) {
  if (!db.settings.tts || !window.speechSynthesis || !text) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'pl-PL'; if (plVoice) u.voice = plVoice; u.rate = 1.05;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}
const buzz = p => { if (navigator.vibrate) navigator.vibrate(p); };
let wl = null;
async function wake(on) {
  try {
    if (on && 'wakeLock' in navigator && !wl) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => { wl = null; }); }
    else if (!on && wl) { await wl.release(); wl = null; }
  } catch (e) { /* brak wsparcia */ }
}

/* ================= UI: narzędzia ================= */
let view = 'home', toastTm;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastTm); toastTm = setTimeout(() => t.classList.add('hidden'), 2600);
}
function openModal(html) { $('#modal-box').innerHTML = html; $('#modal').classList.remove('hidden'); }
function closeModal() { $('#modal').classList.add('hidden'); }
const isFull = v => v === 'game' || (v === 'training' && !!db.training);
function show(v) {
  view = v;
  document.querySelectorAll('.view').forEach(s => s.classList.toggle('hidden', s.id !== 'view-' + v));
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.view === v || (v === 'game' && b.dataset.view === 'home')));
  const full = isFull(v);
  document.body.classList.toggle('in-game', full);
  $('#tabs').classList.toggle('hidden', full);
  wake(full);
  render();
  window.scrollTo(0, 0);
}
function render() {
  const full = isFull(view);
  document.body.classList.toggle('in-game', full); $('#tabs').classList.toggle('hidden', full);
  ({ home: renderHome, game: renderGame, training: renderTraining, stats: renderStats, settings: renderSettings })[view]();
}
const seg = (act, val, opts, cls = '') => `<div class="seg ${cls}">${opts.map(([v, l]) =>
  `<button class="${String(v) === String(val) ? 'on' : ''}" data-a="${act}" data-v="${v}">${l}</button>`).join('')}</div>`;
// Kręgle w ustawieniu startowym; fn(n) zwraca {cls, sub} dla kręgla
function pinGrid(fn, act) {
  return `<div class="pins">${PIN_ROWS.map(r => `<div class="prow">${r.map(n => {
    const o = fn(n) || {};
    return `<button class="pin ${o.cls || ''}" ${act ? `data-a="${act}" data-n="${n}"` : 'tabindex="-1"'}><b>${n}</b>${o.sub != null ? `<i>${o.sub}</i>` : ''}</button>`;
  }).join('')}</div>`).join('')}</div>`;
}

/* ================= EKRAN: NOWY MECZ ================= */
function renderHome() {
  const s = db.lastSetup, F = s.format;
  s.teams = s.teams.map(t => t.filter(id => pById(id)).slice(0, F));
  const cur = db.current;
  const where = id => s.teams[0].includes(id) ? 0 : s.teams[1].includes(id) ? 1 : -1;
  const ready = s.teams[0].length === F && s.teams[1].length === F;
  const teamBox = t => `<div class="tbox t${t}"><b>${t ? 'B' : 'A'}</b> ${s.teams[t].map(id => esc(pName(id))).join(', ') || '<small>—</small>'}
    <small class="cnt">${s.teams[t].length}/${F}</small></div>`;
  $('#view-home').innerHTML = `
    <h1>🪵 Mölkky</h1>
    ${cur ? `<div class="card resume"><div><b>${cur.finished ? 'Ostatni mecz' : 'Mecz w toku'}</b><br>
      <small>${esc(teamName(cur, 0))} vs ${esc(teamName(cur, 1))} · ${gamesWon(cur, 0)}:${gamesWon(cur, 1)}</small></div>
      <button class="btn primary" data-a="resume">${cur.finished ? 'Wynik' : 'Kontynuuj'}</button></div>` : ''}
    <h2>Format</h2>
    ${seg('format', F, [[1, '1 na 1'], [2, '2 na 2'], [3, '3 na 3'], [4, '4 na 4']])}
    <h2>Mecz do</h2>
    ${seg('bestof', s.bestOf, [[1, '1 gra'], [3, 'Bo3'], [5, 'Bo5'], [7, 'Bo7']])}
    <h2>Gracze <small>– dotknij: A → B → brak</small></h2>
    <div class="teams">${teamBox(0)}${teamBox(1)}</div>
    <div class="chips">${db.players.map(p => {
      const w = where(p.id);
      return `<button class="chip ${w === 0 ? 'on' : w === 1 ? 'onb' : ''}" data-a="pick" data-id="${p.id}">${w >= 0 ? `<span class="ord">${w ? 'B' : 'A'}</span>` : ''}${esc(p.name)}</button>`;
    }).join('') || '<small>Dodaj pierwszego gracza ↓</small>'}</div>
    <form class="add" data-form="addPlayer"><input name="pname" placeholder="Nowy gracz" maxlength="20" autocomplete="off"><button class="btn">Dodaj</button></form>
    ${F > 1 ? `<div class="row" style="margin-top:.625rem"><button class="btn ghost" data-a="shuffle">🎲 Losuj drużyny z zaznaczonych</button></div>` : ''}
    <h2>Trzy pudła z rzędu</h2>
    ${seg('missrule', s.missRule, Object.entries(MISS_RULES).map(([k, l]) => [k, l.replace('3 pudła → ', '')]))}
    <div class="note">Jeden kręgiel = jego numer, kilka = liczba kręgli. Wygrywa dokładnie <b>50</b>, ponad 50 → spadek na <b>25</b>. Faul liczy się jak pudło.
      ${F > 1 ? ' Drużyny rzucają na zmianę, w drużynie gracze po kolei.' : ''} Kolejne gry zaczyna na zmianę drużyna A i B.</div>
    <button class="btn primary wide" data-a="go" ${ready ? '' : 'disabled'}>Start meczu</button>`;
}
function pickPlayer(id) {
  const s = db.lastSetup, F = s.format, [A, B] = s.teams;
  const rm = (arr) => { const i = arr.indexOf(id); if (i >= 0) arr.splice(i, 1); };
  if (A.includes(id)) { rm(A); if (B.length < F) B.push(id); }
  else if (B.includes(id)) rm(B);
  else if (A.length < F) A.push(id);
  else if (B.length < F) B.push(id);
  else toast('Obie drużyny są pełne');
  save(); renderHome();
}
function shuffleTeams() {
  const s = db.lastSetup, all = s.teams[0].concat(s.teams[1]);
  if (all.length < 2) { toast('Zaznacz najpierw graczy'); return; }
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  const h = Math.ceil(all.length / 2);
  s.teams = [all.slice(0, h), all.slice(h)];
  save(); renderHome(); toast('Drużyny wylosowane');
}
function startMatch() {
  const s = db.lastSetup;
  if (s.teams[0].length !== s.format || s.teams[1].length !== s.format) return;
  if (db.current && !db.current.finished && !confirm('Przerwać bieżący mecz? Nie zostanie zapisany.')) return;
  db.current = newMatch(s); save(); show('game');
}

/* ================= EKRAN: MECZ ================= */
function renderGame() {
  const m = db.current;
  if (!m) return show('home');
  const g = curGame(m), st = gameState(m, g), pick = !m.finished && g.starter === null, nx = m.finished || pick ? null : nextThrower(m);
  const cards = [0, 1].map(t => {
    const T = st[t], last = g.throws.filter(x => x.t === t).slice(-1)[0], need = TARGET - T.score;
    const dots = m.missRule === 'none' ? '' : `<span class="mdots">${[0, 1, 2].map(i => `<i class="${i < T.miss ? 'on' : ''}"></i>`).join('')}</span>`;
    const lastTxt = last ? (last.foul ? 'faul' : last.ev === 'over' ? `${last.score} → 25!` : last.score ? `+${last.score}` : 'pudło') : '—';
    return `<div class="tc ${nx && nx.t === t ? 'act' : ''} ${T.out ? 'out' : ''} t${t}">
      <div class="tn"><span>${esc(teamShort(m, t))}</span><span class="gw">${gamesWon(m, t)}</span></div>
      <div class="sc">${T.score}</div>
      <div class="meta">${T.out ? 'ODPADA' : `brakuje <b>${need}</b>`} ${dots}</div>
      <div class="meta">ost. ${lastTxt}</div>
      ${m.teams[t].length > 1 ? `<div class="plist">${m.teams[t].map(id => `<span class="${nx && nx.p === id ? 'now' : ''}">${esc(pName(id))}</span>`).join('')}</div>` : ''}
    </div>`;
  }).join('');
  const head = m.bestOf > 1 ? `Gra ${m.games.length}${!m.finished && isDecider(m) ? ' (decydująca)' : ''} · do ${winsNeeded(m)} wygranych` : 'Mecz do 1 wygranej';
  let bottom;
  if (m.finished) {
    const rows = [0, 1].flatMap(t => m.teams[t].map(pid => {
      const s = matchPlayerStats(m, pid);
      return `<tr><td>${t === m.winner ? '🏆 ' : ''}${esc(pName(pid))}</td><td>${s.throws}</td><td>${fx(s.ppt, 2)}</td><td>${pct(s.misses, s.throws)}</td><td>${s.overs}</td><td>${s.wins}</td></tr>`;
    })).join('');
    bottom = `<div class="summary"><div class="trophy">🏆</div><h2>${esc(teamName(m, m.winner))} wygrywa ${gamesWon(m, m.winner)}:${gamesWon(m, 1 - m.winner)}</h2>
      <div class="glist">${m.games.map((x, i) => { const gs = gameState(m, x); return `<span>G${i + 1}: <b class="${x.winner === 0 ? 'ca' : 'cb'}">${x.winner === 0 ? 'A' : 'B'}</b> ${gs[0].score}:${gs[1].score}</span>`; }).join('')}</div>
      <table><tr><th>Gracz</th><th>Rzuty</th><th>pkt/rz</th><th>Pudła</th><th>Ponad 50</th><th>Zamk.</th></tr>${rows}</table>
      <div class="row"><button class="btn primary" data-a="rematch">Rewanż</button><button class="btn" data-a="undo">↶ Cofnij</button>
      <button class="btn ghost" data-a="close">Koniec</button></div></div>`;
  } else if (pick) {
    // remis w małych punktach przed decydującą grą – wybór, kto zaczyna
    const p = smallPoints(m);
    bottom = `<div class="decider card">
      <div class="trophy">⚖️</div>
      <h3>Decydująca gra – remis w małych punktach</h3>
      <p class="mut">Suma punktów z poprzednich gier: <b class="ca">${p[0]}</b> : <b class="cb">${p[1]}</b>.<br>Rozstrzygnijcie (np. rzutem najbliżej kręgla) i wybierzcie, kto zaczyna.</p>
      <div class="col">
        <button class="btn sa" data-a="starter" data-v="0">Zaczyna ${esc(teamShort(m, 0))}</button>
        <button class="btn sb" data-a="starter" data-v="1">Zaczyna ${esc(teamShort(m, 1))}</button>
        <button class="btn ghost" data-a="starter" data-v="r">🎲 Losuj</button>
        <button class="btn ghost" data-a="undo">↶ Cofnij ostatni rzut</button>
      </div></div>`;
  } else {
    const need = TARGET - st[nx.t].score, T2 = st[nx.t];
    bottom = `<div class="who"><span>Rzuca: <b>${esc(pName(nx.p))}</b>${m.format > 1 ? ` <small>(${nx.t ? 'B' : 'A'})</small>` : ''}</span>
      ${db.settings.clock ? `<button id="clock" class="clock" data-a="clockreset" title="Dotknij, aby odliczać od nowa"></button>` : ''}</div>
      ${T2.miss === 2 && m.missRule !== 'none' ? '<div class="warn2">uwaga: 2 pudła z rzędu!</div>' : ''}
      <div class="ppad">${Array.from({ length: 12 }, (_, i) => i + 1).map(v => {
        const sum = st[nx.t].score + v, res = sum === TARGET ? 'WYGRANA' : sum > TARGET ? '→ 25' : '→ ' + sum;
        return `<button class="${v === need ? 'need' : ''} ${sum > TARGET ? 'over' : ''}" data-a="pts" data-v="${v}"><b>${v}</b><small>${res}</small></button>`;
      }).join('')}</div>
      <div class="actrow">
        <button class="iconbtn" data-a="undo" title="Cofnij">↶</button>
        <button class="mbtn" data-a="miss">PUDŁO</button>
        <button class="fbtn" data-a="foul">FAUL</button>
      </div>`;
  }
  $('#view-game').innerHTML = `<div class="game">
    <div class="gtop"><button data-a="leave">‹</button><div class="t">${head} · <small>${m.format} na ${m.format}</small></div>
      <button data-a="mute" title="Lektor">${db.settings.tts ? '🔊' : '🔇'}</button><button data-a="gmenu">⋯</button></div>
    <div class="board">${cards}</div>
    ${bottom}</div>`;
  tickClock();
}
function gameMenu() {
  openModal(`<h3>Mecz</h3><div class="col">
    <button class="btn" data-a="end-save">Zakończ i zapisz statystyki</button>
    <button class="btn danger" data-a="end-drop">Zakończ bez zapisu</button>
    <button class="btn ghost" data-a="modal-close">Anuluj</button></div>`);
}
function endMatch(keep) {
  const m = db.current;
  if (keep && m && m.games.some(g => g.throws.length)) { m.abandoned = true; m.end = Date.now(); db.matches.push(clone(m)); }
  db.current = null; save(); closeModal(); show('home');
}
function rematch() {
  const m = db.current;
  // drużyny zamieniają się stronami – w rewanżu pierwszą grę zaczyna druga drużyna
  db.lastSetup = Object.assign(db.lastSetup, { format: m.format, bestOf: m.bestOf, missRule: m.missRule, teams: [m.teams[1].slice(), m.teams[0].slice()] });
  db.current = newMatch(db.lastSetup); save(); render();
}

/* ================= LICZNIK CZASU NA RZUT =================
   Odlicza od clockAt meczu (zapisane, więc przetrwa przeładowanie). Po zerze: czerwony i ujemne sekundy. */
let clockAlarm = false;
function clockLeft(m) { return db.settings.clockSec - Math.floor((Date.now() - (m.clockAt || Date.now())) / 1000); }
function tickClock() {
  const el = document.getElementById('clock'), m = db.current;
  if (!el || !m || m.finished || view !== 'game') return;
  const left = clockLeft(m), a = Math.abs(left);
  el.textContent = `⏱ ${left < 0 ? '−' : ''}${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`;
  el.classList.toggle('late', left < 0);
  el.classList.toggle('low', left >= 0 && left <= 10);
  if (left <= 0 && !clockAlarm) { clockAlarm = true; buzz([300, 100, 300]); speak('Czas!'); }
}
function resetClock() { const m = db.current; if (!m) return; m.clockAt = Date.now(); clockAlarm = false; save(); tickClock(); }
setInterval(tickClock, 250);

/* Statystyki jednego gracza w jednym meczu (używane w podsumowaniu i w stats.js) */
function matchPlayerStats(m, pid) {
  const s = { throws: 0, points: 0, misses: 0, fouls: 0, wins: 0, overs: 0, outs: 0, hist: {}, timed: 0, time: 0, late: 0 };
  for (const g of m.games) for (const t of g.throws) {
    if (t.p !== pid) continue;
    s.throws++; s.points += t.score;
    if (t.foul) s.fouls++;
    if (!t.score) s.misses++;
    else s.hist[t.score] = (s.hist[t.score] || 0) + 1;
    if (t.dt != null) { s.timed++; s.time += t.dt; if (t.late) s.late++; }
    if (t.ev === 'win') s.wins++;
    if (t.ev === 'over') s.overs++;
    if (t.ev === 'out') s.outs++;
  }
  s.ppt = s.throws ? s.points / s.throws : 0;
  return s;
}
