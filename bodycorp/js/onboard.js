/* bodycorp — onboarding: "body link calibration"
 * A series of questions that aligns each person to a track (Physique / Daily),
 * computes their targets and builds their protocol. The live body scans behind it.
 */
(function () {
  const BC = window.BC;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, r = document) => r.querySelector(s);

  const SUPP_CHOICES = ['Creatine', 'Vitamin D3', 'Omega-3', 'Magnesium', 'Multivitamin', 'Zinc', 'Ashwagandha', 'Collagen', 'Electrolytes', 'Pre-workout', 'B12', 'Probiotic', 'Melatonin', 'Caffeine'];

  function steps(a) {
    const physique = a.path && BC.PATHS[a.path].track === 'physique';
    const S = [
      { id: 'hello', focus: null, eyebrow: 'Body link · handshake', q: 'Let’s calibrate your body.', help: 'A few questions so bodycorp can build targets and a daily protocol around you. Takes about 90 seconds.', type: 'form',
        html: () => `<label class="ob-lbl" for="ob_name">What should we call you?</label><input class="ob-in" id="ob_name" maxlength="24" placeholder="Name or handle" value="${esc(a.name || '')}" autocomplete="nickname">`,
        read: () => { a.name = $('#ob_name').value.trim(); return true; } },
      { id: 'path', focus: null, eyebrow: 'Objective', q: 'What are you here to do?', help: 'This sets your track. You can change it later.', type: 'choice', key: 'path',
        opts: Object.entries(BC.PATHS).map(([k, v]) => ({ v: k, t: v.name, d: v.line, tag: BC.TRACKS[v.track] })) },
      { id: 'basics', focus: 'body', eyebrow: 'Biometrics', q: 'Your baseline.', help: 'Used to estimate your metabolism. Stays on your device.', type: 'form', html: basicsHTML, read: readBasics, after: wireBasics },
      { id: 'activity', focus: 'move', eyebrow: 'Daily output', q: 'Outside of workouts, how active is your day?', type: 'choice', key: 'activity',
        opts: [{ v: 'desk', t: 'Desk-bound', d: 'Mostly sitting: office, study, gaming' }, { v: 'light', t: 'Light on my feet', d: 'Some walking, errands, commute' }, { v: 'feet', t: 'On my feet', d: 'Retail, teaching, parenting, nursing' }, { v: 'physical', t: 'Physical work', d: 'Trades, warehouse, labour' }] },
      { id: 'training', focus: 'train', eyebrow: 'Training', q: physique ? 'Where’s your training at?' : 'Do you work out?', type: 'form', html: trainingHTML, read: readTraining, after: wireChips },
      physique
        ? { id: 'focus', focus: 'train', eyebrow: 'Aesthetic priorities', q: 'What do you want to bring up?', help: 'Pick up to 3. We’ll prioritise volume there and mark them on your body.', type: 'multi', key: 'focus', max: 3,
            opts: [['chest', 'Chest'], ['shoulders', 'Shoulders'], ['arms', 'Arms'], ['back', 'Back / V-taper'], ['abs', 'Abs & core'], ['glutes', 'Glutes'], ['legs', 'Legs'], ['lean', 'Overall leanness']].map(([v, t]) => ({ v, t })) }
        : { id: 'focus', focus: 'mind', eyebrow: 'Priorities', q: 'What do you want more of?', help: 'Pick up to 3.', type: 'multi', key: 'focus', max: 3,
            opts: [['energy', 'Energy'], ['sleep', 'Better sleep'], ['calm', 'Less stress'], ['focus', 'Focus'], ['eating', 'Eating better'], ['move', 'Moving more'], ['weight', 'Weight loss'], ['habits', 'Consistency']].map(([v, t]) => ({ v, t })) },
      { id: 'diet', focus: 'fuel', eyebrow: 'Fuel', q: 'How do you eat?', type: 'form', html: dietHTML, read: readDiet, after: wireChips },
      { id: 'recovery', focus: 'sleep', eyebrow: 'Recovery', q: 'Sleep and stress.', type: 'form', html: recoveryHTML, read: readRecovery, after: wireRecovery },
      { id: 'supps', focus: 'stack', eyebrow: 'Stack', q: 'What do you take right now?', help: 'Select all that apply, or skip.', type: 'multi', key: 'supps', opts: SUPP_CHOICES.map((v) => ({ v, t: v })) },
      { id: 'devices', focus: 'body', eyebrow: 'Sensors', q: 'What’s on your body?', help: 'Auto-sync is in development. Tell us what you use and bodycorp will read it automatically when it ships.', type: 'multi', key: 'devices',
        opts: ['Apple Watch', 'Oura Ring', 'Whoop', 'Garmin', 'Fitbit', 'Smart scale', 'CGM', 'Nothing yet'].map((v) => ({ v, t: v })) },
      { id: 'compile', focus: null, type: 'compile' },
    ];
    return S;
  }

  /* ───── form steps ───── */
  function basicsHTML(a) {
    const imp = a.units === 'imperial';
    const ft = a.cm ? Math.floor(a.cm / 30.48) : '', inch = a.cm ? Math.round((a.cm / 2.54) % 12) : '';
    const w = a.kg ? (imp ? Math.round(a.kg / 0.4536) : a.kg) : '';
    const gw = a.goalKg ? (imp ? Math.round(a.goalKg / 0.4536) : a.goalKg) : '';
    return `<div class="ob-seg" id="ob_units"><button data-u="metric" class="${imp ? '' : 'on'}">Metric</button><button data-u="imperial" class="${imp ? 'on' : ''}">Imperial</button></div>
    <div class="ob-lbl">Sex <span>for metabolism math</span></div>
    <div class="ob-chips" data-single="sex">${[['male', 'Male'], ['female', 'Female'], ['na', 'Prefer not to say']].map(([v, t]) => `<button class="ob-chip ${a.sex === v ? 'on' : ''}" data-v="${v}">${t}</button>`).join('')}</div>
    <div class="ob-grid">
      <div><label class="ob-lbl" for="ob_age">Age</label><input class="ob-in" id="ob_age" type="number" inputmode="numeric" min="13" max="99" value="${esc(a.age || '')}" placeholder="28"></div>
      ${imp ? `<div><label class="ob-lbl" for="ob_ft">Height</label><div class="ob-pair"><input class="ob-in" id="ob_ft" type="number" inputmode="numeric" value="${ft}" placeholder="5"><span>ft</span><input class="ob-in" id="ob_inch" type="number" inputmode="numeric" value="${inch}" placeholder="10"><span>in</span></div></div>`
    : `<div><label class="ob-lbl" for="ob_cm">Height</label><div class="ob-pair"><input class="ob-in" id="ob_cm" type="number" inputmode="numeric" value="${esc(a.cm || '')}" placeholder="178"><span>cm</span></div></div>`}
      <div><label class="ob-lbl" for="ob_kg">Weight</label><div class="ob-pair"><input class="ob-in" id="ob_kg" type="number" inputmode="decimal" step="0.1" value="${esc(w)}" placeholder="${imp ? '175' : '80'}"><span>${imp ? 'lb' : 'kg'}</span></div></div>
      <div><label class="ob-lbl" for="ob_goal">Goal weight <span>optional</span></label><div class="ob-pair"><input class="ob-in" id="ob_goal" type="number" inputmode="decimal" step="0.1" value="${esc(gw)}" placeholder="—"><span>${imp ? 'lb' : 'kg'}</span></div></div>
    </div>
    ${a.path === 'cut' || a.path === 'reset' ? `<div class="ob-lbl">Pace</div><div class="ob-chips" data-single="pace">${[['steady', 'Steady'], ['moderate', 'Moderate'], ['aggressive', 'Aggressive']].map(([v, t]) => `<button class="ob-chip ${(a.pace || 'moderate') === v ? 'on' : ''}" data-v="${v}">${t}</button>`).join('')}</div>` : ''}`;
  }
  function wireBasics(a, rerender) {
    $('#ob_units').addEventListener('click', (e) => { const b = e.target.closest('[data-u]'); if (!b) return; readBasics(a, true); a.units = b.dataset.u; rerender(); });
    wireChips(a);
  }
  function readBasics(a, soft) {
    const imp = a.units === 'imperial';
    const num = (id) => { const el = $('#' + id); return el && el.value !== '' ? parseFloat(el.value) : null; };
    a.age = num('ob_age');
    a.cm = imp ? (num('ob_ft') != null ? Math.round(((num('ob_ft') || 0) * 12 + (num('ob_inch') || 0)) * 2.54) : null) : num('ob_cm');
    const w = num('ob_kg'), gw = num('ob_goal');
    a.kg = w != null ? +(imp ? w * 0.4536 : w).toFixed(1) : null;
    a.goalKg = gw != null ? +(imp ? gw * 0.4536 : gw).toFixed(1) : null;
    if (soft) return true;
    if (!a.age || a.age < 13 || a.age > 99) return 'Enter your age (13–99).';
    if (!a.cm || a.cm < 120 || a.cm > 230) return 'Enter your height.';
    if (!a.kg || a.kg < 35 || a.kg > 300) return 'Enter your weight.';
    if (!a.sex) return 'Pick an option for sex (or prefer not to say).';
    return true;
  }
  function trainingHTML(a) {
    return `<div class="ob-lbl">Experience</div><div class="ob-chips" data-single="exp">${[['new', 'Brand new'], ['under1', 'Under a year'], ['1to3', '1–3 years'], ['3plus', '3+ years']].map(([v, t]) => `<button class="ob-chip ${a.exp === v ? 'on' : ''}" data-v="${v}">${t}</button>`).join('')}</div>
    <div class="ob-lbl">Days per week you can train</div><div class="ob-chips nums" data-single="days">${[0, 1, 2, 3, 4, 5, 6, 7].map((d) => `<button class="ob-chip ${a.days === d ? 'on' : ''}" data-v="${d}">${d}</button>`).join('')}</div>
    <div class="ob-lbl">Where</div><div class="ob-chips" data-single="where">${[['gym', 'Gym'], ['home', 'Home'], ['both', 'Both'], ['outside', 'Outdoors']].map(([v, t]) => `<button class="ob-chip ${a.where === v ? 'on' : ''}" data-v="${v}">${t}</button>`).join('')}</div>`;
  }
  function readTraining(a) { if (!a.exp) return 'Pick your experience level.'; if (a.days == null) return 'Pick how many days you can train.'; return true; }
  function dietHTML(a) {
    return `<div class="ob-lbl">Style</div><div class="ob-chips" data-single="diet">${[['any', 'Anything'], ['highp', 'High-protein'], ['vegetarian', 'Vegetarian'], ['vegan', 'Vegan'], ['pescatarian', 'Pescatarian'], ['lowcarb', 'Low-carb / keto'], ['if', 'Intermittent fasting']].map(([v, t]) => `<button class="ob-chip ${a.diet === v ? 'on' : ''}" data-v="${v}">${t}</button>`).join('')}</div>
    <div class="ob-lbl">Meals per day</div><div class="ob-chips nums" data-single="meals">${[2, 3, 4, 5, 6].map((d) => `<button class="ob-chip ${a.meals === d ? 'on' : ''}" data-v="${d}">${d}</button>`).join('')}</div>`;
  }
  function readDiet(a) { if (!a.diet) return 'Pick how you eat.'; if (!a.meals) a.meals = 3; return true; }
  function recoveryHTML(a) {
    const h = a.sleepH || 7;
    return `<div class="ob-lbl">Average sleep <span id="ob_sv">${BC.hours(h)}</span></div><input type="range" id="ob_sleep" min="4" max="10" step="0.25" value="${h}" class="ob-range">
    <div class="ob-scale"><span>4h</span><span>7h</span><span>10h</span></div>
    <div class="ob-lbl">Stress level</div><div class="ob-chips" data-single="stress">${[['low', 'Low'], ['medium', 'Medium'], ['high', 'High']].map(([v, t]) => `<button class="ob-chip ${a.stress === v ? 'on' : ''}" data-v="${v}">${t}</button>`).join('')}</div>`;
  }
  function wireRecovery(a) { wireChips(a); const r = $('#ob_sleep'); r.addEventListener('input', () => { a.sleepH = +r.value; $('#ob_sv').textContent = BC.hours(a.sleepH); }); }
  function readRecovery(a) { a.sleepH = +$('#ob_sleep').value; if (!a.stress) return 'Pick a stress level.'; return true; }
  function wireChips(a) {
    document.querySelectorAll('#obBody [data-single]').forEach((g) => g.addEventListener('click', (e) => {
      const b = e.target.closest('.ob-chip'); if (!b) return;
      g.querySelectorAll('.ob-chip').forEach((x) => x.classList.toggle('on', x === b));
      const v = b.dataset.v; a[g.dataset.single] = /^\d+$/.test(v) ? +v : v;
    }));
  }

  /* ───── runner ───── */
  BC.Onboard = function (viz, onDone, opts = {}) {
    const a = Object.assign({ units: /US|LR|MM/.test(navigator.language || '') && /en-US/.test(navigator.language) ? 'imperial' : 'metric', supps: [], devices: [], focus: [] }, opts.prefill || {});
    let i = 0;
    const root = document.createElement('div');
    root.id = 'ob';
    root.innerHTML = `<div class="ob-panel"><div class="ob-top"><div class="brand"><b>body</b>corp</div><div class="ob-prog" id="obProg"></div><div class="ob-ix num" id="obIx"></div></div><div class="ob-body" id="obBody"></div><div class="ob-err" id="obErr"></div><div class="ob-nav" id="obNav"><button class="ob-back" id="obBack">Back</button><button class="ob-next" id="obNext">Continue <span>↵</span></button></div></div><div class="ob-hud" id="obHud"></div>`;
    document.body.appendChild(root);
    document.body.classList.add('onboarding');
    viz.scan = true;

    const render = () => {
      const S = steps(a); const st = S[i];
      $('#obErr').textContent = '';
      const real = S.length - 1;
      $('#obProg').innerHTML = S.slice(0, real).map((_, k) => `<i class="${k < i ? 'done' : k === i ? 'cur' : ''}"></i>`).join('');
      $('#obIx').textContent = st.type === 'compile' ? 'SYNC' : `${String(i + 1).padStart(2, '0')}/${String(real).padStart(2, '0')}`;
      viz.setFocus(st.focus && st.focus !== 'body' ? new Set([st.focus]) : null);
      viz.targets = st.id === 'focus' && BC.PATHS[a.path].track === 'physique' ? (a.focus || []).slice() : [];
      if (opts.onStep) opts.onStep(st);
      $('#obBack').style.visibility = i === 0 || st.type === 'compile' ? 'hidden' : 'visible';
      $('#obNav').style.display = st.type === 'compile' ? 'none' : '';
      $('#obHud').innerHTML = hud(a, st);
      if (st.type === 'compile') return compile(a);
      let inner = `<div class="ob-eyebrow">${esc(st.eyebrow)}</div><h1 class="ob-q">${esc(st.q)}</h1>${st.help ? `<p class="ob-help">${esc(st.help)}</p>` : ''}`;
      if (st.type === 'choice') inner += `<div class="ob-opts">${st.opts.map((o, k) => `<button class="ob-opt ${a[st.key] === o.v ? 'on' : ''}" data-v="${esc(o.v)}"><span class="k num">${k + 1}</span><span class="tx"><b>${esc(o.t)}</b>${o.d ? `<small>${esc(o.d)}</small>` : ''}</span>${o.tag ? `<span class="tag">${esc(o.tag)}</span>` : ''}</button>`).join('')}</div>`;
      else if (st.type === 'multi') inner += `<div class="ob-chips big">${st.opts.map((o) => `<button class="ob-chip ${(a[st.key] || []).includes(o.v) ? 'on' : ''}" data-m="${esc(o.v)}">${esc(o.t)}</button>`).join('')}</div>`;
      else inner += `<div class="ob-form">${st.html(a)}</div>`;
      const body = $('#obBody'); body.innerHTML = inner; body.classList.remove('enter'); void body.offsetWidth; body.classList.add('enter');
      if (st.type === 'choice') body.querySelectorAll('.ob-opt').forEach((b) => b.addEventListener('click', () => { a[st.key] = b.dataset.v; body.querySelectorAll('.ob-opt').forEach((x) => x.classList.toggle('on', x === b)); setTimeout(next, 220); }));
      if (st.type === 'multi') body.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
        const arr = a[st.key] || (a[st.key] = []); const v = b.dataset.m;
        const none = /^Nothing/.test(v);
        if (arr.includes(v)) arr.splice(arr.indexOf(v), 1);
        else { if (none) arr.length = 0; else { const ni = arr.findIndex((x) => /^Nothing/.test(x)); if (ni >= 0) arr.splice(ni, 1); } if (st.max && arr.length >= st.max) arr.shift(); arr.push(v); }
        body.querySelectorAll('[data-m]').forEach((x) => x.classList.toggle('on', arr.includes(x.dataset.m)));
        $('#obHud').innerHTML = hud(a, st); if (st.id === 'focus') viz.targets = BC.PATHS[a.path].track === 'physique' ? a.focus.slice() : [];
      }));
      if (st.after) st.after(a, render);
      const first = body.querySelector('input:not([type=range])'); if (first && !('ontouchstart' in window)) first.focus();
    };
    const next = () => {
      const st = steps(a)[i];
      if (st.type === 'choice' && !a[st.key]) { $('#obErr').textContent = 'Pick one to continue.'; return; }
      if (st.read) { const ok = st.read(a); if (ok !== true) { $('#obErr').textContent = ok; return; } }
      i = Math.min(steps(a).length - 1, i + 1); render();
    };
    $('#obNext').addEventListener('click', next);
    $('#obBack').addEventListener('click', () => { const st = steps(a)[i]; if (st.read && st.type === 'form' && st.id === 'basics') readBasics(a, true); i = Math.max(0, i - 1); render(); });
    const key = (e) => {
      if (!document.body.contains(root)) return document.removeEventListener('keydown', key);
      const st = steps(a)[i];
      if (e.key === 'Enter' && st.type !== 'compile') { e.preventDefault(); next(); }
      else if (st.type === 'choice' && /^[1-9]$/.test(e.key) && !e.target.matches('input')) { const b = $('#obBody').querySelectorAll('.ob-opt')[+e.key - 1]; if (b) b.click(); }
    };
    document.addEventListener('keydown', key);

    function hud(a, st) {
      const rows = [];
      rows.push(['SUBJECT', a.name ? a.name.toUpperCase() : 'UNKNOWN']);
      if (a.path) rows.push(['TRACK', `${BC.TRACKS[BC.PATHS[a.path].track]} // ${BC.PATHS[a.path].cls}`]);
      if (a.kg && a.cm && a.age) { const p = BC.plan(a); rows.push(['BMR', `${BC.fmt(p.bmr)} kcal`]); rows.push(['TDEE', `${BC.fmt(p.tdee)} kcal`]); }
      if (a.focus && a.focus.length) rows.push(['PRIORITY', a.focus.join(' · ').toUpperCase()]);
      if (a.devices && a.devices.length) rows.push(['SENSORS', a.devices.join(' · ').toUpperCase()]);
      return `<div class="ob-hud-t">BODY LINK<em>${st.type === 'compile' ? 'COMPILING' : 'CALIBRATING'}</em></div>${rows.map(([k, v]) => `<div class="ob-hud-r"><span>${k}</span><span>${esc(v)}</span></div>`).join('')}`;
    }

    function compile(a) {
      const p = BC.plan(a);
      const g = p.goals;
      const lines = [
        ['mapping metabolism', `BMR ${BC.fmt(p.bmr)} · TDEE ${BC.fmt(p.tdee)} kcal`],
        ['calibrating fuel', `${BC.fmt(g.kcal)} kcal · ${g.p} g protein · ${g.c} g carbs · ${g.f} g fat`],
        ['setting daily output', `${BC.fmt(g.steps)} steps · ${(g.water / 1000).toFixed(2).replace(/0$/, '')} L water`],
        ['building training split', `${p.split.length}× / week: ${p.split.join(' · ')}`],
        ['tuning recovery', `${g.sleep} h sleep target`],
        ['assembling stack', p.stack.map((s) => s.name + (s.suggested ? '*' : '')).join(' · ') || 'none'],
        ['linking sensors', a.devices && a.devices.length && !a.devices.includes('Nothing yet') ? `${a.devices.join(', ')}: queued for auto-sync` : 'manual + AI logging'],
      ];
      const body = $('#obBody');
      body.innerHTML = `<div class="ob-eyebrow">Compiling protocol</div><h1 class="ob-q">${esc(a.name ? `${a.name}, your body is mapped.` : 'Your body is mapped.')}</h1><div class="ob-term" id="obTerm"></div><div id="obResult"></div>`;
      const term = $('#obTerm'); let k = 0;
      const iv = setInterval(() => {
        if (k < lines.length) { const [l, v] = lines[k]; term.insertAdjacentHTML('beforeend', `<div class="tl"><span class="p">&gt;</span> ${esc(l)} <span class="dots"></span> <b>${esc(v)}</b></div>`); k++; return; }
        clearInterval(iv);
        $('#obResult').innerHTML = `<div class="ob-res"><div class="ob-cls">${esc(p.cls)}</div>
          <div class="ob-kpis"><div><b class="num">${BC.fmt(g.kcal)}</b><small>kcal / day</small></div><div><b class="num">${g.p}g</b><small>protein</small></div><div><b class="num">${BC.fmt(g.steps)}</b><small>steps</small></div><div><b class="num">${g.sleep}h</b><small>sleep</small></div></div>
          ${p.weeks ? `<p class="ob-eta">Projected: <b>${g.weight} kg</b> in ~${p.weeks} weeks at this pace.</p>` : ''}
          <p class="ob-fine">* suggested supplement. Targets are estimates, not medical advice. Check with a doctor before big changes.</p>
          <div class="ob-start"><button class="ob-next" id="obFresh">Enter bodycorp <span>↵</span></button><button class="ob-back" id="obDemo">Explore with demo data first</button></div></div>`;
        const finish = (demo) => { cleanup(); onDone(a, p, demo); };
        $('#obFresh').addEventListener('click', () => finish(false));
        $('#obDemo').addEventListener('click', () => finish(true));
        const ek = (e) => { if (e.key === 'Enter') { document.removeEventListener('keydown', ek); finish(false); } };
        document.addEventListener('keydown', ek);
      }, 360);
    }
    function cleanup() {
      root.classList.add('out'); viz.scan = false; viz.setFocus(null);
      setTimeout(() => { root.remove(); document.body.classList.remove('onboarding'); }, 600);
    }
    render();
  };
})();
