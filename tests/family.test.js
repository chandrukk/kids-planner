// Run with: node tests/family.test.js
const assert = require('assert');
const F = require('../family.js');
let n = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
const fmt = { day: (d) => 'Day ' + d, short: (d) => d.slice(5), time: (t) => t };

// one date of a series
const e = { id: 'x', title: 'RSM', start: '17:00', end: '19:00', place: 'RSM Edison', notes: 'Room 3', rep: { days: [3] },
  ovr: { '2026-12-09': { start: '18:00', end: '20:00', place: 'Room 204', note: 'Makeup' }, '2026-12-16': { date: '2026-12-17' } } };
const x = F.onDate(e, '2026-12-09');
eq([x.start, x.end, x.place, x.changed, x.orig], ['18:00', '20:00', 'Room 204', true, '2026-12-09'], 'override fields');
eq(x.notes, 'Makeup\nRoom 3', 'note on top of usual notes');
assert.strictEqual(F.onDate(e, '2026-12-23'), e); n++;
eq(e.start, '17:00', 'series not changed');
eq(F.describeChange(e, '2026-12-16', fmt), 'Moved to Day 2026-12-17', 'moved words');
eq(F.describeChange(e, '2026-12-09', fmt), 'Time 18:00 to 20:00, at Room 204, Makeup', 'time words');
eq(F.cleanOvr({ bad: {}, '2026-12-09': { date: '2026-12-09', start: '9am', place: ' ' }, '2026-12-10': { date: '2026-12-11', end: '10:00', x: 1 } }),
  { '2026-12-10': { date: '2026-12-11', end: '10:00' } }, 'clean overrides');

// what to bring
eq(F.parseBring('calculator, pencils\n- cleats\nCalculator'), ['Calculator', 'Pencils', 'Cleats'], 'parse bring');
eq(F.suggestBring('CML contest round 2', 'exam').slice(0, 3), ['Pencils', 'Eraser', 'Calculator (if allowed)'], 'exam ideas');
eq(F.suggestBring('Soccer practice', 'sport', ['Cleats']).includes('Cleats'), false, 'skip what is there');
eq(F.suggestBring('Field trip to the zoo', 'school')[0], 'Permission slip', 'field trip');
eq(F.cleanGot({ '2026-12-09': ['Cleats', 'Nope'], '2026-01-01': ['Cleats'], bad: ['x'] }, ['Cleats'], '2026-12-08'), { '2026-12-09': ['Cleats'] }, 'clean ticks');

// pickup time
eq(F.pickupAt('17:00', '19:00', 15), '18:45', 'pickup lead');
eq(F.pickupAt('17:00', '', 0), '18:00', 'no end time');
eq(F.pickupAt('', '', 15), '', 'no start');

// summaries
const items = [
  { date: '2026-12-09', title: 'RSM', start: '17:00', end: '19:00', kids: ['Boo'], place: 'RSM Edison', bring: ['Calculator', 'Homework'], got: ['Homework'], drop: 'Dad', pick: 'Mom', cat: 'class', needsDriver: true },
  { date: '2026-12-09', title: 'Soccer', start: '18:00', kids: ['Pooh'], bring: [], drop: 'Mom', pick: 'Mom', cat: 'sport', needsDriver: true, changed: true },
  { date: '2026-12-11', title: 'CML exam', start: '', kids: ['Boo'], bring: [], cat: 'exam' },
  { date: '2026-12-12', title: 'Swim', start: '09:00', kids: ['Pooh'], bring: [], cat: 'sport', needsDriver: true },
];
// homework in the summaries
const hwl = [{ date: '2026-12-09', text: 'Essay (Boo)' }, { date: '2026-12-10', text: 'Spelling (Pooh)' }];
const hm = F.morning([], '2026-12-09', fmt, [], hwl, ['Poster (Boo)']);
eq(hm.split('\n').slice(2), ['Homework overdue: Poster (Boo)', 'Homework due today: Essay (Boo)', 'Homework due tomorrow: Spelling (Pooh)'], 'homework in the morning summary');
eq(F.week([], '2026-12-07', fmt, hwl).split('\n').slice(2), ['Day 2026-12-09', '- Homework due: Essay (Boo)', '', 'Day 2026-12-10', '- Homework due: Spelling (Pooh)'], 'homework in the week');
const am = F.morning(items, '2026-12-09', fmt, ['Boo: pasta']);
assert.ok(am.startsWith('Kids today, Day 2026-12-09')); n++;
assert.ok(am.includes('- 17:00 to 19:00: RSM (Boo) at RSM Edison. Bring Calculator. Dad drops off. Mom picks up')); n++;
assert.ok(am.includes('Soccer (Pooh) [changed this time]. Mom drives both ways')); n++;
assert.ok(am.includes('Lunch: Boo: pasta')); n++;
assert.ok(am.includes('Coming up: CML exam 12-11')); n++;
eq(F.morning([], '2026-12-10', fmt), 'Kids today, Day 2026-12-10\nNothing planned.', 'empty morning');
const wk = F.week(items, '2026-12-07', fmt);
assert.ok(wk.startsWith('Kids this week, 12-07 to 12-13\nBig ones: CML exam 12-11')); n++;
assert.ok(wk.includes('Day 2026-12-12\n- 09:00: Swim (Pooh)')); n++;
assert.ok(wk.endsWith('1 drive has no driver yet.')); n++;
console.log(n + ' family checks passed');
