// Run with: node tests/voice-parse.test.js
const assert = require('assert');
const V = require('../voice-parse.js');
const guessCat = (t) => (/test|exam/i.test(t) ? 'exam' : /soccer|practice/i.test(t) ? 'sport' : /class|lesson/i.test(t) ? 'class' : 'other');
const ctx = { kids: [{ id: 'a', name: 'Boo Boo' }, { id: 'b', name: 'Pooh' }], programs: [{ id: 'p', name: 'RSM Edison' }], today: '2026-12-03', guessCat };
const one = (t) => { const r = V.parse(t, ctx); assert.strictEqual(r.length, 1, t); return r[0]; };
let n = 0;
const check = (t, want) => { const r = one(t); for (const [k, v] of Object.entries(want)) assert.deepStrictEqual(r[k], v, t + ' -> ' + k); n++; };

check('Boo Boo has a class today 6:30 to 8:30', { kids: ['a'], title: 'Class', date: '2026-12-03', start: '18:30', end: '20:30', rep: null });
check('Boo Boo has swimming Saturday 10 to 12', { start: '10:00', end: '12:00' });
check('Pooh has art Sunday 11 to 1', { start: '11:00', end: '13:00' });
check('Pooh has chess Saturday 9 to 10', { start: '09:00', end: '10:00' });
check('Boo Boo has swim every Saturday until November 1', { date: '2026-12-05', rep: { days: [6], until: '2027-11-01', count: 0, interval: 1 } });
// Names as dictation spells them, and nicknames
check('Bubu has piano Monday 5pm', { kids: ['a'], title: 'Piano' });
check('booboo has chess Friday 4 to 5', { kids: ['a'], title: 'Chess' });
check('Poo has soccer Saturday 9 to 10', { kids: ['b'], title: 'Soccer' });
check('Put the book in the bag Monday 5pm', { kids: [] });
{ const r = V.parse('Bubba has art Monday 5pm', Object.assign({}, ctx, { kids: [{ id: 'a', name: 'Boo Boo', aliases: ['Bubba'] }, { id: 'b', name: 'Pooh' }] }))[0]; assert.deepStrictEqual([r.kids, r.title], [['a'], 'Art']); n++; }
{ const r = V.parse("Boo-boo has a art class tomorrow from 11 to 130 it's kind of recurring things every Sunday for the next one year could you do the update updates", Object.assign({}, ctx, { kids: [{ id: 'a', name: 'Buboo' }, { id: 'b', name: 'Saibaby' }], programs: [{ id: 'p', name: 'Arts - in person' }] }))[0];
  assert.deepStrictEqual([r.kids, r.title, r.program, r.date, r.start, r.end, r.rep.days, r.rep.until], [['a'], 'Art class', 'p', '2026-12-06', '11:00', '13:30', [0], '2027-12-05']); n++; }
check('Pooh has piano every Monday 5 to 6 for the next 6 months', { kids: ['b'], title: 'Piano', rep: { days: [1], until: '2027-06-06', count: 0, interval: 1 } });
check('Boo has a class today 6:30 2 8:30', { kids: ['a'], start: '18:30', end: '20:30' });
check('Boo Boo has RSM every Wednesday from 5 to 7', { title: 'RSM', program: 'p', date: '2026-12-09', start: '17:00', end: '19:00', rep: { days: [3], until: '', count: 0, interval: 1 } });
check('Pooh has piano every Tuesday and Thursday at 4:30 for an hour', { kids: ['b'], title: 'Piano', start: '16:30', end: '17:30', rep: { days: [2, 4], until: '', count: 0, interval: 1 } });
check('Pooh has soccer practice on Saturday at 9', { title: 'Soccer practice', date: '2026-12-05', start: '09:00', rep: null });
check('Both kids have a dentist appointment on December 15th at 3 pm', { kids: ['a', 'b'], date: '2026-12-15', start: '15:00', cat: 'appt' });
check('Boo Boo has RSM every Wednesday 5:00 to 7:00 until June 10', { rep: { days: [3], until: '2027-06-10', count: 0, interval: 1 } });
check('Pooh has tennis every Sunday 10 to 11 for 8 weeks', { start: '10:00', end: '11:00', rep: { days: [0], until: '', count: 8, interval: 1 } });
check('The first kid has a math test on January 8', { kids: ['a'], date: '2027-01-08', cat: 'exam' });
check('Pooh has basketball every other Friday 7 to 8 pm', { start: '19:00', end: '20:00', rep: { days: [5], until: '', count: 0, interval: 2 } });
check('Pooh has Kumon on Mondays and Thursdays 4 to 5 starting next week', { date: '2026-12-07', rep: { days: [1, 4], until: '', count: 0, interval: 1 } });
check('boo boo swim class next monday six thirty to seven thirty', { title: 'Swim class', date: '2026-12-07', start: '18:30', end: '19:30' });

// Both kids by name stay one event (QA Dec 15)
check('Boo Boo and Pooh have swim on Monday at 5', { kids: ['a', 'b'], title: 'Swim', date: '2026-12-07', start: '17:00' });
check('Pooh and Boo Boo have a dentist appointment Friday at 4', { kids: ['a', 'b'], date: '2026-12-04', start: '16:00', cat: 'appt' });
check('Boo Boo and Pooh have no school on Friday', { kids: ['a', 'b'], title: 'No school', date: '2026-12-04' });
// Two days, each with its own time, are two events; one time for two days stays one weekly event
{ const r = V.parse('Pooh has a party Saturday 2 to 4 and Sunday 3 to 5', ctx);
  assert.deepStrictEqual(r.map((x) => [x.title, x.kids, x.date, x.start, x.end, x.rep]), [['Party', ['b'], '2026-12-05', '14:00', '16:00', null], ['Party', ['b'], '2026-12-06', '15:00', '17:00', null]]); n++; }
{ const r = V.parse('Pooh has a math test on January 5 at 3 and January 12 at 4', ctx);
  assert.deepStrictEqual(r.map((x) => [x.title, x.date, x.start]), [['Math test', '2027-01-05', '15:00'], ['Math test', '2027-01-12', '16:00']]); n++; }
check('Pooh has swim Mondays and Wednesdays 6 to 7', { start: '18:00', end: '19:00', rep: { days: [1, 3], until: '', count: 0, interval: 1 } });
check('Pooh has piano Monday and Tuesday at 6', { start: '18:00', rep: { days: [1, 2], until: '', count: 0, interval: 1 } });

// Two activities, each on its own day with its own time, are two events (QA Dec 22)
{ const r = V.parse('Pooh has piano Monday 5 to 6 and swim Wednesday 6 to 7', ctx);
  assert.deepStrictEqual(r.map((x) => [x.title, x.kids, x.date, x.start, x.end, x.rep]), [['Piano', ['b'], '2026-12-07', '17:00', '18:00', null], ['Swim', ['b'], '2026-12-09', '18:00', '19:00', null]]); n++; }
{ const r = V.parse('Boo Boo has RSM every Wednesday 5 to 7 and soccer practice every Saturday 9 to 10', ctx);
  assert.deepStrictEqual(r.map((x) => [x.title, x.rep && x.rep.days, x.start]), [['RSM', [3], '17:00'], ['Soccer practice', [6], '09:00']]); n++; }

const two = V.parse('Boo Boo has art class tomorrow at 5:30 and Pooh has chess on Friday 4 to 5', ctx);
assert.strictEqual(two.length, 2); assert.deepStrictEqual(two.map((r) => r.kids[0]), ['a', 'b']); n++;
assert.deepStrictEqual(one('has a class today at 5').missing, ['kid']); n++;
console.log(n + ' voice parser checks passed');
