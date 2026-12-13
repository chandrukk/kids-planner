// Run with: node tests/photo-read.test.js
const assert = require('assert');
const P = require('../photo-read.js');
const kids = [{ id: 'a' }, { id: 'b' }];
const base = { today: '2026-12-03', kids, pickedKids: ['a'], program: 'p1' };
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };

// A school calendar: holidays and early dismissals go to both kids even when one kid was picked.
const cal = {
  source: 'Edison Public Schools 2026-27',
  events: [
    { title: 'Winter recess', date: '2026-12-24', end_date: '2027-01-01', category: 'break', whole_school: true },
    { title: 'Early dismissal', date: '2026-12-23', start_time: '13:00', category: 'school', whole_school: true },
    { title: 'Thanksgiving break', date: '2026-11-26', end_date: '2026-11-27', category: 'break', whole_school: true },
    { title: 'Science fair', date: '2027-02-10', category: 'meeting', whole_school: false },
    { title: '', date: '2027-01-02', category: 'other' },
    { title: 'Bad date', date: '2027-02-30', category: 'other' }
  ]
};
let r = P.toRows(JSON.stringify(cal), Object.assign({ schoolCal: true }, base));
ok(r.rows.length === 3, 'keeps 3 upcoming');
ok(r.past === 1 && r.bad === 2, 'counts past and bad');
ok(r.rows[0].title === 'Early dismissal' && r.rows[0].start === '13:00', 'sorted, keeps time');
ok(r.rows[1].endDate === '2027-01-01' && r.rows[1].cat === 'break', 'multi-day break');
assert.deepStrictEqual(r.rows[1].kids, ['a', 'b']); n++;
assert.deepStrictEqual(r.rows[2].kids, ['a']); n++;
ok(r.source === 'Edison Public Schools 2026-27', 'source');

// A flyer with a weekly class, code fences, a bad category and 12-hour times.
const flyer = '```json\n' + JSON.stringify({ events: [
  { title: 'RSM Winter session', date: '2027-01-05', weekly_days: ['Wednesday'], repeat_until: '2027-03-17', start_time: '5:00 PM', end_time: '7:00 PM', category: 'class' },
  { title: 'CML round 2', date: '2027-01-14', category: 'contest', notes: 'Gr 4-9' },
  { title: 'Ends before start', date: '2027-01-20', start_time: '18:00', end_time: '17:00', category: 'class' }
] }) + '\n```';
r = P.toRows(flyer, Object.assign({}, base, { pickedKids: ['a', 'b'], dupKey: (d, t) => d === '2027-01-14' }));
const w = r.rows[0];
ok(w.date === '2027-01-06' && w.rep.days[0] === 3 && w.rep.until === '2027-03-17', 'weekly moves to first Wednesday');
ok(w.start === '17:00' && w.end === '19:00' && w.program === 'p1', '12-hour times');
ok(r.rows[1].cat === 'other' && r.rows[1].dup === true && r.rows[1].notes === 'Gr 4-9', 'unknown category, dup flag');
ok(r.rows[2].start === '18:00' && r.rows[2].end === '', 'drops end before start');

// Garbage in, nothing out.
ok(P.toRows('not json', base).rows.length === 0, 'bad json');
ok(P.looksLikeKey('AIza' + 'x'.repeat(35)) && !P.looksLikeKey('sk-123'), 'key shape');
const b = P.body('AAAA', 'image/jpeg', { today: '2026-12-03', tag: 'RSM flyer' });
ok(b.contents[0].parts[0].inline_data.data === 'AAAA' && /RSM flyer/.test(b.contents[0].parts[1].text) && b.generationConfig.responseSchema === P.SCHEMA, 'request body');

// Email text (B2): grade-only items go to kids in those grades; other grades are left out and counted.
const gradeKids = (g) => (g === '4-9' ? ['a'] : g === 'K-2' ? [] : null);
const mail = { events: [
  { title: 'CML contest round 2', date: '2027-01-14', category: 'exam', grades: '4-9' },
  { title: 'Kinder art night', date: '2027-01-20', category: 'meeting', grades: 'K-2' },
  { title: 'Winter break, no classes', date: '2026-12-24', end_date: '2026-12-31', category: 'break' },
  { title: 'Odd grades', date: '2027-01-22', category: 'other', grades: 'adults' }
] };
r = P.toRows(mail, Object.assign({}, base, { pickedKids: ['a', 'b'], gradeKids }));
ok(r.rows.length === 3 && r.other === 1, 'one left out for other grades');
const cml = r.rows.find((x) => x.title === 'CML contest round 2');
assert.deepStrictEqual(cml.kids, ['a']); n++;
ok(cml.notes === 'Grades 4-9', 'grade range in notes');
assert.deepStrictEqual(r.rows.find((x) => x.title === 'Odd grades').kids, ['a', 'b']); n++;
// One kid picked, grades fit only the other kid: left out.
r = P.toRows(mail, Object.assign({}, base, { pickedKids: ['b'], gradeKids }));
ok(!r.rows.some((x) => x.title === 'CML contest round 2') && r.other === 2, 'grades outside the picked kid');

// Request bodies for text and PDF.
const longMail = 'Hi parents,\nDec 18: Winter concert 6pm\n> quoted old line\n' + 'x'.repeat(300) + '\nOn Mon, Dec 1, 2026 at 9:00 AM School <a@b.org> wrote:\nOld stuff Jan 1: nope';
const clean = P.cleanText(longMail);
ok(/Winter concert/.test(clean) && !/quoted old line/.test(clean) && !/Old stuff/.test(clean), 'email cleanup drops quotes and older replies');
ok(P.cleanText('y'.repeat(P.MAX_TEXT + 50)).length === P.MAX_TEXT, 'text capped');
const bt = P.bodyText('Dec 18: concert', { today: '2026-12-12' });
ok(bt.contents[0].parts.length === 1 && /pasted from an email/.test(bt.contents[0].parts[0].text) && /Dec 18: concert/.test(bt.contents[0].parts[0].text), 'text body');
const bp = P.body('JVBER', 'application/pdf', { today: '2026-12-12', kind: 'pdf' });
ok(bp.contents[0].parts[0].inline_data.mime_type === 'application/pdf' && /legend/.test(bp.contents[0].parts[1].text), 'pdf body');
ok(/grades/.test(P.prompt({ today: '2026-12-12' })) && P.SCHEMA.properties.events.items.properties.grades, 'grades in prompt and schema');
console.log(n + ' photo reader checks passed');
