/* bodycorp — engine
 * On-device AI layer: natural-language logging, food & supplement knowledge,
 * demo-data generation, statistics and insight answers.
 * Everything here runs locally; server.js can upgrade parsing/answers with Claude.
 */
(function () {
  const BC = (window.BC = window.BC || {});

  /* ───────────────────────── Systems ───────────────────────── */
  BC.SYSTEMS = [
    { id: 'fuel',  name: 'Fuel',    unit: 'kcal',  color: '#c8f78e', desc: 'Meals, macros & calories' },
    { id: 'stack', name: 'Stack',   unit: 'doses', color: '#f2ffe2', desc: 'Supplements & medication' },
    { id: 'move',  name: 'Move',    unit: 'steps', color: '#7fdd70', desc: 'Walking, steps & distance' },
    { id: 'train', name: 'Train',   unit: 'min',   color: '#46b25c', desc: 'Gym, runs & sessions' },
    { id: 'sleep', name: 'Sleep',   unit: 'h',     color: '#2f8b57', desc: 'Duration & consistency' },
    { id: 'water', name: 'Hydrate', unit: 'ml',    color: '#a3ebcc', desc: 'Water & electrolytes' },
    { id: 'mind',  name: 'Mind',    unit: 'score', color: '#e4f2c2', desc: 'Mood, focus & meditation' },
    { id: 'body',  name: 'Body',    unit: 'kg',    color: '#ffffff', desc: 'Weight & composition' },
  ];
  BC.SYS = Object.fromEntries(BC.SYSTEMS.map((s, i) => [s.id, { ...s, i }]));

  /* ───────────────────────── Food knowledge ─────────────────────────
   * [aliases, unit, grams per unit, kcal, protein, carbs, fat] per unit  */
  const F = [
    [['egg', 'eggs', 'boiled egg', 'fried egg', 'scrambled egg', 'scrambled eggs'], 'egg', 50, 72, 6.3, 0.4, 4.8],
    [['egg white', 'egg whites'], 'white', 33, 17, 3.6, 0.2, 0.1],
    [['toast', 'bread', 'slice of bread', 'sourdough'], 'slice', 40, 105, 4, 19, 1.3],
    [['bagel'], 'bagel', 100, 270, 10, 53, 1.7],
    [['avocado', 'avo'], 'half', 75, 120, 1.5, 6.4, 11],
    [['avocado toast'], 'slice', 120, 260, 6, 26, 15],
    [['oats', 'oatmeal', 'porridge', 'overnight oats'], 'bowl', 240, 300, 10, 54, 6],
    [['greek yogurt', 'yogurt', 'yoghurt', 'skyr'], 'cup', 200, 146, 20, 8, 3.8],
    [['granola'], 'serving', 45, 210, 5, 30, 8],
    [['banana', 'bananas'], 'banana', 118, 105, 1.3, 27, 0.4],
    [['apple', 'apples'], 'apple', 182, 95, 0.5, 25, 0.3],
    [['berries', 'blueberries', 'strawberries', 'raspberries'], 'cup', 148, 70, 1, 17, 0.4],
    [['orange', 'oranges'], 'orange', 130, 62, 1.2, 15, 0.2],
    [['grapes'], 'cup', 150, 104, 1, 27, 0.2],
    [['protein shake', 'shake', 'whey', 'protein powder', 'scoop of protein', 'scoop of whey'], 'scoop', 32, 125, 24, 3, 1.5],
    [['protein bar'], 'bar', 60, 210, 20, 22, 7],
    [['coffee', 'black coffee', 'espresso', 'americano'], 'cup', 240, 3, 0.3, 0, 0],
    [['latte', 'flat white', 'cappuccino'], 'cup', 300, 150, 9, 13, 7],
    [['milk'], 'cup', 244, 122, 8, 12, 4.8],
    [['chicken', 'chicken breast', 'grilled chicken'], 'serving', 150, 248, 46, 0, 5.4],
    [['chicken thigh', 'chicken thighs'], 'serving', 150, 310, 38, 0, 17],
    [['rice', 'white rice', 'brown rice', 'jasmine rice'], 'cup', 158, 205, 4.3, 45, 0.4],
    [['pasta', 'spaghetti', 'penne'], 'cup', 140, 220, 8, 43, 1.3],
    [['salmon'], 'fillet', 150, 312, 34, 0, 19],
    [['tuna'], 'can', 140, 160, 35, 0, 1.4],
    [['steak', 'beef', 'sirloin', 'ribeye'], 'serving', 180, 430, 48, 0, 26],
    [['ground beef', 'mince'], 'serving', 150, 375, 39, 0, 23],
    [['turkey'], 'serving', 150, 225, 45, 0, 4],
    [['shrimp', 'prawns'], 'serving', 140, 140, 32, 1, 1],
    [['tofu'], 'serving', 150, 120, 14, 3, 7],
    [['broccoli'], 'cup', 91, 31, 2.5, 6, 0.3],
    [['salad', 'green salad', 'side salad'], 'bowl', 150, 60, 2, 8, 2.5],
    [['caesar salad'], 'bowl', 300, 470, 22, 17, 36],
    [['vegetables', 'veggies', 'mixed veg'], 'cup', 150, 70, 3, 13, 0.5],
    [['sweet potato', 'sweet potatoes'], 'potato', 150, 130, 2.4, 30, 0.2],
    [['potato', 'potatoes', 'mashed potato'], 'potato', 170, 160, 4.3, 37, 0.2],
    [['fries', 'chips', 'french fries'], 'serving', 117, 365, 4, 48, 17],
    [['burger', 'cheeseburger', 'hamburger'], 'burger', 220, 560, 30, 40, 30],
    [['pizza', 'slice of pizza'], 'slice', 107, 285, 12, 36, 10],
    [['burrito'], 'burrito', 350, 720, 34, 82, 26],
    [['burrito bowl', 'poke bowl', 'grain bowl', 'buddha bowl'], 'bowl', 450, 640, 42, 68, 20],
    [['sandwich', 'sub', 'wrap'], 'sandwich', 230, 450, 25, 45, 17],
    [['sushi', 'sushi roll'], 'roll', 200, 300, 12, 48, 6],
    [['ramen'], 'bowl', 500, 550, 22, 70, 20],
    [['tacos', 'taco'], 'taco', 100, 210, 10, 20, 10],
    [['soup'], 'bowl', 350, 180, 9, 22, 6],
    [['curry'], 'serving', 350, 520, 28, 30, 30],
    [['stir fry'], 'serving', 350, 450, 30, 40, 18],
    [['peanut butter', 'pb'], 'tbsp', 16, 95, 3.5, 3.5, 8],
    [['almonds', 'nuts', 'mixed nuts', 'cashews', 'walnuts'], 'handful', 28, 165, 6, 6, 14],
    [['cheese', 'cheddar'], 'slice', 28, 113, 7, 0.4, 9.3],
    [['cottage cheese'], 'cup', 226, 206, 28, 8, 9],
    [['hummus'], 'tbsp', 15, 25, 1.2, 2, 1.4],
    [['olive oil', 'oil'], 'tbsp', 14, 119, 0, 0, 13.5],
    [['butter'], 'tbsp', 14, 102, 0.1, 0, 11.5],
    [['honey'], 'tbsp', 21, 64, 0, 17, 0],
    [['dark chocolate', 'chocolate'], 'square', 10, 55, 0.8, 4.6, 4],
    [['cookie', 'cookies'], 'cookie', 30, 140, 1.5, 19, 7],
    [['ice cream'], 'scoop', 66, 137, 2.3, 16, 7],
    [['donut', 'doughnut'], 'donut', 60, 250, 3, 30, 14],
    [['croissant'], 'croissant', 57, 230, 5, 26, 12],
    [['pancakes', 'pancake'], 'pancake', 77, 175, 5, 22, 7],
    [['smoothie'], 'glass', 350, 250, 6, 50, 3],
    [['orange juice', 'juice', 'oj'], 'glass', 248, 112, 1.7, 26, 0.5],
    [['beer'], 'beer', 355, 153, 1.6, 13, 0],
    [['wine', 'glass of wine', 'red wine'], 'glass', 150, 125, 0.1, 4, 0],
    [['soda', 'coke', 'cola'], 'can', 355, 140, 0, 39, 0],
    [['energy drink', 'red bull', 'monster'], 'can', 250, 110, 0, 27, 0],
    [['rice cake', 'rice cakes'], 'cake', 9, 35, 0.7, 7.3, 0.3],
    [['beans', 'black beans', 'chickpeas', 'lentils'], 'cup', 172, 227, 15, 41, 0.9],
    [['quinoa'], 'cup', 185, 222, 8, 39, 3.6],
    [['bacon'], 'slice', 8, 43, 3, 0.1, 3.3],
    [['sausage', 'sausages'], 'sausage', 75, 230, 10, 2, 20],
    [['ham'], 'slice', 28, 30, 5, 0.7, 1],
    [['jerky', 'beef jerky'], 'serving', 28, 116, 9, 3, 7],
    [['popcorn'], 'cup', 8, 31, 1, 6, 0.4],
    [['crisps', 'potato chips'], 'bag', 28, 152, 2, 15, 10],
    [['acai bowl', 'açaí bowl'], 'bowl', 340, 480, 7, 80, 14],
    [['omelette', 'omelet'], 'omelette', 180, 320, 22, 3, 24],
    [['kombucha'], 'bottle', 473, 60, 0, 14, 0],
    [['matcha'], 'cup', 300, 120, 6, 16, 4],
    [['tea', 'green tea'], 'cup', 240, 2, 0, 0, 0],
  ];
  BC.FOODS = F.map(([aliases, unit, g, kcal, p, c, f]) => ({ aliases, name: cap(aliases[0]), unit, g, kcal, p, c, f }));

  BC.SUPPLEMENTS = [
    { aliases: ['creatine'], name: 'Creatine', dose: '5 g', time: 'AM' },
    { aliases: ['vitamin d', 'vit d', 'd3', 'vitamin d3'], name: 'Vitamin D3', dose: '2000 IU', time: 'AM' },
    { aliases: ['omega 3', 'omega-3', 'fish oil', 'omega'], name: 'Omega-3', dose: '1 g', time: 'AM' },
    { aliases: ['magnesium', 'mag glycinate', 'magnesium glycinate'], name: 'Magnesium', dose: '300 mg', time: 'PM' },
    { aliases: ['multivitamin', 'multi', 'multis'], name: 'Multivitamin', dose: '1 cap', time: 'AM' },
    { aliases: ['zinc'], name: 'Zinc', dose: '15 mg', time: 'PM' },
    { aliases: ['ashwagandha'], name: 'Ashwagandha', dose: '600 mg', time: 'PM' },
    { aliases: ['vitamin c', 'vit c'], name: 'Vitamin C', dose: '500 mg', time: 'AM' },
    { aliases: ['b12', 'vitamin b12', 'b complex'], name: 'B12', dose: '1000 mcg', time: 'AM' },
    { aliases: ['collagen'], name: 'Collagen', dose: '10 g', time: 'AM' },
    { aliases: ['electrolytes', 'lmnt', 'electrolyte'], name: 'Electrolytes', dose: '1 stick', time: 'AM' },
    { aliases: ['melatonin'], name: 'Melatonin', dose: '0.5 mg', time: 'PM' },
    { aliases: ['iron'], name: 'Iron', dose: '18 mg', time: 'AM' },
    { aliases: ['probiotic', 'probiotics'], name: 'Probiotic', dose: '1 cap', time: 'AM' },
    { aliases: ['l-theanine', 'theanine'], name: 'L-Theanine', dose: '200 mg', time: 'AM' },
    { aliases: ['caffeine pill', 'caffeine'], name: 'Caffeine', dose: '100 mg', time: 'AM' },
    { aliases: ['turmeric', 'curcumin'], name: 'Curcumin', dose: '500 mg', time: 'PM' },
    { aliases: ['beta alanine', 'beta-alanine'], name: 'Beta-alanine', dose: '3.2 g', time: 'AM' },
    { aliases: ['pre workout', 'preworkout', 'pre-workout'], name: 'Pre-workout', dose: '1 scoop', time: 'AM' },
  ];

  /* ───────────────────────── Utilities ───────────────────────── */
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  BC.cap = cap;
  const DAY = 864e5;
  BC.DAY = DAY;
  BC.dayKey = (t) => { const d = new Date(t); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
  BC.startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  BC.uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  BC.fmt = (n, d = 0) => (n == null || isNaN(n) ? '—' : Number(n).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d }));
  BC.hm = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(' ', '').toLowerCase();
  BC.dshort = (t) => new Date(t).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  BC.hours = (h) => `${Math.floor(h)}h${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;

  function rng(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  BC.rng = rng;

  const NUMWORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, half: 0.5, couple: 2, few: 3, dozen: 12, some: 1, double: 2 };
  const UNITS = {
    g: ['g', 'gram', 'grams', 'gr'], kg: ['kg', 'kilo', 'kilos'], oz: ['oz', 'ounce', 'ounces'], lb: ['lb', 'lbs', 'pound', 'pounds'],
    ml: ['ml', 'milliliter', 'milliliters'], l: ['l', 'liter', 'liters', 'litre', 'litres'],
    cup: ['cup', 'cups', 'mug', 'mugs'], tbsp: ['tbsp', 'tablespoon', 'tablespoons'], tsp: ['tsp', 'teaspoon', 'teaspoons'],
    glass: ['glass', 'glasses'], bottle: ['bottle', 'bottles'], slice: ['slice', 'slices'], scoop: ['scoop', 'scoops'],
    bowl: ['bowl', 'bowls'], piece: ['piece', 'pieces', 'pc'], serving: ['serving', 'servings', 'portion', 'plate'], can: ['can', 'cans'],
    handful: ['handful', 'handfuls'], large: ['large', 'big'], small: ['small'],
  };
  const UNIT_LOOKUP = {};
  Object.entries(UNITS).forEach(([k, arr]) => arr.forEach((a) => (UNIT_LOOKUP[a] = k)));

  /* ───────────────────────── Natural-language parser ───────────────────────── */
  function parseTime(text, now) {
    let base = now;
    let mealSlot = null;
    const lower = text.toLowerCase();
    if (/\byesterday\b/.test(lower)) base -= DAY;
    const m = lower.match(/\b(?:at|@)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/) || lower.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
    let hourSet = null;
    if (m) {
      let h = +m[1]; const mi = +(m[2] || 0);
      if (m[3] === 'pm' && h < 12) h += 12;
      if (m[3] === 'am' && h === 12) h = 0;
      if (!m[3] && h < 7) h += 12;
      hourSet = [h, mi];
    }
    const slots = { breakfast: [8, 0], brekkie: [8, 0], lunch: [12, 45], dinner: [19, 15], supper: [19, 15], snack: null, 'this morning': [8, 30], tonight: [20, 30], 'last night': [21, 0] };
    for (const k of Object.keys(slots)) if (lower.includes(k)) { mealSlot = k; if (!hourSet && slots[k]) hourSet = slots[k]; }
    if (hourSet) { const d = new Date(base); d.setHours(hourSet[0], hourSet[1], 0, 0); base = d.getTime(); }
    if (base > now) base = now;
    return { t: base, slot: mealSlot };
  }

  function readQty(tokens) {
    // returns {qty, unit, rest}
    let qty = null, unit = null, i = 0;
    const t0 = tokens[0];
    if (t0 != null) {
      const frac = t0.match(/^(\d+)\/(\d+)$/);
      if (frac) { qty = +frac[1] / +frac[2]; i = 1; }
      else if (/^\d+(\.\d+)?[a-z]+$/.test(t0)) { // 200g, 2cups
        const mm = t0.match(/^(\d+(?:\.\d+)?)([a-z]+)$/);
        if (UNIT_LOOKUP[mm[2]]) { qty = +mm[1]; unit = UNIT_LOOKUP[mm[2]]; i = 1; }
        else if (mm[2] === 'x') { qty = +mm[1]; i = 1; }
      } else if (/^\d+(\.\d+)?$/.test(t0)) { qty = +t0; i = 1; }
      else if (NUMWORDS[t0] != null) { qty = NUMWORDS[t0]; i = 1; if (t0 === 'half' && tokens[1] === 'a') i = 2; }
    }
    if (!unit && tokens[i] && UNIT_LOOKUP[tokens[i]]) { unit = UNIT_LOOKUP[tokens[i]]; i++; if (tokens[i] === 'of') i++; }
    return { qty, unit, rest: tokens.slice(i).join(' ') };
  }

  function findAlias(text, list) {
    let best = null, bestLen = 0;
    for (const item of list) for (const a of item.aliases) {
      const re = new RegExp(`(^|[^a-z])${a.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')}($|[^a-z])`);
      if (a.length > bestLen && re.test(text)) { best = item; bestLen = a.length; }
    }
    return best;
  }

  function foodRecord(seg, t) {
    const toks = seg.split(/\s+/).filter(Boolean);
    const { qty, unit, rest } = readQty(toks);
    const food = findAlias(rest || seg, BC.FOODS) || findAlias(seg, BC.FOODS);
    if (!food) return null;
    let mult = qty == null ? 1 : qty;
    if (unit === 'g') mult = qty / food.g;
    else if (unit === 'kg') mult = (qty * 1000) / food.g;
    else if (unit === 'oz') mult = (qty * 28.35) / food.g;
    else if (unit === 'lb') mult = (qty * 453.6) / food.g;
    else if (unit === 'ml') mult = qty / food.g;
    else if (unit === 'large') mult = (qty || 1) * 1.4;
    else if (unit === 'small') mult = (qty || 1) * 0.7;
    else if (unit === 'tbsp' && food.unit !== 'tbsp') mult = (qty * 15) / food.g;
    else if (unit === 'cup' && food.unit !== 'cup') mult = (qty * 200) / food.g;
    if (/\b(double|big|large)\b/.test(seg) && unit !== 'large') mult *= 1.4;
    const amt = unit && !['large', 'small'].includes(unit) ? `${BC.fmt(qty, qty % 1 ? 1 : 0)} ${unit}` : `${BC.fmt(mult, mult % 1 ? 1 : 0)} ${food.unit}${mult > 1 && !/s$/.test(food.unit) ? 's' : ''}`;
    return {
      kind: 'fuel', t, label: food.name, amount: amt,
      kcal: Math.round(food.kcal * mult), p: +(food.p * mult).toFixed(1), c: +(food.c * mult).toFixed(1), f: +(food.f * mult).toFixed(1),
    };
  }

  function minutes(seg) {
    let m = seg.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b(?:\s*(?:and\s*)?(\d+)\s*(?:m|min|mins|minutes)?)?/);
    if (m) return +m[1] * 60 + (+m[2] || 0);
    m = seg.match(/(\d+)\s*(?:m|min|mins|minute|minutes)\b/);
    if (m) return +m[1];
    if (/half an hour|half hour/.test(seg)) return 30;
    if (/an hour|one hour/.test(seg)) return 60;
    return null;
  }
  function km(seg) {
    let m = seg.match(/(\d+(?:\.\d+)?)\s*(?:km|k|kilometers|kilometres)\b/); if (m) return +m[1];
    m = seg.match(/(\d+(?:\.\d+)?)\s*(?:mi|mile|miles)\b/); if (m) return +m[1] * 1.609;
    return null;
  }

  /** Parse free text into structured records. Returns {records, unknown[]} */
  BC.parse = function (input, now = Date.now()) {
    const text = input.toLowerCase().replace(/[’']/g, "'").replace(/(\d),(\d{3})/g, '$1$2').trim();
    const { t, slot } = parseTime(text, now);
    const records = [];
    const unknown = [];

    // Split into segments; keep "and" inside known compound foods intact
    const segs = text
      .replace(/\b(for|at) (breakfast|lunch|dinner|supper|snack)\b/g, ',')
      .replace(/\b(yesterday|today|this morning|tonight|last night)\b/g, ',')
      .replace(/\b(at|@)\s*\d{1,2}(:\d{2})?\s*(am|pm)?\b/g, ',')
      .replace(/\b(i had|i ate|had|ate|i drank|drank|i took|took|just|then|also|plus|i did|did|i)\b/g, ' ')
      .split(/,|;|\+|\band\b|\bwith\b|\n|\.(?!\d)/)
      .map((s) => s.trim())
      .filter(Boolean);

    const recOf = (seg) => {
      // Sleep
      if (/\b(slept|sleep|asleep|nap|napped)\b/.test(seg)) {
        let h = null;
        const range = seg.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:to|-|until|till)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
        if (range) { let a = +range[1] + (+range[2] || 0) / 60, b = +range[4] + (+range[5] || 0) / 60; if (range[3] === 'pm' || (!range[3] && a >= 7 && a < 12)) a += a < 12 ? 12 : 0; h = (b - a + 24) % 24; }
        else { const m = minutes(seg); if (m) h = m / 60; else { const n = seg.match(/(\d+(?:\.\d+)?)/); if (n) h = +n[1]; } }
        if (h) { const nap = /nap/.test(seg); return { kind: 'sleep', label: nap ? 'Nap' : 'Sleep', hours: +h.toFixed(2), amount: BC.hours(h), quality: /badly|bad|poor|rough|terrible/.test(seg) ? 2 : /great|deep|amazing|well/.test(seg) ? 5 : 4 }; }
      }
      // Water
      if (/\b(water|h2o|hydrat)/.test(seg) && !/watermelon/.test(seg)) {
        const { qty, unit } = readQty(seg.split(/\s+/));
        let ml = 250 * (qty || 1);
        if (unit === 'ml') ml = qty; else if (unit === 'l') ml = qty * 1000; else if (unit === 'bottle') ml = 500 * qty; else if (unit === 'oz') ml = qty * 29.6;
        const lm = seg.match(/(\d+(?:\.\d+)?)\s*(l|liters?|litres?)\b/); if (lm) ml = +lm[1] * 1000;
        return { kind: 'water', label: 'Water', ml: Math.round(ml), amount: `${BC.fmt(ml)} ml` };
      }
      // Supplements
      const sup = findAlias(seg, BC.SUPPLEMENTS);
      if (sup && !/\bshake\b/.test(seg)) {
        const dm = seg.match(/(\d+(?:\.\d+)?)\s*(mg|g|iu|mcg|caps?|pills?|tabs?)/);
        return { kind: 'stack', label: sup.name, amount: dm ? `${dm[1]} ${dm[2]}` : sup.dose };
      }
      // Steps / walking
      const st = seg.match(/(\d[\d,.]*)\s*(k)?\s*steps/);
      if (st) { const n = parseFloat(st[1].replace(/,/g, '')) * (st[2] ? 1000 : 1); return { kind: 'move', label: 'Steps', steps: Math.round(n), km: +(n / 1350).toFixed(2), min: Math.round(n / 110), amount: `${BC.fmt(n)} steps` }; }
      if (/\b(walk|walked|walking|hike|hiked|hiking|stroll)\b/.test(seg)) {
        const mn = minutes(seg), k = km(seg);
        const mins = mn || (k ? k * 12 : 30); const kms = k || mins / 12;
        const steps = Math.round(kms * 1350);
        return { kind: 'move', label: /hik/.test(seg) ? 'Hike' : 'Walk', steps, km: +kms.toFixed(2), min: Math.round(mins), amount: `${Math.round(mins)} min · ${kms.toFixed(1)} km` };
      }
      // Training
      const TR = [
        [/\b(ran|run|running|jog|jogged|jogging)\b/, 'Run', 10.5], [/\b(cycl|bike|biked|biking|spin|peloton)/, 'Ride', 8.5],
        [/\b(swim|swam|swimming)\b/, 'Swim', 9], [/\b(yoga|stretch|mobility|pilates)\b/, 'Yoga', 4],
        [/\b(hiit|crossfit|circuit|conditioning)\b/, 'HIIT', 11], [/\b(push day|pull day|leg day|legs|chest|back|arms|shoulders|upper body|lower body|full body)\b/, null, 7],
        [/\b(gym|lift|lifted|lifting|weights|workout|worked out|train|trained|session|strength)\b/, 'Strength', 7],
        [/\b(tennis|padel|football|soccer|basketball|climb|climbing|boxing|bjj)\b/, null, 9],
      ];
      for (const [re, name, kpm] of TR) {
        const mm = seg.match(re);
        if (mm) {
          const k = km(seg); let mins = minutes(seg) || (k ? k * 6 : 45);
          const label = name || cap(mm[0]);
          const extra = name === 'Run' && k ? { km: +k.toFixed(2), steps: Math.round(k * 1250) } : {};
          return { kind: 'train', label, min: Math.round(mins), kcal: Math.round(mins * kpm), amount: `${Math.round(mins)} min${k ? ` · ${k.toFixed(1)} km` : ''}`, ...extra };
        }
      }
      // Mind
      if (/\b(meditat|breathwork|breathing)/.test(seg)) { const mn = minutes(seg) || 10; return { kind: 'mind', label: 'Meditation', min: mn, amount: `${mn} min` }; }
      if (/\b(journal|journaled|journalled|gratitude)\b/.test(seg)) return { kind: 'mind', label: 'Journal', min: minutes(seg) || 5, amount: 'entry' };
      if (/\b(read|reading)\b/.test(seg) && /\b(min|page|book|hour)/.test(seg)) { const mn = minutes(seg) || 20; return { kind: 'mind', label: 'Reading', min: mn, amount: `${mn} min` }; }
      const mood = seg.match(/\b(mood|energy|focus|stress)\b[^\d]*(\d+(?:\.\d)?)/);
      if (mood) { const v = Math.min(10, +mood[2]); return { kind: 'mind', label: cap(mood[1]), score: v, amount: `${v}/10` }; }
      const feel = [[/\b(amazing|incredible|great|fantastic|awesome|happy|energized|motivated)\b/, 9], [/\b(good|fine|solid|calm|focused)\b/, 7], [/\b(ok|okay|meh|alright)\b/, 5], [/\b(tired|stressed|anxious|low|sad|exhausted|drained|sore)\b/, 3]];
      if (/\b(feel|feeling|felt|mood|i'm|im)\b/.test(seg)) for (const [re, v] of feel) if (re.test(seg)) return { kind: 'mind', label: 'Mood', score: v, amount: `${v}/10 · ${seg.match(re)[0]}` };
      // Weight
      const w = seg.match(/\b(?:weigh|weighed|weight|scale)\b[^\d]*(\d+(?:\.\d+)?)\s*(kg|lb|lbs|pounds)?/);
      if (w) { const kg = /lb|pound/.test(w[2] || '') ? +w[1] * 0.4536 : +w[1]; return { kind: 'body', label: 'Weight', kg: +kg.toFixed(1), amount: `${kg.toFixed(1)} kg` }; }
      // Food (last)
      return foodRecord(seg, t);
    };

    for (const seg of segs) {
      if (seg.length < 2) continue;
      const r = recOf(seg);
      if (r) { r.t = r.t || t; records.push(r); }
      else if (/[a-z]{3,}/.test(seg) && !/^(the|my|some|it|was|so|very|really|a|of)$/.test(seg)) unknown.push(seg);
    }

    // Unknown things that look like food (meal slot given) → estimated
    if (unknown.length && (slot || /\b(ate|had|eat|meal|lunch|dinner|breakfast)\b/.test(text))) {
      for (const u of unknown.splice(0)) {
        records.push({ kind: 'fuel', t, label: cap(u), amount: 'est. portion', kcal: 420, p: 22, c: 45, f: 16, estimated: true });
      }
    }
    records.forEach((r) => { r.id = BC.uid(); r.src = 'ai'; if (slot && r.kind === 'fuel') r.slot = slot; });
    return { records, unknown };
  };

  /** Is this input a question rather than a log? */
  BC.isQuestion = (s) => /\?\s*$/.test(s) || /^(how|what|when|why|which|who|should|am i|do i|did i|is my|are my|can i|was|where|show|tell|give|compare|summar|analy|suggest|plan|recommend)\b/i.test(s.trim());

  /* ───────────────────────── Demo corpus ───────────────────────── */
  const MEALS = {
    breakfast: [
      '3 eggs, 2 slices toast, black coffee', 'greek yogurt, berries, granola, latte', 'oatmeal, banana, 1 tbsp peanut butter, coffee',
      'protein shake, banana, coffee', 'avocado toast, 2 eggs, flat white', 'omelette, toast, orange juice', 'skyr, blueberries, honey, coffee',
      'bagel, cheese, coffee', 'pancakes, bacon, coffee',
    ],
    lunch: [
      'chicken breast, rice, broccoli', 'burrito bowl', 'tuna sandwich, apple', 'salmon, quinoa, salad', 'chicken caesar salad',
      'poke bowl', 'turkey wrap, chips', 'sushi roll, miso soup', 'chicken, sweet potato, veggies', 'ramen', 'leftover curry, rice',
    ],
    dinner: [
      'steak, potatoes, salad', 'salmon, rice, broccoli', 'chicken thighs, pasta, veggies', 'stir fry, rice', 'tacos, tacos, beans',
      '2 slices pizza, salad', 'burger, fries', 'shrimp, quinoa, vegetables', 'tofu curry, rice', 'ground beef, rice, beans', 'spaghetti, side salad, wine',
    ],
    snack: ['protein bar', 'apple, 2 tbsp peanut butter', 'handful almonds', 'cottage cheese, berries', 'protein shake', 'banana', 'dark chocolate, 3 squares', 'rice cakes, hummus', 'beef jerky', 'cookie', 'matcha'],
  };

  BC.DEFAULT_STACK = [
    { name: 'Creatine', dose: '5 g', time: 'AM' },
    { name: 'Vitamin D3', dose: '2000 IU', time: 'AM' },
    { name: 'Omega-3', dose: '1 g', time: 'AM' },
    { name: 'Multivitamin', dose: '1 cap', time: 'AM' },
    { name: 'Magnesium', dose: '300 mg', time: 'PM' },
  ];

  BC.DEFAULT_GOALS = { kcal: 2200, p: 140, steps: 10000, water: 3000, sleep: 7.5, train: 4, weight: 80 };

  BC.seed = function (days = 120, now = Date.now()) {
    const R = rng(20261206);
    const pick = (a) => a[Math.floor(R() * a.length)];
    const recs = [];
    const today0 = BC.startOfDay(now);
    let weight = 85.2;
    const add = (o) => { o.id = BC.uid(); o.src = 'seed'; recs.push(o); };
    const at = (d0, h) => d0 + h * 3600e3;

    for (let d = days - 1; d >= 0; d--) {
      const d0 = today0 - d * DAY;
      const prog = 1 - d / days; // 0 → 1 improvement over time
      const dow = new Date(d0).getDay();
      const weekend = dow === 0 || dow === 6;
      const isToday = d === 0;
      const nowH = isToday ? (now - d0) / 3600e3 : 24;

      // Sleep (logged at wake)
      const sleepH = Math.max(4.8, Math.min(9.4, 6.6 + prog * 0.8 + (weekend ? 0.6 : 0) + (R() - 0.5) * 1.6));
      const wake = 6.4 + (weekend ? 1.2 : 0) + R() * 0.6;
      if (nowH > wake) add({ kind: 'sleep', t: at(d0, wake), label: 'Sleep', hours: +sleepH.toFixed(2), amount: BC.hours(sleepH), quality: sleepH > 7.6 ? 5 : sleepH > 6.6 ? 4 : sleepH > 5.8 ? 3 : 2 });

      // Meals
      const slots = [['breakfast', wake + 0.6 + R() * 0.8], ['lunch', 12.3 + R() * 1.4], ['dinner', 18.6 + R() * 2]];
      if (R() < 0.75) slots.push(['snack', 15.2 + R() * 1.5]);
      if (R() < 0.3) slots.push(['snack', 21 + R()]);
      for (const [slot, h] of slots) {
        if (h > nowH) continue;
        if (slot === 'breakfast' && R() < 0.06) continue;
        const { records } = BC.parse(pick(MEALS[slot]), at(d0, h));
        records.forEach((r) => { r.t = at(d0, h + R() * 0.15); r.slot = slot; delete r.id; add(r); });
      }

      // Supplements
      const adh = 0.7 + prog * 0.25;
      BC.DEFAULT_STACK.forEach((s) => {
        const h = s.time === 'AM' ? wake + 0.7 + R() * 0.5 : 21.5 + R() * 0.8;
        if (h <= nowH && R() < adh) add({ kind: 'stack', t: at(d0, h), label: s.name, amount: s.dose });
      });

      // Walking
      const target = 6200 + prog * 4200 + (weekend ? 1800 : 0) + (R() - 0.5) * 4200;
      const walks = 1 + Math.floor(R() * 3);
      for (let w = 0; w < walks; w++) {
        const h = [7.8, 12.9, 17.6][w] + R() * 1.2;
        if (h > nowH) continue;
        const steps = Math.round((target * (0.55 + R() * 0.3)) / walks);
        const kms = steps / 1350;
        add({ kind: 'move', t: at(d0, h), label: 'Walk', steps, km: +kms.toFixed(2), min: Math.round(kms * 12), amount: `${Math.round(kms * 12)} min · ${kms.toFixed(1)} km` });
      }
      const ambient = Math.round(target * 0.3 + R() * 1200);
      if (nowH > 22 || (isToday && nowH > 9)) add({ kind: 'move', t: at(d0, Math.min(nowH - 0.1, 22.5)), label: 'Steps', steps: isToday ? Math.round(ambient * nowH / 24) : ambient, km: +(ambient / 1350).toFixed(2), min: Math.round(ambient / 110), amount: 'background' });

      // Training
      const plan = [null, 'Push day', 'Run', 'Pull day', null, 'Leg day', R() < 0.5 ? 'Yoga' : 'Hike'];
      const sess = plan[dow];
      if (sess && R() < 0.62 + prog * 0.3) {
        const h = weekend ? 10 + R() * 2 : 17.4 + R() * 1.6;
        if (h <= nowH) {
          const mins = sess === 'Run' ? 28 + R() * 20 : sess === 'Yoga' ? 25 : sess === 'Hike' ? 90 : 50 + R() * 25;
          const kmR = sess === 'Run' ? +(mins / 5.6).toFixed(2) : 0;
          if (sess === 'Hike') add({ kind: 'move', t: at(d0, h), label: 'Hike', steps: Math.round(mins * 115), km: +(mins / 15).toFixed(1), min: Math.round(mins), amount: `${Math.round(mins)} min` });
          else add({ kind: 'train', t: at(d0, h), label: sess, min: Math.round(mins), kcal: Math.round(mins * (sess === 'Run' ? 10.5 : 7)), amount: `${Math.round(mins)} min${kmR ? ` · ${kmR} km` : ''}`, ...(kmR ? { km: kmR, steps: Math.round(kmR * 1250) } : {}) });
        }
      }

      // Water
      const glasses = Math.round(5 + prog * 4 + (R() - 0.5) * 4);
      for (let g = 0; g < glasses; g++) { const h = wake + 0.3 + g * ((22 - wake) / glasses) + R() * 0.4; if (h <= nowH) add({ kind: 'water', t: at(d0, h), label: 'Water', ml: 375, amount: '375 ml' }); }

      // Mind
      const moodH = 21 + R();
      const mood = Math.max(2, Math.min(10, Math.round(4.6 + (sleepH - 6.5) * 1.1 + prog * 1.5 + (sess ? 0.7 : 0) + (R() - 0.5) * 2.6)));
      if (moodH <= nowH) add({ kind: 'mind', t: at(d0, moodH), label: 'Mood', score: mood, amount: `${mood}/10` });
      if (R() < 0.35 + prog * 0.35) { const h = wake + 0.25; if (h <= nowH) { const m = pick([5, 10, 10, 12, 15, 20]); add({ kind: 'mind', t: at(d0, h), label: 'Meditation', min: m, amount: `${m} min` }); } }
      if (R() < 0.25) { const h = 22 + R() * 0.5; if (h <= nowH) add({ kind: 'mind', t: at(d0, h), label: 'Journal', min: 6, amount: 'entry' }); }

      // Weight
      weight += -0.028 + (R() - 0.5) * 0.25;
      if (d % 2 === 0 && wake + 0.1 <= nowH) add({ kind: 'body', t: at(d0, wake + 0.1), label: 'Weight', kg: +weight.toFixed(1), amount: `${weight.toFixed(1)} kg` });
    }
    return recs.sort((a, b) => a.t - b.t);
  };

  /* ───────────────────────── Statistics ───────────────────────── */
  BC.daily = function (records, days, now = Date.now()) {
    const t0 = BC.startOfDay(now) - (days - 1) * DAY;
    const out = [];
    for (let i = 0; i < days; i++) out.push({ t: t0 + i * DAY, kcal: 0, p: 0, c: 0, f: 0, steps: 0, km: 0, trainMin: 0, burn: 0, sleep: null, water: 0, mood: null, meditate: 0, stack: 0, stackSet: new Set(), weight: null, n: 0, meals: 0 });
    for (const r of records) {
      const i = Math.floor((r.t - t0) / DAY);
      if (i < 0 || i >= days) continue;
      const d = out[i]; d.n++;
      switch (r.kind) {
        case 'fuel': d.kcal += r.kcal || 0; d.p += r.p || 0; d.c += r.c || 0; d.f += r.f || 0; d.meals++; break;
        case 'move': d.steps += r.steps || 0; d.km += r.km || 0; break;
        case 'train': d.trainMin += r.min || 0; d.burn += r.kcal || 0; d.steps += r.steps || 0; d.km += r.km || 0; break;
        case 'sleep': if (r.label !== 'Nap') d.sleep = (d.sleep || 0) + r.hours; break;
        case 'water': d.water += r.ml || 0; break;
        case 'mind': if (r.score != null && (r.label === 'Mood' || d.mood == null)) d.mood = r.score; if (r.min) d.meditate += r.min; break;
        case 'stack': d.stack++; d.stackSet.add(r.label); break;
        case 'body': d.weight = r.kg; break;
      }
    }
    return out;
  };

  const mean = (a) => { const v = a.filter((x) => x != null && !isNaN(x)); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  BC.mean = mean;
  BC.pearson = function (a, b) {
    const pts = a.map((x, i) => [x, b[i]]).filter(([x, y]) => x != null && y != null);
    if (pts.length < 6) return 0;
    const mx = mean(pts.map((p) => p[0])), my = mean(pts.map((p) => p[1]));
    let n = 0, dx = 0, dy = 0;
    for (const [x, y] of pts) { n += (x - mx) * (y - my); dx += (x - mx) ** 2; dy += (y - my) ** 2; }
    return dx && dy ? n / Math.sqrt(dx * dy) : 0;
  };

  BC.summary = function (records, goals, stack, now = Date.now()) {
    const d30 = BC.daily(records, 30, now);
    const past = d30.slice(0, -1); // complete days
    const last7 = past.slice(-7), prev7 = past.slice(-14, -7);
    const today = d30[d30.length - 1];
    const weights = records.filter((r) => r.kind === 'body').slice(-30);
    const s = {
      today, d30, past, last7, prev7,
      avg7: { kcal: mean(last7.map((d) => d.kcal)), p: mean(last7.map((d) => d.p)), steps: mean(last7.map((d) => d.steps)), sleep: mean(last7.map((d) => d.sleep)), water: mean(last7.map((d) => d.water)), mood: mean(last7.map((d) => d.mood)) },
      avgPrev7: { kcal: mean(prev7.map((d) => d.kcal)), p: mean(prev7.map((d) => d.p)), steps: mean(prev7.map((d) => d.steps)), sleep: mean(prev7.map((d) => d.sleep)), mood: mean(prev7.map((d) => d.mood)) },
      avg30: { kcal: mean(past.map((d) => d.kcal)), p: mean(past.map((d) => d.p)), steps: mean(past.map((d) => d.steps)), sleep: mean(past.map((d) => d.sleep)), water: mean(past.map((d) => d.water)), mood: mean(past.map((d) => d.mood)), km: mean(past.map((d) => d.km)) },
      trainDays7: last7.filter((d) => d.trainMin > 0).length,
      stackAdh30: stack.length ? mean(past.map((d) => Math.min(1, d.stackSet.size / stack.length))) : null,
      weightNow: weights.length ? weights[weights.length - 1].kg : null,
      weightThen: weights.length ? weights[0].kg : null,
      streak: 0,
    };
    for (let i = d30.length - 1; i >= 0; i--) { if (d30[i].n > 0) s.streak++; else break; }
    s.corr = {
      sleep_mood: BC.pearson(past.map((d) => d.sleep), past.map((d) => d.mood)),
      steps_mood: BC.pearson(past.map((d) => d.steps), past.map((d) => d.mood)),
      sleep_steps: BC.pearson(past.map((d) => d.sleep), past.map((d) => d.steps)),
      protein_mood: BC.pearson(past.map((d) => d.p), past.map((d) => d.mood)),
      train_sleep: BC.pearson(past.map((d) => d.trainMin), past.slice(1).map((d) => d.sleep).concat([null])),
      water_mood: BC.pearson(past.map((d) => d.water), past.map((d) => d.mood)),
      kcal_sleep: BC.pearson(past.map((d) => d.kcal), past.map((d) => d.sleep)),
      meditate_mood: BC.pearson(past.map((d) => d.meditate), past.map((d) => d.mood)),
    };
    // Late eating share
    const fuel30 = records.filter((r) => r.kind === 'fuel' && r.t > now - 30 * DAY);
    const pTot = fuel30.reduce((a, r) => a + (r.p || 0), 0);
    const pLate = fuel30.filter((r) => new Date(r.t).getHours() >= 18).reduce((a, r) => a + (r.p || 0), 0);
    s.lateProteinShare = pTot ? pLate / pTot : 0;
    const counts = {};
    fuel30.forEach((r) => (counts[r.label] = (counts[r.label] || 0) + 1));
    s.topFoods = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6);
    // Missed supplements (this week)
    s.missed = stack.map((st) => ({ name: st.name, missed: last7.filter((d) => !d.stackSet.has(st.name)).length })).filter((x) => x.missed > 0).sort((a, b) => b.missed - a.missed);
    s.goals = goals;
    return s;
  };

  /* ───────────────────────── Insight answers (on-device) ───────────────────────── */
  const pct = (x) => `${Math.round(x * 100)}%`;
  const delta = (a, b, unit = '', d = 0) => { if (a == null || b == null) return ''; const v = a - b; return `${v >= 0 ? '+' : '−'}${BC.fmt(Math.abs(v), d)}${unit}`; };
  const strength = (r) => (Math.abs(r) > 0.5 ? 'strong' : Math.abs(r) > 0.3 ? 'clear' : Math.abs(r) > 0.15 ? 'mild' : 'no real');

  BC.suggestFoods = function (remP, remK) {
    const cands = BC.FOODS.filter((f) => f.p >= 15 && f.kcal <= Math.max(220, remK)).map((f) => ({ f, score: f.p / f.kcal }));
    cands.sort((a, b) => b.score - a.score);
    return cands.slice(0, 4).map(({ f }) => `${f.name.toLowerCase()} (${Math.round(f.p)}g P · ${f.kcal} kcal)`);
  };

  BC.answer = function (q, s) {
    const x = q.toLowerCase();
    const g = s.goals, t = s.today, a7 = s.avg7, p7 = s.avgPrev7;
    const lines = [];
    const H = (h) => lines.push({ h });
    const L = (k, v) => lines.push({ k, v });
    const P = (p) => lines.push({ p });

    if (/protein/.test(x)) {
      H('Protein');
      L('Today', `${BC.fmt(t.p)} / ${g.p} g`); L('7-day avg', `${BC.fmt(a7.p)} g  ${delta(a7.p, p7.p, ' g')}`); L('30-day avg', `${BC.fmt(s.avg30.p)} g`);
      P(`${pct(s.lateProteinShare)} of your protein lands after 6pm. ${s.lateProteinShare > 0.45 ? 'Front-load it: 40 g at breakfast evens out muscle protein synthesis and cuts evening cravings.' : 'Nicely distributed across the day.'}`);
      const rem = g.p - t.p;
      if (rem > 10) P(`You need ${BC.fmt(rem)} g more today. Easy wins: ${BC.suggestFoods(rem, g.kcal - t.kcal).slice(0, 3).join(', ')}.`);
      return lines;
    }
    if (/(eat|dinner|lunch|meal|hungry|snack).*(should|what|next)|what should i eat|suggest/.test(x)) {
      const remK = g.kcal - t.kcal, remP = g.p - t.p;
      H('What to eat next');
      L('Remaining', `${BC.fmt(Math.max(0, remK))} kcal · ${BC.fmt(Math.max(0, remP))} g protein`);
      if (remK < 150) P('You are at your calorie target. If hungry, go high-volume: salad, vegetables, tea, or a cup of berries.');
      else P(`Best fits: ${BC.suggestFoods(remP, remK).join(', ')}.`);
      if (remP > 50 && remK < 700) P('Protein-dense is the priority — protein shake + greek yogurt covers ~45 g for ~270 kcal.');
      return lines;
    }
    if (/calor|kcal|eating|macro|diet|deficit|surplus/.test(x)) {
      H('Calories & macros');
      L('Today', `${BC.fmt(t.kcal)} / ${BC.fmt(g.kcal)} kcal`); L('7-day avg', `${BC.fmt(a7.kcal)} kcal  ${delta(a7.kcal, p7.kcal)}`); L('30-day avg', `${BC.fmt(s.avg30.kcal)} kcal`);
      L('Macro split today', `P ${BC.fmt(t.p)} · C ${BC.fmt(t.c)} · F ${BC.fmt(t.f)} g`);
      const wd = s.weightNow != null && s.weightThen != null ? s.weightNow - s.weightThen : null;
      if (wd != null) P(`Weight moved ${delta(s.weightNow, s.weightThen, ' kg', 1)} across your last 30 weigh-ins — ${wd < -0.3 ? 'you are in a steady deficit. Keep protein high to hold muscle.' : wd > 0.3 ? 'you are in a surplus. Good if building; trim ~200 kcal if not.' : 'you are at maintenance.'}`);
      if (s.topFoods.length) P(`Most-logged foods: ${s.topFoods.slice(0, 4).map(([n, c]) => `${n.toLowerCase()} ×${c}`).join(', ')}.`);
      return lines;
    }
    if (/step|walk|walking|move|cardio|distance|km|active/.test(x)) {
      H('Movement');
      L('Today', `${BC.fmt(t.steps)} / ${BC.fmt(g.steps)} steps`); L('7-day avg', `${BC.fmt(a7.steps)}  ${delta(a7.steps, p7.steps)}`); L('30-day avg', `${BC.fmt(s.avg30.steps)} steps · ${BC.fmt(s.avg30.km, 1)} km/day`);
      const hit = s.past.filter((d) => d.steps >= g.steps).length;
      L('Goal hit', `${hit} of last ${s.past.length} days`);
      P(`Your walking average is ${a7.steps > p7.steps ? 'climbing' : 'dipping'} week over week. ${s.corr.steps_mood > 0.15 ? `On high-step days your mood is measurably better (${strength(s.corr.steps_mood)} link, r=${s.corr.steps_mood.toFixed(2)}).` : ''}`);
      if (t.steps < g.steps) P(`A ${Math.ceil((g.steps - t.steps) / 110)} min walk closes today's gap.`);
      return lines;
    }
    if (/sleep|tired|rest|recover|bed/.test(x)) {
      H('Sleep');
      L('Last night', t.sleep ? BC.hours(t.sleep) : 'not logged'); L('7-day avg', `${a7.sleep ? BC.hours(a7.sleep) : '—'}  ${delta(a7.sleep, p7.sleep, ' h', 1)}`); L('Goal', `${g.sleep} h`);
      P(`Sleep is your strongest lever: ${strength(s.corr.sleep_mood)} link with next-day mood (r=${s.corr.sleep_mood.toFixed(2)}) and ${strength(s.corr.sleep_steps)} link with how much you move.`);
      if (s.corr.train_sleep > 0.1) P('Training days are followed by longer sleep — your body is asking for it.');
      if (a7.sleep < g.sleep) P(`You are averaging ${BC.fmt((g.sleep - a7.sleep) * 60)} min short. Move bedtime 20 min earlier and keep magnesium in the PM slot.`);
      return lines;
    }
    if (/supp|stack|vitamin|creatine|magnesium|omega|pill|miss|adheren/.test(x)) {
      H('Supplement stack');
      L('30-day adherence', s.stackAdh30 != null ? pct(s.stackAdh30) : '—');
      L('Taken today', `${t.stackSet.size} items`);
      if (s.missed.length) P(`Missed this week: ${s.missed.map((m) => `${m.name} ×${m.missed}`).join(', ')}. ${s.missed[0].name === 'Magnesium' ? 'PM doses are the ones slipping — set a 9:30pm nudge.' : 'Stack AM supplements next to your coffee to anchor the habit.'}`);
      else P('Perfect adherence this week. That consistency is what makes creatine and vitamin D actually work.');
      return lines;
    }
    if (/mood|mind|stress|focus|happy|mental|meditat/.test(x)) {
      H('Mind');
      L('7-day mood', `${BC.fmt(a7.mood, 1)} / 10  ${delta(a7.mood, p7.mood, '', 1)}`);
      const drivers = [['Sleep', s.corr.sleep_mood], ['Steps', s.corr.steps_mood], ['Protein', s.corr.protein_mood], ['Meditation', s.corr.meditate_mood], ['Water', s.corr.water_mood]].sort((a, b) => b[1] - a[1]);
      L('Top drivers', drivers.slice(0, 3).map(([n, r]) => `${n} ${r >= 0 ? '+' : ''}${r.toFixed(2)}`).join(' · '));
      P(`Your mood tracks ${drivers[0][0].toLowerCase()} most closely. Protect it first; the rest follows.`);
      return lines;
    }
    if (/water|hydrat|drink/.test(x)) {
      H('Hydration');
      L('Today', `${BC.fmt(t.water)} / ${BC.fmt(g.water)} ml`); L('7-day avg', `${BC.fmt(a7.water)} ml`);
      P(t.water < g.water ? `${BC.fmt(Math.ceil((g.water - t.water) / 375))} more glasses to hit target. Front-load before 4pm to protect sleep.` : 'Hydration target hit. Nice.');
      return lines;
    }
    if (/weight|kg|lb|fat|lean|body/.test(x)) {
      H('Body');
      L('Latest', s.weightNow ? `${s.weightNow} kg` : '—'); L('30 weigh-ins', delta(s.weightNow, s.weightThen, ' kg', 1)); L('Target', `${g.weight} kg`);
      if (s.weightNow && s.weightThen) { const rate = (s.weightNow - s.weightThen) / 8.5; P(`Trending ${rate < 0 ? 'down' : 'up'} ~${Math.abs(rate).toFixed(2)} kg/week. ${rate < 0 && s.weightNow > g.weight ? `At this pace you reach ${g.weight} kg in ~${Math.ceil((s.weightNow - g.weight) / Math.abs(rate))} weeks.` : ''}`); }
      return lines;
    }
    if (/train|gym|workout|lift|strength|run/.test(x)) {
      H('Training');
      L('Sessions this week', `${s.trainDays7} / ${g.train}`);
      L('Minutes (7d)', BC.fmt(s.last7.reduce((a, d) => a + d.trainMin, 0)));
      P(s.trainDays7 >= g.train ? 'Weekly target hit. Prioritise sleep and protein for recovery.' : `${g.train - s.trainDays7} more session${g.train - s.trainDays7 > 1 ? 's' : ''} to hit your weekly target.`);
      return lines;
    }
    // General brief
    H('Daily brief');
    L('Fuel', `${BC.fmt(t.kcal)} kcal · ${BC.fmt(t.p)} g P`); L('Move', `${BC.fmt(t.steps)} steps`); L('Sleep', t.sleep ? BC.hours(t.sleep) : '—'); L('Stack', `${t.stackSet.size} taken`); L('Streak', `${s.streak} days logged`);
    const wins = [], focus = [];
    (a7.steps > p7.steps ? wins : focus).push(`steps ${delta(a7.steps, p7.steps)}/day vs last week`);
    (a7.sleep > p7.sleep ? wins : focus).push(`sleep ${delta(a7.sleep, p7.sleep, ' h', 1)}`);
    (a7.p >= g.p * 0.9 ? wins : focus).push(`protein at ${pct(a7.p / g.p)} of goal`);
    if (wins.length) P(`Winning: ${wins.join(', ')}.`);
    if (focus.length) P(`Focus: ${focus.join(', ')}.`);
    return lines;
  };

  /* Short, rotating insight lines for the bodysight panel */
  BC.formInsight = function (form, s) {
    const c = s.corr;
    const Q = {
      body: ['Where is my energy going?', `Fuel and movement dominate the corpus. ${pct(s.stackAdh30 || 0)} stack adherence holds the spine together.`],
      grid: ['Which habits stuck, and which faded?', `Steps ${s.avg7.steps > s.avgPrev7.steps ? 'rose' : 'fell'} this week; sleep ${s.avg7.sleep > s.avgPrev7.sleep ? 'lengthened' : 'shortened'}. Training is your most consistent band.`],
      wave: ['When did my body peak?', `Your biggest days cluster on weekends. ${strength(c.sleep_steps)} link between sleep and next-day movement.`],
      wheel: ['How does my month cycle?', `Each ring is a system. Gaps in the outer rings mark the days the routine slipped.`],
      spheres: ['What am I made of, by volume?', `Food is the largest system by logged volume, Stack the most regular.`],
      clock: ['When do I actually do things?', `${pct(s.lateProteinShare)} of protein lands after 6pm. Walks cluster around midday.`],
    };
    return Q[form] || Q.body;
  };
})();
