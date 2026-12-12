/* Lunch ideas and the grocery list built from the week's lunch plan.
   All pure functions, so they run in node for tests (tests/lunch.test.js).
   itemsFor(name, custom) -> {items:[{name, aisle}], known}
   grocery(week, kidIds, custom) -> {aisles:[{aisle, items:[{name, key, uses, lunches}]}], unknown:[lunch names]}
   fill(week, kidIds, favs, seed) -> a copy of the week with empty weekdays filled from favorites and ideas. */
(function (root) {
  const AISLES = ['Produce', 'Bread and bakery', 'Dairy and eggs', 'Meat and deli', 'Frozen', 'Pantry', 'Indian grocery', 'Snacks', 'Other'];

  // Ideas grouped so the Lunch tab can show a few of each kind.
  const IDEAS = [
    ['Quick and cold', ['Turkey and cheese sandwich', 'Sunbutter and jelly sandwich', 'Hummus, pita and veggies', 'Pasta salad', 'Bagel with cream cheese', 'Cheese and crackers box', 'Veggie wrap']],
    ['Warm in a thermos', ['Mac and cheese', 'Veggie fried rice', 'Pasta with marinara', 'Tomato soup and grilled cheese', 'Chicken nuggets', 'Bean and cheese burrito', 'Noodles with veggies']],
    ['Indian favorites', ['Paneer wrap', 'Lemon rice', 'Curd rice', 'Veg pulao', 'Idli with chutney', 'Masala dosa', 'Aloo paratha', 'Chapati roll', 'Vegetable upma', 'Poha']],
    ['Fun to make', ['Mini pizzas', 'Quesadilla', 'Pancakes and fruit', 'Rice and beans bowl', 'Egg sandwich']]
  ];
  const ALL_IDEAS = IDEAS.flatMap((g) => g[1]);

  // Read in order; each match is cut out of the name so "pasta salad" isn't also read as "pasta" and "salad".
  const I = (name, aisle) => ({ name, aisle });
  const RULES = [
    [/pasta salad/, [I('Pasta', 'Pantry'), I('Cherry tomatoes', 'Produce'), I('Cucumber', 'Produce'), I('Italian dressing', 'Pantry')]],
    [/mac(?:aroni)? ?(?:and|n|&|'n') ?cheese/, [I('Macaroni', 'Pantry'), I('Cheddar cheese', 'Dairy and eggs'), I('Milk', 'Dairy and eggs'), I('Butter', 'Dairy and eggs')]],
    [/grilled cheese/, [I('Sandwich bread', 'Bread and bakery'), I('Sliced cheese', 'Dairy and eggs'), I('Butter', 'Dairy and eggs')]],
    [/(?:sun|peanut |almond )?butter (?:and|&|n) ?jelly|pb ?(?:&|and|n)? ?j|sunbutter/, [I('Sandwich bread', 'Bread and bakery'), I('Sunbutter or peanut butter', 'Pantry'), I('Jelly', 'Pantry')]],
    [/(?:veg(?:gie|etable)? )?fried rice/, [I('Rice', 'Pantry'), I('Frozen mixed vegetables', 'Frozen'), I('Eggs', 'Dairy and eggs'), I('Soy sauce', 'Pantry')]],
    [/lemon rice/, [I('Rice', 'Pantry'), I('Lemons', 'Produce'), I('Peanuts', 'Pantry'), I('Curry leaves', 'Indian grocery')]],
    [/curd rice|yogh?urt rice/, [I('Rice', 'Pantry'), I('Plain yogurt', 'Dairy and eggs')]],
    [/pulao|pilaf|biryani/, [I('Basmati rice', 'Pantry'), I('Frozen mixed vegetables', 'Frozen'), I('Whole spices', 'Indian grocery')]],
    [/rice and beans|rice ?& ?beans/, [I('Rice', 'Pantry'), I('Black beans', 'Pantry'), I('Shredded cheese', 'Dairy and eggs')]],
    [/masala dosa/, [I('Dosa batter', 'Indian grocery'), I('Potatoes', 'Produce'), I('Onions', 'Produce')]],
    [/dosa/, [I('Dosa batter', 'Indian grocery')]],
    [/idli/, [I('Idli batter', 'Indian grocery')]],
    [/chutney/, [I('Coconut chutney or chutney mix', 'Indian grocery')]],
    [/aloo paratha/, [I('Atta flour or frozen parathas', 'Indian grocery'), I('Potatoes', 'Produce')]],
    [/paratha/, [I('Frozen parathas', 'Frozen')]],
    [/chapati|roti|phulka/, [I('Chapati or atta flour', 'Indian grocery')]],
    [/(?:veg(?:gie|etable)? )?upma/, [I('Rava (semolina)', 'Indian grocery'), I('Frozen mixed vegetables', 'Frozen')]],
    [/poha/, [I('Poha', 'Indian grocery'), I('Frozen peas', 'Frozen'), I('Peanuts', 'Pantry')]],
    [/\bdal\b|lentil/, [I('Toor dal or lentils', 'Indian grocery')]],
    [/sambar/, [I('Toor dal or lentils', 'Indian grocery'), I('Sambar powder', 'Indian grocery')]],
    [/paneer/, [I('Paneer', 'Dairy and eggs')]],
    [/pizza/, [I('English muffins or pizza crust', 'Bread and bakery'), I('Pizza sauce', 'Pantry'), I('Mozzarella', 'Dairy and eggs')]],
    [/quesadilla/, [I('Tortillas', 'Bread and bakery'), I('Shredded cheese', 'Dairy and eggs')]],
    [/burrito/, [I('Tortillas', 'Bread and bakery'), I('Refried or black beans', 'Pantry'), I('Shredded cheese', 'Dairy and eggs')]],
    [/\btacos?\b/, [I('Taco shells', 'Pantry'), I('Shredded cheese', 'Dairy and eggs'), I('Lettuce', 'Produce')]],
    [/wrap/, [I('Tortillas', 'Bread and bakery')]],
    [/bagel/, [I('Bagels', 'Bread and bakery')]],
    [/cream cheese/, [I('Cream cheese', 'Dairy and eggs')]],
    [/pita/, [I('Pita bread', 'Bread and bakery')]],
    [/hummus/, [I('Hummus', 'Dairy and eggs')]],
    [/crackers?/, [I('Crackers', 'Snacks')]],
    [/sandwich|\bsubs?\b|panini/, [I('Sandwich bread', 'Bread and bakery')]],
    [/(?:chicken )?nuggets?/, [I('Chicken nuggets', 'Frozen')]],
    [/turkey/, [I('Sliced turkey', 'Meat and deli')]],
    [/\bham\b/, [I('Sliced ham', 'Meat and deli')]],
    [/chicken/, [I('Chicken', 'Meat and deli')]],
    [/tuna/, [I('Canned tuna', 'Pantry'), I('Mayo', 'Pantry')]],
    [/\beggs?\b/, [I('Eggs', 'Dairy and eggs')]],
    [/tomato soup/, [I('Tomato soup', 'Pantry')]],
    [/soup/, [I('Soup', 'Pantry')]],
    [/marinara|tomato sauce/, [I('Marinara sauce', 'Pantry')]],
    [/pasta|spaghetti|penne|noodles?|ramen/, [I('Pasta or noodles', 'Pantry')]],
    [/pancakes?/, [I('Pancake mix', 'Pantry'), I('Maple syrup', 'Pantry')]],
    [/waffles?/, [I('Frozen waffles', 'Frozen')]],
    [/salad/, [I('Lettuce', 'Produce'), I('Salad dressing', 'Pantry')]],
    [/cheese/, [I('Cheese', 'Dairy and eggs')]],
    [/beans?/, [I('Beans', 'Pantry')]],
    [/rice/, [I('Rice', 'Pantry')]],
    [/potato|aloo/, [I('Potatoes', 'Produce')]],
    [/veggies|veggie|vegetables?/, [I('Carrots', 'Produce'), I('Cucumber', 'Produce')]],
    [/fruit|berries|grapes|apple|banana/, [I('Fruit', 'Produce')]],
    [/yogh?urt/, [I('Yogurt cups', 'Dairy and eggs')]]
  ];

  const key = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const uniq = (a) => { const seen = new Set(); return a.filter((x) => { const k = key(x); if (!k || seen.has(k)) return false; seen.add(k); return true; }); };
  const itemKey = (s) => key(s).replace(/(es|s)$/, '');

  // custom: {lunch name key -> [item names]} set by the parent; wins over the built-in rules.
  function itemsFor(name, custom) {
    const k = key(name); if (!k) return { items: [], known: true };
    const c = custom && custom[k];
    if (Array.isArray(c) && c.length) return { items: c.map((x) => I(String(x), aisleOf(x))), known: true };
    let rest = ' ' + String(name).toLowerCase().replace(/[_]+/g, ' ') + ' '; const out = [];
    for (const [re, items] of RULES) {
      const g = new RegExp(re.source, 'g');
      if (g.test(rest)) { items.forEach((it) => { if (!out.some((o) => o.name === it.name)) out.push(it); }); rest = rest.replace(g, ' '); }
    }
    // A generic item goes when a more exact one is there, like "Cheese" next to "Shredded cheese".
    const items = out.filter((it) => !GENERIC.includes(it.name) || !out.some((o) => o !== it && o.name.toLowerCase().includes(it.name.toLowerCase().split(' ')[0])));
    return { items, known: items.length > 0 };
  }
  const GENERIC = ['Cheese', 'Beans', 'Rice', 'Pasta or noodles', 'Chicken', 'Soup'];
  // Best guess at an aisle for an item the parent typed.
  function aisleOf(item) {
    const s = ' ' + String(item).toLowerCase() + ' ';
    for (const [, items] of RULES) for (const it of items) if (itemKey(it.name) === itemKey(item)) return it.aisle;
    if (/milk|cheese|yogh?urt|butter|egg|paneer|cream/.test(s)) return 'Dairy and eggs';
    if (/bread|bun|bagel|tortilla|wrap|pita|muffin/.test(s)) return 'Bread and bakery';
    if (/chicken|turkey|ham|beef|fish|salami|deli/.test(s)) return 'Meat and deli';
    if (/frozen/.test(s)) return 'Frozen';
    if (/dal|atta|rava|masala|batter|ghee|curry leaves|poha|besan/.test(s)) return 'Indian grocery';
    if (/apple|banana|grape|berr|orange|lemon|lime|tomato|cucumber|carrot|lettuce|spinach|onion|potato|pepper|fruit|veg|avocado|corn|peas/.test(s)) return 'Produce';
    if (/chips|cracker|cookie|bar\b|bars|pretzel|popcorn|snack/.test(s)) return 'Snacks';
    if (/rice|pasta|noodle|sauce|oil|salt|sugar|flour|beans|jam|jelly|syrup|soup|cereal/.test(s)) return 'Pantry';
    return 'Other';
  }

  // week: {kidId: [5 lunch names]} for Mon..Fri.
  function grocery(week, kidIds, custom) {
    const map = new Map(), unknown = []; week = week || {};
    for (const k of kidIds) {
      const days = week[k] || [];
      for (let w = 0; w < 5; w++) {
        const lunch = String(days[w] || '').trim(); if (!lunch) continue;
        const r = itemsFor(lunch, custom);
        if (!r.known) { if (!unknown.some((u) => key(u) === key(lunch))) unknown.push(lunch); continue; }
        for (const it of r.items) {
          const ik = itemKey(it.name);
          const cur = map.get(ik) || { name: it.name, key: ik, aisle: it.aisle, uses: 0, lunches: [] };
          cur.uses++; if (!cur.lunches.includes(lunch)) cur.lunches.push(lunch);
          map.set(ik, cur);
        }
      }
    }
    const aisles = AISLES.map((a) => ({ aisle: a, items: [...map.values()].filter((x) => x.aisle === a).sort((x, y) => (x.name < y.name ? -1 : 1)) })).filter((a) => a.items.length);
    return { aisles, unknown, count: map.size };
  }

  // Plain text for sending by text message or pasting into Reminders.
  function asText(list, title, ticked) {
    const lines = [title || 'Grocery list'];
    for (const a of list.aisles) {
      const left = a.items.filter((x) => !(ticked && ticked.includes(x.key))); if (!left.length) continue;
      lines.push('', a.aisle + ':'); left.forEach((x) => lines.push('- ' + x.name + (x.uses > 1 ? ' (' + x.uses + ' lunches)' : '')));
    }
    if (list.unknown.length) lines.push('', 'Also check: ' + list.unknown.join(', '));
    return lines.join('\n');
  }

  // Fills only empty weekdays, one lunch per day shared by every kid with an empty box that day (one thing to cook).
  // Favorites first, then ideas, no lunch twice in the week (unless there aren't enough). skip: weekday numbers 0-4
  // to leave empty, like school holidays. seed makes the pick repeatable.
  function fill(week, kidIds, favs, seed, skip) {
    const out = JSON.parse(JSON.stringify(week || {}));
    const pool = [...new Set([...(favs || []).filter((f) => String(f).trim()), ...ALL_IDEAS])];
    let s = (seed >>> 0) || 1; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const order = pool.map((p, i) => [p, i < (favs || []).length ? rnd() : 1 + rnd()]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
    kidIds.forEach((k) => { out[k] = [0, 1, 2, 3, 4].map((i) => (out[k] && typeof out[k][i] === 'string' ? out[k][i] : '')); });
    const used = new Set(kidIds.flatMap((k) => out[k].filter(Boolean).map(key)));
    let filled = 0, at = 0;
    for (let w = 0; w < 5; w++) {
      if (skip && skip.includes(w)) continue;
      const empty = kidIds.filter((k) => !out[k][w].trim()); if (!empty.length) continue;
      let pick = '';
      for (let t = 0; t < order.length; t++) { const c = order[(at + t) % order.length]; if (!used.has(key(c))) { pick = c; at = (at + t + 1) % order.length; break; } }
      if (!pick) { pick = order[at % order.length]; at++; }
      used.add(key(pick)); empty.forEach((k) => { out[k][w] = pick; filled++; });
    }
    return { week: out, filled };
  }

  // Cleans the parent's own lunch -> items list before saving it.
  function cleanCustom(o) {
    const out = {}; if (!o || typeof o !== 'object') return out;
    Object.entries(o).slice(0, 300).forEach(([k, v]) => {
      const kk = key(k); if (!kk || !Array.isArray(v)) return;
      const items = uniq(v.map((x) => String(x || '').trim().slice(0, 60))).slice(0, 20);
      if (items.length) out[kk] = items;
    });
    return out;
  }
  const parseItems = (txt) => uniq(String(txt || '').split(/[\n,;]+/).map((x) => x.trim().replace(/^[-•*]\s*/, '').slice(0, 60))).slice(0, 20);

  // Asking Gemini what goes into lunches the rules don't know.
  const ITEMS_SCHEMA = { type: 'OBJECT', properties: { lunches: { type: 'ARRAY', items: { type: 'OBJECT', properties: { lunch: { type: 'STRING' }, items: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['lunch', 'items'] } } }, required: ['lunches'] };
  function itemsPrompt(names) {
    return 'For each kid\'s school lunch below, list the grocery items a parent in New Jersey would buy to make it (3 to 6 short item names, no amounts, skip salt, water and oil). Keep the lunch names exactly as given.\n' + names.map((n) => '- ' + n).join('\n');
  }
  function itemsFromGemini(json, names) {
    let o = json; if (typeof o === 'string') { try { o = JSON.parse(o.replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '')); } catch (e) { o = null; } }
    const out = {}; const want = new Map(names.map((n) => [key(n), n]));
    (o && Array.isArray(o.lunches) ? o.lunches : []).forEach((x) => { const k = key(x && x.lunch); if (want.has(k) && Array.isArray(x.items)) { const it = parseItems(x.items.join('\n')); if (it.length) out[k] = it; } });
    return out;
  }

  const api = { AISLES, IDEAS, ALL_IDEAS, itemsFor, aisleOf, grocery, asText, fill, cleanCustom, parseItems, key, ITEMS_SCHEMA, itemsPrompt, itemsFromGemini };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KPLunch = api;
})(typeof self !== 'undefined' ? self : this);
