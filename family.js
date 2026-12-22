// Family helpers with no page code, so they can be tested with node:
// one-date changes to a weekly series, "what to bring" lists, drivers, and the morning and Sunday summaries.
(function (root) {
  const pad2 = (n) => String(n).padStart(2, '0');
  const D = /^\d{4}-\d{2}-\d{2}$/, T = /^\d{2}:\d{2}$/;

  /* ---------- one date of a series ---------- */
  // e.ovr = { '2026-12-10': { date, start, end, place, note, drop, pick } } keyed by the series' own date.
  const OVR_KEYS = ['date', 'start', 'end', 'place', 'note', 'drop', 'pick'];
  function cleanOvr(ovr, keep) {
    const out = {};
    if (!ovr || typeof ovr !== 'object') return out;
    for (const [k, v] of Object.entries(ovr)) {
      if (!D.test(k) || !v || typeof v !== 'object') continue;
      const o = {};
      if (D.test(v.date || '') && v.date !== k) o.date = v.date;
      if (T.test(v.start || '')) o.start = v.start;
      if (T.test(v.end || '')) o.end = v.end;
      ['place', 'note', 'drop', 'pick'].forEach((f) => { if (typeof v[f] === 'string' && v[f].trim()) o[f] = v[f].trim().slice(0, 200); });
      if (keep && !keep(k)) continue;
      if (Object.keys(o).length) out[k] = o;
    }
    return out;
  }
  // The event as it happens on one date: the series with that date's changes laid on top.
  function onDate(e, orig) {
    const o = e && e.ovr && e.ovr[orig];
    if (!o) return e;
    const x = Object.assign({}, e);
    OVR_KEYS.forEach((f) => { if (f !== 'date' && f !== 'note' && o[f] != null) x[f] = o[f]; });
    if (o.note) x.notes = [o.note, e.notes].filter(Boolean).join('\n');
    x.changed = true;
    x.orig = orig;
    return x;
  }
  // What changed, in words, for a tag or a note: "Moved to Thu Dec 10, 6pm, at Room 204".
  function describeChange(e, orig, fmt) {
    const o = e && e.ovr && e.ovr[orig];
    if (!o) return '';
    const bits = [];
    if (o.date) bits.push('moved to ' + fmt.day(o.date));
    if (o.start && o.start !== e.start) bits.push((o.date ? '' : 'time ') + fmt.time(o.start) + (o.end ? ' to ' + fmt.time(o.end) : ''));
    else if (o.end && o.end !== e.end) bits.push('ends ' + fmt.time(o.end));
    if (o.place && o.place !== e.place) bits.push('at ' + o.place);
    if (o.drop || o.pick) bits.push('different driver');
    if (o.note) bits.push(o.note);
    const s = bits.join(', ');
    return s ? s[0].toUpperCase() + s.slice(1) : '';
  }

  /* ---------- what to bring ---------- */
  const SUGGEST = [
    [/\b(cml|moems|noetic|amc|mathcounts|olympiad|kangaroo|contest|competition|exam|test|quiz)\b/i, ['Pencils', 'Eraser', 'Calculator (if allowed)', 'Admission ticket', 'Water bottle']],
    [/\b(soccer|football)\b/i, ['Cleats', 'Shin guards', 'Ball', 'Water bottle']],
    [/\b(swim|swimming)\b/i, ['Swimsuit', 'Goggles', 'Towel', 'Swim cap']],
    [/\b(basketball|volleyball|badminton)\b/i, ['Sneakers', 'Water bottle']],
    [/\b(tennis)\b/i, ['Racket', 'Water bottle', 'Hat']],
    [/\b(cricket|baseball|softball)\b/i, ['Bat', 'Glove', 'Water bottle']],
    [/\b(piano|violin|guitar|music|band|orchestra|choir)\b/i, ['Music book', 'Practice log']],
    [/\b(dance|ballet|karate|taekwondo|martial|gymnastics)\b/i, ['Uniform', 'Water bottle']],
    [/\b(field trip|trip)\b/i, ['Permission slip', 'Packed lunch', 'Water bottle']],
    [/\b(rsm|kumon|scholars|class|tutor|tutoring|lesson)\b/i, ['Homework', 'Notebook', 'Pencils']],
    [/\b(dentist|doctor|pediatric|checkup|check-up|appointment)\b/i, ['Insurance card']],
    [/\b(picture day|photo day)\b/i, ['Picture order form']],
  ];
  const CAT = { exam: ['Pencils', 'Eraser', 'Water bottle'], sport: ['Water bottle', 'Snack'], appt: ['Insurance card'], school: ['Permission slip'] };
  function suggestBring(title, cat, have) {
    const out = [];
    const add = (x) => { if (!out.some((y) => y.toLowerCase() === x.toLowerCase())) out.push(x); };
    SUGGEST.forEach(([re, list]) => { if (re.test(title || '')) list.forEach(add); });
    (CAT[cat] || []).forEach(add);
    const got = new Set((have || []).map((x) => x.toLowerCase()));
    return out.filter((x) => !got.has(x.toLowerCase())).slice(0, 8);
  }
  // "calculator, pencils\ncleats" -> ['Calculator', 'Pencils', 'Cleats']
  function parseBring(text) {
    const out = [];
    String(text || '').split(/\r?\n|,|;|•/).forEach((x) => {
      x = x.replace(/^\s*[-*]\s*/, '').trim().replace(/\s+/g, ' ').slice(0, 60);
      if (!x) return;
      x = x[0].toUpperCase() + x.slice(1);
      if (!out.some((y) => y.toLowerCase() === x.toLowerCase())) out.push(x);
    });
    return out.slice(0, 30);
  }
  function cleanBring(a) { return Array.isArray(a) ? parseBring(a.filter((x) => typeof x === 'string').join('\n')) : []; }
  // Ticks are kept per date and only for dates in the last 60 days or later, so the planner does not grow forever.
  function cleanGot(got, bring, today) {
    const out = {};
    if (!got || typeof got !== 'object') return out;
    const min = today ? addDays(today, -60) : '';
    const set = new Set((bring || []).map((x) => x.toLowerCase()));
    for (const [d, a] of Object.entries(got)) {
      if (!D.test(d) || !Array.isArray(a) || d < min) continue;
      const keep = a.filter((x) => typeof x === 'string' && set.has(x.toLowerCase()));
      if (keep.length) out[d] = [...new Set(keep)];
    }
    return out;
  }

  /* ---------- summaries ---------- */
  function addDays(s, n) { const [y, m, d] = s.split('-').map(Number); const x = new Date(y, m - 1, d + n); return x.getFullYear() + '-' + pad2(x.getMonth() + 1) + '-' + pad2(x.getDate()); }
  // One line for one occurrence. it: { title, start, end, kids:[names], place, bring:[...], got:[...], drop, pick, changed }
  function line(it, fmt) {
    const when = it.start ? fmt.time(it.start) + (it.end ? ' to ' + fmt.time(it.end) : '') : 'All day';
    let s = when + ': ' + it.title + (it.kids && it.kids.length ? ' (' + it.kids.join(', ') + ')' : '');
    if (it.place) s += ' at ' + it.place;
    if (it.changed) s += ' [changed' + (it.note ? ': ' + it.note : ' this time') + ']';
    const extra = [];
    const left = (it.bring || []).filter((b) => !(it.got || []).includes(b));
    if (left.length) extra.push('Bring ' + left.join(', '));
    if (it.drop && it.pick && it.drop === it.pick) extra.push(it.drop + ' drives both ways');
    else {
      if (it.drop) extra.push(it.drop + ' drops off');
      if (it.pick) extra.push(it.pick + ' picks up');
    }
    if (extra.length) s += '. ' + extra.join('. ');
    return s;
  }
  // items: [{ date, ...line fields, cat }] already without skipped dates, sorted by date and time.
  // hw: homework due that day or the next, [{ date, text }]; late: homework that is overdue, [text].
  function morning(items, date, fmt, lunch, hw, late) {
    const today = items.filter((x) => x.date === date);
    const L = ['Kids today, ' + fmt.day(date)];
    if (!today.length) L.push('Nothing planned.');
    today.forEach((x) => L.push('- ' + line(x, fmt)));
    (lunch || []).forEach((l) => L.push('Lunch: ' + l));
    const due = (d) => (hw || []).filter((x) => x.date === d).map((x) => x.text).join('; ');
    if (late && late.length) L.push('Homework overdue: ' + late.join('; '));
    if (due(date)) L.push('Homework due today: ' + due(date));
    if (due(addDays(date, 1))) L.push('Homework due tomorrow: ' + due(addDays(date, 1)));
    const big = items.filter((x) => x.date > date && x.date <= addDays(date, 7) && ['exam', 'deadline', 'school', 'break', 'meeting'].includes(x.cat)).slice(0, 4);
    if (big.length) L.push('Coming up: ' + big.map((x) => x.title + ' ' + fmt.short(x.date)).join('; '));
    return L.join('\n');
  }
  function week(items, start, fmt, hw) {
    const end = addDays(start, 6);
    const wk = items.filter((x) => x.date >= start && x.date <= end);
    const L = ['Kids this week, ' + fmt.short(start) + ' to ' + fmt.short(end)];
    const big = wk.filter((x) => ['exam', 'deadline', 'school', 'break', 'meeting'].includes(x.cat));
    if (big.length) L.push('Big ones: ' + big.map((x) => x.title + ' ' + fmt.short(x.date)).join('; '));
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, i), day = wk.filter((x) => x.date === d), due = (hw || []).filter((x) => x.date === d);
      if (!day.length && !due.length) continue;
      L.push('', fmt.day(d));
      day.forEach((x) => L.push('- ' + line(x, fmt)));
      if (due.length) L.push('- Homework due: ' + due.map((x) => x.text).join('; '));
    }
    const open = wk.filter((x) => x.needsDriver && !x.drop && !x.pick).length;
    if (open) L.push('', open + ' drive' + (open > 1 ? 's have' : ' has') + ' no driver yet.');
    if (!wk.length && !(hw || []).length) L.push('Nothing planned.');
    return L.join('\n');
  }
  function driveList(items) {
    const out = [];
    items.forEach((x) => {
      if (x.drop) out.push(x.drop + ' takes ' + (x.kids || []).join(' and ') + ' to ' + x.title);
      if (x.pick) out.push(x.pick + ' picks up' + (x.kids && x.kids.length ? ' ' + x.kids.join(' and ') : '') + ' from ' + x.title);
    });
    return out;
  }
  // When to leave for a pickup: lead minutes before the end time (or one hour after the start).
  function pickupAt(start, end, lead) {
    if (!start) return '';
    const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
    const m = Math.max(0, (end ? toMin(end) : toMin(start) + 60) - (lead || 0));
    return pad2(Math.floor(m / 60) % 24) + ':' + pad2(m % 60);
  }

  const api = { cleanOvr, onDate, describeChange, suggestBring, parseBring, cleanBring, cleanGot, line, morning, week, driveList, pickupAt, addDays };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KPFamily = api;
})(this);
