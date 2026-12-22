// Run with: node tests/study.test.js
const assert = require('assert');
const K = require('../study.js');
const V = require('../voice-parse.js');
let n = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
const T = '2026-12-22'; // a Tuesday

// homework: cleaning and round trip
const hw = K.cleanHomework([
  { id: 'a', kid: 'b', title: 'Book report', due: '2026-12-10' },
  { id: 'b', kid: 'b', title: 'RSM homework', subject: 'RSM', due: '2026-12-02', rep: { days: [3], until: '2027-01-13' }, done: ['2026-12-09', 'junk'] },
  { id: 'c', kid: 's', title: 'Spelling', due: '2026-12-22', done: [] },
  { id: 'd', kid: 's', title: 'Poster', due: '2027-02-01' },
  { id: 'e', kid: 's', title: 'Old', due: '2026-12-21', done: ['2026-12-21'] },
  { id: 'bad', due: '2026-02-31' }, null, 'x']);
eq(hw.length, 5, 'bad homework dropped');
eq(K.cleanHomework(JSON.parse(JSON.stringify(hw))), hw, 'homework survives a reload');
eq(K.cleanHomework(undefined), [], 'older planners have none');

// homework: due dates
eq(K.dueDates(hw[1], '2026-12-20', '2027-02-01'), ['2026-12-23', '2026-12-30', '2027-01-06', '2027-01-13'], 'weekly until');
eq(K.dueDates(hw[1], '2026-12-20', '2027-01-10', (h, d) => d === '2026-12-30'), ['2026-12-23', '2027-01-06'], 'no-class date skipped');
eq(K.dueDates(hw[1], '2026-11-01', '2026-12-05'), ['2026-12-02'], 'not before the first one');
const ids = (a) => a.map((x) => x.h.id + ' ' + x.date);
eq(ids(K.overdue(hw, T)), ['a 2026-12-10', 'b 2026-12-16'], 'one-time stays overdue, weekly for two weeks, ticked ones left out');
const g = K.groups(hw, T);
eq([ids(g.today), ids(g.tomorrow), ids(g.week), ids(g.later), ids(g.done)],
  [['c 2026-12-22'], ['b 2026-12-23'], [], ['d 2027-02-01'], ['e 2026-12-21', 'b 2026-12-09']], 'groups');
const tick = K.cleanHomework([Object.assign({}, hw[1], { done: ['2026-12-23'] })]);
eq(ids(K.groups(tick, T).later), ['b 2026-12-30'].filter((x) => x > 'b 2026-12-29'), 'after a tick the next week shows');

// homework by voice
eq(['Boo has math homework due Friday', 'science project due Monday', 'Boo has RSM every Wednesday 5 to 7', 'project night at school Friday'].map(K.isHomework), [true, true, false, false], 'homework words');
eq([K.homeworkTitle('Math homework due'), K.homeworkTitle(''), K.subjectIn('math homework')], ['Math homework', 'Homework', 'Math'], 'title');

// scores
eq(['CML contest round 2', 'MOEMS Contest 3', 'AMC 8', 'RSM placement test', 'Noetic', 'Spelling test 4', 'CML; Round 1'].map((t) => Object.values(K.examOf(t)).join('/')),
  ['CML/Round 2', 'MOEMS/Contest 3', 'AMC 8/', 'RSM placement test/', 'Noetic/', 'Spelling/Test 4', 'CML/Round 1'], 'test names');
eq(K.scoreFrom('Boo got 24 out of 30 on CML'), { score: 24, max: 30, rest: 'Boo on CML' }, 'out of');
eq(K.scoreFrom('Boo scored 92% in RSM'), { score: 92, max: 100, rest: 'Boo in RSM' }, 'percent');
eq(K.scoreFrom('Boo got 4/5 on MOEMS').max, 5, 'slash');
eq([K.scoreFrom('Boo has RSM on 4/5 at 6'), K.scoreFrom('Boo has soccer Friday 5 to 6'), K.scoreFrom('got 3 out of 0')], [null, null, null], 'not a score');
eq([K.pastDate('2026-12-25', T), K.pastDate('2027-12-05', T), K.pastDate('2026-12-01', T)], ['2026-12-18', '2026-12-05', '2026-12-01'], 'results are in the past');
eq([K.num('4,5'), K.num(''), K.num('0'), K.num('abc'), K.num(-1)], [4.5, null, 0, null, null], 'numbers');

const sc = K.cleanScores([
  { id: '3', kid: 'b', exam: 'cml', label: 'Round 3', date: '2026-12-15', score: 5, max: 6 },
  { id: '1', kid: 'b', exam: 'CML', label: 'Round 1', date: '2026-11-05', score: 3, max: 6 },
  { id: '2', kid: 'b', exam: 'CML', date: '2026-11-20', score: 0, max: 5 },
  { id: '4', kid: 'b', exam: 'CML', date: '2026-12-01', score: null, note: 'Missed it, was sick' },
  { id: '5', kid: 's', exam: 'CML', date: '2026-12-16', score: 41 }, { id: 'x', exam: '', date: '2026-12-16' }]);
eq(sc.length, 5, 'bad scores dropped');
eq(K.cleanScores(JSON.parse(JSON.stringify(sc))), sc, 'scores survive a reload');
const tr = K.trends(sc);
eq(tr.map((x) => x.kid + ' ' + x.exam + ' ' + x.rows.map((r) => r.id).join('')), ['s CML 5', 'b cml 1243'], 'one trend per kid and test, in date order');
eq([Math.round(tr[1].latest), Math.round(tr[1].average), Math.round(tr[1].best), Math.round(tr[1].change), tr[1].pts.length], [83, 44, 83, 83, 3], 'percent of different totals; a zero counts, a note does not');
eq(K.words(tr[1]), 'Up 83 points from last time.', 'words');
eq(K.words(tr[0]), 'First result. Add the next one to see the trend.', 'one result');
const mk = (a, max) => K.stats(a.map((v, i) => ({ date: '2026-12-0' + (i + 1), score: v, max })));
eq(K.words(mk([5, 5], 10)), 'Same as last time.', 'same');
eq(K.words(mk([50, 60, 70, 80, 90], 100)), 'Up 10 points from last time. The last 3 average 80%, the ones before 55%.', 'longer trend');
eq(K.words(mk([40, 41], null)), 'Up 1 from last time.', 'no totals');
eq(K.niceTicks(38, 47), [35, 40, 45, 50], 'ticks');
const o = { color: '#e4572e', label: 'A <b>', date: (d) => d };
const svg = K.chart(tr[1], o);
eq([(svg.match(/<circle/g) || []).length, /NaN|undefined|<b>/.test(svg)], [3, false], 'chart');
eq(K.chart(tr[0], o), '', 'no chart for one result');
eq(/NaN/.test(K.chart(K.stats([{ date: T, score: 4, max: null }, { date: T, score: 4, max: null }]), o)), false, 'same day, same score');

console.log(n + ' checks passed');
