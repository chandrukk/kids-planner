/* Photo import: reads a photo of a school calendar or a flyer with Google Gemini and turns it into draft events.
   prompt(ctx) and SCHEMA build the request; toRows(json, ctx) checks and maps Gemini's answer into review rows;
   read(blob, ctx) does the network call. The pure parts run in node for tests (tests/photo-read.test.js). */
(function (root) {
  const CAT_KEYS = ['class', 'exam', 'sport', 'school', 'meeting', 'appt', 'deadline', 'break', 'other'];
  const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  // Tried in order; the first one the key can use is remembered. "latest" follows Google's newest Flash model.
  const MODELS = ['gemini-flash-latest', 'gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'];
  const pad2 = (n) => String(n).padStart(2, '0');
  const ymd = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const pd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addD = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ymd(d); };
  const okDate = (s) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return ''; const d = pd(s); return ymd(d) === s ? s : ''; };
  const okTime = (s) => {
    const m = String(s || '').trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?$/i); if (!m) return '';
    let h = +m[1]; const mi = +m[2]; if (m[3]) { h = h % 12; if (/pm/i.test(m[3])) h += 12; }
    return h < 24 && mi < 60 ? pad2(h) + ':' + pad2(mi) : '';
  };

  const SCHEMA = {
    type: 'OBJECT',
    properties: {
      source: { type: 'STRING', description: 'What the photo is, like "Edison Public Schools 2026-27 calendar" or "RSM winter flyer"' },
      events: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            title: { type: 'STRING' },
            date: { type: 'STRING', description: 'First day, YYYY-MM-DD' },
            end_date: { type: 'STRING', description: 'Last day for a multi-day break or event, YYYY-MM-DD, else empty' },
            start_time: { type: 'STRING', description: '24-hour HH:MM, empty if all day' },
            end_time: { type: 'STRING', description: '24-hour HH:MM, empty if unknown' },
            category: { type: 'STRING', enum: CAT_KEYS },
            weekly_days: { type: 'ARRAY', items: { type: 'STRING', enum: DAY_NAMES }, description: 'Only for a class that repeats every week' },
            repeat_until: { type: 'STRING', description: 'Last date of a weekly class, YYYY-MM-DD, else empty' },
            whole_school: { type: 'BOOLEAN', description: 'True for school holidays, closings, breaks, early dismissals and other dates that apply to every student' },
            notes: { type: 'STRING' }
          },
          required: ['title', 'date', 'category']
        }
      }
    },
    required: ['events']
  };

  function prompt(ctx) {
    return [
      'You read photos of US school calendars and kids\' activity flyers (for example RSM math school or Scholars) for a family planner app.',
      'Today is ' + ctx.today + '. The family is in Edison, New Jersey (Eastern time).',
      ctx.tag ? 'The parent labelled this photo "' + ctx.tag + '".' : '',
      'List every dated item you can read in the photo as an event. Do not skip any, and do not invent any.',
      'Rules:',
      '- Dates as YYYY-MM-DD. When the year is not printed, use the school year that fits today (September to June), so a January date seen in December is next year.',
      '- A break or closing over several days is ONE event with date and end_date.',
      '- Schools closed, holidays, recess, "no school", "no classes" use category "break".',
      '- Early dismissal or delayed opening: category "school", title like "Early dismissal", and start_time = the dismissal time if printed.',
      '- Exams, contests, olympiads, tests, rounds use "exam". Registration or payment due dates use "deadline". Back to school night, parent conferences, open house use "meeting".',
      '- A class that meets every week (like "Wednesdays 5-7pm, Jan 7 to Mar 18") is ONE event: date = first session, weekly_days, repeat_until.',
      '- Times in 24-hour HH:MM. Leave times empty for all-day dates.',
      '- whole_school = true for anything that applies to all students (holidays, closings, early dismissals, first and last day of school).',
      '- Keep titles short and in plain words, like "Thanksgiving break" or "CML contest round 2". Put grade ranges such as "Gr 4-9" in notes.'
    ].filter(Boolean).join('\n');
  }

  function body(base64, mime, ctx) {
    return {
      contents: [{ role: 'user', parts: [{ inline_data: { mime_type: mime || 'image/jpeg', data: base64 } }, { text: prompt(ctx) }] }],
      generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: SCHEMA }
    };
  }

  // Gemini's JSON answer -> rows for the review list.
  // ctx: {today, kids:[{id}], pickedKids:[ids], program, dupKey(date,title)->bool}
  function toRows(json, ctx) {
    let o = json;
    if (typeof o === 'string') { const s = o.replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, ''); try { o = JSON.parse(s); } catch (e) { o = null; } }
    const list = o && Array.isArray(o.events) ? o.events : Array.isArray(o) ? o : [];
    const all = (ctx.kids || []).map((k) => k.id), picked = ctx.pickedKids && ctx.pickedKids.length ? ctx.pickedKids : all;
    const rows = []; let past = 0, bad = 0;
    for (const x of list) {
      if (!x || typeof x !== 'object') { bad++; continue; }
      const date = okDate(x.date); const title = String(x.title || '').trim().replace(/\s+/g, ' ');
      if (!date || !title) { bad++; continue; }
      const cat = CAT_KEYS.includes(x.category) ? x.category : 'other';
      let endDate = okDate(x.end_date); if (endDate <= date) endDate = '';
      let start = okTime(x.start_time), end = okTime(x.end_time); if (!start || (end && end <= start)) end = '';
      const days = Array.isArray(x.weekly_days) ? [...new Set(x.weekly_days.map((d) => DAY_NAMES.indexOf(String(d).toLowerCase())).filter((d) => d >= 0))].sort() : [];
      let rep = null, first = date;
      if (days.length && cat !== 'break') {
        const until = okDate(x.repeat_until); rep = { days, until: until > date ? until : '', count: 0, interval: 1 }; endDate = '';
        let i = 0; while (!days.includes(pd(first).getDay()) && i < 7) { first = addD(first, 1); i++; }
      }
      const last = rep ? rep.until || '9999-12-31' : endDate || date;
      if (last < ctx.today) { past++; continue; }
      const whole = x.whole_school === true || (ctx.schoolCal && (cat === 'break' || /dismissal|closed|no school|first day|last day/i.test(title)));
      const kids = whole ? all.slice() : picked.slice();
      const r = { title, date: first, endDate, start, end, cat, rep, kids, whole: !!whole, notes: String(x.notes || '').trim(), program: ctx.program || '' };
      r.dup = ctx.dupKey ? !!ctx.dupKey(r.date, r.title) : false;
      rows.push(r);
    }
    rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.start || '') < (b.start || '') ? -1 : 1));
    return { rows, past, bad, source: o && typeof o.source === 'string' ? o.source : '' };
  }

  // Shrinks a photo so text stays readable but upload and storage stay small. Browser only.
  async function shrink(file, maxSide, quality) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('That file is not a photo this phone can open')); i.src = url; });
      const sc = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * sc); c.height = Math.round(img.naturalHeight * sc);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      return await new Promise((ok) => c.toBlob((b) => ok(b), 'image/jpeg', quality));
    } finally { URL.revokeObjectURL(url); }
  }
  const toB64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => no(r.error); r.readAsDataURL(blob); });

  async function call(model, key, payload) {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(payload)
    });
    let j = null; try { j = await res.json(); } catch (e) { }
    if (!res.ok) { const err = new Error((j && j.error && j.error.message) || 'HTTP ' + res.status); err.status = res.status; throw err; }
    const parts = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
    const text = parts ? parts.map((p) => p.text || '').join('') : '';
    if (!text) { const why = j && j.promptFeedback && j.promptFeedback.blockReason; throw new Error(why ? 'Gemini would not read this photo (' + why + ')' : 'Gemini sent back an empty answer'); }
    return text;
  }

  // Sends the photo to Gemini; returns raw JSON text. Remembers which model worked.
  async function read(blob, key, ctx, store) {
    const payload = body(await toB64(blob), blob.type, ctx);
    let saved = ''; try { saved = store && store.getItem('kidsplanner-gemini-model') || ''; } catch (e) { }
    const order = saved ? [saved, ...MODELS.filter((m) => m !== saved)] : MODELS;
    let last;
    for (const m of order) {
      try { const t = await call(m, key, payload); try { store && store.setItem('kidsplanner-gemini-model', m); } catch (e) { } return t; }
      catch (e) { last = e; if (e.status !== 404 && !(e.status === 400 && /model/i.test(e.message))) break; }
    }
    throw friendly(last);
  }
  function friendly(e) {
    const s = e && e.status, m = (e && e.message) || '';
    if (s === 400 && /api key/i.test(m) || s === 401 || s === 403) return new Error('Google did not accept the Gemini key. Check it on the Family tab.');
    if (s === 429) return new Error('Gemini says the free limit is used up for now. Try again in a minute, or tomorrow.');
    if (!s && /fetch|network|load/i.test(m)) return new Error('Could not reach Gemini. Check your connection and try again.');
    return new Error('Gemini could not read the photo: ' + m);
  }
  const looksLikeKey = (s) => /^AIza[0-9A-Za-z_-]{30,}$/.test(String(s || '').trim());

  const api = { SCHEMA, MODELS, prompt, body, toRows, shrink, read, looksLikeKey, okTime, okDate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KPPhoto = api;
})(typeof self !== 'undefined' ? self : this);
