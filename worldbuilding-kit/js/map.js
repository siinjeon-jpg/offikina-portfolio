/*
 * 세계 나무 — 메모를 먹을수록 자라는 입자 나무 (Canvas 2D, 외부 라이브러리 없음)
 * 줄기 하나 = 세계 하나. 먹인 메모가 많을수록 줄기가 굵고 높아지고, 수관이 빽빽해진다.
 * 닮은 메모끼리 한 곁가지에 모이고(낱말 겹침), 메모에서 뽑힌 사실은 그 끝의 작은 갈래가 된다.
 * 위쪽 고리는 세계의 성장: 밝은 호 = 다음 성장 단계까지의 진행.
 */
(function (root) {
  'use strict';
  var C = root.MemoCore;
  var TYPE_ORDER = ['장소', '시대', '세력', '규칙', '역사', '인물', '기타'];
  var PI = Math.PI, UP = -PI / 2;
  var LV = 14; // 밝기 단계 수 (스프라이트 미리 구워 둠)
  var TONES = [[255, 214, 152], [255, 246, 228], [226, 164, 92]];

  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    var a = seed >>> 0 || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0; var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(r) { var u = 0, v = 0; while (!u) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * PI * v); }
  function angDiff(a, b) { var d = a - b; while (d > PI) d -= 2 * PI; while (d < -PI) d += 2 * PI; return d; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /** 일정 간격 점으로 이뤄진 곡선을 키운다. upPull은 위쪽으로 휘는 정도. */
  function grow(x, y, ang, len, o, r) {
    var steps = Math.max(6, Math.round(o.steps || len / 6));
    var st = len / steps, pts = new Float32Array((steps + 1) * 2);
    pts[0] = x; pts[1] = y;
    var curl = (o.curl || 0) / steps, wob = o.wobble || 0, up = (o.upPull || 0) / steps;
    for (var i = 1; i <= steps; i++) {
      ang += curl + (r() - 0.5) * wob + up * angDiff(UP, ang);
      x += Math.cos(ang) * st; y += Math.sin(ang) * st;
      pts[i * 2] = x; pts[i * 2 + 1] = y;
    }
    return pts;
  }
  function ringPts(cx, cy, rad, n, r, jitter) {
    var pts = new Float32Array((n + 1) * 2);
    for (var i = 0; i <= n; i++) {
      var a = UP + (i / n) * 2 * PI, rr = rad + (jitter ? Math.sin(i * 0.37 + r() * 0.2) * jitter : 0);
      pts[i * 2] = cx + Math.cos(a) * rr; pts[i * 2 + 1] = cy + Math.sin(a) * rr;
    }
    return pts;
  }
  function arcPts(cx, cy, rad, a0, a1, n) {
    var pts = new Float32Array((n + 1) * 2);
    for (var i = 0; i <= n; i++) { var a = a0 + (a1 - a0) * i / n; pts[i * 2] = cx + Math.cos(a) * rad; pts[i * 2 + 1] = cy + Math.sin(a) * rad; }
    return pts;
  }
  function pathLen(pts) { var L = 0; for (var i = 2; i < pts.length; i += 2) L += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]); return L; }
  // 경로 위 t(0~1) 지점의 좌표와 진행 방향
  function at(p, t, out) {
    var n = p.pts.length / 2 - 1, f = clamp(t, 0, 1) * n, i = Math.min(n - 1, f | 0), k = f - i, q = p.pts;
    var x0 = q[i * 2], y0 = q[i * 2 + 1], x1 = q[i * 2 + 2], y1 = q[i * 2 + 3];
    out.x = x0 + (x1 - x0) * k; out.y = y0 + (y1 - y0) * k; out.a = Math.atan2(y1 - y0, x1 - x0);
    return out;
  }

  function makeSprites() {
    var size = 32, out = [];
    TONES.forEach(function (c) {
      var row = [];
      for (var l = 0; l <= LV; l++) {
        var cv = document.createElement('canvas'); cv.width = cv.height = size;
        var g = cv.getContext('2d'), a = l / LV;
        var gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
        gr.addColorStop(0, 'rgba(' + c + ',' + a + ')');
        gr.addColorStop(0.18, 'rgba(' + c + ',' + (a * 0.7) + ')');
        gr.addColorStop(0.45, 'rgba(' + c + ',' + (a * 0.16) + ')');
        gr.addColorStop(1, 'rgba(' + c + ',0)');
        g.fillStyle = gr; g.fillRect(0, 0, size, size);
        row.push(cv);
      }
      out.push(row);
    });
    return out;
  }

  function BranchMap(canvas, opts) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.opts = opts || {};
    this.sprites = makeSprites();
    this.w = 0; this.h = 0; this.dpr = 1;
    this.quality = 'auto'; this.qMul = 1; this.flow = true;
    this.reduced = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (this.reduced) this.flow = false;
    this.cam = { z: 1, x: 0, y: 0 }; this.camT = { z: 1, x: 0, y: 0 };
    this.cur = null; this.prev = null; this.fadeStart = 0;
    this.scope = { match: null, selMemo: null, selFact: null };
    this.hover = null; this.running = false; this.visible = false;
    this.sig = ''; this.data = null; this.firstShow = true; this.inset = 0;
    this.frameTimes = []; this.downgrades = 0; this.pulses = [];
    this._tmp = { x: 0, y: 0, a: 0 };
    this._bind();
  }

  BranchMap.prototype._bind = function () {
    var self = this, cv = this.cv, drag = null;
    function pos(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    cv.addEventListener('pointerdown', function (e) {
      var p = pos(e); drag = { x: p.x, y: p.y, cx: self.camT.x, cy: self.camT.y, moved: 0 };
      cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointermove', function (e) {
      var p = pos(e);
      if (drag) {
        var dx = p.x - drag.x, dy = p.y - drag.y;
        drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(dy));
        if (drag.moved > 4) {
          self.camT.x = self.cam.x = drag.cx + dx; self.camT.y = self.cam.y = drag.cy + dy;
          cv.style.cursor = 'grabbing'; self._setHover(null); return;
        }
      }
      self._setHover(self.hitTest(p.x, p.y), p.x, p.y);
    });
    function up(e) {
      if (!drag) return;
      var moved = drag.moved; drag = null; cv.style.cursor = '';
      if (moved > 4) return;
      var p = pos(e), h = self.hitTest(p.x, p.y);
      if (!h) return;
      if (h.kind === 'keyword') self.opts.onKeyword && self.opts.onKeyword(h.keyword);
      else if (h.kind === 'ring') self.opts.onRing && self.opts.onRing();
      else self.opts.onNode && self.opts.onNode(h);
    }
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', function () { drag = null; });
    cv.addEventListener('pointerleave', function () { if (!drag) self._setHover(null); });
    cv.addEventListener('wheel', function (e) {
      e.preventDefault();
      var p = pos(e), z0 = self.camT.z, z1 = clamp(z0 * Math.exp(-e.deltaY * 0.0016), 0.6, 5);
      self.camT.x = p.x - (p.x - self.camT.x) * (z1 / z0);
      self.camT.y = p.y - (p.y - self.camT.y) * (z1 / z0);
      self.camT.z = z1;
    }, { passive: false });
    cv.addEventListener('dblclick', function () { self.fit(); });
    if (root.ResizeObserver) new ResizeObserver(function () { self.resize(); }).observe(cv.parentNode);
    else root.addEventListener('resize', function () { self.resize(); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && self.visible) self._loop(); });
  };

  BranchMap.prototype._setHover = function (h, x, y) {
    this.hover = h;
    this.cv.style.cursor = h ? 'pointer' : '';
    if (this.opts.onHover) this.opts.onHover(h, x, y);
  };

  BranchMap.prototype.resize = function () {
    var r = this.cv.parentNode.getBoundingClientRect();
    var w = Math.max(200, Math.round(r.width)), h = Math.max(200, Math.round(r.height));
    var dpr = Math.min(2, root.devicePixelRatio || 1);
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w; this.h = h; this.dpr = dpr;
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px';
    if (this.data) { this.cur = this._build(this.data, null, false); this.prev = null; this.sig = ''; this._applyScope(true); }
  };

  BranchMap.prototype.setQuality = function (q) {
    this.quality = q; this.qMul = { low: 0.45, mid: 1, high: 1.7, auto: 1 }[q] || 1; this.downgrades = 0;
    if (this.cur) { this._particles(this.cur); this.prev = null; }
  };
  BranchMap.prototype.setFlow = function (on) { this.flow = !!on; };
  /** 화면 아래쪽에 먹이기 창이 떠 있으면 그만큼 나무를 위로 올린다. */
  BranchMap.prototype.setReserve = function (px) {
    if ((this.reserve || 0) === px) return;
    this.reserve = px;
    if (this.data) { this.cur = this._build(this.data, null, false); this.prev = null; this.sig = signature(this.data) + '#' + this.w + 'x' + this.h + 'r' + px; this._applyScope(true); }
  };

  function signature(d) {
    var s = [d.world ? d.world.id : '-'];
    d.memos.forEach(function (m) { s.push(m.id + (m.title || '').length); });
    d.facts.forEach(function (f) { s.push(f.id + f.status); });
    return s.join('|');
  }

  /**
   * data = { world, memos, facts, clusters, growth }
   * 같은 세계에서 메모가 늘면 새 가지만 자라나고(영양분이 줄기를 타고 올라감), 세계가 바뀌면 나무 전체를 새로 키운다.
   */
  BranchMap.prototype.setData = function (data, scope) {
    var prevWorld = this.data && this.data.world ? this.data.world.id : null;
    this.data = data;
    this.scope = scope || this.scope;
    if (!this.w) this.resize();
    var sig = signature(data) + '#' + this.w + 'x' + this.h + 'r' + (this.reserve || 0);
    if (sig !== this.sig) {
      var old = this.cur, sameWorld = old && prevWorld === (data.world ? data.world.id : null);
      this.cur = this._build(data, sameWorld ? old : null, sameWorld && this.visible);
      if (sameWorld && this.visible && !this.reduced) { this.prev = old; this.fadeStart = performance.now(); this._feedPulses(old); }
      else { this.prev = null; if (!sameWorld && this.visible && !this.reduced) this._intro(); }
      this.sig = sig;
    }
    this._applyScope(false);
  };

  BranchMap.prototype.show = function () {
    this.visible = true; this.resize();
    if (this.firstShow && this.cur && !this.reduced) this._intro();
    this.firstShow = false;
    this._loop();
  };
  BranchMap.prototype.hide = function () { this.visible = false; };
  BranchMap.prototype._intro = function () {
    var now = performance.now() / 1000;
    this.cur.paths.forEach(function (p) { p.birth = now + p.depth * 0.38; });
    this.pulses = [];
  };

  /** 새로 먹인 메모마다, 뿌리에서 그 메모 자리까지 빛 한 점이 줄기를 타고 올라간 뒤 가지가 돋는다. */
  BranchMap.prototype._feedPulses = function (old) {
    var oldMemo = {};
    old.nodes.forEach(function (n) { if (n.kind === 'memo') oldMemo[n.id] = 1; });
    var now = performance.now() / 1000, self = this, S = this.cur.S, k = 0;
    this.cur.nodes.forEach(function (n) {
      if (n.kind !== 'memo' || oldMemo[n.id]) return;
      // 메모 가지 → 부모 → … → 줄기 순서를 거꾸로 모은다
      var chain = [], p = n.path;
      while (p && p.parent) { chain.unshift({ path: p.parent, t1: p.parentT }); p = p.parent; }
      var segs = [], total = 0;
      chain.forEach(function (c) { var L = c.path.len * c.t1; segs.push({ path: c.path, t1: c.t1, dur: Math.max(0.12, L / (S * 0.95)) }); total += segs[segs.length - 1].dur; });
      var start = now + k * 0.25; k++;
      self.pulses.push({ segs: segs, start: start, dur: total });
      var bloom = start + total;
      self.cur.paths.forEach(function (q) { if (q.memoId === n.id) q.birth = bloom + (q.kind === 'fact' ? 0.35 : 0); });
    });
  };

  // ---------- 배치: 한 세계 = 나무 한 그루 ----------
  BranchMap.prototype._build = function (data, old, animateNew) {
    var w = this.w, h = this.h - (this.reserve || 0);
    var S = Math.min(w * 0.8, h * 1.0);
    var cx = w / 2, baseY = h * 0.975;
    var paths = [], nodes = [], labels = [];
    var oldKeys = {};
    if (old) old.paths.forEach(function (p) { oldKeys[p.key] = 1; });
    var now = performance.now() / 1000;
    function add(p) {
      p.len = pathLen(p.pts); p.focus = 1; p.focusT = 1; p.hl = 0; p.hlT = 0;
      p.birth = (animateNew && !oldKeys[p.key]) ? now + 0.1 : 0;
      p.idx = paths.length; paths.push(p); return p;
    }
    var memos = data.memos, n = memos.length, G = data.growth, gf = G.size;
    var factsBy = {};
    data.facts.forEach(function (f) { (factsBy[f.memoId] = factsBy[f.memoId] || []).push(f); });
    var seed = data.world ? data.world.id : 'none';
    var R = rng(hash('root' + seed));
    var decoK = n > 150 ? 0.35 : n > 60 ? 0.6 : 1;

    function frond(x, y, ang, len, depth, key, r, bright) {
      var p = add({ key: key, kind: 'deco', depth: 2, w0: Math.max(0.22, len / S * 7), w1: 0.06, bright: bright,
        pts: grow(x, y, ang, len, { wobble: 0.24, upPull: 0.45 }, r) });
      if (depth <= 0) return p;
      var k = r() < 0.55 ? 2 : 1;
      for (var i = 0; i < k; i++) {
        var pt = at(p, 0.4 + r() * 0.5, {}), sd = (i % 2 ? 1 : -1) * (r() < 0.5 ? 1 : -1);
        frond(pt.x, pt.y, pt.a + sd * (0.35 + r() * 0.55), len * (0.48 + r() * 0.22), depth - 1, key + '.' + i, r, bright * 0.86);
      }
      return p;
    }

    // 뿌리 — 자랄수록 넓게 뻗는다
    var roots = 3 + Math.round(7 * gf);
    for (var i = 0; i < roots; i++) {
      var side = i % 2 ? 1 : -1, a = PI / 2 + side * (0.95 + R() * 0.55);
      add({ key: 'root' + i, kind: 'root', depth: 0, w0: 0.6 + gf * 0.8, w1: 0.15, bright: 0.24 + gf * 0.14,
        pts: grow(cx + side * R() * 4, baseY - 2, a, S * (0.02 + gf * 0.05 + R() * 0.05 * (0.3 + gf)), { wobble: 0.35, curl: side * -0.6 }, R) });
    }
    // 줄기 — 메모를 먹을수록 높고 굵어진다
    var trunkW = n ? 1.3 + Math.min(7.5, Math.sqrt(n) * 1.05) : 0.7;
    var trunkH = S * (0.1 + 0.36 * gf);
    var trunk = add({ key: 'trunk', kind: 'trunk', depth: 0, w0: trunkW, w1: Math.max(0.35, trunkW * 0.2), bright: n ? 0.6 + gf * 0.25 : 0.42,
      pts: grow(cx, baseY, UP, trunkH, { wobble: 0.05, curl: (R() - 0.5) * 0.25, upPull: 0.6, steps: 56 }, R) });
    var top = at(trunk, 1, {});
    // 고리 — 세계의 성장
    var ringC = { x: cx, y: baseY - S * 0.86 }, ringR = S * 0.1;
    var RR = rng(hash('ring' + seed));
    add({ key: 'ring', kind: 'ring', depth: 2, w0: 2.2, w1: 2.2, bright: 0.16 + gf * 0.34, pts: ringPts(ringC.x, ringC.y, ringR, 220, RR, 1.2) });
    add({ key: 'ringInner', kind: 'ring', depth: 2, w0: 5, w1: 5, bright: 0.05 + gf * 0.08, pts: ringPts(ringC.x, ringC.y, ringR * 0.86, 180, RR, 2) });
    if (n) add({ key: 'ringLit' + G.level + '.' + Math.round(G.progress * 100), kind: 'ringLit', depth: 3, w0: 2.6, w1: 2.6, bright: 0.6 + gf * 0.4,
      pts: arcPts(ringC.x, ringC.y, ringR, UP, UP + 2 * PI * Math.max(0.03, G.progress), Math.max(8, Math.round(220 * G.progress))) });
    this._ring = { x: ringC.x, y: ringC.y, r: ringR, growth: G, world: data.world };

    // 새싹: 아직 아무것도 먹지 않은 세계
    if (!n) {
      frond(top.x, top.y, UP - 0.5, S * 0.035, 1, 'leafL', R, 0.32);
      frond(top.x, top.y, UP + 0.5, S * 0.03, 1, 'leafR', R, 0.3);
    } else {
      // 줄기의 잔털과 꼭대기 수관
      var hairs = Math.round(Math.min(26, 4 + n * 1.4) * decoK);
      for (var d = 0; d < hairs; d++) {
        var hp = at(trunk, 0.25 + R() * 0.72, {}), hs = R() < 0.5 ? -1 : 1;
        frond(hp.x, hp.y, hp.a + hs * (0.5 + R() * 0.6), S * (0.014 + R() * 0.03) * (0.6 + gf), R() < 0.4 ? 1 : 0, 'h' + d, R, 0.3);
      }
      var crown = 2 + Math.round(4 * gf);
      for (var c2 = 0; c2 < crown; c2++) frond(top.x, top.y, UP + (c2 / Math.max(1, crown - 1) - 0.5) * 1.6 + (R() - 0.5) * 0.2, S * (0.04 + 0.05 * gf), 2, 'crown' + c2, R, 0.4);
    }

    var multi = data.clusters.filter(function (c) { return c.memos.length >= 2; });
    var singles = [];
    data.clusters.forEach(function (c) { if (c.memos.length < 2) singles.push(c.memos[0]); });

    function memoTwig(m, parent, t, side, isTip) {
      var mr = rng(hash(m.id));
      var fs = (factsBy[m.id] || []).slice().sort(function (a, b) { return TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || (a.id < b.id ? -1 : 1); });
      var conf = fs.filter(function (f) { return f.status === C.CONFIRMED; }).length;
      var pt = at(parent, t, {});
      var ang = isTip ? pt.a + (mr() - 0.5) * 0.4 : pt.a + side * (0.62 + mr() * 0.35);
      var tl = S * (0.03 + 0.004 * Math.min(8, fs.length) + mr() * 0.012) * (0.75 + 0.35 * gf);
      var tw = add({ key: 'm' + m.id, kind: 'twig', depth: 3, memoId: m.id, parent: parent, parentT: t, w0: 0.9, w1: 0.34, bright: 0.66 + (conf ? 0.2 : 0),
        pts: grow(pt.x, pt.y, ang, tl, { wobble: 0.16, upPull: 0.35 }, mr) });
      var e = at(tw, 1, {});
      var mnode = { kind: 'memo', id: m.id, memoId: m.id, x: e.x, y: e.y, r: 2.4 + Math.min(1.4, fs.length * 0.16),
        confirmed: conf, total: fs.length, sample: !!m.sample, title: C.memoTitle(m), path: tw, memo: m };
      nodes.push(mnode);
      var cnt = fs.length, spread = Math.min(2.1, 0.42 * cnt);
      fs.forEach(function (f, fi) {
        var fr = rng(hash(f.id));
        var a2 = e.a + (cnt > 1 ? (fi / (cnt - 1) - 0.5) * spread : 0) + (fr() - 0.5) * 0.15;
        var ok = f.status === C.CONFIRMED;
        var ft = add({ key: 'f' + f.id + (ok ? 'c' : 'd'), kind: 'fact', depth: 4, memoId: m.id, factId: f.id, w0: 0.45, w1: 0.16, bright: ok ? 0.95 : 0.45,
          pts: grow(e.x, e.y, a2, S * (0.014 + fr() * 0.01), { wobble: 0.2 }, fr) });
        var fe = at(ft, 1, {});
        nodes.push({ kind: 'fact', id: f.id, memoId: m.id, x: fe.x, y: fe.y, r: ok ? 1.6 : 1.25, confirmed: ok, sample: !!f.sample,
          text: f.text, type: f.type, path: ft, memoTitle: mnode.title });
      });
      if (!cnt) frond(e.x, e.y, e.a, S * 0.016, 0, 'mh' + m.id, mr, 0.3);
    }

    // 닮은 메모 무리 = 곁가지. 먼저 생긴 무리가 아래쪽, 길고 옆으로 뻗는다.
    var K = multi.length;
    multi.forEach(function (cl, ci) {
      var lr = rng(hash(cl.id));
      var size = cl.memos.length;
      var t = K === 1 ? 0.72 : 0.36 + 0.6 * ci / (K - 1);
      var side = ci % 2 ? 1 : -1;
      var lp = at(trunk, t, {});
      var ang = lp.a + side * (1.2 - 0.6 * t + lr() * 0.15);
      var len = S * (0.12 + 0.07 * Math.sqrt(size)) * (0.55 + 0.45 * gf) * (1.25 - 0.45 * t);
      var tw = trunk.w0 + (trunk.w1 - trunk.w0) * t;
      var limb = add({ key: 'l' + cl.id, kind: 'branch', depth: 1, parent: trunk, parentT: t,
        w0: Math.max(0.6, tw * 0.6 * Math.min(1, 0.45 + size / 8)), w1: 0.3, bright: 0.78,
        pts: grow(lp.x, lp.y, ang, len, { wobble: 0.08, upPull: 0.62 }, lr) });
      var hh = Math.round((2 + size) * decoK);
      for (var q = 0; q < hh; q++) { var qp = at(limb, 0.15 + lr() * 0.8, {}); frond(qp.x, qp.y, qp.a + (lr() < 0.5 ? -1 : 1) * (0.5 + lr() * 0.6), S * (0.014 + lr() * 0.026), lr() < 0.4 ? 1 : 0, 'lh' + cl.id + q, lr, 0.3); }
      var lt = at(limb, 1, {});
      frond(lt.x, lt.y, lt.a + (lr() - 0.5) * 0.4, S * 0.04, 2, 'lt' + cl.id, lr, 0.36);
      if (cl.keyword) labels.push({ text: cl.keyword, keyword: cl.keyword, x: lt.x + Math.cos(lt.a) * 30, y: lt.y + Math.sin(lt.a) * 30, side: lt.x < cx ? -1 : 1, limb: limb, size: size });
      // 큰 무리는 4개씩 작은 곁가지로 나눈다
      var holders = [];
      if (size <= 5) holders.push({ path: limb, memos: cl.memos });
      else {
        var chunks = [];
        for (var k = 0; k < size; k += 4) chunks.push(cl.memos.slice(k, k + 4));
        chunks.forEach(function (ch, j) {
          var st = 0.3 + 0.62 * (j + 0.5) / chunks.length, sp = at(limb, st, {}), sd = j % 2 ? 1 : -1;
          var sub = add({ key: 's' + ch[0].id, kind: 'sub', depth: 2, parent: limb, parentT: st, w0: Math.max(0.5, limb.w0 * (1 - st * 0.6) * 0.6), w1: 0.28, bright: 0.72,
            pts: grow(sp.x, sp.y, sp.a + sd * (0.5 + lr() * 0.3), S * (0.05 + 0.02 * Math.sqrt(ch.length)), { wobble: 0.12, upPull: 0.55 }, lr) });
          holders.push({ path: sub, memos: ch });
        });
      }
      holders.forEach(function (hd) {
        var k2 = hd.memos.length;
        hd.memos.forEach(function (m, mi) {
          var tip = mi === k2 - 1;
          memoTwig(m, hd.path, tip ? 1 : 0.3 + 0.62 * (mi + 0.5) / k2, mi % 2 ? 1 : -1, tip);
        });
      });
    });
    // 아직 닮은 짝이 없는 메모는 줄기에서 바로 돋는다
    var ns = singles.length;
    singles.forEach(function (m, j) {
      var t = ns === 1 ? 0.82 : 0.3 + 0.68 * (j + 0.5) / ns;
      if (!K && ns <= 2 && j === ns - 1) t = 1;
      memoTwig(m, trunk, t, j % 2 ? 1 : -1, t === 1);
    });

    var model = { paths: paths, nodes: nodes, labels: labels, S: S, trunk: trunk };
    this._particles(model);
    return model;
  };

  // ---------- 입자 ----------
  BranchMap.prototype._particles = function (model) {
    var nodes = model.nodes.length;
    var N = Math.round(clamp(4200 + nodes * 26, 4200, 13000) * this.qMul);
    var paths = model.paths, weights = [], sum = 0;
    paths.forEach(function (p) {
      var wv = p.len * (0.35 + (p.w0 + p.w1) * 0.5) * Math.sqrt(p.bright);
      if (p.kind === 'ring' || p.kind === 'ringLit') wv *= 0.55;
      if (p.kind === 'trunk') wv *= 0.6;
      weights.push(wv); sum += wv;
    });
    var minP = paths.length > 1500 ? 2 : paths.length > 700 ? 3 : 5;
    var counts = paths.map(function (p, i) { return Math.max(p.kind === 'fact' ? minP + 1 : minP, Math.round(N * weights[i] / sum)); });
    var tot = counts.reduce(function (a, b) { return a + b; }, 0);
    var A = {
      n: tot, x: new Float32Array(tot), y: new Float32Array(tot), t: new Float32Array(tot), off: new Float32Array(tot),
      size: new Float32Array(tot), base: new Float32Array(tot), ph: new Float32Array(tot), flow: new Float32Array(tot),
      path: new Int32Array(tot), tone: new Uint8Array(tot)
    };
    var j = 0, tmp = this._tmp;
    paths.forEach(function (p, i) {
      var r = rng(hash('p' + p.key)), c = counts[i];
      var flowy = p.kind === 'trunk' || p.kind === 'branch' || p.kind === 'sub' || p.kind === 'ringLit' || p.kind === 'twig';
      for (var k = 0; k < c; k++, j++) {
        var t = p.kind === 'ring' || p.kind === 'ringLit' ? r() : Math.pow(r(), 0.92);
        var wid = p.w0 + (p.w1 - p.w0) * t;
        var haze = r() < (wid > 1.6 ? 0.2 : 0.06);
        var off = gauss(r) * wid * 0.42 * (haze ? 2.6 : 1);
        at(p, t, tmp);
        A.x[j] = tmp.x - Math.sin(tmp.a) * off; A.y[j] = tmp.y + Math.cos(tmp.a) * off;
        A.t[j] = t; A.off[j] = off; A.path[j] = i; A.ph[j] = r() * 6.283;
        var big = r() < 0.035;
        A.size[j] = haze ? 1.6 + r() * 1.6 : big ? 1.25 + r() * 0.9 : 0.55 + r() * 0.6;
        var edge = Math.min(1, Math.abs(off) / (wid * 0.9 + 0.3));
        A.base[j] = p.bright * (haze ? 0.16 : (0.55 + r() * 0.45) * (1 - edge * 0.45));
        A.tone[j] = haze ? 2 : (r() < 0.38 ? 1 : 0);
        A.flow[j] = flowy && !haze && r() < 0.11 ? (18 + r() * 34) / Math.max(30, p.len) : 0;
      }
    });
    model.A = A;
  };

  // ---------- 범위(검색·선택) ----------
  BranchMap.prototype._applyScope = function (snap) {
    if (!this.cur) return;
    var sc = this.scope, m = sc.match && sc.match.active ? sc.match : null;
    this.cur.paths.forEach(function (p) {
      var f = 1;
      if (m) {
        if (p.kind === 'twig') f = m.memoIds.has(p.memoId) ? 1.15 : 0.1;
        else if (p.kind === 'fact') f = m.factIds.has(p.factId) ? 1.25 : (m.memoIds.has(p.memoId) ? 0.35 : 0.08);
        else if (p.kind === 'deco') f = 0.35;
        else f = 0.5;
      }
      p.focusT = f;
      p.hlT = (sc.selMemo && p.memoId === sc.selMemo) ? 1 : 0;
      if (snap) { p.focus = f; p.hl = p.hlT; }
    });
    if (snap) this.fit(true);
  };

  BranchMap.prototype.fit = function (snap) {
    this.camT = { z: 1, x: -(this.inset || 0) / 2, y: 0 };
    if (snap || this.reduced) this.cam = { z: 1, x: this.camT.x, y: 0 };
  };
  BranchMap.prototype.setInset = function (px) {
    px = px || 0;
    var d = px - (this.inset || 0);
    this.inset = px;
    if (d) this.camT.x -= d / 2;
  };

  // ---------- 판별 ----------
  BranchMap.prototype.hitTest = function (sx, sy) {
    if (!this.cur) return null;
    var c = this.cam, wx = (sx - c.x) / c.z, wy = (sy - c.y) / c.z;
    var lr0 = this._labelRects || [];
    for (var j0 = 0; j0 < lr0.length; j0++) { var L0 = lr0[j0]; if (sx >= L0.x0 && sx <= L0.x1 && sy >= L0.y0 && sy <= L0.y1) return { kind: 'keyword', keyword: L0.keyword, size: L0.size }; }
    var best = null, bd = (13 / c.z) * (13 / c.z);
    for (var i = 0; i < this.cur.nodes.length; i++) {
      var n = this.cur.nodes[i];
      if (n.path.focus < 0.2 || n.path.birth) continue;
      var dx = n.x - wx, dy = n.y - wy, d = dx * dx + dy * dy;
      if (n.kind === 'memo') d *= 0.7;
      if (d < bd) { bd = d; best = n; }
    }
    if (best) return best;
    var lr = this._labelRects || [];
    for (var j = 0; j < lr.length; j++) { var L = lr[j]; if (sx >= L.x0 && sx <= L.x1 && sy >= L.y0 && sy <= L.y1) return { kind: 'keyword', keyword: L.keyword, size: L.size }; }
    var R = this._ring;
    if (R) { var rd = Math.hypot(wx - R.x, wy - R.y); if (Math.abs(rd - R.r) < 10 / c.z || rd < R.r * 0.7) return { kind: 'ring', growth: R.growth, world: R.world }; }
    return null;
  };

  // ---------- 그리기 ----------
  BranchMap.prototype._loop = function () {
    if (this.running) return;
    this.running = true;
    var self = this, last = performance.now();
    function frame(now) {
      if (!self.visible || document.hidden) { self.running = false; return; }
      var dt = Math.min(0.1, (now - last) / 1000); last = now;
      self._autoQuality(dt);
      self._draw(now / 1000, dt);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  };

  BranchMap.prototype._autoQuality = function (dt) {
    if (this.quality !== 'auto' || this.downgrades >= 3) return;
    var ft = this.frameTimes; ft.push(dt);
    if (ft.length < 90) return;
    var avg = ft.reduce(function (a, b) { return a + b; }, 0) / ft.length; this.frameTimes = [];
    if (avg > 0.026) { this.qMul *= 0.7; this.downgrades++; if (this.cur) this._particles(this.cur); this.prev = null; }
  };

  BranchMap.prototype._draw = function (t, dt) {
    var ctx = this.ctx, dpr = this.dpr;
    var k = Math.min(1, dt * 6);
    var c = this.cam, T = this.camT;
    c.z += (T.z - c.z) * k; c.x += (T.x - c.x) * k; c.y += (T.y - c.y) * k;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, this.cv.width, this.cv.height);
    if (!this.cur) return;
    var R = this._ring, gf = R.growth.size;
    ctx.setTransform(dpr * c.z, 0, 0, dpr * c.z, dpr * c.x, dpr * c.y);
    var g = ctx.createRadialGradient(R.x, R.y, 0, R.x, R.y, R.r * 3.4);
    g.addColorStop(0, 'rgba(255,214,150,' + (0.02 + gf * 0.06) + ')'); g.addColorStop(1, 'rgba(255,214,150,0)');
    ctx.fillStyle = g; ctx.fillRect(R.x - R.r * 3.4, R.y - R.r * 3.4, R.r * 6.8, R.r * 6.8);
    var paths = this.cur.paths;
    for (var i = 0; i < paths.length; i++) { var p = paths[i]; p.focus += (p.focusT - p.focus) * k; p.hl += (p.hlT - p.hl) * k; }
    ctx.globalCompositeOperation = 'lighter';
    var fade = 1;
    if (this.prev) {
      fade = Math.min(1, (performance.now() - this.fadeStart) / 650);
      this._drawParticles(this.prev, t, 1 - fade);
      if (fade >= 1) this.prev = null;
    }
    this._drawParticles(this.cur, t, fade);
    this._drawPulses(t);
    this._drawNodes(t);
    ctx.globalCompositeOperation = 'source-over';
    this._drawLabels();
  };

  BranchMap.prototype._drawPulses = function (t) {
    if (!this.pulses.length) return;
    var ctx = this.ctx, spr = this.sprites, tmp = this._tmp, zs = 1 / Math.sqrt(this.cam.z), S = this.cur.S;
    this.pulses = this.pulses.filter(function (p) { return t < p.start + p.dur + 0.6; });
    this.pulses.forEach(function (pl) {
      var e = t - pl.start; if (e < 0) return;
      // 머리와 꼬리 (꼬리는 조금 뒤의 위치)
      for (var tail = 0; tail < 7; tail++) {
        var et = e - tail * 0.035; if (et < 0) break;
        var acc = 0, seg = null, u = 1;
        for (var s = 0; s < pl.segs.length; s++) {
          var sg = pl.segs[s];
          if (et <= acc + sg.dur) { seg = sg; u = (et - acc) / sg.dur; break; }
          acc += sg.dur;
        }
        if (!seg) { seg = pl.segs[pl.segs.length - 1]; u = 1; if (et > pl.dur + 0.5) continue; }
        if (!seg) continue;
        var ease = u * u * (3 - 2 * u);
        at(seg.path, seg.t1 * ease, tmp);
        var fadeOut = et > pl.dur ? Math.max(0, 1 - (et - pl.dur) / 0.5) : 1;
        var b = (1 - tail / 7) * fadeOut, size = (tail ? 4 : 9) * zs * (S / 700 + 0.4);
        ctx.drawImage(spr[1][Math.max(1, Math.round(b * LV))], tmp.x - size, tmp.y - size, size * 2, size * 2);
      }
    });
  };

  BranchMap.prototype._drawParticles = function (model, t, mul) {
    var A = model.A; if (!A || mul <= 0.01) return;
    var ctx = this.ctx, paths = model.paths, spr = this.sprites, tmp = this._tmp;
    var flowOn = this.flow, tw = this.reduced ? 0 : 1, zs = 1 / Math.sqrt(this.cam.z);
    for (var i = 0; i < A.n; i++) {
      var p = paths[A.path[i]], f = p.focus * mul;
      if (f < 0.02) continue;
      var tt = A.t[i], x = A.x[i], y = A.y[i], b = A.base[i] * f;
      if (p.birth) {
        var gr = (t - p.birth) / 1.3;
        if (gr < 1) { if (gr <= 0 || tt > gr) continue; b *= Math.min(1, (gr - tt) * 4 + 0.2) * (1 + (1 - gr) * 0.8); }
        else p.birth = 0;
      }
      if (A.flow[i] && flowOn) {
        tt = (tt + t * A.flow[i]) % 1; if (tt < 0) tt += 1;
        at(p, tt, tmp); var o = A.off[i];
        x = tmp.x - Math.sin(tmp.a) * o; y = tmp.y + Math.cos(tmp.a) * o;
        b *= 1.45 * Math.sin(tt * PI);
      }
      if (tw) b *= 0.78 + 0.22 * Math.sin(t * 1.3 + A.ph[i]);
      if (p.hl > 0.01) b *= 1 + p.hl * 0.9;
      var lv = (b * LV + 0.5) | 0;
      if (lv <= 0) continue; if (lv > LV) lv = LV;
      var s = A.size[i] * 3.2 * zs;
      ctx.drawImage(spr[A.tone[i]][lv], x - s, y - s, s * 2, s * 2);
    }
  };

  BranchMap.prototype._drawNodes = function (t) {
    var ctx = this.ctx, spr = this.sprites, nodes = this.cur.nodes, sc = this.scope, hv = this.hover;
    var m = sc.match && sc.match.active ? sc.match : null, zs = 1 / Math.sqrt(this.cam.z), red = this.reduced;
    var vis = [];
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i], p = n.path, f = p.focus;
      if (f < 0.16) continue;
      var bloom = 1;
      if (p.birth) { var gr = (t - p.birth) / 1.3; if (gr < 1) { if (gr < 0.85) continue; f *= (gr - 0.85) / 0.15; bloom = 1 + (1 - (gr - 0.85) / 0.15) * 1.5; } }
      var isMemo = n.kind === 'memo';
      var hot = (hv && hv.id === n.id) || (sc.selMemo === n.memoId && isMemo);
      var lit = isMemo ? 0.8 : (n.confirmed ? 0.95 : 0.4);
      if (m && (isMemo ? m.memoIds.has(n.id) : m.factIds.has(n.id))) lit = 1;
      var pulse = red ? 1 : 0.92 + 0.08 * Math.sin(t * 2 + n.x * 0.05);
      var b = Math.min(1, lit * f * pulse * (hot ? 1.3 : 1));
      var Rr = n.r * (isMemo ? 7.5 : 6) * (hot ? 1.5 : 1) * zs * bloom;
      ctx.drawImage(spr[isMemo || n.confirmed ? 1 : 0][Math.max(1, Math.round(b * LV * 0.75))], n.x - Rr, n.y - Rr, Rr * 2, Rr * 2);
      if (isMemo || n.confirmed || hot) vis.push(n, b, f, hot ? 1 : 0);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineWidth = 0.7 * zs;
    for (var j = 0; j < vis.length; j += 4) {
      var nn = vis[j], bb = vis[j + 1], ff = vis[j + 2], hh = vis[j + 3], mm = nn.kind === 'memo';
      var cr = nn.r * (mm ? 0.62 : 0.55) * zs;
      ctx.fillStyle = 'rgba(255,247,232,' + bb.toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(nn.x, nn.y, cr, 0, 6.2832); ctx.fill();
      if (mm) {
        ctx.strokeStyle = 'rgba(255,226,176,' + (bb * 0.45).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(nn.x, nn.y, cr + 2.6 * zs, 0, 6.2832); ctx.stroke();
      }
      if (hh) {
        var ph = red ? 0 : (t * 6) % 6;
        ctx.strokeStyle = 'rgba(255,230,190,' + (0.5 * ff * (1 - ph / 6)).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(nn.x, nn.y, cr + (5 + ph) * zs, 0, 6.2832); ctx.stroke();
      }
    }
  };

  BranchMap.prototype._drawLabels = function () {
    var ctx = this.ctx, dpr = this.dpr, c = this.cam, rects = [], hv = this.hover;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var serif = '"Nanum Myeongjo","AppleMyungjo","Noto Serif KR","Noto Serif CJK KR",serif';
    var sans = 'Pretendard,"Apple SD Gothic Neo","Noto Sans KR",sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,.95)'; ctx.shadowBlur = 10;
    ctx.textBaseline = 'middle';
    this.cur.labels.forEach(function (L) {
      var f = Math.max(0.1, L.limb.focus);
      if (L.limb.birth) return;
      var x = L.x * c.z + c.x, y = L.y * c.z + c.y;
      var on = hv && hv.kind === 'keyword' && hv.keyword === L.keyword;
      ctx.textAlign = L.side < 0 ? 'right' : 'left';
      ctx.font = '400 12.5px ' + serif;
      ctx.fillStyle = 'rgba(236,222,196,' + (f * (on ? 0.95 : 0.55)).toFixed(3) + ')';
      ctx.fillText(L.text, x, y);
      var tw = ctx.measureText(L.text).width;
      var x0 = L.side < 0 ? x - tw : x;
      rects.push({ keyword: L.keyword, size: L.size, x0: x0 - 6, x1: x0 + tw + 6, y0: y - 11, y1: y + 11 });
    });
    this._labelRects = rects;
    // 고리 안: 세계 이름과 성장 단계
    var R = this._ring, rx = R.x * c.z + c.x, ry = R.y * c.z + c.y;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = '400 18px ' + serif; ctx.fillStyle = 'rgba(248,236,214,' + (R.world ? 0.9 : 0.4) + ')';
    var name = R.world ? R.world.name : '세계 없음';
    if (name.length > 9) name = name.slice(0, 8) + '…';
    ctx.fillText(name, rx, ry + 2);
    ctx.font = '400 11px ' + sans; ctx.fillStyle = 'rgba(214,196,166,.62)';
    ctx.fillText(R.growth.memos ? R.growth.name + ' · 메모 ' + R.growth.memos : '씨앗', rx, ry + 22);
    ctx.shadowBlur = 0;
  };

  root.BranchMap = BranchMap;
})(typeof self !== 'undefined' ? self : this);
