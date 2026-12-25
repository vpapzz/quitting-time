// Difficulty tuner for Quitting Time. Plays every shift with a look-ahead bot and picks the scramble whose
// win rate is closest to the target curve, then prints the TUNE / TUNE_DAILY strings for index.html.
//   node tools/tune.js make            tune everything (writes tools/tune.json)
//   node tools/tune.js check 1-100     win rates of what is in index.html right now
// Needs Playwright (PLAYWRIGHT=path to the module, or installed normally). QT_FILE overrides the page to test.
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const PAGE = require('url').pathToFileURL(path.resolve(process.env.QT_FILE || path.join(__dirname, '../index.html'))).href;
const LEVELS = 300, DAILIES = 88, WORKERS = +process.env.WORKERS || 8;

// Target win rate for the bot with no boosters, no undo and no second chances. People have all three.
function target(L) {
  let t = L <= 5 ? 1 : L <= 15 ? .97 : L <= 30 ? .95 - (L - 15) * .012 : L <= 60 ? .77 - (L - 30) * .006 : Math.max(.45, .59 - (L - 60) * .0035);
  if (L > 15) t += [-.2, .12, .06, .04, 0, -.06, 0, -.04, -.08, .02][L % 10];   // reviews bite, the shift after is a breather
  return Math.min(1, t);
}

function installBot() {
  // Sees only what a player sees: the board, and up to 4 shuttles (fewer once they are hidden).
  window.skill = (L, D, rnd, seed, tune) => {
    const lv = tune ? genLevel(L, seed, tune) : genLevel(L), R = lv.rows, C = lv.cols, seq = lv.seq, B = lv.B, see = Math.min(4, fogFrom(L));
    const clone = s => ({ g: s.g.map(r => r.slice()), bi: s.bi, bench: s.bench.slice(), taps: s.taps, full: s.full });
    const put = (s, col, lim) => {   // teams always move in threes, so one entry = one team
      if (s.bi < lim && seq[s.bi] === col) { s.bi++; while (s.bi < lim && s.bench.includes(seq[s.bi])) { s.bench.splice(s.bench.indexOf(seq[s.bi]), 1); s.bi++; } }
      else s.bench.push(col);
      if (s.bench.length * 3 === B) s.full++;
      return s.bench.length * 3 <= B;
    };
    const go = (s, r, c, lim) => { const h = s.g[r][c]; if (!h) return true; const pp = partnerIn(s.g, h); s.g[r][c] = null; for (let k = 0; k < h.n / 3; k++) if (!put(s, h.color, lim)) return false; return pp ? go(s, pp[0], pp[1], lim) : true; };
    const tapS = (s, r, c, lim) => { if (!go(s, r, c, lim)) return false; s.taps++; for (let a = 0; a < R; a++) for (let d = 0; d < C; d++) { const h = s.g[a][d]; if (h && h.fuse && h.fuse <= s.taps && !go(s, a, d, lim)) return false; } return true; };
    const moves = s => { const acc = access(s.g, R, C), m = []; for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const h = s.g[r][c]; if (h && acc[r][c] && !(h.lock && h.lock > s.taps)) m.push([r, c]); } return m; };
    const search = (s, d, lim) => { if (d === 0 || s.bi >= lim) return s.bench.length * -10 + s.bi * 6 + moves(s).length * .6; let best = -1e9; for (const [r, c] of moves(s)) { const n = clone(s); if (tapS(n, r, c, lim)) best = Math.max(best, search(n, d - 1, lim)); } return best; };
    const s = { g: lv.grid.map(r => r.map(h => h && { ...h })), bi: 0, bench: [], taps: 0, full: 0 };
    for (;;) {
      const m = moves(s);
      if (!m.length) return s.g.flat().some(Boolean) ? 0 : s.full === 0 ? 3 : s.full <= 3 ? 2 : 1;
      const lim = Math.min(seq.length, s.bi + see); let best = -1e18, mv = null;
      for (const [r, c] of m) { const n = clone(s), ok = tapS(n, r, c, lim), v = (ok ? search(n, D - 1, lim) : -1e8) + rnd() * 4; if (v > best) { best = v; mv = [r, c]; } }
      if (!tapS(s, mv[0], mv[1], seq.length)) return 0;
    }
  };
  window.trial = (L, seed, tune, D, N) => { const rnd = mulberry32(L * 31 + (seed || 3)); let w = 0, st = 0; for (let i = 0; i < N; i++) { const x = skill(L, D, rnd, seed, tune); if (x) { w++; st += x; } } return [w / N, w ? st / w : 0]; };
}

(async () => {
  const b = await chromium.launch(), pages = [];
  for (let i = 0; i < WORKERS; i++) { const p = await b.newPage(); await p.addInitScript(() => { window.requestAnimationFrame = () => 0; }); await p.goto(PAGE); await p.evaluate(installBot); pages.push(p); }
  const pool = async (jobs, fn) => { const out = []; let i = 0; await Promise.all(pages.map(async p => { while (i < jobs.length) { const k = i++; out[k] = await fn(p, jobs[k]); } })); return out; };
  if (process.argv[2] === 'check') {
    const [a, z] = (process.argv[3] || '1-60').split('-').map(Number), Ls = Array.from({ length: z - a + 1 }, (_, i) => a + i);
    const r = await pool(Ls, (p, L) => p.evaluate(L => [trial(L, null, null, 1, 40), trial(L, null, null, 2, 40)], L));
    console.log('shift: casual bot / thoughtful bot / its average stars');
    Ls.forEach((L, i) => process.stdout.write(`${L}: ${Math.round(r[i][0][0] * 100)}/${Math.round(r[i][1][0] * 100)}% ${r[i][1][1].toFixed(1)}*${(i + 1) % 6 ? '   ' : '\n'}`));
  } else {
    const jobs = [...Array.from({ length: LEVELS }, (_, i) => ({ L: i + 1, seed: null, t: target(i + 1) })), ...Array.from({ length: DAILIES }, (_, k) => ({ L: 14 + (k * 7) % 22, seed: k * 104729 + 7, t: .7 }))];
    const only = process.env.ONLY && process.env.ONLY.split(',').map(Number), all = jobs.slice(), old = only && JSON.parse(fs.readFileSync(path.join(__dirname, 'tune.json'), 'utf8'));
    if (only) jobs.splice(0, jobs.length, ...only.map(L => all[L - 1]));   // ONLY=79,90 re-tunes just those shifts
    let res = await pool(jobs, (p, j) => p.evaluate(({ L, seed, t }) => {
      let best = null;
      const hunt = () => { for (const [from, to] of [[0, 10], [10, 22], [22, 36]]) {   // widen the search only if nothing close turned up
        const c = [];
        for (let s = 0; s < 10; s++) for (let v = from; v < to; v++) {
          const w = trial(L, seed, [s, v], 2, 10)[0], casual = L <= 15 ? trial(L, seed, [s, v], 1, 10)[0] : 0;
          const err = Math.abs(w - t) + (L <= 15 ? Math.abs(casual - Math.max(.55, 1.05 - L * .035)) : 0);
          c.push({ s, v, err: err - s * .004 });   // on a tie, prefer the more scrambled one
        }
        c.sort((a, b) => a.err - b.err);
        for (const x of c.slice(0, 6)) { const w = trial(L, seed, [x.s, x.v], 2, 50)[0], e = Math.abs(w - t) + (L <= 15 ? Math.max(0, x.err) * .5 : 0); if (!best || e < best.e) best = { e, w, s: x.s, v: x.v }; }
        if (Math.abs(best.w - t) < .09) break;
      } };
      hunt();
      if (seed == null && best.w < t - .12) {   // hopeless board: deal it again and keep whichever is closer
        const old = best, had = REROLL.has(L); had ? REROLL.delete(L) : REROLL.add(L); best = null; hunt();
        if (old.e <= best.e) { best = old; had ? REROLL.add(L) : REROLL.delete(L); }
      }
      best.re = REROLL.has(L);
      return best;
    }, j));
    if (only) {
      res.forEach((r, i) => console.log(`${only[i]}: ${Math.round(r.w * 100)}% (want ${Math.round(jobs[i].t * 100)}%)${r.re ? ' new board' : ''}`));
      const cs = old.TUNE.match(/../g), re = new Set(old.REROLL || []);
      res.forEach((r, i) => { cs[only[i] - 1] = `${r.s}${r.v.toString(36)}`; r.re ? re.add(only[i]) : re.delete(only[i]); });
      fs.writeFileSync(path.join(__dirname, 'tune.json'), JSON.stringify({ TUNE: cs.join(''), TUNE_DAILY: old.TUNE_DAILY, REROLL: [...re] }, null, 1)); await b.close(); return;
    }
    const str = a => a.map(x => `${x.s}${x.v.toString(36)}`).join('');
    fs.writeFileSync(path.join(__dirname, 'tune.json'), JSON.stringify({ TUNE: str(res.slice(0, LEVELS)), TUNE_DAILY: str(res.slice(LEVELS)), REROLL: res.slice(0, LEVELS).flatMap((r, i) => r.re ? [i + 1] : []) }, null, 1));
    const worst = res.map((r, i) => [i + 1, +r.w.toFixed(2), +jobs[i].t.toFixed(2)]).filter(x => Math.abs(x[1] - x[2]) > .12);
    console.log('tuned', res.length, 'mean miss', (res.reduce((a, r, i) => a + Math.abs(r.w - jobs[i].t), 0) / res.length).toFixed(3), 'off by >12 points:', JSON.stringify(worst));
  }
  await b.close();
})();
