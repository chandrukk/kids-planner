/* Voice entry: turns a spoken sentence into draft events, using simple rules (no AI, nothing leaves the phone).
   parse(text, {kids, programs, today}) returns [{kids, title, cat, program, date, start, end, rep, heard, missing}].
   Example: "Boo has a class today 6:30 to 8:30" or "Boo has RSM every Wednesday from 5 to 7". */
(function (root) {
  const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  const MRE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  const DRE = '(sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)day';
  const WORDNUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, thirty: 30, 'forty five': 45, 'forty-five': 45, twenty: 20 };
  const ORD = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20, 'twenty first': 21, 'twenty second': 22, 'twenty third': 23, 'twenty fourth': 24, 'twenty fifth': 25, 'twenty sixth': 26, 'twenty seventh': 27, 'twenty eighth': 28, 'twenty ninth': 29, thirtieth: 30, 'thirty first': 31 };
  const pad2 = (n) => String(n).padStart(2, '0');
  const ymd = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const pd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addD = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ymd(d); };
  const dow = (s) => pd(s).getDay();
  const monIdx = (s) => MONTHS.findIndex((m) => m.startsWith(s.toLowerCase().slice(0, 3)));
  const dayIdx = (s) => DAYS.findIndex((d) => d.startsWith(s.toLowerCase().slice(0, 3)));
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const realDate = (y, m, d) => { const x = new Date(y, m, d); return x.getFullYear() === y && x.getMonth() === m && x.getDate() === d ? ymd(x) : ''; };
  const nextDow = (from, d, strict) => { let s = from, i = 0; if (strict) s = addD(s, 1); while (dow(s) !== d && i < 7) { s = addD(s, 1); i++; } return s; };
  const monday = (s) => addD(s, -((dow(s) + 6) % 7));

  function yearFor(mi, day, today) {
    const t = pd(today); let y = t.getFullYear();
    // A date more than about 2 months ago means next year (say "January 5" in December).
    if (new Date(y, mi, day) < new Date(t.getFullYear(), t.getMonth() - 2, t.getDate())) y++;
    return y;
  }

  function normalize(t) {
    let s = ' ' + String(t || '').toLowerCase() + ' ';
    s = s.replace(/[’‘]/g, "'").replace(/[“”"]/g, ' ');
    s = s.replace(/\bp\.\s?m\.?/g, 'pm').replace(/\ba\.\s?m\.?/g, 'am');
    s = s.replace(/(\d)\s*(pm|am)\b/g, '$1 $2');
    s = s.replace(/\bo'?\s?clock\b/g, '');
    s = s.replace(/\bnoon\b/g, '12 pm').replace(/\bmidday\b/g, '12 pm');
    for (const [w, n] of Object.entries(ORD).sort((a, b) => b[0].length - a[0].length)) s = s.replace(new RegExp('\\b' + w + '\\b', 'g'), n + 'th');
    // "first kid" / "second kid" was just turned into 1th/2th: keep those as words for kid matching.
    s = s.replace(/\b(1|2)th (kid|child|one|son|daughter)\b/g, (m, n, w) => (n === '1' ? 'first ' : 'second ') + w);
    for (const [w, n] of Object.entries(WORDNUM).sort((a, b) => b[0].length - a[0].length)) s = s.replace(new RegExp('\\b' + w + '\\b', 'g'), String(n));
    s = s.replace(/\b(\d{1,2}) (\d{2})\b(?! ?(?:weeks?|sessions?|classes|times|lessons))/g, (m, h, mi) => (+h <= 12 && +mi < 60 && /^(00|05|10|15|20|25|30|35|40|45|50|55)$/.test(mi) ? h + ':' + mi : m));
    s = s.replace(/\bhalf past (\d{1,2})\b/g, '$1:30').replace(/\bquarter past (\d{1,2})\b/g, '$1:15');
    s = s.replace(/\bquarter to (\d{1,2})\b/g, (m, h) => (((+h + 10) % 12) + 1) + ':45');
    s = s.replace(/\b(\d{1,2})\.(\d{2})\b/g, '$1:$2');
    // Speech often writes "to" as "2" or "too" between two times.
    s = s.replace(/(\d(?::\d\d)?(?: ?[ap]m)?)\s+(?:2|too|two)\s+(\d{1,2}(?::\d\d)?(?: ?[ap]m)?)/g, '$1 to $2');
    s = s.replace(/\b(\d{3,4})\b(?= ?(?:am|pm|to|till|until|-|–))/g, (m) => { const h = m.slice(0, -2), mi = m.slice(-2); return +h <= 12 && +mi < 60 ? h + ':' + mi : m; });
    s = s.replace(/(?<=\b(?:at|from|to|till|until) )(\d{3,4})\b/g, (m) => { const h = m.slice(0, -2), mi = m.slice(-2); return +h <= 12 && +mi < 60 ? h + ':' + mi : m; });
    return s.replace(/\s+/g, ' ');
  }

  // Names as they sound, so dictation spellings still match: "Boo Boo", "Booboo", "Bubu" and "Bobo" all give "bubu".
  function soundKey(w) {
    let s = String(w || '').toLowerCase().replace(/[^a-z]/g, '');
    s = s.replace(/ph/g, 'f').replace(/ck|q|c(?=[aou]|$)/g, 'k').replace(/c/g, 's').replace(/z/g, 's').replace(/x/g, 'ks')
      .replace(/(?:oo|ou|ow|o|u)+/g, 'u').replace(/(?:ee|ea|ie|ey|y|i|e)+/g, 'i').replace(/h$/g, '').replace(/([a-z])\1+/g, '$1');
    return s;
  }
  const namesOf = (k) => [k.name, ...(Array.isArray(k.aliases) ? k.aliases : String(k.aliases || '').split(','))].map((x) => String(x || '').toLowerCase().trim()).filter(Boolean);
  // When no name matched as written, look for 1 to 3 words that sound like a kid's name or nickname.
  function soundKids(st, kids) {
    const keys = [];
    kids.forEach((k) => namesOf(k).forEach((n) => { const key = soundKey(n); if (key.length >= 2) keys.push([key, k.id]); }));
    const words = st.s.split(/\s+/), found = [];
    for (let len = 3; len >= 1; len--) {
      for (let i = 0; i + len <= words.length; i++) {
        const chunk = words.slice(i, i + len); if (chunk.some((w) => !/[a-z]/.test(w) || w === '|')) continue;
        const key = soundKey(chunk.join('')); const hit = keys.find(([k]) => k === key);
        if (hit && key.length >= 2) { if (!found.includes(hit[1])) found.push(hit[1]); for (let j = i; j < i + len; j++) words[j] = '|'; }
      }
    }
    st.s = words.join(' ');
    return found;
  }

  function kidMatchers(kids) {
    const out = [];
    kids.forEach((k) => {
      const all = namesOf(k); const name = all[0];
      if (!name) return;
      const words = name.split(/[\s-]+/).filter(Boolean);
      const pats = [words.map(reEsc).join('[\\s-]*'), ...all.slice(1).map((n) => n.split(/[\s-]+/).map(reEsc).join('[\\s-]*'))];
      // "Boo Boo" can also be heard as "Boo"; only when no other kid starts the same way.
      if (words.length > 1 && words[0].length >= 3 && !kids.some((o) => o !== k && String(o.name || '').toLowerCase().startsWith(words[0]))) pats.push(reEsc(words[0]));
      out.push({ id: k.id, re: new RegExp("\\b(?:" + pats.join('|') + ")(?:'s|s')?\\b", 'g') });
    });
    return out;
  }

  // Remove a match from the working string so it doesn't end up in the title.
  function cut(state, re, fn) {
    state.s = state.s.replace(re, function () { const r = fn.apply(null, arguments); return r === false ? arguments[0] : ' | '; });
  }

  function hm(h, mi, ap) { h = +h; mi = +(mi || 0); if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0; return pad2(h) + ':' + pad2(mi); }
  const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const fromMin = (m) => pad2(Math.floor(m / 60) % 24) + ':' + pad2(m % 60);
  // No am/pm said: kids' activities are daytime, so 1 to 7 means afternoon and 8 to 11 means morning.
  const guessAp = (h) => (+h >= 1 && +h <= 7) || +h === 12 ? 'pm' : 'am';

  function parseClause(raw, ctx) {
    const st = { s: normalize(raw) };
    const out = { heard: raw.trim(), kids: [], title: '', cat: '', program: '', date: '', start: '', end: '', rep: null, place: '' };
    const today = ctx.today;
    let base = '', fixedDate = '', days = [], recurring = false, interval = 1, until = '', count = 0, months = 0;

    // Kids
    if (/\b(both|all) (?:of )?(?:the )?(?:kids|children|of them)\b|\bboth\b|\beveryone\b|\bthe kids\b/.test(st.s)) { out.kids = ctx.kids.map((k) => k.id); cut(st, /\b(?:both|all) (?:of )?(?:the )?(?:kids|children|of them)\b|\bboth\b|\beveryone\b|\bthe kids\b/g, () => true); }
    kidMatchers(ctx.kids).forEach((m) => { if (m.re.test(st.s)) { if (!out.kids.includes(m.id)) out.kids.push(m.id); } m.re.lastIndex = 0; cut(st, m.re, () => true); });
    if (!out.kids.length) soundKids(st, ctx.kids).forEach((id) => out.kids.push(id));
    cut(st, /\b(first|second|older|elder|younger|big|little) (kid|child|one|son|daughter)\b/g, (m, w) => { const i = /first|older|elder|big/.test(w) ? 0 : 1; const k = ctx.kids[i]; if (k && !out.kids.includes(k.id)) out.kids.push(k.id); return true; });

    // Programs (like RSM): match the full name or its first word
    for (const p of ctx.programs || []) {
      const n = String(p.name || '').toLowerCase().trim(); if (!n) continue;
      const first = n.split(/\s+/)[0];
      const fw = first.replace(/[^a-z0-9]+$/, '').replace(/s$/, '');
      const re = new RegExp('\\b(' + reEsc(n) + (fw.length >= 3 && first !== n ? '|' + reEsc(fw) + 's?' : '') + ')\\b');
      const m = st.s.match(re);
      if (m) { out.program = p.id; break; }
    }

    // Recurrence words
    if (/\bevery other\b|\bevery (?:2|second) weeks?\b|\bbiweekly\b|\bfortnightly\b/.test(st.s)) { recurring = true; interval = 2; }
    const ev = st.s.match(/\bevery (\d) weeks\b/); if (ev && +ev[1] > 1 && +ev[1] <= 4) { recurring = true; interval = +ev[1]; }
    cut(st, /\bevery other week\b|\bevery other\b|\bevery (?:\d|second) weeks?\b|\bbiweekly\b|\bfortnightly\b/g, () => true);
    if (/\b(every|each|weekly|every week|once a week|twice a week)\b/.test(st.s)) recurring = true;
    cut(st, /\b(?:once|twice) a week\b|\bevery week\b|\bweekly\b|\bevery\b|\beach\b/g, () => true);
    // "for the next one year", "for a year", "for 6 months": the series ends then
    cut(st, /\b(?:for )?(?:the )?(?:next |coming )?(a|an|\d{1,2}) (years?|months?)\b/g, (m, n, u) => { const k = /^an?$/.test(n) ? 1 : +n; if (!k) return false; months = /^y/.test(u) ? k * 12 : k; recurring = true; return true; });
    cut(st, /\b(?:for )?(?:the )?(?:whole|rest of the|full) (?:school )?year\b/g, () => { const t = pd(today); until = (t.getMonth() >= 6 ? t.getFullYear() + 1 : t.getFullYear()) + '-06-30'; recurring = true; return true; });
    // Talk that isn't part of the event: "could you add it", "it's kind of"
    cut(st, /\b(?:could|can|would|will) you\b[^|]*/g, () => true);
    cut(st, /\b(?:it'?s |it is )?(?:kind of|sort of)\b|\b(?:a )?recurring(?: things?| events?| class)?\b|\brepeating\b|\bthings?\b|\bupdates?\b/g, () => true);
    // "for 10 weeks", "10 sessions"
    cut(st, /\b(?:for )?(?:the next )?(\d{1,3}) (weeks|sessions|classes|lessons|times)\b/g, (m, n) => { count = +n; recurring = true; return true; });

    // Until / starting dates
    const dateRe = '(?:' + MRE + '\\.? (\\d{1,2})(?:st|nd|rd|th)?(?:,? (20\\d\\d))?|(\\d{1,2})(?:st|nd|rd|th)? (?:of )?' + MRE + '(?:,? (20\\d\\d))?|(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?)';
    const readDate = (a) => {
      // a: [monthWord, day, year, day2, monthWord2, year2, mm, dd, yy]
      let mi, d, y;
      if (a[0]) { mi = monIdx(a[0]); d = +a[1]; y = a[2] ? +a[2] : 0; }
      else if (a[4]) { mi = monIdx(a[4]); d = +a[3]; y = a[5] ? +a[5] : 0; }
      else if (a[6]) { mi = +a[6] - 1; d = +a[7]; y = a[8] ? (+a[8] < 100 ? 2000 + +a[8] : +a[8]) : 0; }
      if (mi == null || mi < 0) return '';
      return realDate(y || yearFor(mi, d, today), mi, d);
    };
    cut(st, new RegExp('\\b(?:until|till|til|through|thru|ending|ends?) (?:the )?(?:end of )?' + dateRe, 'g'), (m, ...a) => { const d = readDate(a); if (!d) return false; until = d; recurring = true; return true; });
    cut(st, new RegExp('\\b(?:until|till|through|thru) (?:the )?(?:end of )?' + MRE + '\\b(?! ?\\d)', 'g'), (m, mw) => { const mi = monIdx(mw); const y = yearFor(mi, 28, today); until = ymd(new Date(y, mi + 1, 0)); recurring = true; return true; });
    cut(st, /\b(?:until|till|through) (?:the )?end of (?:the )?(?:school )?year\b/g, () => { const t = pd(today); until = (t.getMonth() >= 6 ? t.getFullYear() + 1 : t.getFullYear()) + '-06-30'; recurring = true; return true; });
    cut(st, new RegExp('\\b(?:starting|starts|beginning|begins|from) (?:on )?(?:the )?' + dateRe, 'g'), (m, ...a) => { const d = readDate(a); if (!d) return false; base = d; return true; });
    cut(st, /\b(?:starting|starts|beginning|begins|from) (?:on )?(today|tomorrow|next week|this week)\b/g, (m, w) => { base = w === 'today' || w === 'this week' ? today : w === 'tomorrow' ? addD(today, 1) : addD(monday(today), 7); return true; });

    // One date
    cut(st, /\b(?:the )?day after tomorrow\b/g, () => { fixedDate = addD(today, 2); return true; });
    cut(st, /\btoday\b|\btonight\b|\bthis (?:evening|afternoon|morning)\b/g, () => { fixedDate = fixedDate || today; return true; });
    cut(st, /\btomorrow\b/g, () => { fixedDate = fixedDate || addD(today, 1); return true; });
    cut(st, new RegExp('\\b(?:on )?(?:the )?' + dateRe, 'g'), (m, ...a) => { const d = readDate(a); if (!d) return false; fixedDate = d; return true; });
    cut(st, /\bon the (\d{1,2})(?:st|nd|rd|th)\b/g, (m, n) => { const t = pd(today); let d = realDate(t.getFullYear(), t.getMonth(), +n); if (d && d < today) d = realDate(new Date(t.getFullYear(), t.getMonth() + 1, 1).getFullYear(), (t.getMonth() + 1) % 12, +n); if (!d) return false; fixedDate = d; return true; });

    // Times: a range first, then a single time
    const T = '(\\d{1,2})(?::(\\d{2}))?(?: ?(am|pm))?';
    let gotTime = false;
    cut(st, new RegExp('\\b(?:from |between )?' + T + ' ?(?:-|–|—|to|till|til|until|through|and) ?' + T + '\\b(?! ?(?:weeks?|sessions|classes|lessons|times|th|st|nd|rd))', 'g'), (m, h1, m1, a1, h2, m2, a2) => {
      if (gotTime || +h1 > 23 || +h2 > 23 || (+m1 || 0) > 59 || (+m2 || 0) > 59) return false;
      // Need some sign it's a time: a colon, am/pm, or "from"
      // Bare "4 to 5" counts too, unless it reads like a grade range
      if (!m1 && !m2 && !a1 && !a2 && !/^(from|between)\b/.test(m.trim()) && (+h1 > 12 || +h2 > 12 || /\b(?:grades?|gr)\s*$/.test(st.s.slice(0, Math.max(0, st.s.indexOf(m)))))) return false;
      let s, e;
      if (+h1 > 12 || +h2 > 12) { s = hm(h1, m1, +h1 > 12 ? '' : a1); e = hm(h2, m2, +h2 > 12 ? '' : a2); }
      else if (!a1 && !a2) {
        // No am/pm said: an end of 1-9 or 12 is afternoon/evening, 10-11 is morning, and the start is the latest time before it.
        e = hm(h2, m2, (+h2 >= 1 && +h2 <= 9) || +h2 === 12 ? 'pm' : 'am');
        s = hm(h1, m1, 'pm'); if (toMin(s) >= toMin(e)) s = hm(h1, m1, 'am');
      } else {
        const ap2 = a2 || a1 || guessAp(h1);
        e = hm(h2, m2, ap2);
        s = hm(h1, m1, a1 || ap2);
        if (!a1 && toMin(s) >= toMin(e)) s = hm(h1, m1, ap2 === 'pm' ? 'am' : 'pm');
        if (toMin(s) >= toMin(e) && !a2) e = fromMin(toMin(e) + 12 * 60);
      }
      if (toMin(e) <= toMin(s)) e = '';
      out.start = s; out.end = e; gotTime = true; return true;
    });
    cut(st, new RegExp('\\b(?:at |by |around |starts at |starting at )?' + T + '\\b(?! ?(?:weeks?|sessions|classes|lessons|times|th|st|nd|rd|kids?|/))', 'g'), (m, h, mi, ap) => {
      if (gotTime || +h > 23 || (+mi || 0) > 59) return false;
      if (!mi && !ap && !/^(at|by|around|starts|starting)\b/.test(m.trim())) return false;
      out.start = +h > 12 ? hm(h, mi, '') : hm(h, mi, ap || guessAp(h)); gotTime = true; return true;
    });
    // "for an hour", "for 90 minutes", "for 2 hours", "for an hour and a half"
    cut(st, /\bfor (?:an?|1) hour and a half\b|\bfor (?:an?|1|\d{1,3}(?:\.5)?) (hours?|hrs?|minutes?|mins?)\b|\bfor half an hour\b/g, (m, unit) => {
      if (!out.start) return false;
      let mins = /half an hour/.test(m) ? 30 : /hour and a half/.test(m) ? 90 : (parseFloat((m.match(/\d+(?:\.5)?/) || ['1'])[0]) * (/^h/.test(unit || '') ? 60 : 1));
      if (!out.end && mins > 0 && mins < 12 * 60) { const e = toMin(out.start) + mins; if (e < 24 * 60) out.end = fromMin(e); }
      return true;
    });

    // Days of the week
    cut(st, /\b(?:on )?weekdays\b|\bmonday (?:to|through|thru) friday\b/g, () => { days.push(1, 2, 3, 4, 5); recurring = true; return true; });
    cut(st, /\b(?:on )?weekends\b/g, () => { days.push(6, 0); recurring = true; return true; });
    let nextWeek = false, thisWeek = false;
    cut(st, new RegExp('\\b(?:on |this |next |coming )?' + DRE + '(s)?\\b', 'g'), (m, d, plural) => {
      const i = dayIdx(d); if (i < 0) return false;
      if (!days.includes(i)) days.push(i);
      if (plural) recurring = true;
      if (/^next /.test(m.trim())) nextWeek = true;
      if (/^this /.test(m.trim())) thisWeek = true;
      return true;
    });
    cut(st, /\bnext week\b/g, () => { nextWeek = true; return true; });
    // Two or more days can only be a weekly pattern
    if (days.length > 1) recurring = true;

    // Work out the date
    if (recurring) {
      if (!days.length) days = [dow(fixedDate || base || today)];
      const from = base || fixedDate || (nextWeek ? addD(monday(today), 7) : today);
      let first = '';
      days.forEach((d) => { const x = nextDow(from, d, false); if (!first || x < first) first = x; });
      out.date = first;
      // "until December 1" said after that date means next year's.
      if (months && !until && !count) { const d = pd(first); const e = new Date(d.getFullYear(), d.getMonth() + months, d.getDate() - 1); until = ymd(e); }
      if (until && until < first) { const y = addD(until, 0).slice(0, 4); const nx = (+y + 1) + until.slice(4); until = nx >= first ? nx : ''; }
      out.rep = { days: days.slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)), until: count ? '' : until, count, interval };
    } else if (fixedDate) out.date = fixedDate;
    else if (days.length) {
      let d = nextDow(today, days[0], false);
      if (nextWeek && !thisWeek) { const nw = addD(monday(today), 7); d = nextDow(nw, days[0], false); }
      out.date = d;
    } else out.date = base || today;

    // What's left is the activity
    const FILL = /\b(has|have|had|got|gets|is|are|will|be|there's|there is|going|go|goes|to|a|an|the|on|at|in|for|from|and|also|with|of|has got|needs|need|please|add|put|schedule|remind me|hey|ok|okay|so|then|class time|time|starts?|starting|ends?|ending|until|till|between|this|that|next|coming|week|weeks|day|days|morning|afternoon|evening|night|um|uh|like)\b/g;
    let title = st.s.split('|').map((p) => p.replace(FILL, ' ').replace(/[^a-z0-9&+'\- ]/g, ' ').replace(/\s+/g, ' ').trim()).filter((p) => p && p.length > 1 && !/^\d+$/.test(p)).sort((a, b) => b.length - a.length)[0] || '';
    title = title.replace(/^(and|or|my|our|his|her|their)\s+/, '').trim();
    const prog = (ctx.programs || []).find((p) => p.id === out.program);
    if (!title && prog) title = prog.name;
    else if (prog && title && !title.includes(prog.name.toLowerCase().split(/\s+/)[0].replace(/[^a-z0-9]+$/, '').replace(/s$/, ''))) title = prog.name.split(/\s+/)[0] + ' ' + title;
    if (!title) title = 'class';
    // Keep short all-caps names like RSM in capitals
    title = title.split(' ').map((w, i) => { const pn = prog && prog.name.split(/\s+/).find((x) => x.toLowerCase() === w); if (pn) return pn; if (/^(rsm|cml|amc|moems|ymca|pta|pto|stem|ela|sat|psat)$/.test(w)) return w.toUpperCase(); return i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w; }).join(' ');
    out.title = title;
    out.cat = ctx.guessCat ? ctx.guessCat(title) : 'class';
    if (/\b(appointment|appt|doctor|dentist|checkup|check-up|orthodontist|pediatrician)\b/.test(title.toLowerCase())) out.cat = 'appt';
    if (out.cat === 'other' && recurring) out.cat = 'class';

    out.missing = [];
    if (!out.kids.length) out.missing.push('kid');
    if (!out.start) out.missing.push('time');
    out.useful = !!(out.kids.length || out.start || days.length || fixedDate || (title && title !== 'Class'));
    return out;
  }

  function parse(text, ctx) {
    ctx = Object.assign({ kids: [], programs: [], today: ymd(new Date()) }, ctx || {});
    const names = ctx.kids.map((k) => String(k.name || '').toLowerCase().trim()).filter(Boolean).map(reEsc).map((n) => n.replace(/\\? /g, '[\\s-]*'));
    let parts = String(text || '').split(/(?<=[.!?;])\s+|\n+|\b(?:and )?also\b/i);
    // "Boo has RSM on Wednesday and Pooh has soccer on Saturday" is two entries
    if (names.length) {
      const re = new RegExp('\\s(?:and|,)\\s+(?:then\\s+)?(?=(?:' + names.join('|') + ")(?:'s)?\\s+(?:has|have|got|is|will|goes|needs)\\b)", 'i');
      parts = parts.flatMap((p) => p.split(re));
    }
    // "Boo and Pooh have swim": a part that is only kid names belongs with the next part, so it stays one event for both.
    const allNames = ctx.kids.flatMap(namesOf).map(reEsc).map((n) => n.replace(/\\? /g, '[\\s-]*'));
    if (allNames.length) {
      const onlyNames = new RegExp('^(?:\\s|,|\\band\\b|(?:' + allNames.join('|') + ")(?:'s)?)*$", 'i');
      for (let i = parts.length - 2; i >= 0; i--) if (parts[i] && parts[i].trim() && onlyNames.test(parts[i])) { parts.splice(i, 2, parts[i].trim() + ' and ' + (parts[i + 1] || '').trim()); }
    }
    // "Saturday 2 to 4 and Sunday 3 to 5" or "piano Monday 5 to 6 and swim Wednesday 6 to 7": two days, each with its own time, are two events.
    // "Mondays and Wednesdays 6 to 7" has one time for both days, so it stays one weekly event.
    const DAYWORD = '(?:(?:on |this |next |coming )?(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)days?|(?:on )?(?:the )?' + MRE.replace(/\((?!\?)/g, '(?:') + '\\.? \\d{1,2}(?:st|nd|rd|th)?)';
    const TIMEISH = '(?:\\d{1,2}(?::\\d{2})? ?(?:am|pm|a\\.m\\.|p\\.m\\.)|\\d{1,2}:\\d{2}|\\d{1,2} ?(?:-|–|to|till|until) ?\\d{1,2}|(?:at|from) \\d{1,2})';
    const daySplit = new RegExp('(?<=\\b' + DAYWORD + '\\b.*' + TIMEISH + '.*?)\\s*(?:,\\s*)?(?:\\band|,)\\s+(?:then\\s+)?(?=(?:[a-z]+\\s+){0,3}?' + DAYWORD + '\\b.*' + TIMEISH + ')', 'i');
    const cont = new Set();
    parts = parts.flatMap((p) => { const bits = String(p || '').split(daySplit); return bits.map((b, j) => { if (j > 0) cont.add(b); return b; }); });
    const res = [];
    let lastKids = [];
    for (const p of parts) {
      if (!p || !p.trim()) continue;
      const r = parseClause(p, ctx);
      if (!r.useful) continue;
      // The second day of "Saturday 2 to 4 and Sunday 3 to 5" carries on the first one's activity.
      const prev = res[res.length - 1];
      if (cont.has(p) && prev && (r.title === 'Class' || !r.title)) { r.title = prev.title; r.cat = prev.cat; r.program = r.program || prev.program; r.place = r.place || prev.place; }
      if (!r.kids.length && lastKids.length) { r.kids = lastKids.slice(); r.missing = r.missing.filter((x) => x !== 'kid'); }
      if (!r.kids.length && ctx.kids.length === 1) { r.kids = [ctx.kids[0].id]; r.missing = r.missing.filter((x) => x !== 'kid'); }
      lastKids = r.kids;
      res.push(r);
    }
    return res;
  }

  const api = { soundKey, parse, normalize };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KPVoice = api;
})(typeof self !== 'undefined' ? self : this);
