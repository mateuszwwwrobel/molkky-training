'use strict';
/* Statystyki: meczowe (z każdego rzutu) i treningowe (ćwiczenie × odległość). */
let statsPid = null, statsTab = 'match', statsDrill = 'solo', statsDist = 3.5;

function spark(vals, colors, fmtTop) {
  if (vals.length < 2) return '<div class="note">Wykres pojawi się po dwóch zapisanych grach/seriach.</div>';
  const lo = Math.min(...vals), hi = Math.max(...vals), pad = (hi - lo) * 0.15 || 1, W = 300, H = 80;
  const xy = vals.map((v, i) => [i / (vals.length - 1) * (W - 20) + 10, H - 10 - (v - lo + pad) / (hi - lo + 2 * pad) * (H - 20)]);
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
    <polyline fill="none" stroke="#e8b04a" stroke-width="2.5" vector-effect="non-scaling-stroke" points="${xy.map(p => p.join(',')).join(' ')}"/>
    ${xy.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="${colors ? colors[i] : '#e8b04a'}"/>`).join('')}</svg>
    <div class="srange"><small>min ${fmtTop(lo)}</small><small>max ${fmtTop(hi)}</small></div>`;
}
const tile = (v, l, hl) => `<div class="tile ${hl ? 'hl' : ''}"><b>${v}</b><span>${l}</span></div>`;

function playerMatchStats(pid) {
  const s = { matches: 0, won: 0, games: 0, gamesWon: 0, throws: 0, points: 0, misses: 0, fouls: 0,
    wins: 0, overs: 0, outs: 0, timed: 0, time: 0, late: 0, hist: {}, form: [], h2h: {} };
  for (const m of db.matches) {
    const t = m.teams[0].includes(pid) ? 0 : m.teams[1].includes(pid) ? 1 : -1;
    if (t < 0) continue;
    const ms = matchPlayerStats(m, pid);
    s.matches++;
    const won = m.finished && !m.abandoned && m.winner === t;
    if (won) s.won++;
    for (const g of m.games) if (g.winner !== null) { s.games++; if (g.winner === t) s.gamesWon++; }
    for (const k of ['throws', 'points', 'misses', 'fouls', 'timed', 'time', 'late', 'wins', 'overs', 'outs']) s[k] += ms[k];
    for (const [v, c] of Object.entries(ms.hist)) s.hist[v] = (s.hist[v] || 0) + c;
    if (ms.throws) s.form.push({ ppt: ms.ppt, won, m, t });
    if (m.format === 1 && !m.abandoned && m.finished) {
      const opp = m.teams[1 - t][0], h = s.h2h[opp] || (s.h2h[opp] = { w: 0, l: 0 });
      won ? h.w++ : h.l++;
    }
  }
  s.ppt = s.throws ? s.points / s.throws : 0;
  return s;
}

function renderStats() {
  const el = $('#view-stats');
  if (!db.players.length) { el.innerHTML = '<h1>Statystyki</h1><p class="mut">Najpierw dodaj graczy i zagraj mecz albo trening.</p>'; return; }
  if (!pById(statsPid)) statsPid = db.players[0].id;
  el.innerHTML = `<h1>Statystyki</h1>
    <div class="chips" style="margin:.75rem 0">${db.players.map(p => `<button class="chip ${p.id === statsPid ? 'on' : ''}" data-a="openstats" data-id="${p.id}">${esc(p.name)}</button>`).join('')}</div>
    ${seg('stab', statsTab, [['match', '🪵 Mecze'], ['train', '🎯 Trening']])}
    ${statsTab === 'match' ? matchStatsHtml(statsPid) : trainStatsHtml(statsPid)}`;
}

function matchStatsHtml(pid) {
  const s = playerMatchStats(pid);
  if (!s.matches) return '<p class="mut">Brak rozegranych meczów.</p>';
  const hits = s.throws - s.misses;
  const maxH = Math.max(1, ...Object.values(s.hist));
  const big = Object.entries(s.hist).reduce((a, [v, c]) => a + (+v >= 10 ? c : 0), 0);
  const recent = s.form.slice(-10).reverse();
  const h2h = Object.entries(s.h2h).sort((a, b) => (b[1].w + b[1].l) - (a[1].w + a[1].l));
  return `<h2>Wyniki</h2>
    <div class="tiles">
      ${tile(`${s.won}/${s.matches}`, 'mecze W/R', 1)}${tile(pct(s.won, s.matches), 'wygrane mecze')}${tile(`${s.gamesWon}/${s.games}`, 'gry W/R')}
    </div>
    <h2>Rzuty</h2>
    <div class="tiles">
      ${tile(fx(s.ppt, 2), 'pkt na rzut', 1)}${tile(pct(hits, s.throws), 'skuteczność', 1)}${tile(s.throws, 'rzuty')}
      ${tile(s.misses, 'pudła')}${tile(pct(s.misses, s.throws), '% pudeł')}${tile(s.fouls, 'faule')}
      ${tile(big, 'rzuty za 10–12')}${tile(pct(big, s.throws), '% rzutów 10+')}${tile(hits ? fx(s.points / hits, 2) : '–', 'śr. pkt z trafienia')}
      ${tile(s.wins, 'zamknięcia na 50', 1)}${tile(s.overs, 'przekroczenia 50')}${tile(s.outs, '3. pudło (odpadnięcie)')}
    </div>
    ${s.timed ? `<h2>Czas na rzut</h2><div class="tiles">${tile(fx(s.time / s.timed, 0) + ' s', 'śr. czas rzutu', 1)}${tile(s.late, 'rzuty po czasie')}${tile(pct(s.late, s.timed), '% po czasie')}</div>` : ''}
    <h2>Rozkład punktów <small>– ile razy wpadło za rzut</small></h2>
    <div class="hist">${Array.from({ length: 12 }, (_, i) => i + 1).map(v => {
      const c = s.hist[v] || 0;
      return `<div><span style="height:${Math.round(c / maxH * 100)}%"><i>${c || ''}</i></span><b>${v}</b></div>`;
    }).join('')}</div>
    <h2>Forma <small>– pkt na rzut w meczach (zielony = wygrany)</small></h2>
    ${spark(s.form.slice(-20).map(f => f.ppt), s.form.slice(-20).map(f => f.won ? '#2ecc71' : '#e74c3c'), v => fx(v, 2))}
    ${h2h.length ? `<h2>Bilans 1 na 1</h2><div class="list">${h2h.map(([id, h]) => `<div class="it"><div class="grow">vs ${esc(pName(id))}</div><b><span class="res-w">${h.w}</span> : <span class="res-l">${h.l}</span></b></div>`).join('')}</div>` : ''}
    <h2>Ostatnie mecze</h2>
    <div class="list">${recent.map(f => {
      const m = f.m, opp = m.teams[1 - f.t].map(id => esc(pName(id))).join(', ');
      const res = m.abandoned ? '<span class="mut">przerw.</span>' : f.won ? '<span class="res-w">W</span>' : '<span class="res-l">P</span>';
      return `<div class="it">${res}<div class="grow">${m.format} na ${m.format} vs ${opp}<small>${new Date(m.date).toLocaleDateString('pl-PL')} · gry ${gamesWon(m, f.t)}:${gamesWon(m, 1 - f.t)}</small></div><b>${fx(f.ppt, 2)}</b></div>`;
    }).join('')}</div>`;
}

function trainStatsHtml(pid) {
  const all = db.trainings.filter(x => x.player === pid);
  if (!all.length) return '<p class="mut">Brak zapisanych treningów.</p>';
  // tabela: ćwiczenie × odległość → celność (czysto / rzuty)
  const agg = (drill, dist) => {
    const ss = all.filter(x => x.drill === drill && x.dist === dist);
    const r = { n: 0, hit: 0, sess: ss.length };
    for (const x of ss) { const st = sessStats(x); r.n += st.n; r.hit += st.hit; }
    return r;
  };
  const cls = a => a >= 0.6 ? 'good' : a >= 0.3 ? 'mid' : 'bad';
  const table = `<table class="mtx"><tr><th></th>${DISTS.map(d => `<th>${distLabel(d)}</th>`).join('')}</tr>
    ${Object.entries(DRILLS).map(([k, D]) => `<tr><td>${D.icon} ${D.name}</td>${DISTS.map(d => {
      const r = agg(k, d), on = k === statsDrill && d === statsDist;
      return `<td class="cell ${on ? 'on' : ''}" data-a="tcell" data-k="${k}" data-d="${d}">${r.n ? `<b class="${cls(r.hit / r.n)}">${pct(r.hit, r.n)}</b><i>${r.n}</i>` : '<i>–</i>'}</td>`;
    }).join('')}</tr>`).join('')}</table>`;
  const ss = all.filter(x => x.drill === statsDrill && x.dist === statsDist);
  const D = DRILLS[statsDrill];
  let detail = `<p class="mut">Brak serii: ${D.name}, ${distLabel(statsDist)}.</p>`;
  if (ss.length) {
    const tot = { n: 0, hit: 0, dirty: 0, other: 0, miss: 0, best: 0 };
    const accs = ss.map(x => { const st = sessStats(x); for (const k of ['n', 'hit', 'dirty', 'other', 'miss']) tot[k] += st[k]; tot.best = Math.max(tot.best, st.best); return st.acc; });
    const bestSess = Math.max(...ss.filter(x => x.throws.length >= 10).map(x => sessStats(x).acc), 0);
    detail = `<div class="tiles">
      ${tile(pct(tot.hit, tot.n), 'czysto', 1)}${tile(tot.best, 'najlepsza seria', 1)}${tile(bestSess ? pct(bestSess, 1) : '–', 'najlepsza seria 10+')}
      ${D.outs.includes('dirty') ? tile(pct(tot.dirty, tot.n), 'cel + inne') + tile(pct(tot.other, tot.n), 'tylko inne') : ''}${tile(pct(tot.miss, tot.n), 'pudła')}
      ${tile(tot.n, 'rzuty')}${tile(ss.length, 'serie')}${tile(new Date(ss[ss.length - 1].date).toLocaleDateString('pl-PL'), 'ostatnio')}
    </div>
    <h2>Postęp <small>– celność w kolejnych seriach</small></h2>
    ${spark(accs.slice(-20).map(a => a * 100), null, v => Math.round(v) + '%')}
    ${statsDrill === 'finish' ? `<h2>Skuteczność na numer</h2>${finishGrid(ss.flatMap(x => x.throws))}` : ''}`;
  }
  return `<h2>Celność <small>– dotknij pola, by zobaczyć szczegóły</small></h2>${table}
    <h2>${D.icon} ${D.name} · ${distLabel(statsDist)}</h2>${detail}`;
}
