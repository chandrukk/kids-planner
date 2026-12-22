// Homework and exam scores, with no page code, so they can be tested with node:
// which homework is due when, what a spoken score means, and the numbers and chart behind each score trend.
(function (root) {
  const D = /^\d{4}-\d{2}-\d{2}$/;
  const pad2 = (n) => String(n).padStart(2, '0');
  const pd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const ymd = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const addD = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ymd(d); };
  const realDay = (s) => D.test(s || '') && ymd(pd(s)) === s;
  const days = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
  const str = (v, n) => String(v ?? '').trim().slice(0, n);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- homework ---------- */
  // { id, kid, title, subject, due, rep: null | { days: [0-6], until }, done: [dates], note }
  // "due" is the due date, or the first one when it repeats. "done" holds the due dates that were ticked off.
  function cleanHomework(a) {
    return (Array.isArray(a) ? a : []).filter((h) => h && typeof h === 'object' && h.id && realDay(h.due)).map((h) => {
      const dd = h.rep && Array.isArray(h.rep.days) ? [...new Set(h.rep.days.map(Number).filter((x) => x >= 0 && x < 7))] : [];
      return {
        id: String(h.id), kid: String(h.kid ?? ''), title: str(h.title, 120) || 'Homework', subject: str(h.subject, 60), due: h.due,
        rep: dd.length ? { days: dd, until: realDay(h.rep.until) ? h.rep.until : '' } : null,
        done: [...new Set((Array.isArray(h.done) ? h.done : []).filter(realDay))].sort(), note: str(h.note, 500)
      };
    });
  }
  // Due dates of one homework between two dates. off(h, date) says when a weekly one is skipped (no class that day).
  function dueDates(h, from, to, off) {
    if (!h.rep) return h.due >= from && h.due <= to ? [h.due] : [];
    const out = [], end = h.rep.until && h.rep.until < to ? h.rep.until : to;
    for (let d = h.due > from ? h.due : from; d <= end; d = addD(d, 1)) if (h.rep.days.includes(pd(d).getDay()) && !(off && off(h, d))) out.push(d);
    return out;
  }
  const isDone = (h, d) => h.done.includes(d);
  const byDue = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.h.title.localeCompare(b.h.title));
  function homeworkOn(list, from, to, off) {
    return list.flatMap((h) => dueDates(h, from, to, off).map((date) => ({ h, date, done: isDone(h, date) }))).sort(byDue);
  }
  // Weekly homework that was never ticked stops showing as overdue after two weeks; one-time homework stays until it's done.
  function overdue(list, today, off) {
    return list.flatMap((h) => dueDates(h, h.rep ? addD(today, -14) : h.due, addD(today, -1), off).filter((d) => !isDone(h, d)).map((date) => ({ h, date, done: false }))).sort(byDue);
  }
  function groups(list, today, off) {
    const g = { overdue: overdue(list, today, off), today: [], tomorrow: [], week: [], later: [], done: [] };
    const tm = addD(today, 1), wk = addD(today, 7);
    list.forEach((h) => {
      const open = dueDates(h, today, h.rep ? addD(today, 35) : h.due, off).filter((d) => !isDone(h, d));
      // Weekly homework shows this week's dates, or else just the next one.
      (h.rep ? open.filter((d, i) => d <= wk || i === 0) : open).forEach((date) => {
        g[date === today ? 'today' : date === tm ? 'tomorrow' : date <= wk ? 'week' : 'later'].push({ h, date, done: false });
      });
      h.done.filter((d) => d >= addD(today, -14)).forEach((date) => g.done.push({ h, date, done: true }));
    });
    ['today', 'tomorrow', 'week', 'later', 'done'].forEach((k) => g[k].sort(byDue));
    g.done.reverse();
    return g;
  }
  const SUBJECTS = ['Math', 'Reading', 'Writing', 'Spelling', 'Science', 'Social Studies', 'ELA', 'Spanish', 'Music', 'Art'];
  const isHomework = (t) => /\b(home ?works?|assignments?|worksheets?|work ?sheets?)\b/i.test(t) || (/\b(project|report|essay|reading log|packet)\b/i.test(t) && /\bdue\b/i.test(t));
  const homeworkTitle = (t) => { const s = String(t || '').replace(/\b(is |are )?due\b/ig, ' ').replace(/\s+/g, ' ').trim(); return s ? s[0].toUpperCase() + s.slice(1) : 'Homework'; };
  const subjectIn = (t) => SUBJECTS.find((s) => new RegExp('\\b' + s + '\\b', 'i').test(t || '')) || '';

  /* ---------- scores ---------- */
  // { id, kid, exam, label, date, score: number | null, max: number | null, note, ev }
  // "exam" is what the trend is grouped by (CML, MOEMS, RSM). ev is "event id|date" when it came from an exam in the planner.
  const num = (v) => { if (v === '' || v == null || typeof v === 'boolean') return null; const n = Number(String(v).trim().replace(',', '.')); return Number.isFinite(n) && n >= 0 && n < 1e6 ? n : null; };
  function cleanScores(a) {
    return (Array.isArray(a) ? a : []).filter((s) => s && typeof s === 'object' && s.id && realDay(s.date) && str(s.exam, 60)).map((s) => {
      const max = num(s.max);
      return { id: String(s.id), kid: String(s.kid ?? ''), exam: str(s.exam, 60), label: str(s.label, 60), date: s.date, score: num(s.score), max: max > 0 ? max : null, note: str(s.note, 500), ev: typeof s.ev === 'string' ? s.ev : '' };
    });
  }
  // "CML contest round 2" -> { exam: 'CML', label: 'Round 2' }
  function examOf(title) {
    let t = String(title || '').trim(), label = '';
    t = t.replace(/[\s,;:(-]*\b(round|contest|test|exam|quiz|meet|level)\s*#?\s*(\d+|[ivx]+)\b\)?/i, (m, w, n) => { label = w[0].toUpperCase() + w.slice(1).toLowerCase() + ' ' + n.toUpperCase(); return ' '; });
    const known = t.match(/\b(cml|moems|noetic|amc ?(?:8|10|12)|amc|mathcounts|math kangaroo|kangaroo)\b/i);
    if (known) t = /^(cml|moems|amc)/i.test(known[1]) ? known[1].toUpperCase().replace(/^AMC ?(\d+)$/, 'AMC $1') : known[1].replace(/\b[a-z]/g, (c) => c.toUpperCase());
    else t = t.replace(/\b(contest|exam|competition)\b/ig, ' ').replace(/\s+/g, ' ').replace(/^[\s,;:-]+|[\s,;:-]+$/g, '');
    return { exam: t || String(title || '').trim() || 'Test', label };
  }
  // "Boo got 24 out of 30 on CML" -> { score: 24, max: 30, rest: 'Boo on CML' }. Null when no score was said.
  function scoreFrom(text) {
    const t = String(text || ''), N = '(\\d+(?:\\.\\d+)?)', verb = /\b(got|gets|scored|scores?|received|earned|made)\b/i;
    let m = t.match(new RegExp(N + '\\s*out of\\s*(?:a\\s+)?' + N, 'i')), score, max;
    if (m) { score = +m[1]; max = +m[2]; } else if (verb.test(t) && (m = t.match(new RegExp(N + '\\s*(?:%|percent\\b)', 'i')))) { score = +m[1]; max = 100; }
    else if ((m = t.match(new RegExp('\\b(?:got|scored|score(?: of| is| was)?|received|earned)\\s+(?:an?\\s+)?' + N + '\\s*/\\s*' + N, 'i')))) { score = +m[1]; max = +m[2]; } else return null;
    if (!(max > 0)) return null;
    const rest = t.replace(m[0], ' ').replace(new RegExp(verb.source, 'ig'), ' ').replace(/\s+/g, ' ').trim();
    return { score, max, rest };
  }
  // A result is about the past, so "Friday" or "December 5" means the last one, not the next one.
  function pastDate(d, today) {
    if (d <= today) return d;
    if (days(today, d) <= 7) return addD(d, -7);
    const y = (+d.slice(0, 4) - 1) + d.slice(4);
    return realDay(y) && y <= today ? y : today;
  }
  const key = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '');
  // One group per kid and test, newest test first. Results inside go from oldest to newest.
  function trends(scores) {
    const m = new Map();
    scores.forEach((s, i) => { const k = s.kid + '|' + (key(s.exam) || s.exam); if (!m.has(k)) m.set(k, { kid: s.kid, exam: s.exam, rows: [] }); m.get(k).rows.push([s, i]); });
    const out = [...m.values()];
    out.forEach((g) => { g.rows = g.rows.sort((a, b) => (a[0].date < b[0].date ? -1 : a[0].date > b[0].date ? 1 : a[1] - b[1])).map((x) => x[0]); g.exam = g.rows[g.rows.length - 1].exam; Object.assign(g, stats(g.rows)); });
    return out.sort((a, b) => (a.rows[a.rows.length - 1].date < b.rows[b.rows.length - 1].date ? 1 : -1));
  }
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  // Tests out of different totals are compared as percentages. Without any total, the plain score is used.
  function stats(rows) {
    const scored = rows.filter((r) => r.score != null), pct = scored.some((r) => r.max);
    const used = pct ? scored.filter((r) => r.max) : scored;
    const pts = used.map((r) => ({ r, date: r.date, v: pct ? (r.score / r.max) * 100 : r.score })), v = pts.map((p) => p.v), n = v.length;
    const s = { pct, pts, left: scored.length - used.length };
    if (n) { s.latest = v[n - 1]; s.average = avg(v); s.best = Math.max(...v); }
    if (n > 1) s.change = v[n - 1] - v[n - 2];
    if (n >= 5) { s.recent = avg(v.slice(-3)); s.earlier = avg(v.slice(0, -3)); }
    return s;
  }
  const r1 = (x) => String(Math.round(x * 10) / 10);
  const show = (v, pct) => (pct ? Math.round(v) + '%' : r1(v));
  // The trend in words, so the chart is never the only way to read it.
  function words(g) {
    const n = g.pts.length, u = g.pct ? (x) => { const k = Math.round(Math.abs(x)); return k + (k === 1 ? ' point' : ' points'); } : (x) => r1(Math.abs(x));
    if (!n) return 'No scores yet, just notes.';
    if (n === 1) return 'First result. Add the next one to see the trend.';
    const same = (x) => (g.pct ? Math.round(x) : Math.round(x * 10)) === 0;
    let s = same(g.change) ? 'Same as last time.' : (g.change > 0 ? 'Up ' : 'Down ') + u(g.change) + ' from last time.';
    if (g.recent != null) s += ' The last 3 average ' + show(g.recent, g.pct) + ', the ones before ' + show(g.earlier, g.pct) + '.';
    return s;
  }
  function niceTicks(lo, hi) {
    if (hi === lo) { lo = Math.max(0, lo - 1); hi += 1; }
    const raw = (hi - lo) / 3, p = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 5, 10].find((k) => k * p >= raw) * p;
    const a = Math.floor(lo / step) * step, out = [];
    for (let i = 0; a + i * step < hi + step * 0.999; i++) out.push(+(a + i * step).toPrecision(12));
    return out;
  }
  // A line of one kid's results in one test. Dots sit at their real dates. o: { color, label, date(d) }
  function chart(g, o) {
    const W = 340, H = 150, L = 38, R = 14, T = 12, B = 24, P = g.pts;
    if (P.length < 2) return '';
    const vs = P.map((p) => p.v), ticks = g.pct ? [0, 50, 100] : niceTicks(Math.min(...vs), Math.max(...vs));
    const lo = ticks[0], hi = Math.max(ticks[ticks.length - 1], ...vs);
    const d0 = P[0].date, span = days(d0, P[P.length - 1].date);
    const x = (p, i) => L + 6 + (W - L - R - 6) * (span ? days(d0, p.date) / span : i / (P.length - 1)), y = (v) => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
    const f = (n) => n.toFixed(1), xy = P.map((p, i) => [x(p, i), y(p.v)]), last = P.length - 1;
    return `<svg class="trend" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label)}" data-n="${P.length}">` +
      ticks.map((t) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${f(y(t))}" y2="${f(y(t))}"/><text class="ax" x="${L - 6}" y="${f(y(t) + 4)}" text-anchor="end">${g.pct ? t + '%' : r1(t)}</text>`).join('') +
      `<text class="ax" x="${f(xy[0][0])}" y="${H - 6}" text-anchor="start">${esc(o.date(d0))}</text>` + (span ? `<text class="ax" x="${W - R}" y="${H - 6}" text-anchor="end">${esc(o.date(P[last].date))}</text>` : '') +
      `<line class="cross" x1="${f(xy[last][0])}" x2="${f(xy[last][0])}" y1="${T}" y2="${H - B}"/>` +
      `<polyline points="${xy.map((q) => f(q[0]) + ',' + f(q[1])).join(' ')}" fill="none" stroke="${esc(o.color)}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` +
      xy.map((q, i) => `<circle cx="${f(q[0])}" cy="${f(q[1])}" r="${i === last ? 6 : 4.5}" fill="${esc(o.color)}" data-pt="${i}"/>`).join('') + '</svg>';
  }

  const api = { cleanHomework, dueDates, isDone, homeworkOn, overdue, groups, SUBJECTS, isHomework, homeworkTitle, subjectIn, num, cleanScores, examOf, scoreFrom, pastDate, trends, stats, words, show, niceTicks, chart, key };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KPStudy = api;
})(this);
