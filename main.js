'use strict';
/* Ustawienia, gracze, kopia danych, obsługa zdarzeń i start aplikacji. */

const fmtSec = v => v >= 60 ? `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')} min` : `${v} s`;
function renderSettings() {
  const s = db.settings;
  $('#view-settings').innerHTML = `<h1>Ustawienia</h1>
    <h2>Głos</h2>
    <label class="opt"><span>Lektor<span class="desc">Mecz: wynik rzutu, stan drużyny, ostrzeżenie o 2 pudłach i „brakuje 7”, gdy do 50 zostało 12 lub mniej. Trening: losowany cel i podsumowanie serii. Ikona 🔊 w grze też go włącza i wyłącza.</span></span><input type="checkbox" data-a="set-tts" ${s.tts ? 'checked' : ''}></label>
    <h2>Mecz</h2>
    <label class="opt"><span>Licznik czasu na rzut<span class="desc">Odlicza czas rzucającemu. Po wpisaniu wyniku licznik startuje od nowa dla przeciwnika. Po zerze liczy na czerwono, na minusie. Dotknięcie licznika w meczu zaczyna odliczanie od nowa.</span></span><input type="checkbox" data-a="set-clock" ${s.clock ? 'checked' : ''}></label>
    ${s.clock ? `<div class="opt"><span>Czas na rzut</span><div class="stepper"><button data-a="clocksec" data-d="-10">−</button><b>${fmtSec(s.clockSec)}</b><button data-a="clocksec" data-d="10">+</button></div></div>` : ''}
    <h2>Gracze</h2>
    <form class="add" data-form="addPlayer"><input name="pname" placeholder="Imię nowego gracza" maxlength="20" autocomplete="off"><button class="btn primary">Dodaj</button></form>
    <div class="list">${db.players.map(p => {
      const st = playerMatchStats(p.id), tr = db.trainings.filter(x => x.player === p.id).length;
      return `<div class="it"><div class="grow" data-a="openstats" data-id="${p.id}"><b>${esc(p.name)}</b>
        <small>${st.matches} meczów · ${fx(st.ppt, 2)} pkt/rzut · ${tr} treningów</small></div>
        <button class="btn" data-a="rename" data-id="${p.id}">✎</button><button class="btn" data-a="delplayer" data-id="${p.id}">🗑</button></div>`;
    }).join('') || '<p class="mut">Brak graczy.</p>'}</div>
    <h2>Dane</h2>
    <div class="row"><button class="btn" data-a="export">⬇ Eksportuj kopię</button><button class="btn" data-a="import">⬆ Importuj</button></div>
    <input type="file" id="importFile" accept=".json,application/json" class="hidden">
    <div class="note">Dane są zapisane tylko w tym telefonie. Rób co jakiś czas kopię – możesz ją też przenieść na drugi telefon.</div>
    <div class="row" style="margin-top:1rem"><button class="btn danger" data-a="wipe">Usuń wszystkie dane</button></div>
    <p class="mut" style="margin-top:1.5rem;font-size:.75rem">Mölkky v${APP_VERSION} · ${db.players.length} graczy · ${db.matches.length} meczów · ${db.trainings.length} treningów</p>`;
}
async function exportData() {
  const name = `molkky-kopia-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([JSON.stringify(db)], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Mölkky – kopia danych' }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function importData(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      if (!Array.isArray(d.players) || !Array.isArray(d.matches) || !Array.isArray(d.trainings)) throw new Error('to nie jest kopia z aplikacji Mölkky');
      if (!confirm(`Zastąpić obecne dane kopią (${d.players.length} graczy, ${d.matches.length} meczów, ${d.trainings.length} treningów)?`)) return;
      localStorage.setItem(DB_KEY, JSON.stringify(d)); loadDb(); toast('Zaimportowano'); render();
    } catch (e) { toast('Błąd importu: ' + e.message); }
  };
  r.readAsText(file);
}

/* ================= ZDARZENIA ================= */
document.addEventListener('click', e => {
  const tab = e.target.closest('#tabs button');
  if (tab) return show(tab.dataset.view);
  const el = e.target.closest('[data-a]');
  if (!el || el.type === 'checkbox') return;
  const a = el.dataset.a, d = el.dataset, s = db.lastSetup, ts = db.lastTraining;
  switch (a) {
    // nowy mecz
    case 'format': s.format = +d.v; save(); renderHome(); break;
    case 'bestof': s.bestOf = +d.v; save(); renderHome(); break;
    case 'missrule': s.missRule = d.v; save(); renderHome(); break;
    case 'pick': pickPlayer(d.id); break;
    case 'shuffle': shuffleTeams(); break;
    case 'go': startMatch(); break;
    case 'resume': if (db.current && !db.current.finished) db.current.clockAt = Date.now(); show('game'); break;
    case 'clockreset': resetClock(); toast('Odliczanie od nowa'); break;
    case 'clocksec': db.settings.clockSec = Math.max(10, Math.min(300, db.settings.clockSec + +d.d)); save(); renderSettings(); break;
    // mecz
    case 'pts': submitThrow(+d.v, false); break;
    case 'starter': chooseStarter(d.v === 'r' ? 'r' : +d.v); break;
    case 'miss': submitThrow(0, false); break;
    case 'foul': submitThrow(0, true); break;
    case 'undo': undo(); break;
    case 'leave': show('home'); break;
    case 'gmenu': gameMenu(); break;
    case 'end-save': endMatch(true); break;
    case 'end-drop': if (confirm('Na pewno? Rzuty z tego meczu przepadną.')) endMatch(false); break;
    case 'rematch': rematch(); break;
    case 'close': db.current = null; save(); show('home'); break;
    case 'mute':
      db.settings.tts = !db.settings.tts; save();
      if (!db.settings.tts && window.speechSynthesis) speechSynthesis.cancel();
      el.textContent = db.settings.tts ? '🔊' : '🔇';
      toast(db.settings.tts ? 'Lektor włączony' : 'Lektor wyłączony');
      break;
    // trening
    case 'tplayer': ts.player = d.id; save(); renderTraining(); break;
    case 'tdrill': ts.drill = d.v; save(); renderTraining(); break;
    case 'tdist': ts.dist = +d.v; save(); renderTraining(); break;
    case 'tlen': ts.len = +d.v; save(); renderTraining(); break;
    case 'tgo': startTraining(); break;
    case 'tresume': trainOpen = true; show('training'); break;
    case 'tres': trainResult(d.v); break;
    case 'tundo': trainUndo(); break;
    case 'tleave': trainOpen = false; if (db.training && db.training.finished) db.training = null; save(); show('training'); break;
    case 'tmenu': trainMenu(); break;
    case 'tend-save': endTraining(true); break;
    case 'tend-drop': if (confirm('Na pewno? Rzuty z tej serii przepadną.')) endTraining(false); break;
    case 'tagain': trainAgain(); break;
    case 'tclose': endTraining(false); break;
    // statystyki
    case 'openstats': statsPid = d.id; show('stats'); break;
    case 'stab': statsTab = d.v; renderStats(); break;
    case 'tcell': statsDrill = d.k; statsDist = +d.d; renderStats(); break;
    // ustawienia
    case 'modal-close': closeModal(); break;
    case 'rename': {
      const p = pById(d.id); const n = prompt('Nowa nazwa gracza', p.name);
      if (n && n.trim()) { p.name = n.trim().slice(0, 20); save(); renderSettings(); }
      break;
    }
    case 'delplayer': {
      const p = pById(d.id);
      if (confirm(`Usunąć gracza ${p.name}? Jego mecze i treningi zostaną w historii.`)) {
        db.players = db.players.filter(x => x.id !== d.id);
        s.teams = s.teams.map(t => t.filter(x => x !== d.id));
        save(); renderSettings();
      }
      break;
    }
    case 'export': exportData(); break;
    case 'import': $('#importFile').click(); break;
    case 'wipe':
      if (confirm('Usunąć WSZYSTKICH graczy, mecze, treningi i statystyki? Tego nie da się cofnąć.')) { localStorage.removeItem(DB_KEY); loadDb(); trainOpen = false; render(); toast('Dane usunięte'); }
      break;
  }
});
document.addEventListener('change', e => {
  if (e.target.dataset.a === 'set-tts') { db.settings.tts = e.target.checked; save(); }
  else if (e.target.dataset.a === 'set-clock') { db.settings.clock = e.target.checked; save(); renderSettings(); }
  else if (e.target.id === 'importFile' && e.target.files[0]) importData(e.target.files[0]);
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  if (f.dataset.form !== 'addPlayer') return;
  const p = addPlayer(f.elements.namedItem('pname').value);
  if (!p) return;
  if (view === 'home') pickPlayer(p.id);
  else if (view === 'training') db.lastTraining.player = p.id;
  save(); render();
});
// Klawiatura (na komputerze): mecz – punkty 1..9, 0=10, -=11, ==12, spacja=pudło; trening – 1..4
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 'z' && (e.ctrlKey || e.metaKey)) { if (view === 'game') undo(); else if (view === 'training' && trainOpen) trainUndo(); return; }
  if (view === 'game' && db.current && !db.current.finished) {
    const map = { '0': 10, '-': 11, '=': 12 }, n = map[e.key] || (/^[1-9]$/.test(e.key) ? +e.key : 0);
    if (n) submitThrow(n, false);
    else if (e.key === ' ') { e.preventDefault(); submitThrow(0, false); }
  } else if (view === 'training' && trainOpen && db.training && !db.training.finished) {
    const outs = DRILLS[db.training.drill].outs, i = +e.key - 1;
    if (i >= 0 && i < outs.length) trainResult(outs[i]);
  }
});
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && isFull(view)) wake(true); });

/* ================= START ================= */
loadDb();
if (window.speechSynthesis) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
/* Aktualizacje: aplikacja z ekranu głównego zwykle nie przeładowuje się sama (telefon ją tylko wznawia).
   Przy każdym powrocie do aplikacji sprawdzamy nową wersję; gdy nowy service worker przejmie stronę – przeładowanie. */
if ('serviceWorker' in navigator && location.protocol !== 'file:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return; // pierwsza instalacja – nie przeładowuj
    reloading = true; location.reload();
  });
  navigator.serviceWorker.register('sw.js').then(reg => {
    const check = () => reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    setInterval(check, 30 * 60 * 1000);
  }).catch(() => {});
}
if (db.current && !db.current.finished) show('game');
else if (db.training && !db.training.finished) { trainOpen = true; show('training'); }
else show('home');
