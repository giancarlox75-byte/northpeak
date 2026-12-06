/* bodycorp — app shell: state, AI routing, command palette, drawers, panels */
(function () {
  'use strict';
  const BC = window.BC;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const isMobile = () => window.innerWidth <= 900;

  /* ───────────── state & persistence ───────────── */
  const KEY = 'bodycorp.v1';
  let S;
  function load() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { saved = null; }
    if (saved && Array.isArray(saved.records)) return saved;
    return { profile: null, records: BC.seed(120), goals: { ...BC.DEFAULT_GOALS }, stack: BC.DEFAULT_STACK.map((s) => ({ ...s })), demo: true, ui: { form: 'body', blend: 100, days: 30, lens: 'steps', counts: true, links: true, focus: [] } };
  }
  let saveT;
  function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage unavailable */ } }, 250); }
  S = load();
  S.ui = Object.assign({ form: 'body', blend: 100, days: 30, lens: 'steps', counts: true, links: true, focus: [] }, S.ui || {});

  /* ───────────── AI routing: Claude (artifact) → self-hosted server → on-device ───────────── */
  const AI = { mode: 'local', sample: null, dict: null, images: false, calls: 0 };
  function setAiLabel() {
    const t = AI.mode === 'claude' ? 'AI · Claude connected' : AI.mode === 'server' ? 'AI · Claude (server)' : 'AI · on-device';
    $('#aitext').textContent = t;
    $('#peng').textContent = AI.mode === 'local' ? 'on-device AI' : 'Claude';
  }
  async function initAI() {
    try {
      if (window.claude && typeof window.claude.use === 'function') {
        const [sample, dict] = await Promise.all([window.claude.use('sample').catch(() => null), window.claude.use('dictation').catch(() => null)]);
        if (dict) AI.dict = dict;
        if (sample) {
          AI.sample = sample; AI.mode = 'claude';
          try { const lim = await sample.limits(); AI.images = !!(lim && lim.images); } catch (e) { AI.images = false; }
        }
      }
    } catch (e) { /* not in artifact viewer */ }
    if (AI.mode === 'local' && location.protocol.startsWith('http')) {
      try {
        const r = await fetch('api/health', { cache: 'no-store' });
        if (r.ok) { const j = await r.json(); if (j && j.ai) { AI.mode = 'server'; AI.images = true; } }
      } catch (e) { /* static hosting */ }
    }
    setAiLabel();
    $('#pmic').style.display = AI.dict || window.SpeechRecognition || window.webkitSpeechRecognition ? '' : 'none';
  }
  function busy(on) { $('#aibar').classList.toggle('busy', on); $('#aistatus').classList.toggle('busy', on); orb.busy = on; }

  const PARSE_PROMPT = (now) => `You are the logging engine of bodycorp, a health tracker. Convert the user's message (and photo, if any) into structured records.
Local time now: ${new Date(now).toString().slice(0, 24)}.
Return ONLY JSON: {"records":[...],"reply":"optional one short sentence"}.
Each record: {"kind":"fuel|stack|move|train|sleep|water|mind|body","label":"Short Title Case name","amount":"short human amount, e.g. '2 eggs' or '45 min · 3.8 km'","time":"HH:MM 24h local","dayOffset":0}
Per kind add: fuel → kcal,p,c,f (grams; realistic estimates; one record per distinct food; for a photo estimate portions). stack → label is the supplement, amount is dose. move → steps,km,min (walks, hikes, step counts). train → min,kcal and km if a run/ride. sleep → hours,quality(1-5). water → ml. mind → label one of Mood|Energy|Focus|Stress|Meditation|Journal|Reading with score(1-10) or min. body → kg (convert lb).
Use the stated time/meal (breakfast 08:00, lunch 12:45, dinner 19:15) else now. "yesterday" → dayOffset -1. Never invent items that were not mentioned or shown. If nothing is loggable return {"records":[],"reply":"..."}.`;

  function normalize(list, now) {
    const KINDS = Object.keys(BC.SYS);
    const out = [];
    for (const r of Array.isArray(list) ? list : []) {
      if (!r || !KINDS.includes(r.kind)) continue;
      const num = (v, max) => { const n = Number(v); return isFinite(n) ? clamp(n, 0, max) : undefined; };
      const o = { id: BC.uid(), src: 'ai', kind: r.kind, label: String(r.label || BC.SYS[r.kind].name).slice(0, 48), amount: String(r.amount || '').slice(0, 48) };
      let t = now;
      if (typeof r.time === 'string' && /^\d{1,2}:\d{2}$/.test(r.time)) {
        const d = new Date(now); const [h, m] = r.time.split(':').map(Number); d.setHours(h, m, 0, 0);
        if (Number(r.dayOffset) === -1) d.setDate(d.getDate() - 1);
        t = Math.min(now, d.getTime());
      }
      o.t = t;
      const f = { kcal: 6000, p: 400, c: 800, f: 400, steps: 80000, km: 200, min: 1440, hours: 24, quality: 5, ml: 6000, score: 10, kg: 400 };
      for (const k in f) { const v = num(r[k], f[k]); if (v !== undefined) o[k] = k === 'kcal' || k === 'steps' || k === 'ml' || k === 'min' ? Math.round(v) : +v.toFixed(2); }
      if (o.kind === 'move' && !o.steps) o.steps = Math.round((o.km || (o.min || 30) / 12) * 1350);
      if (o.kind === 'sleep' && !o.hours) continue;
      out.push(o);
    }
    return out;
  }
  function extractJSON(text) { const m = String(text || '').match(/\{[\s\S]*\}/); if (!m) return null; try { return JSON.parse(m[0]); } catch (e) { return null; } }

  async function aiParse(text, image) {
    const now = Date.now();
    const local = text ? BC.parse(text, now) : { records: [], unknown: [] };
    if (AI.mode === 'local') return { records: local.records, engine: 'on-device' };
    busy(true); AI.calls++;
    try {
      let res;
      const hint = local.records.length ? `\nOn-device pre-parse (may be wrong): ${JSON.stringify(local.records.map(({ kind, label, amount, kcal, p }) => ({ kind, label, amount, kcal, p })))}` : '';
      const msg = `${PARSE_PROMPT(now)}${hint}\n\nUser message: ${text || '(photo only — identify the meal and estimate it)'}`;
      if (AI.mode === 'claude') {
        const opts = { modelTier: 'quick' };
        if (image && AI.images) opts.images = [image];
        let val;
        try { val = await AI.sample.json(msg, opts); } catch (e) { val = extractJSON((await AI.sample(msg, opts)).text); }
        res = val;
      } else {
        const body = { text, now, prompt: PARSE_PROMPT(now) + hint };
        if (image) body.image = await blobToDataURL(image);
        const r = await fetch('api/parse', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        if (!r.ok) throw new Error('server ' + r.status);
        res = await r.json();
      }
      const recs = normalize(res && res.records, now);
      if (!recs.length && local.records.length) return { records: local.records, engine: 'on-device', reply: res && res.reply };
      return { records: recs, engine: 'Claude', reply: res && res.reply };
    } catch (e) {
      if (e && e.code === 'not_granted') { AI.mode = 'local'; setAiLabel(); }
      return { records: local.records, engine: 'on-device', error: image ? 'Photo recognition unavailable right now — describe the meal instead.' : null };
    } finally { busy(false); }
  }

  function contextFor(s) {
    const d = s.past.slice(-14).map((x) => ({ date: BC.dshort(x.t), kcal: Math.round(x.kcal), protein: Math.round(x.p), carbs: Math.round(x.c), fat: Math.round(x.f), steps: x.steps, km: +x.km.toFixed(1), trainMin: x.trainMin, sleepH: x.sleep && +x.sleep.toFixed(1), waterMl: x.water, mood: x.mood, meditateMin: x.meditate, supplements: [...x.stackSet] }));
    const t = s.today;
    return JSON.stringify({ profile: S.profile ? { name: S.profile.name, track: S.plan && S.plan.cls, goal: S.profile.path, sex: S.profile.sex, age: S.profile.age, heightCm: S.profile.cm, weightKg: S.profile.kg, goalKg: S.profile.goalKg, activity: S.profile.activity, experience: S.profile.exp, trainingDays: S.profile.days, priorities: S.profile.focus, diet: S.profile.diet, meals: S.profile.meals, stress: S.profile.stress, split: S.plan && S.plan.split } : null, goals: S.goals, stack: S.stack, today: { kcal: Math.round(t.kcal), protein: Math.round(t.p), steps: t.steps, sleepH: t.sleep, waterMl: t.water, supplementsTaken: [...t.stackSet], meals: S.records.filter((r) => r.kind === 'fuel' && r.t >= BC.startOfDay(Date.now())).map((r) => `${BC.hm(r.t)} ${r.label} ${r.kcal}kcal ${r.p}gP`) }, last14days: d, averages7d: s.avg7, averages30d: s.avg30, correlations30d: s.corr, weight: { latest: s.weightNow, thirtyWeighInsAgo: s.weightThen }, lateProteinShare: s.lateProteinShare, topFoods: s.topFoods });
  }

  async function aiAsk(q, onText) {
    const s = summary();
    const local = BC.answer(q, s);
    if (AI.mode === 'local') return { lines: local, engine: 'on-device' };
    busy(true); AI.calls++;
    const prompt = `You are bodycorp, a sharp, warm performance coach inside a health-tracking app. Tailor everything to the user's profile and track (PHYSIQUE = aesthetics/muscle/leanness; DAILY = everyday energy, sleep, weight, habits). Answer using ONLY the user's data below. Be specific with numbers, then give 1-3 concrete actions. Max 120 words. Plain text, short paragraphs, no markdown headers, no asterisks. Not medical advice; flag anything that needs a doctor.\n\nDATA: ${contextFor(s)}\n\nQUESTION: ${q}`;
    try {
      let text;
      if (AI.mode === 'claude') {
        const r = await AI.sample(prompt, { modelTier: 'default', cache: false, onText: ({ text: tx }) => onText && onText(tx) });
        text = r.text;
      } else {
        const r = await fetch('api/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt }) });
        if (!r.ok) throw new Error('server');
        text = (await r.json()).text;
      }
      return { lines: [{ h: 'bodycorp · Claude' }, ...String(text).trim().split(/\n+/).map((p) => ({ p: p.replace(/\*\*/g, '') }))], engine: 'Claude', local };
    } catch (e) {
      if (e && e.code === 'not_granted') { AI.mode = 'local'; setAiLabel(); }
      return { lines: local, engine: 'on-device' };
    } finally { busy(false); }
  }
  function blobToDataURL(b) { return new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); }); }

  /* ───────────── derived ───────────── */
  let SUM = null;
  function summary() { if (!SUM) SUM = BC.summary(S.records, S.goals, S.stack); return SUM; }
  function inRange() { const t0 = BC.startOfDay(Date.now()) - (S.ui.days - 1) * BC.DAY; return S.records.filter((r) => r.t >= t0); }

  /* ───────────── viz ───────────── */
  const viz = new BC.Viz($('#viz'));
  function vizArea() {
    const W = window.innerWidth, H = window.innerHeight;
    if (document.body.classList.contains('onboarding')) return isMobile() ? { x: 0, y: 40, w: W, h: H - 80 } : { x: Math.min(640, W * 0.45), y: 50, w: W - Math.min(640, W * 0.45) - 20, h: H - 90 };
    if (isMobile()) return { x: 4, y: 150, w: W - 8, h: H - 150 - 84 };
    const left = $('#sight').classList.contains('hidden') ? 232 : 512;
    const right = $('#drawer').classList.contains('on') ? 440 : 26;
    return { x: left, y: 96, w: W - left - right, h: H - 96 - 74 };
  }
  function lensSeries() {
    const d = BC.daily(S.records, S.ui.days);
    return d.map((x) => (S.ui.lens === 'stack' ? x.stackSet.size : x[S.ui.lens]));
  }
  const LENS_UNITS = { kcal: 'kcal', p: 'g protein', steps: 'steps', sleep: 'h sleep', water: 'ml', mood: '/10 mood', trainMin: 'min trained', stack: 'supplements' };
  function rebuildViz() {
    viz.setArea(vizArea());
    viz.setData(inRange(), S.ui.days);
    viz.setForm(S.ui.form);
    viz.setBlend(S.ui.blend / 100);
    viz.counts = S.ui.counts; viz.links = S.ui.links;
    viz.setFocus(new Set(S.ui.focus));
    viz.setLens(lensSeries(), LENS_UNITS[S.ui.lens]);
  }
  window.addEventListener('resize', () => { viz.setArea(vizArea()); drawNet.resize(); });

  /* tooltip */
  const tip = $('#tip');
  viz.onHover = (r, m) => {
    if (!r || !m) { tip.classList.remove('on'); return; }
    const s = BC.SYS[r.kind];
    const macro = r.kind === 'fuel' ? `<div class="m">${BC.fmt(r.kcal)} kcal <span>·</span> P ${BC.fmt(r.p)}g <span>·</span> C ${BC.fmt(r.c)}g <span>·</span> F ${BC.fmt(r.f)}g</div>` : '';
    tip.innerHTML = `<div class="k"><i style="background:${s.color}"></i>${esc(s.name)} · ${esc(BC.dshort(r.t))} · ${esc(BC.hm(r.t))}</div><div class="n">${esc(r.label)}${r.estimated ? ' <small style="color:#e8c97a;font-size:9px">EST</small>' : ''}</div><div class="m">${esc(r.amount || '')}</div>${macro}`;
    const x = Math.min(m.x + 16, window.innerWidth - 270), y = Math.min(m.y + 16, window.innerHeight - 110);
    tip.style.left = x + 'px'; tip.style.top = y + 'px'; tip.classList.add('on');
  };

  /* ───────────── bodysight panel ───────────── */
  function setOn(group, attr, val) { $$(`#${group} button`).forEach((b) => b.classList.toggle('on', b.dataset[attr] == String(val))); }
  function syncPanel() {
    setOn('forms', 'form', S.ui.form); setOn('lens', 'lens', S.ui.lens); setOn('range', 'days', S.ui.days);
    $('#blend').value = S.ui.blend;
    $('#tgCounts').classList.toggle('on', S.ui.counts); $('#tgLinks').classList.toggle('on', S.ui.links);
    $('#focus').innerHTML = BC.SYSTEMS.map((s) => `<button class="chip ${S.ui.focus.length && !S.ui.focus.includes(s.id) ? 'off' : ''}" data-sys="${s.id}"><i style="background:${s.color}"></i>${s.name}</button>`).join('');
    const ins = BC.formInsight(S.ui.form, summary());
    $('#q').textContent = ins[0];
    typeInto($('#a'), ins[1]);
    const ls = lensSeries().filter((v) => v != null && v > 0);
    $('#lensVal').textContent = ls.length ? `avg ${BC.fmt(BC.mean(ls), S.ui.lens === 'sleep' || S.ui.lens === 'mood' ? 1 : 0)} ${LENS_UNITS[S.ui.lens]}` : '';
  }
  let typeTimer;
  function typeInto(el, text) {
    clearInterval(typeTimer); let i = 0; el.textContent = '';
    typeTimer = setInterval(() => { i += 2; el.textContent = text.slice(0, i); if (i >= text.length) clearInterval(typeTimer); }, 16);
  }
  $('#forms').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.ui.form = b.dataset.form; if (S.ui.blend < 30 && S.ui.form !== 'body') S.ui.blend = 100; viz.setForm(S.ui.form); viz.setBlend(S.ui.blend / 100); syncPanel(); save(); });
  $('#lens').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.ui.lens = b.dataset.lens; if (S.ui.form !== 'wave') { S.ui.form = 'wave'; viz.setForm('wave'); } viz.setLens(lensSeries(), LENS_UNITS[S.ui.lens]); syncPanel(); save(); });
  $('#range').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.ui.days = +b.dataset.days; rebuildViz(); syncPanel(); renderMini(); save(); });
  $('#blend').addEventListener('input', (e) => { S.ui.blend = +e.target.value; viz.setBlend(S.ui.blend / 100); save(); });
  $('#tgCounts').addEventListener('click', () => { S.ui.counts = !S.ui.counts; viz.counts = S.ui.counts; syncPanel(); save(); });
  $('#tgLinks').addEventListener('click', () => { S.ui.links = !S.ui.links; viz.links = S.ui.links; syncPanel(); save(); });
  function toggleFocus(id) {
    const f = new Set(S.ui.focus);
    if (f.has(id)) f.delete(id); else f.add(id);
    if (f.size === BC.SYSTEMS.length) f.clear();
    S.ui.focus = [...f]; viz.setFocus(f); syncPanel(); renderSystems(); save();
  }
  $('#focus').addEventListener('click', (e) => { const b = e.target.closest('[data-sys]'); if (b) toggleFocus(b.dataset.sys); });
  $('#focusAll').addEventListener('click', () => { S.ui.focus = []; viz.setFocus(null); syncPanel(); renderSystems(); save(); });
  $('#sightMin').addEventListener('click', () => $('#sight').classList.toggle('min'));
  $('#sightClose').addEventListener('click', () => { if (isMobile()) $('#sight').classList.remove('mshow'); else { $('#sight').classList.add('min'); } });
  $('#sightBtn').addEventListener('click', () => $('#sight').classList.toggle('mshow'));

  /* ───────────── systems list, HUD, meters, mini ───────────── */
  function renderSystems() {
    const t0 = BC.startOfDay(Date.now());
    const R = inRange();
    const rows = BC.SYSTEMS.map((s) => {
      const all = R.filter((r) => r.kind === s.id).length;
      const td = S.records.filter((r) => r.kind === s.id && r.t >= t0).length;
      const dim = S.ui.focus.length && !S.ui.focus.includes(s.id);
      return `<div class="row ${dim ? 'dim' : ''}" data-sys="${s.id}"><i style="background:${s.color}"></i><span>${s.name}</span><span class="v">${BC.fmt(all)} · ${td}</span></div>`;
    }).join('');
    $('#systems').innerHTML = `<div class="hdr"><span>SYSTEMS</span><span>LOGS · TODAY</span></div>${rows}`;
  }
  $('#systems').addEventListener('click', (e) => { const r = e.target.closest('[data-sys]'); if (r) toggleFocus(r.dataset.sys); });

  function renderHUD() {
    const s = summary(), t = s.today, g = S.goals;
    const physique = !S.plan || S.plan.track === 'physique';
    const sc = BC.scores(s, g);
    const st = physique ? [
      [BC.fmt(t.kcal), 'kcal', t.kcal / g.kcal], [BC.fmt(t.p) + 'g', 'protein', t.p / g.p], [`${s.trainDays7}/${g.train}`, 'sessions', s.trainDays7 / g.train],
      [BC.fmt(t.steps), 'steps', t.steps / g.steps], [String(sc.body), 'body score', sc.body / 100],
    ] : [
      [BC.fmt(t.steps), 'steps', t.steps / g.steps], [t.sleep ? BC.hours(t.sleep) : '—', 'sleep', (t.sleep || 0) / g.sleep], [(t.water / 1000).toFixed(1) + 'L', 'water', t.water / g.water],
      [BC.fmt(t.kcal), 'kcal', t.kcal / g.kcal], [String(sc.body), 'body score', sc.body / 100],
    ];
    const pr = S.profile;
    $('#subject').innerHTML = pr ? `ID ${esc((pr.name || 'subject').toUpperCase().slice(0, 14))} · <b>${esc(S.plan ? S.plan.cls : '')}</b>` : '';
    $('#hudStats').innerHTML = st.map(([v, l, p]) => `<div class="st"><b>${v}</b><small>${l}</small><div class="pg"><i style="width:${clamp(p, 0, 1) * 100}%"></i></div></div>`).join('');
    $('#demoTag').style.display = S.demo ? '' : 'none';
    $('#navToday').textContent = t.n || '';
    const stackPct = S.stack.length ? t.stackSet.size / S.stack.length : 0;
    const M = [['Protein', t.p / g.p, '<path d="M4 12h16M12 4v16"/>'], ['Steps', t.steps / g.steps, '<path d="M6 20l4-8 4 4 4-10"/>'], ['Stack', stackPct, '<circle cx="12" cy="12" r="7"/>']];
    $('#meters').innerHTML = M.map(([n, p, ic]) => `<div class="meter"><svg viewBox="0 0 24 24" stroke-width="2">${ic}</svg><div class="bar"><i style="width:${clamp(p, 0, 1) * 100}%"></i></div><span>${n} ${Math.round(clamp(p, 0, 9.99) * 100)}%</span></div>`).join('');
  }
  function tick() { const d = new Date(); $('#clock').textContent = `${d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} · ${BC.hm(d)}`; }
  setInterval(tick, 15000);

  function renderMini() {
    const d = BC.daily(S.records, S.ui.days); const mx = Math.max(1, ...d.map((x) => x.n));
    const W = 120, H = 34, bw = W / d.length;
    $('#mini').innerHTML = `<svg width="${W}" height="${H}">${d.map((x, i) => `<rect x="${(i * bw).toFixed(1)}" y="${(H - (x.n / mx) * H).toFixed(1)}" width="${Math.max(0.8, bw - 0.6).toFixed(1)}" height="${((x.n / mx) * H).toFixed(1)}" fill="${i === d.length - 1 ? '#b9f27f' : 'rgba(230,240,225,.55)'}"/>`).join('')}</svg>`;
  }

  /* ───────────── network constellation (sidebar) ───────────── */
  const drawNet = (() => {
    const c = $('#net'), ctx = c.getContext('2d'); const dpr = Math.min(2, window.devicePixelRatio || 1);
    let nodes = [], edges = [], W = 180, H = 150, hover = null;
    function resize() { W = c.clientWidth || 180; H = c.clientHeight || 150; c.width = W * dpr; c.height = H * dpr; }
    function build() {
      const s = summary(); nodes = []; edges = [];
      const R = BC.rng(3);
      BC.SYSTEMS.forEach((sys, i) => { const a = (i / 8) * Math.PI * 2; nodes.push({ id: sys.id, label: sys.name, sys: true, color: sys.color, x: W / 2 + Math.cos(a) * 40, y: H / 2 + Math.sin(a) * 40, vx: 0, vy: 0, r: 2.6 }); });
      const recent = S.records.filter((r) => r.t > Date.now() - 30 * BC.DAY);
      BC.SYSTEMS.forEach((sys, i) => {
        const cnt = {}; recent.filter((r) => r.kind === sys.id).forEach((r) => (cnt[r.label] = (cnt[r.label] || 0) + 1));
        Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, sys.id === 'fuel' ? 6 : 3).forEach(([l, n]) => {
          const j = nodes.length; nodes.push({ id: l, label: `${l} ×${n}`, color: sys.color, x: nodes[i].x + (R() - 0.5) * 30, y: nodes[i].y + (R() - 0.5) * 30, vx: 0, vy: 0, r: 1.3 }); edges.push([i, j, 0.3]);
        });
      });
      const C = s.corr, ix = (id) => BC.SYSTEMS.findIndex((x) => x.id === id);
      [['sleep', 'mind', C.sleep_mood], ['move', 'mind', C.steps_mood], ['sleep', 'move', C.sleep_steps], ['fuel', 'mind', C.protein_mood], ['train', 'sleep', C.train_sleep], ['water', 'mind', C.water_mood], ['fuel', 'sleep', C.kcal_sleep], ['stack', 'mind', C.meditate_mood], ['fuel', 'body', 0.4], ['train', 'move', 0.35], ['stack', 'train', 0.3]]
        .forEach(([a, b, r]) => { if (Math.abs(r) > 0.08) edges.push([ix(a), ix(b), Math.abs(r), r]); });
    }
    function step() {
      for (const n of nodes) { n.vx += (W / 2 - n.x) * 0.004; n.vy += (H / 2 - n.y) * 0.004; }
      for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j]; const dx = b.x - a.x, dy = b.y - a.y; const d2 = dx * dx + dy * dy + 0.1; const f = 3.2 / d2;
        a.vx -= dx * f; a.vy -= dy * f; b.vx += dx * f; b.vy += dy * f;
      }
      for (const [i, j, w] of edges) { const a = nodes[i], b = nodes[j]; const dx = b.x - a.x, dy = b.y - a.y; const d = Math.sqrt(dx * dx + dy * dy) || 1; const L = nodes[j].sys ? 38 : 13; const f = (d - L) * 0.004 * (0.5 + w); a.vx += (dx / d) * f; a.vy += (dy / d) * f; b.vx -= (dx / d) * f; b.vy -= (dy / d) * f; }
      const t = performance.now() * 0.0004;
      nodes.forEach((n, k) => { n.vx += Math.sin(t + k) * 0.004; n.vy += Math.cos(t * 1.3 + k) * 0.004; n.vx *= 0.86; n.vy *= 0.86; n.x = clamp(n.x + n.vx, 6, W - 6); n.y = clamp(n.y + n.vy, 6, H - 6); });
    }
    function draw() {
      requestAnimationFrame(draw);
      if (!nodes.length || c.offsetParent === null) return;
      step();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      for (const [i, j, w, r] of edges) { ctx.strokeStyle = `rgba(200,235,190,${0.08 + w * 0.35})`; ctx.lineWidth = nodes[j].sys ? 0.4 + w * 1.2 : 0.4; ctx.setLineDash(r < 0 ? [2, 2] : []); ctx.beginPath(); ctx.moveTo(nodes[i].x, nodes[i].y); ctx.lineTo(nodes[j].x, nodes[j].y); ctx.stroke(); }
      ctx.setLineDash([]);
      for (const n of nodes) { ctx.fillStyle = n.color; ctx.globalAlpha = n.sys ? 1 : 0.6; ctx.beginPath(); ctx.arc(n.x, n.y, n === hover ? n.r + 1.5 : n.r, 0, Math.PI * 2); ctx.fill(); if (n.sys) { ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.beginPath(); ctx.arc(n.x, n.y, n.r + 2.5, 0, Math.PI * 2); ctx.stroke(); } }
      ctx.globalAlpha = 1;
      if (hover) { ctx.font = '9.5px sans-serif'; ctx.fillStyle = '#fff'; ctx.textAlign = hover.x > W / 2 ? 'right' : 'left'; ctx.fillText(hover.label, hover.x + (hover.x > W / 2 ? -7 : 7), hover.y - 5); }
    }
    c.addEventListener('mousemove', (e) => { const r = c.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top; hover = null; let bd = 100; for (const n of nodes) { const d = (n.x - x) ** 2 + (n.y - y) ** 2; if (d < bd) { bd = d; hover = n; } } });
    c.addEventListener('mouseleave', () => (hover = null));
    resize(); requestAnimationFrame(draw);
    return { build, resize };
  })();

  /* ───────────── hint typewriter ───────────── */
  const EXAMPLES = ['2 eggs, toast with avocado and a black coffee', 'took creatine, vitamin D and omega-3', 'walked 40 min after lunch', 'chicken burrito bowl for lunch', 'slept 11pm to 6:45am, feeling great', 'push day 60 min', 'how is my protein this week?', '3 glasses of water', 'what should I eat for dinner?'];
  (function hintLoop() {
    const el = $('#typed'); let i = 0, j = 0, del = false;
    setInterval(() => {
      const s = EXAMPLES[i];
      if (!del) { j++; if (j > s.length + 26) del = true; } else { j -= 2; if (j <= 0) { del = false; j = 0; i = (i + 1) % EXAMPLES.length; } }
      el.textContent = s.slice(0, Math.min(j, s.length));
    }, 55);
  })();

  /* ───────────── palette orb ───────────── */
  const orb = (() => {
    const c = $('#orb'), ctx = c.getContext('2d'); const pts = Array.from({ length: 70 }, () => ({ a: Math.random() * 6.28, r: 3 + Math.random() * 7, s: 0.3 + Math.random() }));
    const o = { busy: false };
    (function f(t) { requestAnimationFrame(f); if (!$('#pal').classList.contains('on')) return; ctx.clearRect(0, 0, 44, 44); const sp = o.busy ? 0.006 : 0.0012;
      for (const p of pts) { const a = p.a + t * sp * p.s; const r = p.r * (o.busy ? 1 + 0.25 * Math.sin(t * 0.01 + p.a) : 1) * 2; ctx.fillStyle = p.s > 0.9 ? '#e9ffd6' : '#7fdd70'; ctx.globalAlpha = 0.5 + p.s * 0.4; ctx.fillRect(22 + Math.cos(a) * r, 22 + Math.sin(a) * r * 0.9, 1.6, 1.6); } })(0);
    return o;
  })();

  /* ───────────── command palette ───────────── */
  const pal = $('#pal'), pin = $('#pinput'), pbody = $('#pbody');
  let sel = -1, lastPhoto = null;
  const SUGS = [
    ['2 eggs, toast with avocado and a black coffee for breakfast', 'fuel', 'LOG'], ['took creatine, vitamin D, omega-3 and a multivitamin', 'stack', 'LOG'],
    ['walked 40 min after lunch', 'move', 'LOG'], ['slept 11pm to 6:45am', 'sleep', 'LOG'], ['push day 60 min, feeling great', 'train', 'LOG'],
    ['How is my protein this week?', 'mind', 'ASK'], ['What should I eat for dinner?', 'fuel', 'ASK'], ['Does sleep affect my mood?', 'sleep', 'ASK'], ['Which supplements did I miss?', 'stack', 'ASK'], ['Give me my daily brief', 'body', 'ASK'],
  ];
  function openPal(prefill) {
    pal.classList.add('on'); pin.value = prefill || ''; lastPhoto = null; renderPal(); setTimeout(() => pin.focus(), 20);
  }
  function closePal() { pal.classList.remove('on'); stopMic(); }
  $$('[data-open-pal]').forEach((b) => b.addEventListener('click', () => openPal()));
  pal.addEventListener('click', (e) => { if (e.target === pal) closePal(); });

  function modeOf(v) { return !v.trim() ? '' : BC.isQuestion(v) ? 'ask' : 'log'; }
  function previewRows(recs) {
    let K = 0, P = 0;
    const rows = recs.map((r, i) => {
      const s = BC.SYS[r.kind]; K += r.kcal && r.kind === 'fuel' ? r.kcal : 0; P += r.p || 0;
      const mac = r.kind === 'fuel' ? `${BC.fmt(r.kcal)} kcal · ${BC.fmt(r.p)}g P · ${BC.fmt(r.c)}g C · ${BC.fmt(r.f)}g F` : r.kind === 'move' ? `${BC.fmt(r.steps)} steps` : r.kind === 'train' ? `${BC.fmt(r.kcal)} kcal burned` : r.kind === 'sleep' ? `quality ${r.quality || '—'}/5` : r.kind === 'water' ? `${BC.fmt(r.ml)} ml` : '';
      return `<div class="prow" style="animation-delay:${i * 40}ms"><i style="background:${s.color}"></i><span>${esc(r.label)}${r.estimated ? '<span class="est">ESTIMATE</span>' : ''} <span class="am">${esc(r.amount || '')}</span></span><span class="am">${esc(s.name)} · ${esc(BC.hm(r.t))}</span><span class="mac">${esc(mac)}</span></div>`;
    }).join('');
    return { rows, K, P };
  }
  function renderPal(state) {
    const v = pin.value; const m = modeOf(v);
    const pm = $('#pmode'); pm.className = 'mode ' + m; pm.textContent = m ? m.toUpperCase() : 'READY';
    if (state) { pbody.innerHTML = state; return; }
    sel = -1;
    if (!v.trim()) {
      const recent = S.records.filter((r) => r.src === 'ai').slice(-4).reverse();
      pbody.innerHTML = `<div class="psec"><div class="ph"><span>Try</span><span>${AI.mode === 'local' ? 'Natural language — no forms' : 'Claude understands anything you type or snap'}</span></div>${SUGS.map(([t, k, tag]) => `<div class="sug" data-s="${esc(t)}"><i style="background:${BC.SYS[k].color}"></i>${esc(t)}<span class="tag">${tag}</span></div>`).join('')}</div>` +
        (recent.length ? `<div class="psec"><div class="ph"><span>Recently logged</span></div>${recent.map((r) => `<div class="sug" data-s="${esc(r.label.toLowerCase() + (r.amount ? ' ' : ''))}"><i style="background:${BC.SYS[r.kind].color}"></i>${esc(r.label)} <span class="am" style="color:var(--muted);font-size:11px">${esc(r.amount || '')}</span><span class="tag">${esc(BC.hm(r.t))}</span></div>`).join('')}</div>` : '');
      return;
    }
    if (m === 'ask') { pbody.innerHTML = `<div class="psec"><div class="ph"><span>Ask bodycorp</span><span>↵ to ask</span></div><div style="color:var(--muted);font-size:12.5px">Answers come from your own logs${AI.mode !== 'local' ? ', reasoned by Claude' : ''}.</div></div>`; return; }
    const { records, unknown } = BC.parse(v);
    if (!records.length) { pbody.innerHTML = `<div class="psec"><div class="ph"><span>Understanding…</span></div><div style="color:var(--muted);font-size:12.5px">${AI.mode !== 'local' ? 'Press ↵ — Claude will work out the details.' : 'Keep typing: foods, supplements, walks, workouts, sleep, water, mood or weight.'}</div></div>`; return; }
    const { rows, K, P } = previewRows(records);
    pbody.innerHTML = `<div class="psec"><div class="ph"><span>Live parse · ${records.length} item${records.length > 1 ? 's' : ''}</span><span>↵ to log</span></div>${rows}<div class="ptotal"><span>${unknown.length ? `Unsure about: ${esc(unknown.join(', '))}` : AI.mode !== 'local' ? 'Claude refines this on ↵' : ''}</span><span>${K ? `<b>${BC.fmt(K)}</b> kcal · <b>${BC.fmt(P)}</b> g protein` : ''}</span></div></div>`;
  }
  pin.addEventListener('input', () => renderPal());
  pbody.addEventListener('click', (e) => { const s = e.target.closest('[data-s]'); if (s) { pin.value = s.dataset.s; renderPal(); pin.focus(); if (/\?$|brief/i.test(pin.value)) submit(); } });
  pin.addEventListener('keydown', (e) => {
    const items = $$('.sug', pbody);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!items.length) return; e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items.forEach((x, i) => x.classList.toggle('sel', i === sel)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (sel >= 0 && items[sel]) { pin.value = items[sel].dataset.s; renderPal(); if (!BC.isQuestion(pin.value)) return; } submit(); }
    else if (e.key === 'Escape') closePal();
  });

  const thinking = (t) => `<div class="psec"><span class="thinking"><i></i><i></i><i></i>&nbsp; ${esc(t)}</span></div>`;
  async function submit() {
    const v = pin.value.trim();
    if (!v && !lastPhoto) return;
    if (v && BC.isQuestion(v)) {
      renderPal(thinking(AI.mode === 'local' ? 'Reading your corpus…' : 'Claude is reading your corpus…'));
      const box = () => $('#pans');
      const res = await aiAsk(v, (tx) => { if (!box()) renderPal(`<div class="psec"><div class="pans" id="pans"></div></div>`); box().innerHTML = `<div class="h">bodycorp · Claude</div>` + tx.split(/\n+/).map((p) => `<p>${esc(p.replace(/\*\*/g, ''))}</p>`).join(''); });
      renderPal(`<div class="psec"><div class="pans" id="pans">${renderLines(res.lines)}</div></div><div class="psec"><div class="ph"><span>Follow up</span><span>${esc(res.engine)}</span></div>${['What should I eat next?', 'How did I sleep this week?', 'Is my walking average improving?'].map((t) => `<div class="sug" data-s="${esc(t)}"><i style="background:#b9f27f"></i>${esc(t)}<span class="tag">ASK</span></div>`).join('')}</div>`);
      pin.select();
      return;
    }
    renderPal(thinking(lastPhoto ? 'Looking at your meal…' : AI.mode === 'local' ? 'Parsing…' : 'Claude is structuring your log…'));
    const photo = lastPhoto; lastPhoto = null;
    const res = await aiParse(v, photo);
    if (!res.records.length) {
      renderPal(`<div class="psec"><div class="ph"><span>Nothing to log</span></div><div style="font-size:13px;color:#d6dbd4">${esc(res.error || res.reply || "I couldn't find food, supplements, activity, sleep, water, mood or weight in that. Try “2 eggs and a coffee” or “walked 30 min”.")}</div></div>`);
      return;
    }
    commit(res.records);
    const { rows, K, P } = previewRows(res.records);
    renderPal(`<div class="psec"><div class="done"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m5 12 5 5 9-10"/></svg>Logged ${res.records.length} item${res.records.length > 1 ? 's' : ''} · ${esc(res.engine)}</div></div><div class="psec">${rows}<div class="ptotal"><span>${esc(res.reply || res.error || '')}</span><span>${K ? `<b>${BC.fmt(K)}</b> kcal · <b>${BC.fmt(P)}</b> g protein` : ''}</span></div></div>`);
    pin.value = ''; $('#pmode').className = 'mode'; $('#pmode').textContent = 'READY';
    setTimeout(() => { if (!pin.value) closePal(); }, 1600);
  }
  function renderLines(lines) {
    return lines.map((l) => (l.h ? `<div class="h">${esc(l.h)}</div>` : l.k ? `<div class="kv"><span>${esc(l.k)}</span><span>${esc(l.v)}</span></div>` : `<p>${esc(l.p)}</p>`)).join('');
  }

  /* photo */
  $('#pcam').addEventListener('click', () => $('#pfile').click());
  $('#pfile').addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (AI.mode === 'local' || !AI.images) {
      renderPal(`<div class="psec"><div class="ph"><span>Photo logging</span></div><div style="font-size:13px;color:#d6dbd4">Meal photo recognition runs on Claude, which isn't connected in this view. Describe the meal in a few words and the on-device AI will log it.</div></div>`);
      return;
    }
    const blob = await downscale(f);
    lastPhoto = blob;
    const url = URL.createObjectURL(blob);
    renderPal(`<div class="psec photo-prev"><img src="${url}" alt="Meal photo"><div><div style="font-size:13px">Photo attached</div><div style="color:var(--muted);font-size:11.5px;margin-top:3px">Add context (optional) like “for lunch” — then press ↵</div></div></div>`);
    pin.focus();
  });
  function downscale(file) {
    return new Promise((res) => {
      const img = new Image(); img.onload = () => {
        const s = Math.min(1, 1024 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = img.width * s; c.height = img.height * s;
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); c.toBlob((b) => res(b || file), 'image/jpeg', 0.85);
      }; img.onerror = () => res(file); img.src = URL.createObjectURL(file);
    });
  }

  /* voice */
  let rec = null, listening = false;
  function stopMic() { if (!listening) return; listening = false; $('#pmic').classList.remove('rec'); try { if (AI.dict) AI.dict.stop(); else if (rec) rec.stop(); } catch (e) { /* noop */ } }
  $('#pmic').addEventListener('click', () => {
    if (listening) { stopMic(); return; }
    const base = pin.value ? pin.value.trim() + ' ' : '';
    if (AI.dict) {
      let finals = base;
      AI.dict.onPartial(({ text }) => { pin.value = finals + text; renderPal(); });
      AI.dict.onFinal(({ text }) => { finals += text + ' '; pin.value = finals; renderPal(); });
      AI.dict.onState(({ state }) => { if (state !== 'listening') { listening = false; $('#pmic').classList.remove('rec'); } });
      AI.dict.start().then(() => { listening = true; $('#pmic').classList.add('rec'); }).catch(() => toast('Voice input not available'));
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return toast('Voice input not supported here');
    try {
      rec = new SR(); rec.interimResults = true; rec.lang = 'en-US';
      rec.onresult = (ev) => { let t = ''; for (const r of ev.results) t += r[0].transcript; pin.value = base + t; renderPal(); };
      rec.onend = () => { listening = false; $('#pmic').classList.remove('rec'); };
      rec.onerror = () => toast('Microphone unavailable');
      rec.start(); listening = true; $('#pmic').classList.add('rec');
    } catch (e) { toast('Microphone unavailable'); }
  });

  /* ───────────── commit / delete ───────────── */
  function commit(recs) {
    S.records.push(...recs); S.records.sort((a, b) => a.t - b.t); SUM = null; save();
    const t0 = BC.startOfDay(Date.now()) - (S.ui.days - 1) * BC.DAY;
    const fresh = recs.filter((r) => r.t >= t0);
    const pb = $('.pbox').getBoundingClientRect();
    if (fresh.length) viz.add(fresh, pb.left + pb.width / 2, pb.top + 30);
    viz.setLens(lensSeries(), LENS_UNITS[S.ui.lens]);
    refreshUI();
    const k = recs.reduce((a, r) => a + (r.kind === 'fuel' ? r.kcal || 0 : 0), 0);
    toast(`+${recs.length} logged${k ? ` · ${BC.fmt(k)} kcal` : ''}`);
  }
  function removeRecord(id) {
    const i = S.records.findIndex((r) => r.id === id); if (i < 0) return;
    S.records.splice(i, 1); SUM = null; save(); rebuildViz(); refreshUI();
  }

  function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 2200); }

  /* ───────────── drawer views ───────────── */
  let view = 'body';
  const VIEWS = { protocol: ['<b>proto</b>col', () => (S.plan ? `${S.plan.cls} · day ${Math.max(1, Math.ceil((Date.now() - (S.profile.created || Date.now())) / BC.DAY))}` : 'Your daily optimization')], link: ['<b>body</b> link', () => 'Readout · sensors · roadmap'], today: ['<b>to</b>day', () => new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })], fuel: ['<b>fuel</b>', () => 'Meals · macros · calories'], stack: ['<b>stack</b>', () => 'Supplements & adherence'], move: ['<b>move</b>', () => 'Walking · steps · training'], mind: ['<b>mind</b> & sleep', () => 'Mood · sleep · what drives them'], journal: ['<b>journal</b>', () => 'Every record, newest first'], goals: ['<b>more</b>', () => 'Goals · data · about'] };
  function setView(v, push = true) {
    if (!VIEWS[v]) v = 'body';
    view = v;
    $$('[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === v));
    const d = $('#drawer');
    if (v === 'body') { d.classList.remove('on'); } else { d.classList.add('on'); renderDrawer(); }
    if (isMobile()) $('#sight').classList.remove('mshow');
    setTimeout(() => viz.setArea(vizArea()), 50);
    if (push) { try { history.replaceState(null, '', v === 'body' ? location.pathname : '#' + v); } catch (e) { /* sandbox */ } }
  }
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); });
  $('#dClose').addEventListener('click', () => setView('body'));
  window.addEventListener('hashchange', () => setView(location.hash.slice(1) || 'body', false));

  function renderDrawer() {
    if (view === 'body') return;
    const [title, sub] = VIEWS[view];
    $('#dTitle').innerHTML = title; $('#dSub').textContent = sub();
    $('#dBody').innerHTML = DRAW[view]();
    $$('#dBody .fig').forEach((f) => f._draw && f._draw());
  }

  // charts (SVG strings at real size)
  function bars(vals, opts = {}) {
    const W = 368, H = opts.h || 110, n = vals.length, mx = Math.max(opts.goal || 0, ...vals.map((v) => (Array.isArray(v) ? v.reduce((a, b) => a + b, 0) : v || 0)), 1) * 1.08;
    const bw = W / n; let g = '';
    vals.forEach((v, i) => {
      const parts = Array.isArray(v) ? v : [v || 0]; let y = H - 14;
      parts.forEach((pv, k) => { const h = (pv / mx) * (H - 18); y -= h; g += `<rect x="${(i * bw + 0.5).toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(1, bw - 1.5).toFixed(1)}" height="${h.toFixed(1)}" fill="${(opts.colors || ['#b9f27f'])[k]}" opacity="${i === n - 1 ? 1 : 0.8}"/>`; });
    });
    if (opts.goal) { const gy = H - 14 - (opts.goal / mx) * (H - 18); g += `<line x1="0" x2="${W}" y1="${gy}" y2="${gy}" stroke="#fff" stroke-dasharray="3 3" opacity=".45"/><text x="${W}" y="${gy - 3}" text-anchor="end">goal ${BC.fmt(opts.goal)}</text>`; }
    if (opts.avg) { const pts = vals.map((v, i) => { const s = vals.slice(Math.max(0, i - 6), i + 1).map((x) => x || 0); const a = s.reduce((p, c) => p + c, 0) / s.length; return `${(i * bw + bw / 2).toFixed(1)},${(H - 14 - (a / mx) * (H - 18)).toFixed(1)}`; }); g += `<polyline points="${pts.join(' ')}" fill="none" stroke="#fff" stroke-width="1.2"/>`; }
    g += `<text x="0" y="${H - 2}">${esc(opts.from || '30d ago')}</text><text x="${W}" y="${H - 2}" text-anchor="end">today</text>`;
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px">${g}</svg>`;
  }
  function line(vals, opts = {}) {
    const W = 368, H = opts.h || 90, v = vals.map((x) => (x == null ? null : x)); const ok = v.filter((x) => x != null);
    if (!ok.length) return '<div style="color:var(--muted)">No data yet</div>';
    const mn = opts.min != null ? opts.min : Math.min(...ok), mx = opts.max != null ? opts.max : Math.max(...ok);
    const X = (i) => (i / (v.length - 1)) * W, Y = (x) => H - 14 - ((x - mn) / (mx - mn || 1)) * (H - 22);
    let d = '', dots = ''; v.forEach((x, i) => { if (x == null) return; d += `${d ? 'L' : 'M'}${X(i).toFixed(1)},${Y(x).toFixed(1)}`; dots += `<circle cx="${X(i).toFixed(1)}" cy="${Y(x).toFixed(1)}" r="1.6" fill="${opts.color || '#e4f2c2'}"/>`; });
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px"><path d="${d}" fill="none" stroke="${opts.color || '#e4f2c2'}" stroke-width="1.2" opacity=".8"/>${dots}<text x="0" y="${H - 2}">30d ago</text><text x="${W}" y="${H - 2}" text-anchor="end">today</text><text x="0" y="9">${esc(BC.fmt(mx, opts.d || 0))}</text></svg>`;
  }
  function ring(p, label, val) {
    const r = 22, c = 2 * Math.PI * r, o = c * (1 - clamp(p, 0, 1));
    return `<div class="r"><svg width="58" height="58" viewBox="0 0 58 58"><circle cx="29" cy="29" r="${r}" fill="none" stroke="rgba(255,255,255,.1)" stroke-width="3"/><circle cx="29" cy="29" r="${r}" fill="none" stroke="${p >= 1 ? '#b9f27f' : '#e9efe6'}" stroke-width="3" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${o.toFixed(1)}" transform="rotate(-90 29 29)" stroke-linecap="butt"/><text x="29" y="33" text-anchor="middle" fill="#fff" font-size="11" font-family="sans-serif">${Math.round(clamp(p, 0, 9.99) * 100)}%</text></svg><b>${esc(val)}</b><small>${label}</small></div>`;
  }
  function kpi(label, val, sub, up) { return `<div class="kpi"><small>${label}</small><b>${val}</b><em class="${up ? 'up' : ''}">${sub || '&nbsp;'}</em></div>`; }
  const dlt = (a, b, d = 0, u = '') => (a == null || b == null ? '' : `${a >= b ? '▲' : '▼'} ${BC.fmt(Math.abs(a - b), d)}${u} vs last wk`);
  function itemRow(r, showDel = true) {
    const s = BC.SYS[r.kind];
    const v = r.kind === 'fuel' ? `${BC.fmt(r.kcal)} kcal · ${BC.fmt(r.p)}g P` : esc(r.amount || '');
    return `<div class="it"><span class="tm">${esc(BC.hm(r.t))}</span><i style="background:${s.color}"></i><span class="lb">${esc(r.label)}${r.kind === 'fuel' && r.amount ? `<small>${esc(r.amount)}</small>` : ''}</span><span class="am">${v}</span>${showDel ? `<button class="x" data-del="${esc(r.id)}" title="Delete">×</button>` : '<span></span>'}</div>`;
  }
  const todayRecs = () => { const t0 = BC.startOfDay(Date.now()); return S.records.filter((r) => r.t >= t0); };

  const SYSI = (k) => (BC.SYS[k] ? BC.SYS[k].color : '#fff');
  const DRAW = {
    protocol() {
      const s = summary(), P = BC.protocol(S, s), g = S.goals, pl = S.plan;
      const sc = BC.scores(s, g);
      const actions = { fuel: ['Log meal', 'pal'], move: ['Log walk', 'walked 20 min'], train: ['Log it', 'pal'], water: ['+ glass', 'one glass of water'], stack: ['Taken', 'stack'], sleep: ['', ''], mind: ['Log', 'meditated 10 min'] };
      return `<div class="blk"><div class="pcard"><div class="cls">${esc(pl ? pl.cls : 'CALIBRATE TO UNLOCK')} · BODY ${sc.body}</div><div class="sess">${P.trainedToday ? `${esc(P.session)} — done ✓` : esc(P.session === 'Recovery' ? 'Recovery day' : P.session)}</div><div class="sub">${P.session === 'Recovery' ? 'Walk, mobility, sleep. Growth happens today.' : pl && pl.track === 'physique' && pl.focusTxt.length ? `Priority: ${esc(pl.focusTxt.join(', '))}` : 'Today’s session'}</div>
        <div class="week">${P.week.map((w) => `<div class="${w.today ? 'today' : ''} ${w.s === 'Rest' ? 'rest' : ''}"><b>${w.d}</b>${esc(w.s)}</div>`).join('')}</div></div></div>
      <div class="blk"><h3>Directives · ranked <button data-ask="Build my optimized plan for the rest of today: meals with exact foods and grams to hit my targets, training, and recovery.">Generate with AI →</button></h3>
        ${P.directives.map((d, i) => { const a = actions[d.sys] || ['', '']; const btn = d.sys === 'stack' ? `<button class="go" data-takename="${esc(d.text.replace('Take ', ''))}">TAKEN</button>` : a[0] ? `<button class="go" data-quick="${esc(a[1])}">${esc(a[0].toUpperCase())}</button>` : '<span></span>'; return `<div class="dir ${d.pri === 1 ? 'p1' : ''}"><span class="n">${String(i + 1).padStart(2, '0')}</span><i style="background:${SYSI(d.sys === 'water' ? 'water' : d.sys)}"></i><span><b>${esc(d.text)}</b><small>${esc(d.sub || '')}</small></span>${btn}</div>`; }).join('')}</div>
      <div class="blk"><h3>Targets · calibrated <button data-view="goals">Edit</button></h3><div class="kpis">${kpi('Calories', BC.fmt(g.kcal), `${BC.fmt(P.remK)} left`)}${kpi('Protein', g.p + 'g', `${BC.fmt(P.remP)} g left`)}${kpi('Steps', BC.fmt(g.steps), `${BC.fmt(P.remSteps)} left`)}</div>
        ${pl ? `<div class="brief" style="margin-top:12px"><div class="kv"><span>Macros</span><span>P ${g.p} · C ${g.c || '—'} · F ${g.f || '—'} g</span></div><div class="kv"><span>Metabolism</span><span>BMR ${BC.fmt(pl.bmr)} · TDEE ${BC.fmt(pl.tdee)}</span></div><div class="kv"><span>Split</span><span>${esc(pl.split.join(' / '))}</span></div>${pl.weeks ? `<div class="kv"><span>Projection</span><span>${g.weight} kg in ~${pl.weeks} wks</span></div>` : ''}</div>` : ''}</div>`;
    },
    link() {
      const s = summary(), sc = BC.scores(s, S.goals);
      const tk = (v) => `<div class="tk">${Array.from({ length: 20 }, (_, i) => `<i class="${i < Math.round(v / 5) ? 'on' : ''}"></i>`).join('')}</div>`;
      const devs = (S.profile && S.profile.devices || []).filter((d) => !/^Nothing/.test(d));
      const all = ['Apple Watch', 'Oura Ring', 'Whoop', 'Garmin', 'Fitbit', 'Smart scale', 'CGM'];
      return `<div class="blk"><h3>Readout <span>estimated from your logs</span></h3><div class="gauges"><div class="gauge big"><small>BODY SCORE</small><b>${sc.body}</b>${tk(sc.body)}</div>
        ${[['RECOVERY', sc.recovery], ['FUEL', sc.fuel], ['OUTPUT', sc.output], ['CONSISTENCY', sc.consistency]].map(([n, v]) => `<div class="gauge"><small>${n}</small><b>${v}</b>${tk(v)}</div>`).join('')}</div>
        <div class="brief"><p style="font-size:12px;color:var(--muted)">Recovery = sleep vs target + mood · Fuel = protein &amp; calorie adherence · Output = steps &amp; sessions · Consistency = days logged &amp; stack adherence. Sensors will replace estimates with measurements.</p></div></div>
      <div class="blk"><h3>Sensors</h3>${all.map((d) => `<div class="sensor ${devs.includes(d) ? '' : 'off'}"><span>${esc(d)}</span><span>${devs.includes(d) ? 'QUEUED · V2' : 'NOT LINKED'}</span></div>`).join('')}<p style="font-size:11px;color:var(--muted);margin-top:10px">Auto-sync isn’t live yet. Devices you selected are queued for the first release.</p></div>
      <div class="blk"><h3>Roadmap · auto-read</h3><div class="road"><b class="now">NOW</b><span>You tell it, AI tracks it. Text, voice and meal photos become structured logs, scores and a daily protocol.</span><b>V2</b><span>Wearable sync: steps, heart rate, HRV, sleep stages and weight flow in automatically.</span><b>V3</b><span>Auto-read: AI infers recovery and readiness and adjusts calories, training and sleep targets daily.</span><b>V4</b><span>Closed loop: bodycorp optimizes your plan continuously from your body’s own signals.</span></div></div>`;
    },
    today() {
      const s = summary(), t = s.today, g = S.goals;
      const recs = todayRecs().slice().reverse();
      const brief = BC.answer('brief', s).slice(-2);
      return `<div class="blk"><div class="rings">${ring(t.kcal / g.kcal, 'kcal', BC.fmt(t.kcal))}${ring(t.p / g.p, 'protein', BC.fmt(t.p) + 'g')}${ring(t.steps / g.steps, 'steps', BC.fmt(t.steps))}${ring(t.water / g.water, 'water', (t.water / 1000).toFixed(1) + 'L')}${ring((t.sleep || 0) / g.sleep, 'sleep', t.sleep ? BC.hours(t.sleep) : '—')}</div></div>
      <div class="blk"><h3>AI brief <button data-ask="Give me my daily brief">Ask more →</button></h3><div class="brief">${renderLines(brief)}${t.p < g.p ? `<p>Still to hit: <b>${BC.fmt(g.p - t.p)} g protein</b> and <b>${BC.fmt(Math.max(0, g.kcal - t.kcal))} kcal</b>. Try ${esc(BC.suggestFoods(g.p - t.p, g.kcal - t.kcal).slice(0, 2).join(' or '))}.</p>` : ''}</div></div>
      <div class="blk"><h3>Stack today <span>${t.stackSet.size}/${S.stack.length}</span></h3>${stackRows(true)}</div>
      <div class="blk"><h3>Timeline <button data-open-pal-btn>+ Log</button></h3><div class="list">${recs.length ? recs.map((r) => itemRow(r)).join('') : '<div style="color:var(--muted)">Nothing yet today. Tell bodycorp what you did.</div>'}</div></div>`;
    },
    fuel() {
      const s = summary(), d = s.d30;
      const top = s.topFoods, mx = top.length ? top[0][1] : 1;
      const meals = todayRecs().filter((r) => r.kind === 'fuel').reverse();
      return `<div class="blk"><div class="kpis">${kpi('Today', BC.fmt(s.today.kcal), `of ${BC.fmt(S.goals.kcal)} kcal`)}${kpi('7-day avg', BC.fmt(s.avg7.kcal), dlt(s.avg7.kcal, s.avgPrev7.kcal))}${kpi('Protein 7d', BC.fmt(s.avg7.p) + 'g', dlt(s.avg7.p, s.avgPrev7.p, 0, 'g'), s.avg7.p >= s.avgPrev7.p)}</div></div>
      <div class="blk"><h3>Calories by macro · 30 days</h3>${bars(d.map((x) => [x.p * 4, x.c * 4, x.f * 9]), { goal: S.goals.kcal, colors: ['#b9f27f', '#5fae5a', '#2c5f3a'] })}<div class="legend"><span><i style="background:#b9f27f"></i>Protein</span><span><i style="background:#5fae5a"></i>Carbs</span><span><i style="background:#2c5f3a"></i>Fat</span></div></div>
      <div class="blk"><h3>Protein · 30 days</h3>${bars(d.map((x) => x.p), { goal: S.goals.p, h: 80 })}<div class="brief"><p>${Math.round(s.lateProteinShare * 100)}% of protein lands after 6pm.</p></div></div>
      <div class="blk"><h3>Most logged · 30 days</h3><div class="top-foods">${top.map(([n, c]) => `<div class="tf"><span>${esc(n)}</span><span class="b"><i style="width:${(c / mx) * 100}%"></i></span><span>${c}</span></div>`).join('')}</div></div>
      <div class="blk"><h3>Today's meals <button data-ask="What should I eat next?">What next? →</button></h3><div class="list">${meals.length ? meals.map((r) => itemRow(r)).join('') : '<div style="color:var(--muted)">No meals logged yet today.</div>'}</div></div>`;
    },
    stack() {
      const s = summary(), d = s.past;
      return `<div class="blk"><div class="kpis">${kpi('Adherence 30d', s.stackAdh30 != null ? Math.round(s.stackAdh30 * 100) + '%' : '—', '')}${kpi('Today', `${s.today.stackSet.size}/${S.stack.length}`, 'taken')}${kpi('Missed 7d', BC.fmt(s.missed.reduce((a, m) => a + m.missed, 0)), 'doses')}</div></div>
      <div class="blk"><h3>Your stack</h3>${stackRows(true, true)}<form class="form-row" id="addSupp"><input class="in" name="n" placeholder="Add supplement" required><input class="in" name="d" placeholder="Dose"><select class="in" name="t"><option>AM</option><option>PM</option></select><button class="btn pri">Add</button></form></div>
      <div class="blk"><h3>30-day matrix</h3><div class="matrix">${S.stack.map((st) => `<div class="mr"><span>${esc(st.name)}</span>${d.slice(-30).map((x) => `<i class="${x.stackSet.has(st.name) ? 'on' : ''}"></i>`).join('')}</div>`).join('')}</div></div>
      <div class="blk"><h3>AI note</h3><div class="brief">${renderLines(BC.answer('supplements', s).slice(-1))}</div></div>`;
    },
    move() {
      const s = summary(), d = s.d30;
      const acts = S.records.filter((r) => (r.kind === 'move' && r.label !== 'Steps') || r.kind === 'train').slice(-12).reverse();
      const best = s.past.reduce((a, x) => (x.steps > (a ? a.steps : 0) ? x : a), null);
      return `<div class="blk"><div class="kpis">${kpi('Walking avg 7d', BC.fmt(s.avg7.steps), dlt(s.avg7.steps, s.avgPrev7.steps), s.avg7.steps >= s.avgPrev7.steps)}${kpi('Distance/day', BC.fmt(s.avg30.km, 1) + ' km', '30-day avg')}${kpi('Sessions 7d', `${s.trainDays7}/${S.goals.train}`, 'training')}</div></div>
      <div class="blk"><h3>Steps · 30 days <span>line = 7-day avg</span></h3>${bars(d.map((x) => x.steps), { goal: S.goals.steps, avg: true })}</div>
      <div class="blk"><h3>Training minutes · 30 days</h3>${bars(d.map((x) => x.trainMin), { h: 70, colors: ['#46b25c'] })}</div>
      <div class="blk"><div class="brief">${best ? `<div class="kv"><span>Best day</span><span>${esc(BC.dshort(best.t))} · ${BC.fmt(best.steps)} steps</span></div>` : ''}<div class="kv"><span>Goal hit</span><span>${s.past.filter((x) => x.steps >= S.goals.steps).length} of ${s.past.length} days</span></div></div></div>
      <div class="blk"><h3>Recent activity</h3><div class="list">${acts.map((r) => `<div class="it"><span class="tm">${esc(new Date(r.t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}</span><i style="background:${BC.SYS[r.kind].color}"></i><span class="lb">${esc(r.label)}</span><span class="am">${esc(r.amount || '')}</span><button class="x" data-del="${esc(r.id)}">×</button></div>`).join('')}</div></div>`;
    },
    mind() {
      const s = summary(), d = s.d30, C = s.corr;
      const cs = [['Sleep → mood', C.sleep_mood], ['Steps → mood', C.steps_mood], ['Water → mood', C.water_mood], ['Protein → mood', C.protein_mood], ['Meditation → mood', C.meditate_mood], ['Sleep → steps', C.sleep_steps], ['Training → next sleep', C.train_sleep], ['Calories → sleep', C.kcal_sleep]].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
      return `<div class="blk"><div class="kpis">${kpi('Mood 7d', BC.fmt(s.avg7.mood, 1), dlt(s.avg7.mood, s.avgPrev7.mood, 1), s.avg7.mood >= s.avgPrev7.mood)}${kpi('Sleep 7d', s.avg7.sleep ? BC.hours(s.avg7.sleep) : '—', dlt(s.avg7.sleep, s.avgPrev7.sleep, 1, 'h'), s.avg7.sleep >= s.avgPrev7.sleep)}${kpi('Meditation', BC.fmt(s.last7.reduce((a, x) => a + x.meditate, 0)), 'min this week')}</div></div>
      <div class="blk"><h3>Mood · 30 days</h3>${line(d.map((x) => x.mood), { min: 0, max: 10 })}</div>
      <div class="blk"><h3>Sleep · 30 days</h3>${bars(d.map((x) => x.sleep || 0), { goal: S.goals.sleep, h: 80, colors: ['#2f8b57'] })}</div>
      <div class="blk"><h3>What moves you · correlation, 30 days</h3>${cs.map(([n, r]) => `<div class="corr"><span>${n}</span><span class="b"><i class="${r < 0 ? 'neg' : ''}" style="${r < 0 ? `left:${50 + r * 50}%;width:${-r * 50}%` : `width:${r * 50}%`}"></i></span><span>${r >= 0 ? '+' : ''}${r.toFixed(2)}</span></div>`).join('')}<div class="brief"><p>${esc(BC.answer('mood', s).slice(-1)[0].p)}</p></div></div>`;
    },
    journal() {
      const recs = S.records.slice(-260).reverse();
      let out = '', lastDay = null;
      for (const r of recs) { const dk = BC.dayKey(r.t); if (dk !== lastDay) { out += `<div class="day">${esc(BC.dshort(r.t))}</div>`; lastDay = dk; } out += itemRow(r); }
      return `<div class="blk" style="padding-top:6px"><div class="list">${out}</div><div style="color:var(--muted);margin-top:14px;font-size:11px">${BC.fmt(S.records.length)} records in your corpus.</div></div>`;
    },
    goals() {
      const g = S.goals;
      const F = [['kcal', 'Calories (kcal)'], ['p', 'Protein (g)'], ['steps', 'Steps'], ['water', 'Water (ml)'], ['sleep', 'Sleep (h)'], ['train', 'Training sessions / wk'], ['weight', 'Target weight (kg)']];
      return `<div class="blk"><h3>Daily goals</h3><form class="goals" id="goalsForm">${F.map(([k, l]) => `<label for="g_${k}">${l}</label><input class="in" id="g_${k}" name="${k}" type="number" step="any" value="${esc(g[k])}">`).join('')}</form></div>
      <div class="blk"><h3>AI engine</h3><div class="brief"><div class="kv"><span>Mode</span><span>${AI.mode === 'claude' ? 'Claude (connected)' : AI.mode === 'server' ? 'Claude via your server' : 'On-device parser'}</span></div><div class="kv"><span>AI calls this session</span><span>${AI.calls}</span></div><p style="font-size:12px;color:var(--muted)">On-device AI understands ~90 foods, ~20 supplements, walks, runs, gym sessions, sleep, water, mood and weight. With Claude it understands anything — including meal photos.</p></div></div>
      <div class="blk"><h3>Profile</h3><div class="brief">${S.profile ? `<div class="kv"><span>Track</span><span>${esc(S.plan ? S.plan.cls : '')}</span></div>` : ''}</div><button class="btn pri" id="recal" style="margin-top:10px">Recalibrate (retake setup)</button></div>
      <div class="blk"><h3>Your data</h3><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="copyData">Copy data (JSON)</button><button class="btn" id="resetDemo">Load demo corpus</button><button class="btn danger" id="wipe">Start fresh</button></div><p style="font-size:11px;color:var(--muted);margin-top:10px">Stored only in this browser.</p></div>
      <div class="blk"><h3>About</h3><div class="brief" style="font-size:12px;color:var(--muted)"><p><b style="color:#fff">bodycorp</b> turns everything you eat, take and do into one living corpus. Not medical advice — talk to a doctor about supplements and big changes.</p></div></div>`;
    },
  };
  function stackRows(check, del) {
    const taken = summary().today.stackSet;
    if (!S.stack.length) return '<div style="color:var(--muted)">No supplements yet.</div>';
    return S.stack.map((st, i) => `<div class="stack-row"><button class="check ${taken.has(st.name) ? 'on' : ''}" data-take="${i}" aria-label="Toggle ${esc(st.name)}"></button><span>${esc(st.name)} <span class="d">${esc(st.dose)}</span>${st.suggested ? '<span class="sug-tag">SUGGESTED</span>' : ''}${del && st.why ? `<br><span class="d" style="font-size:10.5px">${esc(st.why)}</span>` : ''}</span><span class="tm">${esc(st.time)}</span><span class="d">${Math.round((summary().past.slice(-30).filter((x) => x.stackSet.has(st.name)).length / 29) * 100)}%</span>${del ? `<button class="x" data-unstack="${i}">×</button>` : '<span></span>'}</div>`).join('');
  }

  $('#dBody').addEventListener('click', (e) => {
    const t = e.target;
    const del = t.closest('[data-del]'); if (del) { removeRecord(del.dataset.del); return; }
    const take = t.closest('[data-take]');
    if (take) {
      const st = S.stack[+take.dataset.take]; const t0 = BC.startOfDay(Date.now());
      const ex = S.records.find((r) => r.kind === 'stack' && r.label === st.name && r.t >= t0);
      if (ex) removeRecord(ex.id); else commit([{ id: BC.uid(), src: 'tap', kind: 'stack', label: st.name, amount: st.dose, t: Date.now() }]);
      return;
    }
    const tn = t.closest('[data-takename]');
    if (tn) { const st = S.stack.find((x) => x.name === tn.dataset.takename); if (st) commit([{ id: BC.uid(), src: 'tap', kind: 'stack', label: st.name, amount: st.dose, t: Date.now() }]); return; }
    const qk = t.closest('[data-quick]');
    if (qk) { if (qk.dataset.quick === 'pal') openPal(); else { const r = BC.parse(qk.dataset.quick).records; if (r.length) commit(r); } return; }
    if (t.id === 'recal') { startOnboarding(true); return; }
    const un = t.closest('[data-unstack]'); if (un) { S.stack.splice(+un.dataset.unstack, 1); SUM = null; save(); refreshUI(); return; }
    const ask = t.closest('[data-ask]'); if (ask) { openPal(ask.dataset.ask); submit(); return; }
    if (t.closest('[data-open-pal-btn]')) { openPal(); return; }
    if (t.id === 'copyData') { const txt = JSON.stringify({ goals: S.goals, stack: S.stack, records: S.records }); navigator.clipboard.writeText(txt).then(() => toast('Copied to clipboard'), () => toast('Copy blocked in this view')); return; }
    if (t.id === 'resetDemo') { confirmInline(t, 'Replace with demo data?', () => { const ui = S.ui; S = { records: BC.seed(120), goals: { ...BC.DEFAULT_GOALS }, stack: BC.DEFAULT_STACK.map((x) => ({ ...x })), demo: true, ui }; afterReset(); }); return; }
    if (t.id === 'wipe') { confirmInline(t, 'Delete all records?', wipe); return; }
  });
  function confirmInline(btn, msg, fn) {
    if (btn.dataset.armed) { fn(); return; }
    btn.dataset.armed = '1'; const old = btn.textContent; btn.textContent = msg + ' Tap again'; btn.classList.add('danger');
    setTimeout(() => { if (btn.isConnected) { btn.textContent = old; delete btn.dataset.armed; } }, 3500);
  }
  function wipe() { S.records = []; S.demo = false; afterReset(); toast('Fresh corpus. Log your first thing.'); setTimeout(() => openPal(), 600); }
  function afterReset() { SUM = null; save(); rebuildViz(); refreshUI(); }
  $('#startFresh').addEventListener('click', wipe);
  $('#dBody').addEventListener('submit', (e) => {
    e.preventDefault();
    if (e.target.id === 'addSupp') { const f = new FormData(e.target); const n = String(f.get('n')).trim(); if (!n) return; const known = BC.SUPPLEMENTS.find((s) => s.aliases.includes(n.toLowerCase())); S.stack.push({ name: known ? known.name : BC.cap(n), dose: String(f.get('d') || (known ? known.dose : '1 serving')), time: String(f.get('t')) }); SUM = null; save(); refreshUI(); }
  });
  $('#dBody').addEventListener('change', (e) => {
    if (e.target.closest('#goalsForm')) { const v = parseFloat(e.target.value); if (isFinite(v) && v > 0) { S.goals[e.target.name] = v; SUM = null; save(); renderHUD(); toast('Goal updated'); } }
  });

  /* ───────────── global keys ───────────── */
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); pal.classList.contains('on') ? closePal() : openPal(); return; }
    if (pal.classList.contains('on')) return;
    if (e.target.matches('input, textarea, select')) return;
    if (e.key === '/' || e.key === 'l') { e.preventDefault(); openPal(); }
    else if (e.key === 'Escape') setView('body');
    else if (/^[1-6]$/.test(e.key)) { S.ui.form = ['body', 'grid', 'wave', 'wheel', 'spheres', 'clock'][+e.key - 1]; viz.setForm(S.ui.form); syncPanel(); save(); }
  });

  /* ───────────── refresh ───────────── */
  function refreshUI() {
    SUM = null;
    renderHUD(); renderSystems(); renderMini(); syncPanel(); drawNet.build();
    if (view !== 'body') renderDrawer();
  }

  /* ───────────── onboarding ───────────── */
  function startOnboarding(recal) {
    setView('body', false);
    closePal();
    const keep = S.records;
    if (!S.records.length) { S.records = BC.seed(120); }
    S.ui.form = 'body'; S.ui.blend = 100;
    document.body.classList.add('onboarding');
    rebuildViz(); viz.targets = [];
    BC.Onboard(viz, (a, plan, demo) => {
      a.created = recal && S.profile && S.profile.created ? S.profile.created : Date.now();
      S.profile = a;
      S.plan = { track: plan.track, cls: plan.cls, split: plan.split, bmr: plan.bmr, tdee: plan.tdee, weeks: plan.weeks, focusTxt: plan.focusTxt };
      S.goals = { ...plan.goals };
      S.stack = plan.stack;
      if (demo) { S.records = BC.seed(120); S.demo = true; }
      else if (recal) { S.records = keep; }
      else { S.records = []; S.demo = false; }
      SUM = null; save();
      setTimeout(() => {
        applyProfile(); rebuildViz(); refreshUI();
        setView('protocol');
        toast(demo ? 'Demo corpus loaded · protocol ready' : `Body link established${a.name ? ' · welcome, ' + a.name : ''}`);
        if (demo && !S.ui.toured) tour();
      }, 650);
    }, { prefill: recal ? S.profile : null });
  }
  function applyProfile() {
    viz.targets = S.profile && S.plan && S.plan.track === 'physique' ? (S.profile.focus || []) : [];
  }
  function tour() {
    S.ui.toured = true; save();
    const seq = ['body', 'wheel', 'wave', 'spheres', 'body']; let k = 0;
    const iv = setInterval(() => { if (pal.classList.contains('on') || view !== 'body') return; k++; if (k >= seq.length) { clearInterval(iv); return; } S.ui.form = seq[k]; viz.setForm(S.ui.form); syncPanel(); }, 4200);
    document.addEventListener('pointerdown', () => clearInterval(iv), { once: true });
  }

  // boot
  tick();
  if (!S.profile) {
    startOnboarding(false);
  } else {
    applyProfile();
    rebuildViz();
    refreshUI();
    setView(location.hash.slice(1) || 'body', false);
  }
  initAI();
})();
