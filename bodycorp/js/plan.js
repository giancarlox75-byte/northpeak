/* bodycorp — plan
 * Turns onboarding answers into a calibrated profile: targets, training split,
 * stack, body class. Also computes the daily protocol and body readout scores.
 */
(function () {
  const BC = window.BC;
  const r5 = (v) => Math.round(v / 5) * 5;
  const r50 = (v) => Math.round(v / 50) * 50;

  BC.PATHS = {
    sculpt: { track: 'physique', cls: 'LEAN BUILD', name: 'Sculpt', line: 'Build an aesthetic physique: lean, defined, strong' },
    cut: { track: 'physique', cls: 'CUT', name: 'Cut', line: 'Lose fat and reveal the muscle underneath' },
    perform: { track: 'physique', cls: 'PERFORM', name: 'Perform', line: 'Get stronger, fitter and faster' },
    balance: { track: 'daily', cls: 'BALANCE', name: 'Balance', line: 'Feel better every day: energy, sleep, focus' },
    reset: { track: 'daily', cls: 'RESET', name: 'Reset', line: 'Lose some weight and build routines that stick' },
  };
  BC.TRACKS = { physique: 'PHYSIQUE', daily: 'DAILY' };

  const SPLITS = {
    physique: {
      1: ['Full body'], 2: ['Full body A', 'Full body B'], 3: ['Push', 'Pull', 'Legs'], 4: ['Upper', 'Lower', 'Upper', 'Lower'],
      5: ['Push', 'Pull', 'Legs', 'Upper', 'Lower'], 6: ['Push', 'Pull', 'Legs', 'Push', 'Pull', 'Legs'], 7: ['Push', 'Pull', 'Legs', 'Push', 'Pull', 'Legs', 'Mobility'],
    },
    perform: {
      1: ['Full-body strength'], 2: ['Strength A', 'Conditioning'], 3: ['Strength A', 'Intervals', 'Strength B'], 4: ['Lower strength', 'Upper strength', 'Intervals', 'Full-body power'],
      5: ['Lower strength', 'Upper strength', 'Zone 2 run', 'Full-body power', 'Intervals'], 6: ['Lower', 'Upper', 'Zone 2', 'Power', 'Intervals', 'Long easy'], 7: ['Lower', 'Upper', 'Zone 2', 'Power', 'Intervals', 'Long easy', 'Mobility'],
    },
    daily: {
      1: ['Full-body + walk'], 2: ['Full-body strength', 'Mobility + walk'], 3: ['Full-body strength', 'Brisk walk / ride', 'Full-body strength'], 4: ['Strength', 'Cardio', 'Strength', 'Yoga / mobility'],
      5: ['Strength', 'Cardio', 'Strength', 'Yoga', 'Long walk'], 6: ['Strength', 'Cardio', 'Strength', 'Yoga', 'Strength', 'Long walk'], 7: ['Strength', 'Cardio', 'Strength', 'Yoga', 'Strength', 'Long walk', 'Rest walk'],
    },
  };
  const FOCUS_NOTE = { chest: 'chest', shoulders: 'side delts', arms: 'arms', back: 'back width', abs: 'core', glutes: 'glutes', legs: 'legs', lean: 'leanness' };

  BC.plan = function (p) {
    const path = BC.PATHS[p.path] || BC.PATHS.balance;
    const kg = p.kg || 75, cm = p.cm || 175, age = p.age || 30;
    const sexAdj = p.sex === 'male' ? 5 : p.sex === 'female' ? -161 : -78;
    const bmr = 10 * kg + 6.25 * cm - 5 * age + sexAdj;
    const act = { desk: 1.2, light: 1.35, feet: 1.5, physical: 1.65 }[p.activity] || 1.35;
    const days = Math.max(0, Math.min(7, p.days == null ? 3 : p.days));
    const tdee = bmr * (act + days * 0.03);
    const paceCut = { steady: 0.85, moderate: 0.8, aggressive: 0.75 }[p.pace] || 0.8;
    let kcal = tdee;
    if (p.path === 'sculpt') kcal = tdee + (p.exp === 'new' || p.exp === 'under1' ? 300 : 200);
    else if (p.path === 'cut') kcal = tdee * paceCut;
    else if (p.path === 'perform') kcal = tdee + 150;
    else if (p.path === 'reset') kcal = tdee * (p.pace === 'aggressive' ? 0.8 : 0.85);
    kcal = Math.max(p.sex === 'male' ? 1500 : 1200, kcal);
    const refKg = p.goalKg && p.goalKg < kg ? (kg + p.goalKg) / 2 : kg;
    const pPerKg = path.track === 'physique' ? (p.path === 'cut' ? 2.2 : 2.0) : 1.6;
    const protein = r5(refKg * pPerKg);
    const fat = Math.round(kg * 0.8);
    const carbs = Math.max(50, Math.round((kcal - protein * 4 - fat * 9) / 4));
    const steps = { sculpt: 8000, cut: 11000, perform: 9000, balance: p.activity === 'desk' ? 8000 : 9000, reset: 10000 }[p.path] || 8000;
    const water = Math.round((kg * 35 + days * 70) / 250) * 250;
    const sleep = path.track === 'physique' || p.stress === 'high' ? 8 : 7.5;
    const trainDays = path.track === 'physique' ? Math.max(days, 3) : Math.max(days, 2);
    const splitSet = p.path === 'perform' ? SPLITS.perform : SPLITS[path.track];
    const split = splitSet[Math.max(1, trainDays)] || splitSet[3];

    // stack: what they take + evidence-backed suggestions
    const have = new Set((p.supps || []).map((s) => s.toLowerCase()));
    const stack = [];
    const addS = (name, why, suggested) => {
      if (stack.find((x) => x.name === name)) return;
      const k = BC.SUPPLEMENTS.find((s) => s.name === name) || { dose: '1 serving', time: 'AM' };
      stack.push({ name, dose: k.dose, time: k.time, why, suggested: !!suggested });
    };
    (p.supps || []).forEach((n) => addS(n, 'Already in your routine'));
    const sug = (name, why) => { if (!have.has(name.toLowerCase())) addS(name, why, true); };
    if (path.track === 'physique') sug('Creatine', 'Most proven supplement for strength and lean mass');
    sug('Vitamin D3', 'Most people run low; supports mood, immunity and bone');
    if (path.track === 'physique' || p.diet === 'vegan' || p.diet === 'vegetarian') sug('Omega-3', p.diet === 'vegan' ? 'Algae-based omega-3 fills a plant-diet gap' : 'Joint, heart and recovery support');
    if (p.stress === 'high' || (p.sleepH && p.sleepH < 7) || path.track === 'physique') sug('Magnesium', 'Evening dose to support sleep and recovery');
    if (p.diet === 'vegan') sug('B12', 'Essential on a plant-based diet');

    const goalKg = p.goalKg || kg;
    const weeks = p.goalKg && Math.abs(p.goalKg - kg) > 0.5 ? Math.ceil(Math.abs(p.goalKg - kg) / (p.goalKg < kg ? kg * (1 - paceCut) * 0.009 + 0.25 : 0.25)) : null;
    const focusTxt = (p.focus || []).map((f) => FOCUS_NOTE[f]).filter(Boolean);
    return {
      track: path.track, cls: `${BC.TRACKS[path.track]} // ${path.cls}`, pathName: path.name,
      bmr: Math.round(bmr), tdee: Math.round(tdee), split, weeks, focusTxt,
      goals: { kcal: r50(kcal), p: protein, c: carbs, f: fat, steps, water, sleep, train: trainDays, weight: +goalKg.toFixed(1) },
      stack,
    };
  };

  /* ───────── Body readout (estimated from logs until sensors are linked) ───────── */
  BC.scores = function (s, goals) {
    const c = (v) => Math.max(0, Math.min(100, Math.round(v)));
    const g = goals;
    const sleepR = s.avg7.sleep ? Math.min(1, s.avg7.sleep / g.sleep) : 0.6;
    const moodR = s.avg7.mood ? s.avg7.mood / 10 : 0.6;
    const recovery = c((sleepR * 0.7 + moodR * 0.3) * 100);
    const pR = s.avg7.p ? Math.min(1, s.avg7.p / g.p) : 0;
    const kR = s.avg7.kcal ? 1 - Math.min(1, Math.abs(s.avg7.kcal - g.kcal) / g.kcal) : 0;
    const fuel = c((pR * 0.6 + kR * 0.4) * 100);
    const output = c((Math.min(1, (s.avg7.steps || 0) / g.steps) * 0.55 + Math.min(1, s.trainDays7 / g.train) * 0.45) * 100);
    const logged = s.past.slice(-14).filter((d) => d.n > 0).length / 14;
    const consistency = c((logged * 0.6 + (s.stackAdh30 || 0) * 0.4) * 100);
    const body = c(recovery * 0.28 + fuel * 0.26 + output * 0.26 + consistency * 0.2);
    return { body, recovery, fuel, output, consistency };
  };

  /* ───────── Daily protocol: the optimization layer ───────── */
  BC.protocol = function (S, s) {
    const prof = S.profile || {}, plan = S.plan, g = S.goals, t = s.today;
    const dow = (new Date().getDay() + 6) % 7; // Mon=0
    const split = (plan && plan.split) || ['Full body'];
    const pattern = split.length >= 7 ? [0, 1, 2, 3, 4, 5, 6] : split.length === 6 ? [0, 1, 2, 3, 4, 5, -1] : split.length === 5 ? [0, 1, -1, 2, 3, 4, -1] : split.length === 4 ? [0, 1, -1, 2, 3, -1, -1] : split.length === 3 ? [0, -1, 1, -1, 2, -1, -1] : split.length === 2 ? [0, -1, -1, 1, -1, -1, -1] : [0, -1, -1, -1, -1, -1, -1];
    const si = pattern[dow];
    const trainedToday = t.trainMin > 0;
    const session = si >= 0 ? split[si] : 'Recovery';
    const week = pattern.map((i, k) => ({ d: ['M', 'T', 'W', 'T', 'F', 'S', 'S'][k], s: i >= 0 ? split[i] : 'Rest', today: k === dow }));
    const remP = Math.max(0, g.p - t.p), remK = Math.max(0, g.kcal - t.kcal), remSteps = Math.max(0, g.steps - t.steps), remW = Math.max(0, g.water - t.water);
    const meals = prof.meals || 3;
    const h = new Date().getHours();
    const mealsLeft = Math.max(1, meals - Math.min(meals - 1, s.today.meals ? Math.round(s.today.meals / 2.5) : 0) - (h > 20 ? meals : 0));
    const wake = 7, bed = wake + 24 - g.sleep; const bedH = Math.floor(bed % 24), bedM = Math.round((bed % 1) * 60);
    const bedtime = `${((bedH + 11) % 12) + 1}:${String(bedM).padStart(2, '0')}${bedH >= 12 ? 'pm' : 'am'}`;
    const taken = t.stackSet;
    const D = [];
    const add = (pri, sys, text, sub) => D.push({ pri, sys, text, sub });
    if (si >= 0 && !trainedToday) add(1, 'train', `Train: ${session}`, plan && plan.focusTxt.length && plan.track === 'physique' ? `Priority volume on ${plan.focusTxt.slice(0, 2).join(' & ')}` : 'Log it when done');
    if (remP > 15) add(remP > 60 ? 1 : 2, 'fuel', `Hit ${Math.round(remP)} g more protein`, `≈${Math.round(remP / Math.max(1, mealsLeft))} g per remaining meal · ${Math.round(remK)} kcal left`);
    if (remSteps > 800) add(remSteps > 4000 ? 2 : 3, 'move', `Walk ${Math.ceil(remSteps / 110)} min`, `${BC.fmt(remSteps)} steps to target`);
    if (remW > 300) add(3, 'water', `Drink ${(remW / 1000).toFixed(1)} L more water`, `${Math.ceil(remW / 375)} glasses before 6pm`);
    S.stack.forEach((st) => { if (!taken.has(st.name)) add(st.time === 'AM' ? (h < 14 ? 2 : 3) : 3, 'stack', `Take ${st.name}`, `${st.dose} · ${st.time === 'AM' ? 'with breakfast' : 'evening'}`); });
    add(4, 'sleep', `Lights out by ${bedtime}`, `${g.sleep} h target · no screens 30 min before`);
    if (prof.stress === 'high') add(3, 'mind', '10 min breathwork', 'Down-regulate before bed');
    D.sort((a, b) => a.pri - b.pri);
    return { session, trainedToday, week, directives: D, bedtime, remP, remK, remSteps };
  };
})();
