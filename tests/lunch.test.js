// Run with: node tests/lunch.test.js
const assert = require('assert');
const L = require('../lunch.js');
let n = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
const names = (x) => L.itemsFor(x).items.map((i) => i.name);

// Built-in guesses: compound lunches win over their parts.
eq(names('Pasta salad'), ['Pasta', 'Cherry tomatoes', 'Cucumber', 'Italian dressing'], 'pasta salad not read as pasta + salad');
eq(names('Bean and cheese burrito'), ['Tortillas', 'Refried or black beans', 'Shredded cheese'], 'no extra generic cheese or beans');
eq(names('Chicken nuggets'), ['Chicken nuggets'], 'nuggets not also chicken');
eq(names('Hummus, pita and veggies').includes('Eggs'), false, '"veggies" is not eggs');
eq(names('Graham crackers'), ['Crackers'], '"graham" is not ham');
eq(L.itemsFor('Grandma special').known, false, 'unknown lunch');
// Every built-in idea has a guess.
L.ALL_IDEAS.forEach((i) => { assert.ok(L.itemsFor(i).known, i); n++; });

// The parent's own list wins, matched without case or punctuation.
const custom = L.cleanCustom({ 'Grandma Special!': ['Paneer', ' Bell peppers ', 'paneer', ''], bad: 'x' });
eq(custom, { 'grandma special': ['Paneer', 'Bell peppers'] }, 'cleaned custom');
eq(L.itemsFor('grandma special', custom).items.map((i) => [i.name, i.aisle]), [['Paneer', 'Dairy and eggs'], ['Bell peppers', 'Produce']], 'custom items with aisles');

// Grocery list across kids and days, with counts and unknowns.
const week = { a: ['Quesadilla', 'Pasta salad', '', 'Quesadilla', 'Mystery box'], b: ['Bean and cheese burrito', '', '', '', 'mystery box'] };
const g = L.grocery(week, ['a', 'b'], {});
const flat = Object.fromEntries(g.aisles.flatMap((a) => a.items.map((x) => [x.name, x])));
eq(flat.Tortillas.uses, 3, 'tortillas for 2 quesadillas + 1 burrito');
eq(flat.Tortillas.lunches, ['Quesadilla', 'Bean and cheese burrito'], 'lunch names once each');
eq(flat['Shredded cheese'].aisle, 'Dairy and eggs', 'aisle');
eq(g.unknown, ['Mystery box'], 'unknown once, case-insensitive');
eq(g.aisles.map((a) => a.aisle), ['Produce', 'Bread and bakery', 'Dairy and eggs', 'Pantry'], 'aisles in store order');
const txt = L.asText(g, 'Groceries', [flat.Tortillas.key]);
eq(/Tortillas/.test(txt), false, 'ticked items left out of the text');
eq(/- Cucumber/.test(txt) && /Also check: Mystery box/.test(txt), true, 'text lists the rest');
eq(L.grocery({}, ['a'], {}).count, 0, 'empty week');

// Fill only empty days: one lunch per day for every kid, favorites first, no repeats in the week, holidays skipped.
const f = L.fill({ a: ['Pizza', '', '', '', ''] }, ['a', 'b'], ['Lemon rice', 'Poha'], 7, [4]);
eq(f.filled, 7, 'b Mon + both kids Tue-Thu');
eq(f.week.a[0], 'Pizza', 'keeps what is there');
eq([f.week.a[4], f.week.b[4]], ['', ''], 'holiday left empty');
[1, 2, 3].forEach((w) => eq(f.week.a[w], f.week.b[w], 'same lunch for both kids on day ' + w));
eq(new Set(f.week.b.slice(0, 4).map(L.key)).size, 4, 'no repeats in the week');
eq([f.week.b[0], f.week.a[1]].sort(), ['Lemon rice', 'Poha'], 'favorites used first');
eq(L.fill(f.week, ['a', 'b'], [], 1, [4]).filled, 0, 'nothing to fill');
eq(L.fill({}, ['a'], [], 3).week, L.fill({}, ['a'], [], 3).week, 'same seed, same pick');

// Gemini's answer for unknown lunches.
eq(L.itemsFromGemini('```json\n{"lunches":[{"lunch":"mystery BOX","items":["Crackers","crackers","Grapes"]},{"lunch":"Other","items":["x"]}]}\n```', ['Mystery box']), { 'mystery box': ['Crackers', 'Grapes'] }, 'maps back, drops repeats and lunches not asked');
eq(L.parseItems('- Bread\nJam, Butter;Bread'), ['Bread', 'Jam', 'Butter'], 'parse items');

console.log(n + ' lunch checks passed');
