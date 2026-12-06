/* bodycorp — viz
 * Every logged record becomes a cloud of particles. Particles morph between
 * an anatomical body and analytical forms (grid, wave, wheel, spheres, clock).
 */
(function () {
  const BC = window.BC;
  const TAU = Math.PI * 2;

  /* ───────────── Anatomy model (normalized: y 0→1 top→bottom, x centred) ───────────── */
  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
    const cx = ax + t * dx - px, cy = ay + t * dy - py;
    return Math.sqrt(cx * cx + cy * cy);
  }
  const ARMS = [[0.155, 0.215, 0.205, 0.375, 0.036], [0.205, 0.375, 0.228, 0.52, 0.028]];
  const LEGS = [[0.068, 0.53, 0.082, 0.755, 0.056], [0.082, 0.755, 0.078, 0.94, 0.037]];
  function torsoHW(y) {
    const P = [[0.185, 0.115], [0.2, 0.17], [0.26, 0.155], [0.36, 0.125], [0.44, 0.112], [0.5, 0.13], [0.56, 0.14]];
    if (y < P[0][0] || y > P[P.length - 1][0]) return -1;
    for (let i = 0; i < P.length - 1; i++) if (y <= P[i + 1][0]) { const k = (y - P[i][0]) / (P[i + 1][0] - P[i][0]); return P[i][1] + k * (P[i + 1][1] - P[i][1]); }
    return -1;
  }
  function region(x, y) {
    const ax = Math.abs(x);
    const hx = x / 0.056, hy = (y - 0.078) / 0.072;
    if (hx * hx + hy * hy <= 1) return 'head';
    if (y > 0.14 && y < 0.195 && ax < 0.028) return 'neck';
    const hw = torsoHW(y);
    if (hw > 0 && ax <= hw) return y < 0.36 ? 'chest' : 'abdomen';
    for (const [x1, y1, x2, y2, r] of ARMS) if (segDist(ax, y, x1, y1, x2, y2) < r) return 'arm';
    const hdx = (ax - 0.232) / 0.026, hdy = (y - 0.565) / 0.04;
    if (hdx * hdx + hdy * hdy <= 1) return 'arm';
    for (const [x1, y1, x2, y2, r] of LEGS) if (segDist(ax, y, x1, y1, x2, y2) < r) return 'leg';
    const fx = (ax - 0.09) / 0.034, fy = (y - 0.965) / 0.018;
    if (fx * fx + fy * fy <= 1) return 'leg';
    return null;
  }

  function buildAnatomy() {
    const R = BC.rng(7);
    const pools = { mind: [], fuel: [], train: [], move: [], stack: [], sleep: [], water: [], body: [] };
    const e = 0.009;
    for (let i = 0; i < 90000; i++) {
      const x = (R() - 0.5) * 0.54, y = R();
      const rg = region(x, y);
      if (!rg) continue;
      const edge = !region(x + e, y) || !region(x - e, y) || !region(x, y + e) || !region(x, y - e);
      if (edge) { pools.sleep.push([x, y]); if (R() < 0.35) pools.body.push([x, y]); }
      if (R() < 0.12) pools.water.push([x, y]);
      if (rg === 'head' || rg === 'neck') pools.mind.push([x, y]);
      else if (rg === 'abdomen') pools.fuel.push([x, y]);
      else if (rg === 'chest' || rg === 'arm') pools.train.push([x, y]);
      else if (rg === 'leg') pools.move.push([x, y]);
    }
    // Nervous system / vascular tree for the stack
    const line = (pts, n, jit) => {
      for (let i = 0; i < n; i++) {
        const k = R() * (pts.length - 1), j = Math.floor(k), f = k - j;
        const x = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f, y = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f;
        pools.stack.push([x + (R() - 0.5) * jit, y + (R() - 0.5) * jit]);
      }
    };
    line([[0, 0.13], [0, 0.3], [0, 0.55]], 2200, 0.008);
    for (let k = 0; k < 7; k++) { const y = 0.22 + k * 0.03; [-1, 1].forEach((s) => line([[0, y], [s * 0.06, y - 0.005], [s * 0.11, y + 0.02]], 260, 0.005)); }
    [-1, 1].forEach((s) => {
      line([[0, 0.2], [s * 0.12, 0.21], [s * 0.2, 0.37], [s * 0.226, 0.52], [s * 0.235, 0.58]], 900, 0.007);
      line([[0, 0.54], [s * 0.07, 0.6], [s * 0.082, 0.76], [s * 0.078, 0.94], [s * 0.1, 0.97]], 1100, 0.008);
      line([[s * 0.2, 0.37], [s * 0.18, 0.45]], 120, 0.006);
      line([[s * 0.082, 0.76], [s * 0.06, 0.86]], 120, 0.006);
    });
    for (let k = 0; k < 9; k++) { const a = -Math.PI / 2 + (k - 4) * 0.33; line([[0, 0.12], [Math.cos(a) * 0.045, 0.085 + Math.sin(a) * 0.055]], 140, 0.004); }
    // anchors for labels
    const anchors = {};
    for (const k in pools) {
      const P = pools[k]; let sx = 0, sy = 0;
      P.forEach((p) => { sx += p[0]; sy += p[1]; });
      anchors[k] = [sx / P.length, sy / P.length];
    }
    anchors.sleep = [-0.06, 0.02]; anchors.body = [0.13, 0.5]; anchors.water = [-0.1, 0.45]; anchors.stack = [0.012, 0.3];
    anchors.move = [0.08, 0.8]; anchors.train = [-0.2, 0.38]; anchors.fuel = [0.05, 0.44]; anchors.mind = [0.03, 0.07];
    return { pools, anchors };
  }

  /* ───────────── particle counts per record ───────────── */
  function nFor(r) {
    switch (r.kind) {
      case 'fuel': return Math.max(3, Math.round((r.kcal || 200) / 28));
      case 'stack': return 8;
      case 'move': return Math.max(3, Math.round((r.steps || 1000) / 320));
      case 'train': return Math.max(4, Math.round((r.min || 30) / 2.5));
      case 'sleep': return Math.round((r.hours || 7) * 6);
      case 'water': return Math.max(2, Math.round((r.ml || 250) / 110));
      case 'mind': return Math.max(4, Math.round(r.score ? r.score * 2 : (r.min || 10) / 1.5));
      case 'body': return 16;
    }
    return 4;
  }
  function spanHours(r) {
    if (r.kind === 'sleep') return r.hours || 7;
    if (r.kind === 'move' && r.label === 'Steps') return 10;
    if (r.min) return r.min / 60;
    return 0.25;
  }

  class Viz {
    constructor(canvas) {
      this.c = canvas;
      this.ctx = canvas.getContext('2d');
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      this.anat = buildAnatomy();
      this.P = [];
      this.records = [];
      this.form = 'body';
      this.blend = 1;
      this.focus = null;
      this.counts = true;
      this.links = true;
      this.lensSeries = null;
      this.lensLabel = '';
      this.area = { x: 0, y: 0, w: 100, h: 100 };
      this.days = 30;
      this.now = Date.now();
      this.hoverRec = -1;
      this.mouse = null;
      this.time = 0;
      this.onHover = null;
      this.scan = false;
      this.targets = [];
      this._bind();
      this.resize();
      requestAnimationFrame((t) => this._frame(t));
    }

    _bind() {
      window.addEventListener('resize', () => this.resize());
      const move = (e) => {
        const r = this.c.getBoundingClientRect();
        const pt = e.touches ? e.touches[0] : e;
        this.mouse = { x: pt.clientX - r.left, y: pt.clientY - r.top };
        this._hitTest();
      };
      this.c.addEventListener('mousemove', move);
      this.c.addEventListener('touchstart', move, { passive: true });
      this.c.addEventListener('mouseleave', () => { this.mouse = null; this._setHover(-1); });
    }

    resize() {
      const w = window.innerWidth, h = window.innerHeight;
      this.W = w; this.H = h;
      this.c.width = w * this.dpr; this.c.height = h * this.dpr;
      this.c.style.width = w + 'px'; this.c.style.height = h + 'px';
      this.layout();
    }
    setArea(a) { this.area = a; this.layout(); }

    setData(records, days, now) {
      const old = this.P;
      this.records = records.slice();
      this.days = days; this.now = now || Date.now();
      this.t0 = BC.startOfDay(this.now) - (days - 1) * BC.DAY;
      this.t1 = this.t0 + days * BC.DAY;
      const R = BC.rng(99);
      const P = [];
      const pools = this.anat.pools;
      this.records.forEach((r, ri) => {
        const sys = BC.SYS[r.kind]; if (!sys) return;
        const n = nFor(r), span = spanHours(r);
        const pool = pools[r.kind];
        for (let k = 0; k < n; k++) {
          const b = pool[Math.floor(R() * pool.length)];
          const p = { s: sys.i, k: r.kind, ri, r1: R(), r2: R(), r3: R(), sp: 0.035 + R() * 0.07, bx: b[0] + (R() - 0.5) * 0.004, by: b[1] + (R() - 0.5) * 0.004, fl: 0, x: 0, y: 0 };
          p.pt = r.t - R() * span * 3600e3;
          P.push(p);
        }
      });
      // ghost silhouette so a fresh body is never empty
      const ghostN = Math.max(0, 3200 - P.length);
      const all = [].concat(pools.sleep, pools.water, pools.stack);
      for (let k = 0; k < ghostN; k++) { const b = all[Math.floor(R() * all.length)]; P.push({ g: 1, s: 7, k: 'ghost', ri: -1, r1: R(), r2: R(), r3: R(), sp: 0.03 + R() * 0.05, bx: b[0], by: b[1], fl: 0, x: 0, y: 0, pt: this.t0 }); }
      // inherit positions for smooth transitions
      for (let i = 0; i < P.length; i++) {
        const o = old[i % (old.length || 1)];
        if (o) { P[i].x = o.x; P[i].y = o.y; } else { P[i].x = this.W / 2 + (Math.random() - 0.5) * 40; P[i].y = this.H / 2 + (Math.random() - 0.5) * 40; }
      }
      this.P = P;
      this._index();
      this.layout();
    }

    /* Append freshly logged records with a fly-in from (ox, oy) */
    add(recs, ox, oy) {
      const pools = this.anat.pools; const R = Math.random;
      recs.forEach((r) => {
        const sys = BC.SYS[r.kind]; if (!sys) return;
        this.records.push(r); const ri = this.records.length - 1;
        const n = nFor(r), span = spanHours(r), pool = pools[r.kind];
        for (let k = 0; k < n; k++) {
          const b = pool[Math.floor(R() * pool.length)];
          this.P.push({ s: sys.i, k: r.kind, ri, r1: R(), r2: R(), r3: R(), sp: 0.03 + R() * 0.05, bx: b[0], by: b[1], fl: 1, x: ox + (R() - 0.5) * 30, y: oy + (R() - 0.5) * 8, pt: r.t - R() * span * 3600e3 });
        }
      });
      this._index();
      this.layout();
    }

    _index() {
      this.bySys = BC.SYSTEMS.map(() => []);
      this.ghosts = [];
      this.P.forEach((p, i) => (p.g ? this.ghosts : this.bySys[p.s]).push(i));
      // counts per system per day
      const D = this.days;
      this.cnt = BC.SYSTEMS.map(() => new Float32Array(D));
      this.recCount = BC.SYSTEMS.map(() => 0);
      this.records.forEach((r) => { const s = BC.SYS[r.kind]; if (s) this.recCount[s.i]++; });
      for (const p of this.P) { if (p.g) continue; const d = Math.floor((p.pt - this.t0) / BC.DAY); if (d >= 0 && d < D) this.cnt[p.s][d]++; }
      this.cntMax = this.cnt.map((a) => Math.max(1, ...a));
    }

    setForm(f) { this.form = f; this.layout(); }
    setBlend(b) { this.blend = b; }
    setFocus(set) { this.focus = set && set.size ? set : null; }
    setLens(series, label) { this.lensSeries = series; this.lensLabel = label; this.layout(); }

    /* ───────────── layouts ───────────── */
    layout() {
      if (!this.P.length) return;
      const A = this.area, D = this.days, f = this.form;
      const span = this.t1 - this.t0;
      const sysPresent = BC.SYSTEMS.map((s, i) => this.bySys && this.bySys[i].length > 0);
      const order = BC.SYSTEMS.map((s, i) => i).filter((i) => sysPresent[i]);
      const rowOf = {}; order.forEach((s, k) => (rowOf[s] = k));
      const nRows = order.length;
      const pad = 26;
      const X0 = A.x + pad, Y0 = A.y + pad, W = A.w - pad * 2, H = A.h - pad * 2;
      this.L = { X0, Y0, W, H, order, rowOf, nRows };

      // body transform
      const bs = Math.min(H * 0.92, W * 1.5, (this.W - 150) / 0.9);
      this.bodyT = { s: bs, ox: X0 + W / 2, oy: Y0 + (H - bs) / 2 + 4 };

      if (f === 'spheres') this._packSpheres(X0, Y0, W, H);
      const lens = this.lensSeries;
      const lv = lens ? lens.filter((v) => v != null && v > 0) : [];
      const lensMax = lv.length ? Math.max(...lv) : 1, lensMin = lv.length > 2 ? Math.min(...lv) * 0.85 : 0;
      const nl = (v) => (v ? Math.max(0.04, (v - lensMin) / (lensMax - lensMin || 1)) : 0.02);
      const cx = X0 + W / 2, cy = Y0 + H / 2;
      const Rmin = Math.min(W, H) * 0.13, Rmax = Math.min(W, H) * 0.47;

      for (const p of this.P) {
        if (p.g) { p.fx = this.bodyT.ox + p.bx * this.bodyT.s; p.fy = this.bodyT.oy + p.by * this.bodyT.s; continue; }
        let u = (p.pt - this.t0) / span; u = Math.max(0, Math.min(0.99999, u));
        const di = Math.floor(u * D);
        let x, y;
        switch (f) {
          case 'grid': {
            const colW = (W - 54) / D, rowH = (H - 30) / nRows;
            const ratio = this.cnt[p.s][di] / this.cntMax[p.s];
            x = X0 + 54 + di * colW + p.r1 * colW * 0.72;
            const top = Y0 + rowOf[p.s] * rowH;
            y = top + rowH * 0.92 - p.r2 * rowH * 0.84 * Math.max(0.06, ratio);
            break;
          }
          case 'wave': {
            const fu = u * D - 0.5, i0 = Math.max(0, Math.min(D - 1, Math.floor(fu))), i1 = Math.min(D - 1, i0 + 1), k = Math.max(0, Math.min(1, fu - i0));
            const v0 = lens ? nl(lens[i0]) : this.cnt[p.s][i0] / this.cntMax[p.s];
            const v1 = lens ? nl(lens[i1]) : this.cnt[p.s][i1] / this.cntMax[p.s];
            const v = v0 + (v1 - v0) * (k * k * (3 - 2 * k));
            const amp = (H * 0.44) * Math.pow(v, 1.15) + 2;
            const sgn = p.r2 < 0.5 ? -1 : 1;
            const mag = Math.pow(p.r3, 0.85);
            x = X0 + u * W;
            y = cy + sgn * amp * mag * (0.85 + 0.15 * Math.sin(p.r1 * 40 + u * 300));
            break;
          }
          case 'wheel': {
            const a = -Math.PI / 2 + u * TAU;
            const ringW = (Rmax - Rmin) / nRows;
            const r = Rmin + rowOf[p.s] * ringW + (0.08 + p.r2 * 0.8) * ringW;
            x = cx + Math.cos(a) * r; y = cy + Math.sin(a) * r;
            break;
          }
          case 'spheres': {
            const c = this.spheres[p.s];
            const a = p.r1 * TAU, rr = Math.sqrt(p.r2) * c.r;
            x = c.x + Math.cos(a) * rr; y = c.y + Math.sin(a) * rr;
            break;
          }
          case 'clock': {
            const colW = W / D;
            const d = new Date(p.pt);
            const hr = d.getHours() + d.getMinutes() / 60;
            x = X0 + 40 + di * ((W - 40) / D) + p.r1 * ((W - 40) / D) * 0.7;
            y = Y0 + (hr / 24) * (H - 24) + (p.r3 - 0.5) * 3;
            break;
          }
          default: {
            x = this.bodyT.ox + p.bx * this.bodyT.s; y = this.bodyT.oy + p.by * this.bodyT.s;
          }
        }
        p.fx = x; p.fy = y;
      }
    }

    _packSpheres(X0, Y0, W, H) {
      const tot = this.P.length;
      const scale = Math.sqrt((W * H * 0.3) / (Math.PI * tot));
      const items = BC.SYSTEMS.map((s, i) => ({ i, n: this.bySys[i].length })).filter((o) => o.n);
      items.sort((a, b) => b.n - a.n);
      const out = {};
      const cx = X0 + W / 2, cy = Y0 + H / 2;
      items.forEach((o, k) => {
        const r = Math.max(14, Math.sqrt(o.n) * scale);
        const a = k * 2.399963, d = k === 0 ? 0 : Math.sqrt(k) * Math.min(W, H) * 0.16;
        out[o.i] = { x: cx + Math.cos(a) * d * (W / H > 1.2 ? 1.35 : 1), y: cy + Math.sin(a) * d, r, n: o.n };
      });
      // relax overlaps
      const arr = Object.values(out);
      for (let it = 0; it < 160; it++) {
        for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) {
          const a = arr[i], b = arr[j]; const dx = b.x - a.x, dy = b.y - a.y; const d = Math.hypot(dx, dy) || 1; const min = a.r + b.r + 26;
          if (d < min) { const m = (min - d) / 2; a.x -= (dx / d) * m; a.y -= (dy / d) * m; b.x += (dx / d) * m; b.y += (dy / d) * m; }
        }
        for (const a of arr) { a.x += (cx - a.x) * 0.02; a.y += (cy - a.y) * 0.02; a.x = Math.max(X0 + a.r, Math.min(X0 + W - a.r, a.x)); a.y = Math.max(Y0 + a.r + 6, Math.min(Y0 + H - a.r - 18, a.y)); }
      }
      this.spheres = out;
    }

    /* ───────────── interaction ───────────── */
    _hitTest() {
      if (!this.mouse) return;
      const { x, y } = this.mouse;
      let best = -1, bd = 64;
      for (let i = 0; i < this.P.length; i++) {
        const p = this.P[i]; if (p.g) continue; const dx = p.x - x, dy = p.y - y; const d = dx * dx + dy * dy;
        if (d < bd) { if (this.focus && !this.focus.has(p.k)) continue; bd = d; best = i; }
      }
      this._setHover(best >= 0 ? this.P[best].ri : -1);
    }
    _setHover(ri) {
      if (ri === this.hoverRec) { if (ri >= 0 && this.onHover) this.onHover(this.records[ri], this.mouse); return; }
      this.hoverRec = ri;
      if (this.onHover) this.onHover(ri >= 0 ? this.records[ri] : null, this.mouse);
    }

    /* ───────────── render ───────────── */
    _frame(ts) {
      requestAnimationFrame((t) => this._frame(t));
      const dt = Math.min(50, ts - (this.last || ts)); this.last = ts; this.time += dt;
      const ctx = this.ctx, dpr = this.dpr;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.fillRect(0, 0, this.c.width, this.c.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!this.P.length) return;

      const bl = this.blend, t = this.time;
      const breathe = 1 + Math.sin(t * 0.0011) * 0.006;
      const bT = this.bodyT;
      const isBody = this.form === 'body';
      for (const p of this.P) {
        const bx = bT.ox + p.bx * bT.s * breathe, by = bT.oy + p.by * bT.s;
        let tx = isBody ? bx : bx + (p.fx - bx) * bl;
        let ty = isBody ? by : by + (p.fy - by) * bl;
        const w = 0.45 + p.r3 * 0.5;
        tx += Math.sin(t * 0.0009 * (0.6 + p.r1) + p.r2 * TAU) * w;
        ty += Math.cos(t * 0.0008 * (0.6 + p.r2) + p.r1 * TAU) * w;
        const k = p.fl > 0 ? p.sp * 0.6 : p.sp;
        p.x += (tx - p.x) * k; p.y += (ty - p.y) * k;
        if (p.fl > 0) p.fl = Math.max(0, p.fl - dt * 0.0005);
      }

      if (this.links) this._drawGuides(ctx);

      const sz = this.form === 'body' ? 1.15 : 1.3;
      const foc = this.focus;
      for (let s = 0; s < BC.SYSTEMS.length; s++) {
        const idx = this.bySys[s]; if (!idx.length) continue;
        const sys = BC.SYSTEMS[s];
        const dim = foc && !foc.has(sys.id);
        for (let band = 0; band < 2; band++) {
          ctx.globalAlpha = dim ? 0.06 : band ? 0.95 : 0.45;
          ctx.fillStyle = sys.color;
          ctx.beginPath();
          for (const i of idx) { const p = this.P[i]; if ((p.r3 > 0.45) !== !!band) continue; ctx.rect(p.x, p.y, sz, sz); }
          ctx.fill();
        }
      }
      if (this.ghosts && this.ghosts.length) {
        const ga = (this.form === 'body' ? 1 : Math.max(0, 1 - this.blend * 1.5)) * 0.34;
        if (ga > 0.01) { ctx.globalAlpha = ga; ctx.fillStyle = '#9fb59a'; ctx.beginPath(); for (const i of this.ghosts) { const p = this.P[i]; ctx.rect(p.x, p.y, 1, 1); } ctx.fill(); }
      }
      // highlights
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      let any = false;
      for (const p of this.P) if (p.fl > 0.02 || (this.hoverRec >= 0 && p.ri === this.hoverRec)) { ctx.rect(p.x - 0.6, p.y - 0.6, 2.4, 2.4); any = true; }
      if (any) { ctx.shadowColor = 'rgba(200,255,170,0.9)'; ctx.shadowBlur = 8; ctx.fill(); ctx.shadowBlur = 0; }
      ctx.globalAlpha = 1;
      if (this.counts) this._drawLabels(ctx);
      if (this.form === 'body' || this.blend < 0.3) { this._drawScan(ctx); this._drawTargets(ctx); }
    }

    _drawScan(ctx) {
      const T = this.bodyT; const per = this.scan ? 2600 : 16000, dur = 2600;
      const ph = this.time % per; if (ph > dur) return;
      const k = ph / dur, y = T.oy + (k * 1.1 - 0.05) * T.s, w = T.s * 0.36;
      ctx.save();
      const g = ctx.createLinearGradient(0, y - 26, 0, y + 2);
      g.addColorStop(0, 'rgba(60,242,255,0)'); g.addColorStop(1, 'rgba(60,242,255,0.16)');
      ctx.fillStyle = g; ctx.fillRect(T.ox - w, y - 26, w * 2, 28);
      ctx.fillStyle = 'rgba(160,250,255,0.85)'; ctx.fillRect(T.ox - w, y, w * 2, 1);
      ctx.fillStyle = 'rgba(60,242,255,0.9)'; ctx.fillRect(T.ox - w - 6, y - 3, 2, 7); ctx.fillRect(T.ox + w + 4, y - 3, 2, 7);
      this._txt(ctx, `SCAN ${String(Math.round(k * 100)).padStart(3, '0')}%`, T.ox + w + 12, y + 3, 'left', 0.75, 9);
      ctx.restore();
    }

    _drawTargets(ctx) {
      if (!this.targets || !this.targets.length) return;
      const T = this.bodyT, POS = { chest: [[0.06, 0.255]], shoulders: [[0.15, 0.215], [-0.15, 0.215]], arms: [[0.205, 0.37], [-0.205, 0.37]], back: [[-0.09, 0.3]], abs: [[0, 0.41]], glutes: [[0.06, 0.545]], legs: [[0.08, 0.7], [-0.08, 0.7]], lean: [[0, 0.47]] };
      const pulse = 0.6 + 0.4 * Math.sin(this.time * 0.004);
      ctx.save(); ctx.lineWidth = 1;
      this.targets.forEach((id, n) => {
        (POS[id] || []).forEach(([bx, by], j) => {
          const x = T.ox + bx * T.s, y = T.oy + by * T.s, r = 9 + pulse * 2, c = 4;
          ctx.strokeStyle = `rgba(255,46,136,${0.55 + pulse * 0.4})`;
          ctx.beginPath();
          [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => { ctx.moveTo(x + sx * r, y + sy * (r - c)); ctx.lineTo(x + sx * r, y + sy * r); ctx.lineTo(x + sx * (r - c), y + sy * r); });
          ctx.stroke();
          ctx.fillStyle = '#ff2e88'; ctx.fillRect(x - 1, y - 1, 2, 2);
          if (j === 0) { ctx.fillStyle = 'rgba(255,46,136,0.95)'; ctx.font = '9px ' + (getComputedStyle(document.body).getPropertyValue('--mono') || 'monospace'); ctx.textAlign = 'left'; ctx.fillText(`P${n + 1} ${id.toUpperCase()}`, x + r + 4, y - r + 2); }
        });
      });
      ctx.restore();
    }

    _txt(ctx, s, x, y, align = 'left', a = 0.6, size = 10) {
      ctx.font = `${size}px ${getComputedStyle(document.body).getPropertyValue('--sans') || 'sans-serif'}`;
      ctx.textAlign = align; ctx.fillStyle = `rgba(235,245,230,${a})`; ctx.fillText(s, x, y);
    }

    _dateTicks(ctx, X0, W, y, every) {
      const D = this.days;
      for (let d = 0; d < D; d += every) {
        const t = this.t0 + d * BC.DAY;
        const lbl = new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        this._txt(ctx, lbl, X0 + (d / D) * W, y, 'left', 0.38, 9);
      }
    }

    _drawGuides(ctx) {
      const L = this.L; if (!L) return;
      const bl = this.blend;
      ctx.save();
      ctx.globalAlpha = 0.16 * (this.form === 'body' ? 1 : bl);
      ctx.strokeStyle = '#cfe8c6'; ctx.lineWidth = 0.5;
      const { X0, Y0, W, H } = L;
      ctx.beginPath();
      if (this.form === 'grid') {
        const rowH = (H - 30) / L.nRows;
        for (let k = 0; k <= L.nRows; k++) { ctx.moveTo(X0, Y0 + k * rowH); ctx.lineTo(X0 + W, Y0 + k * rowH); }
      } else if (this.form === 'wave') {
        ctx.moveTo(X0, Y0 + H / 2); ctx.lineTo(X0 + W, Y0 + H / 2);
        for (let d = 0; d <= this.days; d += 7) { const x = X0 + (d / this.days) * W; ctx.moveTo(x, Y0 + H / 2 - 3); ctx.lineTo(x, Y0 + H / 2 + 3); }
      } else if (this.form === 'wheel') {
        const cx = X0 + W / 2, cy = Y0 + H / 2, Rmin = Math.min(W, H) * 0.13, Rmax = Math.min(W, H) * 0.47;
        const ringW = (Rmax - Rmin) / L.nRows;
        for (let k = 0; k <= L.nRows; k++) { ctx.moveTo(cx + Rmin + k * ringW, cy); ctx.arc(cx, cy, Rmin + k * ringW, 0, TAU); }
        for (let d = 0; d < this.days; d++) { const a = -Math.PI / 2 + (d / this.days) * TAU; ctx.moveTo(cx + Math.cos(a) * Rmin, cy + Math.sin(a) * Rmin); ctx.lineTo(cx + Math.cos(a) * (Rmax + 6), cy + Math.sin(a) * (Rmax + 6)); }
      } else if (this.form === 'clock') {
        for (let h = 0; h <= 24; h += 3) { const y = Y0 + (h / 24) * (H - 24); ctx.moveTo(X0 + 40, y); ctx.lineTo(X0 + W, y); }
      } else if (this.form === 'spheres' && this.spheres) {
        const ids = Object.keys(this.spheres);
        for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const a = this.spheres[ids[i]], b = this.spheres[ids[j]]; ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
      }
      ctx.stroke();
      ctx.restore();
    }

    _drawLabels(ctx) {
      const L = this.L; if (!L) return;
      const { X0, Y0, W, H } = L;
      const vis = this.form === 'body' ? 1 : this.blend;
      ctx.save();
      if (this.form === 'body' || this.blend < 0.5) {
        // anatomical callouts
        ctx.globalAlpha = this.form === 'body' ? 1 : 1 - this.blend * 2;
        const T = this.bodyT, an = this.anat.anchors;
        const left = ['sleep', 'mind', 'train', 'water', 'stack'], right = ['fuel', 'body', 'move'];
        const ys = { sleep: 0.0, mind: 0.12, train: 0.27, water: 0.42, stack: 0.57, fuel: 0.3, body: 0.48, move: 0.68 };
        ctx.strokeStyle = 'rgba(220,240,210,0.28)'; ctx.lineWidth = 0.6;
        [[left, -1], [right, 1]].forEach(([ids, side]) => ids.forEach((id) => {
          const s = BC.SYS[id]; if (!this.bySys[s.i].length) return;
          const ax = T.ox + an[id][0] * T.s, ay = T.oy + an[id][1] * T.s;
          const lx = T.ox + side * T.s * 0.42, ly = T.oy + ys[id] * T.s;
          const elbow = T.ox + side * T.s * 0.33;
          ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(elbow, ly); ctx.lineTo(lx, ly); ctx.stroke();
          ctx.fillStyle = s.color; ctx.fillRect(ax - 1.5, ay - 1.5, 3, 3);
          const al = side < 0 ? 'right' : 'left', tx = lx + side * 6;
          this._txt(ctx, s.name.toUpperCase(), tx, ly - 2, al, 0.85, 9.5);
          this._txt(ctx, `${BC.fmt(this.recCount[s.i])} logs`, tx, ly + 10, al, 0.4, 9);
        }));
      }
      ctx.globalAlpha = vis;
      const f = this.form;
      if (f === 'grid') {
        const rowH = (H - 30) / L.nRows;
        L.order.forEach((s, k) => {
          this._txt(ctx, BC.SYSTEMS[s].name, X0, Y0 + k * rowH + 11, 'left', 0.7, 10);
          this._txt(ctx, BC.fmt(this.recCount[s]), X0, Y0 + k * rowH + 23, 'left', 0.35, 9);
        });
        this._dateTicks(ctx, X0 + 54, W - 54, Y0 + H - 6, Math.ceil(this.days / 8));
      } else if (f === 'wave') {
        this._dateTicks(ctx, X0, W, Y0 + H - 6, Math.ceil(this.days / 8));
        if (this.lensSeries) {
          let mi = 0; this.lensSeries.forEach((v, i) => { if ((v || 0) > (this.lensSeries[mi] || 0)) mi = i; });
          const x = X0 + ((mi + 0.5) / this.days) * W;
          ctx.strokeStyle = 'rgba(220,240,210,0.35)'; ctx.beginPath(); ctx.moveTo(x, Y0 + 30); ctx.lineTo(x, Y0 + H * 0.06 + 30); ctx.stroke();
          this._txt(ctx, `PEAK · ${BC.dshort(this.t0 + mi * BC.DAY)} · ${BC.fmt(this.lensSeries[mi])} ${this.lensLabel}`, x, Y0 + 24, 'center', 0.7, 9.5);
        }
      } else if (f === 'wheel') {
        const cx = X0 + W / 2, cy = Y0 + H / 2, Rmin = Math.min(W, H) * 0.13, Rmax = Math.min(W, H) * 0.47;
        const every = Math.max(1, Math.round(this.days / 30));
        for (let d = 0; d < this.days; d += every) {
          const a = -Math.PI / 2 + ((d + 0.5) / this.days) * TAU;
          ctx.save(); ctx.translate(cx + Math.cos(a) * (Rmax + 10), cy + Math.sin(a) * (Rmax + 10));
          const flip = Math.cos(a) < 0; ctx.rotate(flip ? a + Math.PI : a);
          this._txt(ctx, new Date(this.t0 + d * BC.DAY).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), 0, 3, flip ? 'right' : 'left', 0.4, 8.5);
          ctx.restore();
        }
        const ringW = (Rmax - Rmin) / L.nRows;
        L.order.forEach((s, k) => this._txt(ctx, BC.SYSTEMS[s].name, cx + 3, cy - (Rmin + k * ringW + ringW * 0.62), 'left', 0.65, 8.5));
        this._txt(ctx, `${this.days} DAYS`, cx, cy - 2, 'center', 0.7, 10);
        this._txt(ctx, `${BC.fmt(this.records.length)} records`, cx, cy + 11, 'center', 0.4, 9);
      } else if (f === 'spheres' && this.spheres) {
        for (const id in this.spheres) {
          const c = this.spheres[id], s = BC.SYSTEMS[id];
          const lbl = `${s.name} · ${BC.fmt(this.recCount[id])}`;
          ctx.font = '9.5px sans-serif'; const tw = ctx.measureText(lbl).width + 10;
          ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(c.x - tw / 2, c.y + c.r + 6, tw, 15);
          ctx.strokeStyle = 'rgba(220,240,210,0.35)'; ctx.lineWidth = 0.6; ctx.strokeRect(c.x - tw / 2 + 0.5, c.y + c.r + 6.5, tw - 1, 14);
          this._txt(ctx, lbl, c.x, c.y + c.r + 16.5, 'center', 0.8, 9.5);
        }
      } else if (f === 'clock') {
        ['12am', '3am', '6am', '9am', '12pm', '3pm', '6pm', '9pm', '12am'].forEach((h, k) => this._txt(ctx, h, X0, Y0 + (k / 8) * (H - 24) + 3, 'left', 0.42, 9));
        this._dateTicks(ctx, X0 + 40, W - 40, Y0 + H - 2, Math.ceil(this.days / 8));
      }
      ctx.restore();
    }
  }

  BC.Viz = Viz;
})();
