'use strict';
/* Trening: ćwiczenia z różnych odległości, wynik każdego rzutu jednym dotknięciem. */
const DISTS = [3.5, 5, 7, 10];
const LENS = [[10, '10'], [20, '20'], [30, '30'], [0, '∞']];
const DRILLS = {
  solo: { name: 'Kręgiel solo', icon: '🎳', outs: ['hit', 'miss'],
    desc: 'Jeden kręgiel stoi osobno. Liczy się tylko trafienie albo pudło.' },
  collar: { name: 'Kołnierz', icon: '🧱', outs: ['hit', 'dirty', 'other', 'miss'],
    desc: 'Cel stoi za innym kręglem (tzw. kołnierz). Czysto = przewrócony tylko kręgiel z tyłu.' },
  vertical: { name: 'Rzut pionowy', icon: '⬆️', outs: ['hit', 'dirty', 'other', 'miss'],
    desc: 'Rzut pałką pionowo, żeby strącić jeden wybrany kręgiel z grupy bez ruszania sąsiadów.' },
  finish: { name: 'Losowy kręgiel', icon: '🎲', outs: ['hit', 'dirty', 'other', 'miss'],
    desc: 'Ustaw kręgle po swojemu (w grupie, rozrzucone, jak chcesz). Aplikacja losuje numer 1–12, a Ty strącasz tylko ten jeden.' },
};
const OUTS = {
  hit: { l: 'CZYSTO', s: 'tylko cel', cls: 'hitb' },
  dirty: { l: 'CEL + INNE', s: 'cel i sąsiedzi', cls: 'dirty' },
  other: { l: 'TYLKO INNE', s: 'cel stoi', cls: 'other' },
  miss: { l: 'PUDŁO', s: 'nic nie padło', cls: 'miss' },
};
const distLabel = d => String(d).replace('.', ',') + ' m';
let trainOpen = false;

function sessStats(s) {
  const r = { n: s.throws.length, hit: 0, dirty: 0, other: 0, miss: 0, best: 0, cur: 0 };
  for (const t of s.throws) {
    r[t.r]++;
    r.cur = t.r === 'hit' ? r.cur + 1 : 0;
    r.best = Math.max(r.best, r.cur);
  }
  r.acc = r.n ? r.hit / r.n : 0;
  return r;
}
const randTarget = prev => { let n; do n = 1 + Math.floor(Math.random() * 12); while (n === prev); return n; };

function renderTraining() {
  if (db.training && trainOpen) return renderSession(db.training);
  const s = db.lastTraining;
  if (!pById(s.player)) s.player = db.players[0] ? db.players[0].id : null;
  if (!DISTS.includes(s.dist)) s.dist = DISTS[0];
  const cur = db.training, D = DRILLS[s.drill];
  const recent = db.trainings.slice(-8).reverse();
  $('#view-training').innerHTML = `<h1>🎯 Trening</h1>
    ${cur ? `<div class="card resume"><div><b>Trening w toku</b><br><small>${esc(pName(cur.player))} · ${DRILLS[cur.drill].name} · ${distLabel(cur.dist)} · ${cur.throws.length} rzutów</small></div>
      <button class="btn primary" data-a="tresume">Kontynuuj</button></div>` : ''}
    <h2>Gracz</h2>
    <div class="chips">${db.players.map(p => `<button class="chip ${p.id === s.player ? 'on' : ''}" data-a="tplayer" data-id="${p.id}">${esc(p.name)}</button>`).join('') || '<small>Dodaj gracza ↓</small>'}</div>
    <form class="add" data-form="addPlayer"><input name="pname" placeholder="Nowy gracz" maxlength="20" autocomplete="off"><button class="btn">Dodaj</button></form>
    <h2>Ćwiczenie</h2>
    <div class="drills">${Object.entries(DRILLS).map(([k, d]) => `<button class="drill ${k === s.drill ? 'on' : ''}" data-a="tdrill" data-v="${k}"><span>${d.icon}</span>${d.name}</button>`).join('')}</div>
    <div class="note">${D.desc}</div>
    <h2>Odległość</h2>
    ${seg('tdist', s.dist, DISTS.map(d => [d, distLabel(d)]))}
    <h2>Liczba rzutów w serii</h2>
    ${seg('tlen', s.len, LENS)}
    <button class="btn primary wide" data-a="tgo" ${s.player ? '' : 'disabled'}>Start treningu</button>
    <h2>Ostatnie treningi</h2>
    <div class="list">${recent.map(x => {
      const st = sessStats(x);
      return `<div class="it"><span class="ico">${DRILLS[x.drill].icon}</span><div class="grow">${DRILLS[x.drill].name} · ${distLabel(x.dist)}
        <small>${esc(pName(x.player))} · ${new Date(x.date).toLocaleDateString('pl-PL')} · ${st.n} rzutów · seria ${st.best}</small></div><b>${pct(st.hit, st.n)}</b></div>`;
    }).join('') || '<small>Brak treningów</small>'}</div>`;
}

function startTraining() {
  const s = db.lastTraining;
  if (!pById(s.player)) return;
  if (db.training && db.training.throws.length && !confirm('Przerwać bieżący trening? Nie zostanie zapisany.')) return;
  db.training = { id: uid(), type: 'training', player: s.player, drill: s.drill, dist: s.dist, len: s.len, throws: [], date: Date.now(), finished: false };
  if (s.drill === 'finish') db.training.target = randTarget();
  trainOpen = true; save(); show('training');
  if (s.drill === 'finish') speak(`Cel ${db.training.target}.`);
}

function renderSession(s) {
  const D = DRILLS[s.drill], st = sessStats(s);
  const tile = (v, l, hl) => `<div class="tile ${hl ? 'hl' : ''}"><b>${v}</b><span>${l}</span></div>`;
  const strip = s.throws.slice(-24).map(t => `<i class="r-${t.r}" title="${OUTS[t.r].l}"></i>`).join('');
  let body;
  if (s.finished) {
    const prev = db.trainings.filter(x => x.id !== s.id && x.player === s.player && x.drill === s.drill && x.dist === s.dist);
    const pAcc = prev.length ? prev.reduce((a, x) => a + sessStats(x).hit, 0) / prev.reduce((a, x) => a + x.throws.length, 0) : null;
    const diff = pAcc === null ? '' : `<p class="mut">Średnio wcześniej: ${pct(pAcc, 1)} · ${st.acc >= pAcc ? '<span class="res-w">▲ lepiej</span>' : '<span class="res-l">▼ słabiej</span>'}</p>`;
    body = `<div class="summary"><div class="trophy">${st.acc >= 0.7 ? '🔥' : st.acc >= 0.4 ? '👍' : '💪'}</div>
      <h2>Celność ${pct(st.hit, st.n)}</h2>${diff}
      <div class="tiles">${tile(st.hit, 'czysto', 1)}${D.outs.includes('dirty') ? tile(st.dirty, 'cel + inne') + tile(st.other, 'tylko inne') : ''}${tile(st.miss, 'pudła')}${tile(st.best, 'najlepsza seria', 1)}${tile(st.n, 'rzuty')}</div>
      ${s.drill === 'finish' ? `<h2>Skuteczność na numer</h2>${finishGrid(s.throws)}` : ''}
      <div class="row" style="margin-top:1rem"><button class="btn primary" data-a="tagain">Jeszcze raz</button><button class="btn" data-a="tundo">↶ Cofnij</button>
      <button class="btn ghost" data-a="tclose">Koniec</button></div></div>`;
  } else {
    body = `<div class="tiles">${tile(`${st.n}${s.len ? '/' + s.len : ''}`, 'rzut')}${tile(pct(st.hit, st.n), 'czysto', 1)}${tile(`${st.cur} <small>/ ${st.best}</small>`, 'seria / najlepsza')}</div>
      ${s.drill === 'finish' ? `<div class="ftarget">Strąć tylko <b>${s.target}</b></div>` : ''}
      <div class="tstrip">${strip || '<small>tu pojawią się Twoje rzuty</small>'}</div>
      <div class="bigpad ${D.outs.length === 4 ? 'four' : 'two'}">${D.outs.map(o =>
        `<button class="${OUTS[o].cls}" data-a="tres" data-v="${o}">${o === 'hit' && D.outs.length === 2 ? 'TRAFIONY' : OUTS[o].l}<small>${OUTS[o].s}</small></button>`).join('')}</div>
      <div class="actrow"><button class="iconbtn" data-a="tundo" title="Cofnij">↶</button><div class="disp"><span class="ph">${D.icon} ${D.name} · ${distLabel(s.dist)}</span></div></div>`;
  }
  $('#view-training').innerHTML = `<div class="game">
    <div class="gtop"><button data-a="tleave">‹</button><div class="t">${esc(pName(s.player))} · ${D.name} · ${distLabel(s.dist)}</div>
      <button data-a="mute" title="Lektor">${db.settings.tts ? '🔊' : '🔇'}</button><button data-a="tmenu">⋯</button></div>
    ${body}</div>`;
}
// Siatka kręgli: skuteczność trafiania każdego numeru (ćwiczenie „Losowy kręgiel”)
function finishGrid(throws) {
  const by = {};
  for (const t of throws) if (t.n) { const b = by[t.n] || (by[t.n] = { n: 0, hit: 0 }); b.n++; if (t.r === 'hit') b.hit++; }
  return pinGrid(n => {
    const b = by[n]; if (!b) return { cls: 'dim', sub: '–' };
    const a = b.hit / b.n;
    return { cls: a >= 0.6 ? 'good' : a >= 0.3 ? 'mid' : 'bad', sub: `${b.hit}/${b.n}` };
  });
}

function trainResult(r) {
  const s = db.training; if (!s || s.finished) return;
  const t = { r };
  if (s.drill === 'finish') { t.n = s.target; s.target = randTarget(s.target); }
  s.throws.push(t);
  buzz(r === 'hit' ? 30 : [20, 40, 20]);
  if (s.len && s.throws.length >= s.len) {
    s.finished = true; s.end = Date.now(); db.trainings.push(clone(s));
    const st = sessStats(s);
    speak(`Koniec serii. Celność ${Math.round(st.acc * 100)} procent. Najlepsza seria ${st.best}.`);
  } else if (s.drill === 'finish') speak(`Cel ${s.target}.`);
  save(); render();
}
function trainUndo() {
  const s = db.training; if (!s) return;
  if (s.finished) { s.finished = false; delete s.end; db.trainings = db.trainings.filter(x => x.id !== s.id); }
  if (!s.throws.length) { toast('Nie ma czego cofać'); return; }
  const t = s.throws.pop();
  if (t.n) s.target = t.n;
  save(); render(); toast('Cofnięto: ' + OUTS[t.r].l.toLowerCase());
}
function trainMenu() {
  openModal(`<h3>Trening</h3><div class="col">
    <button class="btn" data-a="tend-save">Zakończ i zapisz</button>
    <button class="btn danger" data-a="tend-drop">Zakończ bez zapisu</button>
    <button class="btn ghost" data-a="modal-close">Anuluj</button></div>`);
}
function endTraining(keep) {
  const s = db.training;
  closeModal();
  // zapis: pokaż podsumowanie serii (tak jak po ostatnim rzucie)
  if (s && !s.finished && keep && s.throws.length) { s.finished = true; s.end = Date.now(); db.trainings.push(clone(s)); save(); render(); return; }
  db.training = null; trainOpen = false; save(); closeModal(); show('training');
}
function trainAgain() {
  const s = db.training;
  db.lastTraining = Object.assign(db.lastTraining, { player: s.player, drill: s.drill, dist: s.dist, len: s.len });
  db.training = null; startTraining();
}
