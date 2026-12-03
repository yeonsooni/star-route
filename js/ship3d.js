// v10: 함선 정비고 3D 보기 — 외부 라이브러리 없이 직접 만든 작은 WebGL 그리기
// 함선 종류마다 절차적으로 만든 로우폴리 모델(선체·날개·엔진·조명 하이라이트). 끌어서 회전, 휠/두 손가락 확대, 손을 떼면 천천히 자동 회전.
// WebGL을 쓸 수 없으면 기존 2D 함선 그림으로 대신 보여 줌.
(function (G) {
  'use strict';
  // ---------- 작은 행렬 계산 ----------
  const M4 = {
    persp(f, a, n, fa) { const t = 1 / Math.tan(f / 2); return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, 2 * fa * n / (n - fa), 0]; },
    mul(a, b) { const o = new Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; },
    rx(t) { const c = Math.cos(t), s = Math.sin(t); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; },
    ry(t) { const c = Math.cos(t), s = Math.sin(t); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; },
    rz(t) { const c = Math.cos(t), s = Math.sin(t); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; },
    tr(x, y, z) { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]; },
    sc(s) { return [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]; },
    lookAt(ex, ey, ez, tx, ty, tz, ux, uy, uz) {
      let zx = ex - tx, zy = ey - ty, zz = ez - tz, zl = Math.hypot(zx, zy, zz) || 1; zx /= zl; zy /= zl; zz /= zl;
      let xx = uy * zz - uz * zy, xy = uz * zx - ux * zz, xz = ux * zy - uy * zx, xl = Math.hypot(xx, xy, xz) || 1; xx /= xl; xy /= xl; xz /= xl;
      const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
      return [xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * ex + xy * ey + xz * ez), -(yx * ex + yy * ey + yz * ez), -(zx * ex + zy * ey + zz * ez), 1];
    },
  };
  const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  // 어두운 건메탈 + 청동 장식 (밝은 회색 상자처럼 보이지 않게)
  const PAL = { hull: hex('#3c434c'), hull2: hex('#2c323a'), dark: hex('#1a1e24'), accent: hex('#c49652'), red: hex('#a45a48'), sky: hex('#5d7a96'), lv: hex('#7a6c88'), glass: hex('#e6c070'), canopy: hex('#6a92b4'), eng: hex('#9fd2ff'), gold: hex('#d8b070') };

  // ---------- 모델 만들기 ----------
  function Mesh() { this.p = []; this.n = []; this.c = []; this.e = []; this.glow = []; }
  Mesh.prototype.tri = function (a, b, c, col, em) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(n[0], n[1], n[2]) || 1; n = n.map(x => x / l);
    const j = 1 + ((this.p.length * 7919) % 17 - 8) / 90;
    [a, b, c].forEach(q => { this.p.push(q[0], q[1], q[2]); this.n.push(n[0], n[1], n[2]); this.c.push(col[0] * j, col[1] * j, col[2] * j); this.e.push(em || 0); });
  };
  Mesh.prototype.quad = function (a, b, c, d, col, em) { this.tri(a, b, c, col, em); this.tri(a, c, d, col, em); };
  Mesh.prototype.smoothFrom = function (v0) {
    const acc = new Map();
    const key = (i) => `${Math.round(this.p[i * 3] * 500)},${Math.round(this.p[i * 3 + 1] * 500)},${Math.round(this.p[i * 3 + 2] * 500)}`;
    for (let i = v0; i < this.p.length / 3; i++) { const k = key(i); let a = acc.get(k); if (!a) acc.set(k, a = [0, 0, 0]); a[0] += this.n[i * 3]; a[1] += this.n[i * 3 + 1]; a[2] += this.n[i * 3 + 2]; }
    for (let i = v0; i < this.p.length / 3; i++) { const a = acc.get(key(i)); const l = Math.hypot(a[0], a[1], a[2]) || 1; this.n[i * 3] = a[0] / l; this.n[i * 3 + 1] = a[1] / l; this.n[i * 3 + 2] = a[2] / l; }
    return this;
  };
  const capRing = (mesh, R, rev, cl, em) => { const cx = R.reduce((a, p) => a + p[0], 0) / R.length, cy = R.reduce((a, p) => a + p[1], 0) / R.length, cz = R.reduce((a, p) => a + p[2], 0) / R.length; const ctr = [cx, cy, cz];
    for (let k = 0; k < R.length; k++) { const k2 = (k + 1) % R.length; if (rev) mesh.tri(ctr, R[k2], R[k], cl, em); else mesh.tri(ctr, R[k], R[k2], cl, em); } };
  Mesh.prototype.loft = function (prof, secs, col, opt) {
    opt = opt || {}; const v0 = this.p.length / 3;
    const ring = secs.map(s => prof.map(([px, py]) => [(s.x || 0) + px * s.w, (s.y || 0) + py * s.h, s.z]));
    for (let i = 0; i < ring.length - 1; i++) { const A = ring[i], B = ring[i + 1]; const cc = (opt.cols && opt.cols[i]) || col;
      for (let k = 0; k < prof.length; k++) { const k2 = (k + 1) % prof.length; const top = prof[k][1] + prof[k2][1] > 0.4; const cq = opt.belly && !top ? opt.belly : cc; this.quad(A[k], A[k2], B[k2], B[k], cq); } }
    if (secs[0].w > 0.001) capRing(this, ring[0], false, opt.backCol || PAL.dark, opt.backEm || 0);
    if (secs[secs.length - 1].w > 0.001) capRing(this, ring[ring.length - 1], true, opt.frontCol || col, 0);
    if (opt.smooth) this.smoothFrom(v0);
    return this;
  };
  // 단면을 X축으로 이어 붙임 (날개·포드). prof는 (y,z) 단위 좌표, secs: {x, h(y), w(z), y, z}
  Mesh.prototype.loftX = function (prof, secs, col, opt) {
    opt = opt || {}; const v0 = this.p.length / 3;
    const ring = secs.map(s => prof.map(([py, pz]) => [s.x, (s.y || 0) + py * s.h, (s.z || 0) + pz * s.w]));
    for (let i = 0; i < ring.length - 1; i++) { const A = ring[i], B = ring[i + 1]; const cc = (opt.cols && opt.cols[i]) || col;
      for (let k = 0; k < prof.length; k++) { const k2 = (k + 1) % prof.length; this.quad(A[k], A[k2], B[k2], B[k], cc); } }
    if (Math.abs(secs[0].w) > 0.001) capRing(this, ring[0], false, opt.backCol || col, 0);
    if (Math.abs(secs[secs.length - 1].w) > 0.001) capRing(this, ring[ring.length - 1], true, opt.frontCol || col, 0);
    if (opt.smooth) this.smoothFrom(v0);
    return this;
  };
  Mesh.prototype.slab = function (poly, y, t, col, edge) {
    const T = poly.map(([x, z]) => [x, y + t / 2, z]), B = poly.map(([x, z]) => [x, y - t / 2, z]);
    for (let i = 1; i < poly.length - 1; i++) { this.tri(T[0], T[i + 1], T[i], col); this.tri(B[0], B[i], B[i + 1], PAL.dark); }
    for (let i = 0; i < poly.length; i++) { const j = (i + 1) % poly.length; this.quad(T[i], T[j], B[j], B[i], edge || PAL.hull2); }
    return this;
  };
  Mesh.prototype.fin = function (poly, x, t, col) {
    const L = poly.map(([y, z]) => [x - t / 2, y, z]), R = poly.map(([y, z]) => [x + t / 2, y, z]);
    for (let i = 1; i < poly.length - 1; i++) { this.tri(R[0], R[i], R[i + 1], col); this.tri(L[0], L[i + 1], L[i], col); }
    for (let i = 0; i < poly.length; i++) { const j = (i + 1) % poly.length; this.quad(L[i], L[j], R[j], R[i], PAL.hull2); }
    return this;
  };
  const CIR = (n, rot) => Array.from({ length: n }, (_, i) => { const a = i / n * 6.28318530718 + (rot || 0.04); return [Math.cos(a), Math.sin(a)]; });
  const CIR12 = CIR(12), CIR8 = CIR(8);
  const OCT = Array.from({ length: 8 }, (_, i) => [Math.cos(i / 8 * 6.283 + 0.3927), Math.sin(i / 8 * 6.283 + 0.3927)]);
  const HEX = [[1, 0.15], [0.55, 1], [-0.55, 1], [-1, 0.15], [-0.6, -0.8], [0.6, -0.8]];
  const RECT = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  const CHAM = [[0.72, 1], [-0.72, 1], [-1, 0.62], [-1, -0.5], [-0.72, -1], [0.72, -1], [1, -0.5], [1, 0.62]];
  const BLADE = [[0, 1], [0.48, 0.55], [1, 0.06], [0.52, -0.48], [0, -0.92], [-0.52, -0.48], [-1, 0.06], [-0.48, 0.55]];
  Mesh.prototype.engine = function (x, y, z, r, len, col) {
    this.loft(CIR12, [
      { z: z - len, w: r * 1.18, h: r * 1.18, x, y },
      { z: z - len * 0.72, w: r * 0.95, h: r * 0.95, x, y },
      { z: z - len * 0.18, w: r * 0.7, h: r * 0.7, x, y },
      { z, w: r * 0.52, h: r * 0.52, x, y },
    ], col || PAL.hull2, { backCol: PAL.eng, backEm: 1, frontCol: PAL.dark, smooth: true });
    this.loft(CIR12, [{ z: z - len * 0.06, w: r * 0.8, h: r * 0.8, x, y }, { z: z + 0.02, w: r * 0.78, h: r * 0.78, x, y }], PAL.accent);
    this.glow.push([x, y, z - len - 0.03, r * 1.4]); this.glow.push([x, y, z - len - 0.12, r * 0.7]);
    return this;
  };
  Mesh.prototype.box = function (x, y, z, sx, sy, sz, col, taper) {
    const k = taper || 1; return this.loft(CHAM, [{ z: z - sz, w: sx, h: sy, x, y }, { z: z + sz, w: sx * k, h: sy * k, x, y }], col);
  };
  Mesh.prototype.both = function (f) { f(1); f(-1); return this; };
  Mesh.prototype.light = function (x, y, z, r) { this.glow.push([x, y, z, r, 1]); return this; };
  Mesh.prototype.emBox = function (x, y, z, sx, sy, sz, col, em) {
    const p = (dx, dy, dz) => [x + dx * sx, y + dy * sy, z + dz * sz];
    const A = p(-1, -1, -1), B = p(1, -1, -1), C = p(1, 1, -1), D = p(-1, 1, -1);
    const E = p(-1, -1, 1), F = p(1, -1, 1), G = p(1, 1, 1), H = p(-1, 1, 1);
    this.quad(H, G, F, E, col, em); this.quad(A, B, C, D, col, em);
    this.quad(D, C, G, H, col, em); this.quad(A, E, F, B, col, em);
    this.quad(E, A, D, H, col, em); this.quad(B, F, G, C, col, em); return this;
  };
  Mesh.prototype.spine = function (x, y, z, len, r, col) {
    return this.loft(CIR8, [{ z, w: r, h: r, x, y }, { z: z + len, w: r * 0.28, h: r * 0.28, x, y }], col || PAL.dark, { smooth: true });
  };
  Mesh.prototype.mast = function (x, y0, z, h, r, col) {
    return this.loft(CIR8, [
      { z: z - 0.002, w: r, h: r, x, y: y0 }, { z: z + 0.002, w: r, h: r, x, y: y0 },
      { z: z + 0.002, w: r * 0.32, h: r * 0.32, x, y: y0 + h }, { z: z - 0.002, w: r * 0.32, h: r * 0.32, x, y: y0 + h },
    ], col || PAL.dark, { smooth: true });
  };
  Mesh.prototype.port = function (x, y, z, s) {
    this.emBox(x, y, z, 0.018 * (s || 1), 0.012 * (s || 1), 0.014 * (s || 1), PAL.glass, 0.95);
    this.light(x, y, z, 0.026 * (s || 1)); return this;
  };
  Mesh.prototype.portRow = function (x, y, z0, z1, n, s) {
    for (let i = 0; i < n; i++) this.port(x, y, z0 + (z1 - z0) * (n === 1 ? 0.5 : i / (n - 1)), s); return this;
  };
  Mesh.prototype.belts = function (z0, z1, n, w, h, col) {
    for (let i = 0; i < n; i++) {
      const z = z0 + (z1 - z0) * (i + 0.5) / n, t = 0.032;
      this.loft(CHAM, [{ z: z - t, w: w * 0.95, h: h * 0.88 }, { z, w, h }, { z: z + t, w: w * 0.95, h: h * 0.88 }], col || PAL.hull2);
    }
    return this;
  };
  Mesh.prototype.greeble = function (seed, z0, z1, w, h, n, col) {
    for (let i = 0; i < n; i++) {
      const k = (Math.imul(seed + i * 9973, 1103515245) >>> 0);
      const s = (k & 1) ? 1 : -1;
      const z = z0 + ((k >>> 3) % 1000) / 1000 * (z1 - z0);
      const x = (0.25 + ((k >>> 7) % 80) / 80 * 0.75) * w * s;
      const y = (((k >>> 11) % 70) / 70 - 0.25) * h;
      this.loft(CHAM, [
        { z: z - (0.04 + ((k >>> 8) % 9) * 0.008), w: 0.03 + ((k >>> 2) % 7) * 0.006, h: 0.016 + ((k >>> 5) % 5) * 0.005, x, y },
        { z: z + (0.04 + ((k >>> 8) % 9) * 0.008), w: 0.028 + ((k >>> 2) % 7) * 0.005, h: 0.015 + ((k >>> 5) % 5) * 0.004, x, y },
      ], col || PAL.dark);
    }
    return this;
  };
  Mesh.prototype.cluster = function (pts, r, len) { pts.forEach(([x, y, z]) => this.engine(x, y, z, r, len)); return this; };

  // 함선 종류별 모양 (+z가 뱃머리) — 테이퍼·모따기 선체, 부드러운 법선, 건메탈+청동
  const BUILD = {
    shuttle(m) {
      m.loft(CIR12, [
        { z: -1.3, w: 0.15, h: 0.12 }, { z: -1.05, w: 0.26, h: 0.19 }, { z: -0.5, w: 0.32, h: 0.21 },
        { z: 0.2, w: 0.28, h: 0.19, y: 0.015 }, { z: 0.8, w: 0.18, h: 0.13, y: 0.02 },
        { z: 1.22, w: 0.08, h: 0.07 }, { z: 1.52, w: 0.01, h: 0.01 },
      ], PAL.hull, { belly: PAL.dark, smooth: true });
      m.belts(-0.85, 0.55, 4, 0.34, 0.23, PAL.hull2);
      m.both(s => m.loft(CIR8, [{ z: -0.95, w: 0.018, h: 0.018, x: 0.3 * s, y: 0.05 }, { z: 0.9, w: 0.014, h: 0.014, x: 0.2 * s, y: 0.04 }], PAL.accent, { smooth: true }));
      m.loft(CHAM, [
        { z: -0.38, w: 0.08, h: 0.045, x: 0.05, y: 0.25 }, { z: 0.02, w: 0.1, h: 0.075, x: 0.06, y: 0.32 },
        { z: 0.4, w: 0.06, h: 0.04, x: 0.05, y: 0.24 },
      ], PAL.hull2, { frontCol: PAL.canopy, smooth: true });
      m.portRow(0.06, 0.39, -0.22, 0.28, 4, 0.9);
      m.both(s => {
        m.loftX(CHAM, [
          { x: 0.26 * s, h: 0.065, w: 0.3, y: -0.02, z: -0.12 }, { x: 0.72 * s, h: 0.04, w: 0.36, y: -0.03, z: -0.4 },
          { x: 1.1 * s, h: 0.016, w: 0.16, y: -0.01, z: -0.62 },
        ], PAL.hull, { smooth: true });
        m.loft(CIR8, [{ z: -0.58, w: 0.048, h: 0.048, x: 0.78 * s, y: -0.02 }, { z: -0.22, w: 0.055, h: 0.042, x: 0.78 * s, y: -0.02 }], PAL.accent, { smooth: true });
      });
      m.spine(-0.16, 0.28, -0.78, 0.52, 0.01); m.spine(-0.12, 0.26, -0.62, 0.22, 0.007, PAL.hull2);
      m.greeble(11, -0.85, 0.5, 0.26, 0.14, 8);
      m.both(s => m.portRow(0.28 * s, 0.06, -0.5, 0.45, 5, 0.7));
      m.engine(-0.11, 0.02, -1.3, 0.09, 0.24); m.engine(0.11, 0.02, -1.3, 0.09, 0.24); m.engine(0, -0.07, -1.24, 0.06, 0.16);
      m.light(0, 0.07, 1.35, 0.035); m.both(s => m.light(0.98 * s, 0, -0.38, 0.03));
    },
    scout(m, sci) {
      const k = sci ? -1 : 1;
      m.loft(CIR12, [
        { z: -1.45, w: 0.09, h: 0.08 }, { z: -0.9, w: 0.16, h: 0.12 }, { z: 0.1, w: 0.15, h: 0.11 },
        { z: 0.95, w: 0.09, h: 0.07 }, { z: 1.45, w: 0.035, h: 0.03 }, { z: 1.72, w: 0.008, h: 0.008 },
      ], PAL.hull, { belly: PAL.dark, smooth: true });
      m.belts(-0.7, 0.7, 3, 0.175, 0.13, PAL.hull2);
      m.loft(CHAM, [{ z: -0.15, w: 0.05, h: 0.03, y: 0.14 }, { z: 0.35, w: 0.055, h: 0.04, y: 0.16 }, { z: 0.7, w: 0.03, h: 0.022, y: 0.12 }], PAL.canopy, { smooth: true, frontCol: PAL.canopy });
      m.portRow(0, 0.2, -0.2, 0.45, 4, 0.65);
      m.both(s => m.loftX(BLADE, [
        { x: 0.12 * s, h: 0.03, w: 0.28, y: -0.01, z: -0.05 }, { x: 0.55 * s, h: 0.022, w: 0.42, y: -0.02, z: -0.35 },
        { x: 0.95 * s, h: 0.01, w: 0.18, y: 0, z: -0.7 },
      ], PAL.hull, { smooth: true }));
      m.loft(CIR8, [{ z: 0.2, w: 0.05, h: 0.05, x: 0.22 * k, y: 0.02 }, { z: 0.7, w: 0.04, h: 0.04, x: 0.2 * k, y: 0.02 }], PAL.accent, { smooth: true });
      if (sci) m.loft(CIR12, [{ z: -0.35, w: 0.07, h: 0.07, x: -0.28 * k, y: -0.02 }, { z: 0.15, w: 0.1, h: 0.09, x: -0.32 * k, y: -0.02 }, { z: 0.5, w: 0.06, h: 0.06, x: -0.28 * k, y: -0.02 }], PAL.hull2, { smooth: true });
      m.spine(-0.06 * k, 0.18, -0.5, 0.55, 0.008); m.spine(-0.03 * k, 0.16, -0.35, 0.22, 0.006);
      m.greeble(23, -0.8, 0.5, 0.14, 0.1, 6);
      m.engine(-0.07, 0, -1.45, 0.07, 0.22); m.engine(0.07, 0, -1.45, 0.07, 0.22);
      m.light(0, 0.04, 1.5, 0.03); m.both(s => m.light(0.7 * s, 0, -0.2, 0.025));
    },
    miner(m, big) {
      const k = big ? 1.18 : 1, side = big ? -1 : 1;
      m.loft(CIR12, [
        { z: -1.2 * k, w: 0.22 * k, h: 0.18 * k }, { z: -0.7 * k, w: 0.38 * k, h: 0.28 * k }, { z: 0.1 * k, w: 0.4 * k, h: 0.3 * k },
        { z: 0.75 * k, w: 0.26 * k, h: 0.2 * k }, { z: 1.15 * k, w: 0.12 * k, h: 0.1 * k }, { z: 1.35 * k, w: 0.02 * k, h: 0.02 * k },
      ], PAL.hull, { belly: PAL.dark, smooth: true });
      m.belts(-0.7 * k, 0.55 * k, 5, 0.42 * k, 0.32 * k, PAL.hull2);
      m.loft(CHAM, [{ z: -0.15 * k, w: 0.1 * k, h: 0.06 * k, x: -0.04, y: 0.32 * k }, { z: 0.25 * k, w: 0.12 * k, h: 0.09 * k, x: -0.05, y: 0.4 * k }, { z: 0.5 * k, w: 0.07 * k, h: 0.05 * k, x: -0.04, y: 0.3 * k }], PAL.hull2, { frontCol: PAL.canopy, smooth: true });
      m.portRow(-0.05, 0.48 * k, -0.05 * k, 0.38 * k, 3, 0.85 * k);
      m.loft(CIR12, [
        { z: -0.35 * k, w: 0.16 * k, h: 0.16 * k, x: 0.52 * k * side, y: -0.02 },
        { z: 0.15 * k, w: 0.24 * k, h: 0.22 * k, x: 0.58 * k * side, y: -0.02 },
        { z: 0.65 * k, w: 0.16 * k, h: 0.16 * k, x: 0.52 * k * side, y: -0.02 },
      ], PAL.hull2, { smooth: true });
      m.loftX(CHAM, [
        { x: 0.32 * k * side, h: 0.05 * k, w: 0.08 * k, y: 0.06, z: 0.1 * k },
        { x: 0.5 * k * side, h: 0.04 * k, w: 0.07 * k, y: 0.04, z: 0.1 * k },
      ], PAL.dark, { smooth: true });
      m.mast(0.5 * k * side, 0.18 * k, 0.2 * k, 0.35 * k, 0.025 * k); m.spine(0.5 * k * side, 0.52 * k, 0.15 * k, 0.28 * k, 0.01);
      m.greeble(41, -0.8 * k, 0.5 * k, 0.3 * k, 0.16 * k, 9);
      m.portRow(0.1 * k, 0.12 * k, -0.6 * k, 0.5 * k, 5, 0.7 * k);
      m.cluster([[-0.14 * k, 0.04, -1.2 * k], [0.14 * k, 0.04, -1.2 * k], [0, -0.1 * k, -1.16 * k]], 0.09 * k, 0.22 * k);
      if (big) m.loft(CIR12, [{ z: -0.45 * k, w: 0.1 * k, h: 0.08 * k, y: 0.28 * k }, { z: 0.2 * k, w: 0.14 * k, h: 0.1 * k, y: 0.32 * k }, { z: 0.55 * k, w: 0.08 * k, h: 0.06 * k, y: 0.26 * k }], PAL.hull2, { smooth: true });
      m.light(0, 0.08, 1.15 * k, 0.04); m.both(s => m.light(0.45 * k * s, 0, -0.2, 0.03));
    },
    escort(m) {
      m.loft(BLADE, [
        { z: -1.15, w: 0.2, h: 0.14 }, { z: -0.65, w: 0.34, h: 0.22 }, { z: 0.15, w: 0.3, h: 0.2 },
        { z: 0.85, w: 0.16, h: 0.12 }, { z: 1.28, w: 0.05, h: 0.045 }, { z: 1.5, w: 0.01, h: 0.01 },
      ], PAL.hull, { belly: PAL.dark, smooth: true });
      m.belts(-0.7, 0.6, 4, 0.36, 0.23, PAL.hull2);
      m.loft(CHAM, [{ z: -0.2, w: 0.08, h: 0.05, y: 0.22 }, { z: 0.25, w: 0.09, h: 0.07, y: 0.28 }, { z: 0.55, w: 0.05, h: 0.04, y: 0.2 }], PAL.hull2, { frontCol: PAL.canopy, smooth: true });
      m.portRow(0, 0.34, -0.1, 0.4, 4, 0.8);
      m.both(s => {
        m.loftX(CHAM, [
          { x: 0.28 * s, h: 0.07, w: 0.32, y: -0.02, z: -0.1 }, { x: 0.8 * s, h: 0.05, w: 0.4, y: -0.04, z: -0.25 },
          { x: 1.15 * s, h: 0.02, w: 0.2, y: 0, z: -0.15 },
        ], PAL.hull, { smooth: true });
        m.loft(CIR8, [{ z: 0.05, w: 0.05, h: 0.05, x: 0.85 * s, y: 0.02 }, { z: 0.4, w: 0.04, h: 0.04, x: 0.85 * s, y: 0.02 }], PAL.red, { smooth: true });
      });
      m.spine(-0.1, 0.3, -0.55, 0.4, 0.01); m.greeble(53, -0.7, 0.5, 0.26, 0.14, 8);
      m.both(s => m.portRow(0.28 * s, 0.08, -0.45, 0.4, 4, 0.7));
      m.engine(-0.14, 0.03, -1.15, 0.085, 0.22); m.engine(0.14, 0.03, -1.15, 0.085, 0.22); m.engine(0, -0.08, -1.1, 0.06, 0.16);
      m.light(0, 0.06, 1.3, 0.035); m.both(s => m.light(1.0 * s, 0.02, -0.1, 0.03));
    },
    hauler(m) {
      m.loft(CIR12, [
        { z: -1.55, w: 0.1, h: 0.1 }, { z: -1.2, w: 0.16, h: 0.14 }, { z: 0.2, w: 0.15, h: 0.13 },
        { z: 1.0, w: 0.12, h: 0.1 }, { z: 1.45, w: 0.07, h: 0.06 }, { z: 1.65, w: 0.015, h: 0.015 },
      ], PAL.hull, { belly: PAL.dark, smooth: true });
      m.loft(CHAM, [{ z: 0.85, w: 0.07, h: 0.04, y: 0.16 }, { z: 1.15, w: 0.08, h: 0.06, y: 0.2 }, { z: 1.35, w: 0.045, h: 0.03, y: 0.14 }], PAL.hull2, { frontCol: PAL.canopy, smooth: true });
      m.portRow(0, 0.26, 0.95, 1.22, 3, 0.75);
      [-0.7, 0.05, 0.75].forEach((z, i) => {
        m.both(s => m.loft(CIR12, [
          { z: z - 0.28, w: 0.16, h: 0.15, x: 0.36 * s, y: -0.05 },
          { z, w: 0.22, h: 0.2, x: 0.42 * s, y: -0.05 },
          { z: z + 0.28, w: 0.16, h: 0.15, x: 0.36 * s, y: -0.05 },
        ], i === 1 ? PAL.hull2 : PAL.hull, { smooth: true }));
      });
      m.both(s => m.loftX(CHAM, [
        { x: 0.14 * s, h: 0.03, w: 0.05, y: 0, z: 0.05 }, { x: 0.34 * s, h: 0.025, w: 0.04, y: -0.02, z: 0.05 },
      ], PAL.dark, { smooth: true }));
      m.spine(0.08, 0.2, -0.9, 0.5, 0.009); m.greeble(61, -1.1, 0.9, 0.18, 0.12, 8);
      m.cluster([[-0.12, 0.04, -1.55], [0.12, 0.04, -1.55], [0, -0.08, -1.5]], 0.08, 0.22);
      m.light(0, 0.06, 1.5, 0.03); m.both(s => m.light(0.42 * s, 0.02, 0.05, 0.028));
    },
    cruiser(m) {
      m.loft(CIR12, [
        { z: -1.55, w: 0.2, h: 0.15 }, { z: -0.95, w: 0.38, h: 0.24 }, { z: -0.15, w: 0.42, h: 0.26 },
        { z: 0.7, w: 0.3, h: 0.2 }, { z: 1.25, w: 0.14, h: 0.11 }, { z: 1.62, w: 0.012, h: 0.012 },
      ], PAL.hull, { belly: PAL.dark, smooth: true });
      m.belts(-1.05, 0.7, 6, 0.44, 0.28, PAL.hull2);
      m.both(s => m.loft(CIR8, [{ z: -1.0, w: 0.02, h: 0.02, x: 0.4 * s, y: 0.06 }, { z: 1.0, w: 0.016, h: 0.016, x: 0.26 * s, y: 0.05 }], PAL.accent, { smooth: true }));
      m.loft(CHAM, [{ z: -0.55, w: 0.12, h: 0.07, x: -0.08, y: 0.3 }, { z: 0.05, w: 0.14, h: 0.11, x: -0.1, y: 0.42 }, { z: 0.4, w: 0.08, h: 0.06, x: -0.08, y: 0.3 }], PAL.hull2, { frontCol: PAL.canopy, smooth: true });
      m.mast(-0.1, 0.52, -0.1, 0.22, 0.028); m.spine(-0.1, 0.74, -0.05, 0.32, 0.01);
      m.portRow(-0.1, 0.52, -0.4, 0.25, 5, 0.9);
      m.both(s => {
        m.loftX(CHAM, [
          { x: 0.36 * s, h: 0.06, w: 0.55, y: -0.04, z: -0.25 }, { x: 0.95 * s, h: 0.045, w: 0.48, y: -0.05, z: -0.45 },
          { x: 1.28 * s, h: 0.018, w: 0.22, y: -0.02, z: -0.7 },
        ], PAL.hull, { smooth: true });
        m.loft(CIR8, [{ z: -0.15, w: 0.055, h: 0.055, x: 0.9 * s, y: 0.02 }, { z: 0.25, w: 0.045, h: 0.045, x: 0.9 * s, y: 0.02 }], PAL.sky, { smooth: true });
      });
      m.greeble(71, -1.0, 0.7, 0.34, 0.16, 12);
      m.portRow(0.18, 0.14, -0.8, 0.6, 7, 0.75);
      m.cluster([[-0.2, 0.06, -1.55], [0.2, 0.06, -1.55], [-0.2, -0.1, -1.5], [0.2, -0.1, -1.5]], 0.09, 0.24);
      m.both(s => m.light(1.1 * s, 0.04, -0.3, 0.04)); m.light(0, 0.06, 1.45, 0.04);
    },
    heavy(m) {
      m.loft(CIR12, [
        { z: -1.55, w: 0.28, h: 0.18 }, { z: -0.8, w: 0.5, h: 0.3 }, { z: 0.15, w: 0.46, h: 0.28 },
        { z: 0.95, w: 0.26, h: 0.16 }, { z: 1.45, w: 0.08, h: 0.06 }, { z: 1.7, w: 0.015, h: 0.015 },
      ], PAL.hull, { belly: PAL.dark, smooth: true });
      m.belts(-1.15, 0.8, 7, 0.52, 0.32, PAL.hull2);
      m.loft(CHAM, [{ z: -0.7, w: 0.14, h: 0.07, x: -0.1, y: 0.34 }, { z: 0.05, w: 0.18, h: 0.13, x: -0.12, y: 0.48 }, { z: 0.45, w: 0.09, h: 0.07, x: -0.1, y: 0.36 }], PAL.hull2, { frontCol: PAL.canopy, smooth: true });
      m.mast(-0.12, 0.6, -0.15, 0.24, 0.03); m.spine(-0.12, 0.84, -0.1, 0.38, 0.012); m.spine(-0.06, 0.78, 0.05, 0.2, 0.008);
      m.portRow(-0.12, 0.6, -0.55, 0.3, 6, 1);
      m.both(s => {
        m.loft(CIR12, [
          { z: -1.0, w: 0.1, h: 0.09, x: 0.62 * s, y: -0.04 }, { z: -0.35, w: 0.16, h: 0.13, x: 0.72 * s, y: -0.04 },
          { z: 0.35, w: 0.12, h: 0.1, x: 0.62 * s, y: -0.04 },
        ], PAL.hull2, { smooth: true });
        m.loftX(CHAM, [{ x: 0.42 * s, h: 0.05, w: 0.1, y: 0, z: -0.3 }, { x: 0.62 * s, h: 0.04, w: 0.08, y: -0.02, z: -0.3 }], PAL.dark, { smooth: true });
      });
      m.greeble(83, -1.15, 0.8, 0.42, 0.18, 14);
      m.portRow(0.22, 0.18, -0.8, 0.6, 6, 0.8);
      m.cluster([[-0.26, 0.08, -1.55], [0.26, 0.08, -1.55], [-0.26, -0.1, -1.5], [0.26, -0.1, -1.5], [0, 0.04, -1.58]], 0.1, 0.26);
      m.engine(0, 0.22, -1.45, 0.07, 0.18);
      m.both(s => m.light(0.85 * s, 0.06, -0.2, 0.04)); m.light(0, 0.05, 1.5, 0.04);
    },
    battleship(m) {
      m.loft(CIR12, [
        { z: -1.85, w: 0.32, h: 0.2 }, { z: -1.15, w: 0.58, h: 0.34 }, { z: -0.2, w: 0.62, h: 0.36 },
        { z: 0.7, w: 0.42, h: 0.26 }, { z: 1.35, w: 0.2, h: 0.14 }, { z: 1.85, w: 0.06, h: 0.05 }, { z: 2.05, w: 0.012, h: 0.012 },
      ], PAL.hull, { belly: PAL.dark, smooth: true });
      m.belts(-1.4, 1.0, 9, 0.64, 0.38, PAL.hull2);
      m.both(s => m.loft(CIR8, [{ z: -1.4, w: 0.024, h: 0.024, x: 0.58 * s, y: 0.08 }, { z: 1.2, w: 0.018, h: 0.018, x: 0.32 * s, y: 0.06 }], PAL.accent, { smooth: true }));
      m.loft(CHAM, [
        { z: -0.7, w: 0.16, h: 0.1, x: -0.14, y: 0.42 }, { z: 0.05, w: 0.2, h: 0.16, x: -0.16, y: 0.6 },
        { z: 0.45, w: 0.12, h: 0.1, x: -0.14, y: 0.48 },
      ], PAL.hull2, { frontCol: PAL.canopy, smooth: true });
      m.mast(-0.16, 0.76, -0.15, 0.32, 0.036); m.spine(-0.16, 1.08, -0.1, 0.45, 0.014); m.spine(-0.08, 1.0, 0.1, 0.28, 0.01);
      m.portRow(-0.16, 0.74, -0.55, 0.3, 7, 1.1);
      m.both(s => {
        m.loftX(CHAM, [
          { x: 0.5 * s, h: 0.1, w: 0.7, y: -0.04, z: -0.3 }, { x: 1.15 * s, h: 0.07, w: 0.55, y: -0.06, z: -0.55 },
          { x: 1.45 * s, h: 0.025, w: 0.22, y: -0.02, z: -0.85 },
        ], PAL.hull, { smooth: true });
        m.loft(CIR8, [{ z: -0.2, w: 0.07, h: 0.07, x: 1.05 * s, y: 0.04 }, { z: 0.3, w: 0.055, h: 0.055, x: 1.05 * s, y: 0.04 }], PAL.red, { smooth: true });
      });
      m.greeble(97, -1.4, 1.0, 0.5, 0.2, 18);
      m.portRow(0.22, 0.2, -1.1, 0.9, 10, 0.85);
      m.cluster([
        [-0.32, 0.1, -1.85], [0.32, 0.1, -1.85], [-0.32, -0.1, -1.8], [0.32, -0.1, -1.8],
        [-0.12, 0.02, -1.9], [0.12, 0.02, -1.9], [0, 0.2, -1.78],
      ], 0.1, 0.28);
      m.both(s => m.light(1.25 * s, 0.06, -0.35, 0.05)); m.light(0, 0.08, 1.85, 0.05);
    },
    capsule(m) {
      m.loft(CIR12, [{ z: -0.45, w: 0.08, h: 0.08 }, { z: -0.18, w: 0.26, h: 0.26 }, { z: 0.22, w: 0.24, h: 0.24 }, { z: 0.48, w: 0.04, h: 0.04 }], PAL.hull, { smooth: true });
      m.loft(CHAM, [{ z: -0.05, w: 0.08, h: 0.04, y: 0.2 }, { z: 0.15, w: 0.09, h: 0.05, y: 0.22 }], PAL.canopy, { smooth: true });
      m.port(0, 0.26, 0.08, 1); m.engine(0, 0, -0.45, 0.09, 0.12); m.spine(0.08, 0.24, -0.1, 0.16, 0.008);
    },
  };

  const KIND = { capsule: ['capsule'], sprout: ['shuttle'], jebi: ['scout'], buong: ['scout', true], duduji: ['miner'], gorae: ['miner', true], mae: ['escort'], geobuk: ['hauler'], cheongryong: ['cruiser'], baekho: ['heavy'], hyeonmu: ['battleship'] };
  const cache = {};
  function model(type) {
    if (cache[type]) return cache[type]; const k = KIND[type] || ['cruiser']; const m = new Mesh(); BUILD[k[0]](m, k[1]);
    let R = 0; for (let i = 0; i < m.p.length; i += 3) R = Math.max(R, Math.hypot(m.p[i], m.p[i + 1], m.p[i + 2]));
    return (cache[type] = { m, R, tris: m.p.length / 9 });
  }

  // ---------- WebGL ----------
  const VS = `attribute vec3 p;attribute vec3 n;attribute vec3 c;attribute float e;uniform mat4 M;uniform mat4 P;varying vec3 vN;varying vec3 vC;varying float vE;varying vec3 vP;varying vec3 vPo;
void main(){vec4 w=M*vec4(p,1.0);vP=w.xyz;vPo=p;vN=mat3(M)*n;vC=c;vE=e;gl_Position=P*w;}`;
  const LIGHT_FN = `float pln(vec2 uv){vec2 f=min(fract(uv),1.0-fract(uv));return smoothstep(0.0,0.055,min(f.x,f.y));}`;
  const LIGHT = `vec3 N=normalize(vN);vec3 V=normalize(-vP);if(dot(N,V)<0.0)N=-N;
vec3 L=normalize(uL);vec3 L2=normalize(uL2);
float d=max(dot(N,L),0.0);float d2=max(dot(N,L2),0.0);vec3 H=normalize(L+V);
float sp=pow(max(dot(N,H),0.0),52.0);float fres=pow(1.0-max(dot(N,V),0.0),2.7);
vec3 wN=abs(N);wN/=(wN.x+wN.y+wN.z+0.0001);
float panel=pln(vPo.yz*4.4)*wN.x+pln(vPo.xz*4.4)*wN.y+pln(vPo.xy*4.4)*wN.z;
float plate=pln(vPo.yz*1.2)*wN.x+pln(vPo.xz*1.2)*wN.y+pln(vPo.xy*1.2)*wN.z;
vec3 alb=vC*uTint*(0.76+0.24*panel)*(0.84+0.16*plate);
vec3 R=reflect(-V,N);float up=clamp(R.y*0.5+0.5,0.0,1.0);
vec3 env=mix(vec3(0.05,0.055,0.07),vec3(0.46,0.54,0.66),up*up);
env+=vec3(1.0,0.94,0.8)*pow(max(dot(R,L),0.0),18.0)*0.75;
vec3 col=alb*(0.14+0.70*d)+alb*vec3(0.38,0.40,0.46)*d2*0.32+vec3(1.0,0.97,0.9)*sp*1.05+env*(0.12+0.40*fres)+uRim*fres*0.55;
col=mix(col,max(vC*1.2,vec3(1.0,0.82,0.45)),vE);`;
  const FS = `precision mediump float;varying vec3 vN;varying vec3 vC;varying float vE;varying vec3 vP;varying vec3 vPo;
` + LIGHT_FN + `
const vec3 uL=vec3(-0.45,0.78,0.52);const vec3 uL2=vec3(0.65,-0.15,-0.4);const vec3 uRim=vec3(0.5,0.68,0.95);const vec3 uTint=vec3(1.0);
void main(){` + LIGHT + `gl_FragColor=vec4(pow(min(col,vec3(1.0)),vec3(0.95)),1.0);}`;
  const FS_BAKE = `precision mediump float;varying vec3 vN;varying vec3 vC;varying float vE;varying vec3 vP;varying vec3 vPo;
` + LIGHT_FN + `
const vec3 uL=vec3(-0.7,0.38,0.45);const vec3 uL2=vec3(0.55,0.12,-0.35);const vec3 uRim=vec3(0.55,0.68,0.9);const vec3 uTint=vec3(0.96,0.98,1.05);
void main(){` + LIGHT + `gl_FragColor=vec4(pow(min(col,vec3(1.0)),vec3(1.0)),1.0);}`;
  const FS_LIVE = `precision mediump float;varying vec3 vN;varying vec3 vC;varying float vE;varying vec3 vP;varying vec3 vPo;
` + LIGHT_FN + `
uniform vec3 uKey;uniform vec3 uFill;uniform vec3 uRim;uniform vec3 uTint;uniform float uFog;uniform vec2 uSlice;
void main(){if(uSlice.y>uSlice.x&&(vP.z<uSlice.x||vP.z>=uSlice.y))discard;vec3 uL=uKey;vec3 uL2=uFill;` + LIGHT + `float fog=1.0-exp(-length(vP)*uFog);col=mix(col,vec3(0.05,0.06,0.09),clamp(fog,0.0,0.5));gl_FragColor=vec4(min(col,vec3(1.0)),1.0);}`;
  const GVS = `attribute vec3 p;attribute float r;attribute float k;uniform mat4 M;uniform mat4 P;uniform float S;uniform float T;varying float vk;varying float vz;
void main(){vec4 w=M*vec4(p,1.0);gl_Position=P*w;vk=k;vz=w.z;float fl=k>0.5?(0.75+0.25*sin(T*3.0+p.x*9.0)):(0.9+0.1*sin(T*9.0+p.y*20.0));gl_PointSize=max(2.0,S*r*fl/(-w.z));}`;
  const GFS = `precision mediump float;varying float vk;varying float vz;uniform vec2 uSlice;void main(){if(uSlice.y>uSlice.x&&(vz<uSlice.x||vz>=uSlice.y))discard;vec2 q=gl_PointCoord-0.5;float d=length(q)*2.0;float a=pow(max(0.0,1.0-d),2.0);float core=pow(max(0.0,1.0-d*1.7),3.2);
vec3 c=vk>0.5?vec3(1.0,0.84,0.55):vec3(0.55,0.82,1.0);gl_FragColor=vec4(c*a+vec3(0.95,0.97,1.0)*core,a+core);}`;

    function prog(gl, vs, fs) { const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link'); return p; }

  const V = { cv: null, gl: null, ok: null, type: null, buf: null, yaw: 0.7, pitch: 0.32, vyaw: 0, vpitch: 0, zoom: 1, drag: null, idleAt: 0, raf: 0, t0: 0, frames: 0, last: 0 };
  function initGL() {
    if (V.ok !== null) return V.ok;
    const cv = V.cv = document.createElement('canvas'); cv.className = 'ship3dcv';
    let gl = null; try { if (!window.__no3d) gl = cv.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true }) || cv.getContext('experimental-webgl'); } catch (e) { gl = null; }
    if (!gl) { V.ok = false; V.c2 = cv.getContext('2d'); bind(cv); return false; }
    try { V.P1 = prog(gl, VS, FS); V.P2 = prog(gl, GVS, GFS); } catch (e) { console.warn('3D 셰이더 실패', e); V.ok = false; V.cv = document.createElement('canvas'); V.cv.className = 'ship3dcv'; V.c2 = V.cv.getContext('2d'); bind(V.cv); return false; }
    V.gl = gl; V.ok = true; bind(cv);
    cv.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); V.lost = true; });
    return true;
  }
  function upload(type) {
    const gl = V.gl; const md = model(type); const m = md.m;
    const mk = (arr) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); return b; };
    if (V.buf) Object.values(V.buf).forEach(b => b && b.del !== false && gl.deleteBuffer(b));
    const gp = [], gr = [], gk = []; m.glow.forEach(g => { gp.push(g[0], g[1], g[2]); gr.push(g[3]); gk.push(g[4] ? 1 : 0); });
    V.buf = { p: mk(m.p), n: mk(m.n), c: mk(m.c), e: mk(m.e), gp: mk(gp), gr: mk(gr), gk: mk(gk) }; V.count = m.p.length / 3; V.gcount = m.glow.length; V.R = md.R;
  }
  function attr(p, name, buf, size) { const gl = V.gl; const l = gl.getAttribLocation(p, name); if (l < 0) return; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); }
  function draw(now) {
    V.raf = 0; const cv = V.cv; if (!cv || !cv.isConnected) return; // 화면에서 빠지면 멈춤
    if (document.hidden) { V.raf = requestAnimationFrame(draw); return; }
    const dt = Math.min(0.1, (now - (V.last || now)) / 1000); V.last = now; const T = now / 1000;
    const W = cv.clientWidth, H = cv.clientHeight; const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (W && H && (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr))) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    // 손을 떼면 관성으로 조금 돌다가 1.2초 뒤부터 천천히 자동 회전
    if (!V.drag) { V.yaw += V.vyaw * dt; V.pitch += V.vpitch * dt; V.vyaw *= Math.pow(0.04, dt); V.vpitch *= Math.pow(0.04, dt);
      if (now - V.idleAt > 1200) { V.yaw += 0.32 * dt; V.pitch += (0.3 - V.pitch) * Math.min(1, dt * 0.6); } }
    V.pitch = Math.max(-1.2, Math.min(1.2, V.pitch));
    if (!V.ok) return draw2d(T, W, H, dpr);
    const gl = V.gl; if (V.lost) return;
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const aspect = cv.width / Math.max(1, cv.height); const fov = 0.62; const dist = (V.R / Math.sin(fov / 2)) * (aspect < 1 ? 1 / aspect * 0.86 : (aspect < 1.6 ? 0.84 : 0.78)) / V.zoom;
    const P = M4.persp(fov, aspect, 0.05, 50);
    const bob = Math.sin(T * 0.9) * 0.03;
    const Mx = M4.mul(M4.tr(0, bob, -dist), M4.mul(M4.rx(V.pitch), M4.ry(V.yaw)));
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.disable(gl.CULL_FACE);
    gl.useProgram(V.P1); attr(V.P1, 'p', V.buf.p, 3); attr(V.P1, 'n', V.buf.n, 3); attr(V.P1, 'c', V.buf.c, 3); attr(V.P1, 'e', V.buf.e, 1);
    gl.uniformMatrix4fv(gl.getUniformLocation(V.P1, 'M'), false, new Float32Array(Mx)); gl.uniformMatrix4fv(gl.getUniformLocation(V.P1, 'P'), false, new Float32Array(P));
    gl.drawArrays(gl.TRIANGLES, 0, V.count);
    ['p', 'n', 'c', 'e'].forEach(a => { const l = gl.getAttribLocation(V.P1, a); if (l >= 0) gl.disableVertexAttribArray(l); });
    // 엔진 불빛·항해등 (더하기 섞기)
    gl.useProgram(V.P2); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    attr(V.P2, 'p', V.buf.gp, 3); attr(V.P2, 'r', V.buf.gr, 1); attr(V.P2, 'k', V.buf.gk, 1);
    gl.uniformMatrix4fv(gl.getUniformLocation(V.P2, 'M'), false, new Float32Array(Mx)); gl.uniformMatrix4fv(gl.getUniformLocation(V.P2, 'P'), false, new Float32Array(P));
    gl.uniform1f(gl.getUniformLocation(V.P2, 'S'), cv.height * 4.5); gl.uniform1f(gl.getUniformLocation(V.P2, 'T'), T);
    gl.drawArrays(gl.POINTS, 0, V.gcount); gl.depthMask(true);
    ['p', 'r', 'k'].forEach(a => { const l = gl.getAttribLocation(V.P2, a); if (l >= 0) gl.disableVertexAttribArray(l); });
    V.frames++; V.raf = requestAnimationFrame(draw);
  }
  // WebGL이 없을 때: 기존 2D 함선 그림을 천천히 돌려 보여 줌
  function draw2d(T, W, H, dpr) {
    const c = V.c2; const cv = V.cv; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    if (G.Art && G.Art.drawShip) { const prev = G.Art.hull; G.Art.hull = V.type; G.Art.drawShip(c, W / 2, H / 2, -Math.PI / 2 + V.yaw * 0.6, Math.min(W, H) / 52 * 0.55 * V.zoom, 'player', T); G.Art.hull = prev; }
    V.frames++; V.raf = requestAnimationFrame(draw);
  }
  function bind(cv) {
    const pts = new Map(); let pinch = null;
    cv.addEventListener('pointerdown', (ev) => { cv.setPointerCapture && cv.setPointerCapture(ev.pointerId); pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: V.zoom }; V.drag = null; }
      else V.drag = { x: ev.clientX, y: ev.clientY, t: performance.now() }; V.vyaw = V.vpitch = 0; ev.preventDefault(); });
    cv.addEventListener('pointermove', (ev) => { if (!pts.has(ev.pointerId)) return; pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pinch && pts.size >= 2) { const [a, b] = [...pts.values()]; V.zoom = Math.max(0.6, Math.min(2.4, pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / Math.max(10, pinch.d))); return; }
      if (!V.drag) return; const now = performance.now(); const dx = ev.clientX - V.drag.x, dy = ev.clientY - V.drag.y; const dts = Math.max(0.008, (now - V.drag.t) / 1000);
      V.yaw += dx * 0.011; V.pitch += dy * 0.009; G.Ship3D.spun = (G.Ship3D.spun || 0) + Math.abs(dx) + Math.abs(dy); V.vyaw = dx * 0.011 / dts * 0.6; V.vpitch = dy * 0.009 / dts * 0.6; V.drag = { x: ev.clientX, y: ev.clientY, t: now }; V.idleAt = now; ev.preventDefault(); });
    const up = (ev) => { pts.delete(ev.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) { V.drag = null; V.idleAt = performance.now(); } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    window.addEventListener('pointerup', (ev) => { if (pts.has(ev.pointerId)) up(ev); }, true); window.addEventListener('pointercancel', (ev) => { if (pts.has(ev.pointerId)) up(ev); }, true); // 끄는 도중 화면이 다시 그려져도 손 뗌을 놓치지 않게
    cv.addEventListener('wheel', (ev) => { ev.preventDefault(); V.zoom = Math.max(0.6, Math.min(2.4, V.zoom * (ev.deltaY > 0 ? 0.9 : 1.1))); V.idleAt = performance.now(); }, { passive: false });
    cv.style.touchAction = 'none';
  }
  // ---------- 우주 화면용 탑뷰 스프라이트 (살짝 기울인 위에서 내려다본 모습, 각도마다 캐시) ----------
  const BAKE_N = 16, BAKE_S = 128;
  const B = { ok: null, cv: null, gl: null, buf: {}, sheets: {} };
  function bakeInit() {
    if (B.ok !== null) return B.ok;
    if (typeof document === 'undefined' || (typeof window !== 'undefined' && window.__no3d)) { B.ok = false; return false; }
    const cv = B.cv = document.createElement('canvas'); cv.width = cv.height = BAKE_S;
    let gl = null; try { gl = cv.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true }) || cv.getContext('experimental-webgl'); } catch (e) { gl = null; }
    if (!gl) { B.ok = false; return false; }
    try { B.P1 = prog(gl, VS, FS_BAKE); B.P2 = prog(gl, GVS, GFS); } catch (e) { B.ok = false; return false; }
    B.gl = gl; B.ok = true; return true;
  }
  function bakeUpload(type) {
    if (B.buf[type]) return B.buf[type];
    const gl = B.gl, md = model(type), m = md.m;
    const mk = (arr) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); return b; };
    const gp = [], gr = [], gk = []; m.glow.forEach(g => { gp.push(g[0], g[1], g[2]); gr.push(g[3]); gk.push(g[4] ? 1 : 0); });
    return (B.buf[type] = { p: mk(m.p), n: mk(m.n), c: mk(m.c), e: mk(m.e), gp: mk(gp), gr: mk(gr), gk: mk(gk), count: m.p.length / 3, gcount: m.glow.length, R: md.R });
  }
  function bakeFrame(type, yaw) {
    const gl = B.gl, cv = B.cv, u = bakeUpload(type);
    gl.viewport(0, 0, BAKE_S, BAKE_S); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const fov = 0.52, dist = (u.R / Math.sin(fov / 2)) * 1.22;
    const P = M4.persp(fov, 1, 0.05, 50);
    // 위에서 살짝 기울여 봄. yaw=π/2 일 때 뱃머리가 화면 오른쪽(+X) — 기존 2D 스프라이트와 같음.
    const tilt = 0.36, Mx = M4.mul(M4.tr(0, 0, -dist), M4.mul(M4.rx(-Math.PI / 2 + tilt), M4.ry(Math.PI / 2 + yaw)));
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    const attrB = (p, name, buf, size) => { const l = gl.getAttribLocation(p, name); if (l < 0) return; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); };
    gl.useProgram(B.P1); attrB(B.P1, 'p', u.p, 3); attrB(B.P1, 'n', u.n, 3); attrB(B.P1, 'c', u.c, 3); attrB(B.P1, 'e', u.e, 1);
    gl.uniformMatrix4fv(gl.getUniformLocation(B.P1, 'M'), false, new Float32Array(Mx)); gl.uniformMatrix4fv(gl.getUniformLocation(B.P1, 'P'), false, new Float32Array(P));
    gl.drawArrays(gl.TRIANGLES, 0, u.count);
    gl.useProgram(B.P2); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    attrB(B.P2, 'p', u.gp, 3); attrB(B.P2, 'r', u.gr, 1); attrB(B.P2, 'k', u.gk, 1);
    gl.uniformMatrix4fv(gl.getUniformLocation(B.P2, 'M'), false, new Float32Array(Mx)); gl.uniformMatrix4fv(gl.getUniformLocation(B.P2, 'P'), false, new Float32Array(P));
    gl.uniform1f(gl.getUniformLocation(B.P2, 'S'), BAKE_S * 4.0); gl.uniform1f(gl.getUniformLocation(B.P2, 'T'), 0.4);
    gl.drawArrays(gl.POINTS, 0, u.gcount); gl.depthMask(true);
    const out = document.createElement('canvas'); out.width = out.height = BAKE_S;
    out.getContext('2d').drawImage(cv, 0, 0);
    return enhanceFrame(out);
  }
  // 우주 스프라이트: 어두운 선체는 그대로 두고, 배경과 떨어지도록 1px 얇은 강철색 림만 넣음
  function enhanceFrame(src) {
    const w = src.width, h = src.height, ctx = src.getContext('2d');
    const img = ctx.getImageData(0, 0, w, h), d = img.data, N = w * h;
    const A = new Uint8ClampedArray(N);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      A[p] = d[i + 3];
      if (d[i + 3] < 8) continue;
      // 아주 약한 별빛 보정만 (스티커처럼 밝아지지 않게)
      d[i] = d[i] + (152 - d[i]) * 0.16;
      d[i + 1] = d[i + 1] + (158 - d[i + 1]) * 0.16;
      d[i + 2] = d[i + 2] + (172 - d[i + 2]) * 0.18;
    }
    const rR = 132, rG = 148, rB = 172;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (A[p] > 80) {
        let edge = false;
        for (let dy = -1; dy <= 1 && !edge; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          if (A[yy * w + xx] < 40) edge = true;
        }
        if (edge) { const o = p * 4; d[o] = Math.min(255, d[o] + 20); d[o + 1] = Math.min(255, d[o + 1] + 22); d[o + 2] = Math.min(255, d[o + 2] + 28); }
        continue;
      }
      let near = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        if (A[yy * w + xx] > 80) { const dist = Math.hypot(dx, dy); if (dist <= 1.05) near = Math.max(near, (1 - dist / 1.4) * A[yy * w + xx]); }
      }
      if (near > 20) { const o = p * 4; d[o] = rR; d[o + 1] = rG; d[o + 2] = rB; d[o + 3] = Math.min(255, Math.max(d[o + 3], near * 0.5)); }
    }
    ctx.putImageData(img, 0, 0); return src;
  }
  function spriteSheet(type) {
    if (B.sheets[type]) return B.sheets[type];
    if (!bakeInit()) return null;
    try {
      const frames = [];
      for (let i = 0; i < BAKE_N; i++) frames.push(bakeFrame(type, (i / BAKE_N) * Math.PI * 2));
      // 빈 그림이면 실패로 보고 기존 스프라이트 사용
      const c = frames[0].getContext('2d'), d = c.getImageData(0, 0, BAKE_S, BAKE_S).data;
      let painted = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 8) painted++;
      if (painted < 20) { B.sheets[type] = false; return null; }
      return (B.sheets[type] = frames);
    } catch (e) { B.ok = false; B.sheets[type] = false; return null; }
  }
  function drawSprite(c, x, y, a, s, type, alpha) {
    const frames = spriteSheet(type); if (!frames) return false;
    const two = Math.PI * 2; const ang = ((a % two) + two) % two;
    const i = Math.round(ang / two * BAKE_N) % BAKE_N;
    const baked = (i / BAKE_N) * two; const residual = ang - baked;
    const L = 52 * s;
    c.save(); c.translate(x, y); c.rotate(residual); c.globalAlpha = alpha == null ? 1 : alpha;
    c.drawImage(frames[i], -L / 2, -L / 2, L, L);
    c.restore(); return true;
  }

  // ---------- 우주 화면 실시간 3D (공유 오프스크린 WebGL, 파일로 열어도 됨) ----------
  const LIVE_S = 160;
  const L3 = { ok: null, cv: null, gl: null, buf: {}, P1: null, P2: null, uM: new Float32Array(16), uP: new Float32Array(16), uKey: new Float32Array(3), uFill: new Float32Array(3), uRim: new Float32Array(3), uTint: new Float32Array(3) };
  function liveInit() {
    if (L3.ok !== null) return L3.ok;
    if (typeof document === 'undefined' || (typeof window !== 'undefined' && window.__no3d)) { L3.ok = false; return false; }
    const cv = L3.cv = document.createElement('canvas'); cv.width = cv.height = LIVE_S;
    let gl = null; try { gl = cv.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true }) || cv.getContext('experimental-webgl'); } catch (e) { gl = null; }
    if (!gl) { L3.ok = false; return false; }
    try { L3.P1 = prog(gl, VS, FS_LIVE); L3.P2 = prog(gl, GVS, GFS); } catch (e) { L3.ok = false; return false; }
    L3.gl = gl; L3.ok = true; return true;
  }
  function liveUpload(type) {
    if (L3.buf[type]) return L3.buf[type];
    const gl = L3.gl, md = model(type), m = md.m;
    const mk = (arr) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); return b; };
    const gp = [], gr = [], gk = []; m.glow.forEach(g => { gp.push(g[0], g[1], g[2]); gr.push(g[3]); gk.push(g[4] ? 1 : 0); });
    return (L3.buf[type] = { p: mk(m.p), n: mk(m.n), c: mk(m.c), e: mk(m.e), gp: mk(gp), gr: mk(gr), gk: mk(gk), count: m.p.length / 3, gcount: m.glow.length, R: md.R });
  }
  // c 위에 (x,y) 크기는 opts.size(px). yaw=0 이면 뱃머리가 +X(오른쪽). mode 'top'|'chase'|'orbit'.
  function drawLive(c, x, y, type, opts) {
    opts = opts || {};
    if (!liveInit()) return false;
    const gl = L3.gl, u = liveUpload(type); if (!u) return false;
    const yaw = opts.yaw || 0, bank = opts.bank || 0, mode = opts.mode || 'top';
    const size = opts.size || 52, alpha = opts.alpha == null ? 1 : opts.alpha;
    const lang = opts.lightAng == null ? -0.7 : opts.lightAng;
    const tint = opts.tint || [1, 1, 1];
    const cap = (typeof window !== 'undefined' && window.innerWidth <= 820) ? 384 : 512;
    const res = Math.max(160, Math.min(cap, Math.round((opts.res || size * 1.35) / 32) * 32));
    if (L3.cv.width !== res) { L3.cv.width = L3.cv.height = res; }
    gl.viewport(0, 0, res, res); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const fov = mode === 'chase' ? 0.62 : 0.52;
    const dist = (u.R / Math.sin(fov / 2)) * (mode === 'chase' ? 1.12 : 1.22);
    const P = M4.persp(fov, 1, 0.05, 50);
    let Mx;
    if (mode === 'chase') {
      // 뒤·약간 위에서 봄. 뱃머리가 화면 위(+Y)를 향하도록 맞춤.
      Mx = M4.mul(M4.tr(0, -u.R * 0.08, -dist), M4.mul(M4.rx(0.42), M4.mul(M4.rz(-bank), M4.ry(Math.PI))));
    } else if (mode === 'orbit') {
      // 우주 화면 카메라의 yaw/pitch 로 봄. 모델 +Z 뱃머리, +Y 위.
      const pitch = opts.camPitch == null ? Math.PI / 2 : opts.camPitch;
      const cyaw = opts.camYaw || 0;
      const ct = Math.cos(pitch), st = Math.sin(pitch);
      const sf = Math.sin(cyaw), cf = Math.cos(cyaw);
      const ex = dist * ct * sf, ey = dist * ct * cf, ez = dist * st;
      const upx = st * sf, upy = st * cf, upz = -ct; // 2D 화면 '아래' — 그린 뒤 Y를 뒤집음
      const world = M4.mul(M4.rz(Math.PI / 2 + yaw), M4.mul(M4.rx(Math.PI / 2), M4.rz(-bank)));
      Mx = M4.mul(M4.lookAt(ex, ey, ez, 0, 0, 0, upx, upy, upz), world);
    } else {
      const tilt = 0.36;
      Mx = M4.mul(M4.tr(0, 0, -dist), M4.mul(M4.rx(-Math.PI / 2 + tilt), M4.mul(M4.ry(Math.PI / 2 + yaw), M4.rz(-bank))));
    }
    const attrB = (p, name, buf, sizeN) => { const l = gl.getAttribLocation(p, name); if (l < 0) return; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, sizeN, gl.FLOAT, false, 0, 0); };
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.useProgram(L3.P1); attrB(L3.P1, 'p', u.p, 3); attrB(L3.P1, 'n', u.n, 3); attrB(L3.P1, 'c', u.c, 3); attrB(L3.P1, 'e', u.e, 1);
    L3.uM.set(Mx); L3.uP.set(P);
    gl.uniformMatrix4fv(gl.getUniformLocation(L3.P1, 'M'), false, L3.uM);
    gl.uniformMatrix4fv(gl.getUniformLocation(L3.P1, 'P'), false, L3.uP);
    // 키 라이트는 항성 방향(뷰 공간, 배는 회전하고 빛은 고정)
    const el = 0.55;
    let key, fill, rimc;
    if (mode === 'chase') {
      key = [0.25, 0.55, 0.75]; fill = [-0.4, 0.2, 0.4]; rimc = [0.45, 0.62, 0.9];
    } else {
      key = [Math.cos(lang) * 0.9, -Math.sin(lang) * 0.9, el];
      fill = [-Math.cos(lang) * 0.35, Math.sin(lang) * 0.2, 0.4];
      rimc = [0.42, 0.6, 0.88];
    }
    L3.uKey.set(key); L3.uFill.set(fill); L3.uRim.set(rimc); L3.uTint.set(tint);
    gl.uniform3fv(gl.getUniformLocation(L3.P1, 'uKey'), L3.uKey);
    gl.uniform3fv(gl.getUniformLocation(L3.P1, 'uFill'), L3.uFill);
    gl.uniform3fv(gl.getUniformLocation(L3.P1, 'uRim'), L3.uRim);
    gl.uniform3fv(gl.getUniformLocation(L3.P1, 'uTint'), L3.uTint);
    gl.drawArrays(gl.TRIANGLES, 0, u.count);
    gl.useProgram(L3.P2); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    attrB(L3.P2, 'p', u.gp, 3); attrB(L3.P2, 'r', u.gr, 1); attrB(L3.P2, 'k', u.gk, 1);
    gl.uniformMatrix4fv(gl.getUniformLocation(L3.P2, 'M'), false, L3.uM);
    gl.uniformMatrix4fv(gl.getUniformLocation(L3.P2, 'P'), false, L3.uP);
    gl.uniform1f(gl.getUniformLocation(L3.P2, 'S'), res * 7.5); gl.uniform1f(gl.getUniformLocation(L3.P2, 'T'), opts.t || 0);
    gl.drawArrays(gl.POINTS, 0, u.gcount); gl.depthMask(true);
    c.save(); c.translate(x, y); c.globalAlpha = alpha;
    if (mode === 'orbit') c.scale(1, -1); // lookAt은 Y-위, 우주 화면은 Y-아래
    if (mode === 'chase') { /* 이미 뒤시점으로 그림 */ }
    c.drawImage(L3.cv, -size / 2, -size / 2, size, size);
    c.restore();
    return true;
  }
  // ---------- 우주 구조물: 기지·관문 (실시간 3D, 궤도 카메라와 같은 시점) ----------
  function torusArc(mesh, R, rFn, a0, a1, nU, nV, col, em, plane) {
    plane = plane || 'xy';
    const n = nU, m = nV;
    const pt = (i, j) => {
      const u = a0 + (a1 - a0) * (i / n);
      const v = (j / m) * Math.PI * 2;
      const r = typeof rFn === 'function' ? rFn(i / n) : rFn;
      const cr = R + r * Math.cos(v), sv = r * Math.sin(v);
      if (plane === 'xy') return [cr * Math.cos(u), cr * Math.sin(u), sv];
      return [cr * Math.cos(u), sv, cr * Math.sin(u)];
    };
    const rings = [];
    for (let i = 0; i <= n; i++) {
      const row = [];
      for (let j = 0; j < m; j++) row.push(pt(i, j));
      rings.push(row);
    }
    for (let i = 0; i < n; i++) {
      const A = rings[i], B = rings[i + 1];
      for (let j = 0; j < m; j++) {
        const j2 = (j + 1) % m;
        mesh.quad(A[j], A[j2], B[j2], B[j], col, em);
      }
    }
    capRing(mesh, rings[0], false, col, em);
    capRing(mesh, rings[n], true, col, em);
    return mesh;
  }
  function discXY(mesh, r, n, col, em, z) {
    z = z || 0;
    const C = [0, 0, z], pts = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      pts.push([Math.cos(a) * r, Math.sin(a) * r, z]);
    }
    for (let i = 0; i < n; i++) {
      mesh.tri(C, pts[i], pts[(i + 1) % n], col, em);
      mesh.tri(C, pts[(i + 1) % n], pts[i], col, em * 0.85);
    }
    return mesh;
  }
  function octa(mesh, x, y, z, s, col, em) {
    const t = [x, y + s * 1.7, z], b = [x, y - s * 1.7, z];
    const p = [[x + s, y, z], [x, y, z + s], [x - s, y, z], [x, y, z - s]];
    for (let i = 0; i < 4; i++) {
      mesh.tri(t, p[i], p[(i + 1) % 4], col, em);
      mesh.tri(b, p[(i + 1) % 4], p[i], col, em);
    }
    mesh.light(x, y, z, s * 2.1);
    return mesh;
  }
  function cylY(mesh, x, z, y0, y1, r0, r1, n, col, opt) {
    opt = opt || {};
    const N = n || 12;
    const ring = (y, r) => Array.from({ length: N }, (_, i) => {
      const a = i / N * Math.PI * 2;
      return [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
    });
    const A = ring(y0, r0), B = ring(y1, r1);
    for (let k = 0; k < N; k++) {
      const k2 = (k + 1) % N;
      mesh.quad(A[k], A[k2], B[k2], B[k], col, opt.em || 0);
    }
    if (!opt.open) {
      capRing(mesh, A, false, opt.cap0 || col, opt.em0 || 0);
      capRing(mesh, B, true, opt.cap1 || col, opt.em1 || 0);
    }
    if (opt.smooth) mesh.smoothFrom((mesh.p.length / 3) - N * 2 - (opt.open ? 0 : N * 2));
    return mesh;
  }
  const FAC_ST = {
    aurel:  { tint: [0.96, 0.99, 1.06], light: hex('#7eb4ff'), mid: hex('#4a6a88') },
    kastra: { tint: [1.06, 0.99, 0.90], light: hex('#e0b050'), mid: hex('#6a5230') },
    nordin: { tint: [0.94, 1.04, 0.98], light: hex('#6fd0a0'), mid: hex('#3a5a4a') },
    raven:  { tint: [1.06, 0.94, 0.94], light: hex('#e07060'), mid: hex('#5a3030') },
    void:   { tint: [0.96, 0.94, 1.07], light: hex('#b884ff'), mid: hex('#403058') },
  };
  const stCache = {};
  const gateCache = {};
  function stationMeshes(size, fac, style) {
    size = size === 1 || size === 3 ? size : 2;
    fac = FAC_ST[fac] ? fac : 'aurel';
    style = style || 'frontier';
    if (style !== 'crystal' && style !== 'forge' && style !== 'veil') style = 'frontier';
    const key = size + ':' + fac + ':' + style;
    if (stCache[key]) return stCache[key];
    const built = style === 'crystal' ? buildStCrystal(size, fac)
      : style === 'forge' ? buildStForge(size, fac)
      : style === 'veil' ? buildStVeil(size, fac)
      : buildStFrontier(size, fac);
    return (stCache[key] = built);
  }
  function packMesh(m) {
    let R = 0; for (let i = 0; i < m.p.length; i += 3) R = Math.max(R, Math.hypot(m.p[i], m.p[i + 1], m.p[i + 2]));
    return { m, R, tris: m.p.length / 9 };
  }
  function buildStFrontier(size, fac) {
    const F = FAC_ST[fac];
    const sc = size === 1 ? 0.78 : size === 3 ? 1.18 : 1;
    const core = new Mesh(), ring = new Mesh();
    const hull = PAL.hull, hull2 = PAL.hull2, dark = PAL.dark, acc = PAL.accent;
    cylY(core, 0, 0, -1.15 * sc, 1.65 * sc, 0.22 * sc, 0.13 * sc, 12, hull, { smooth: true, cap0: dark, cap1: acc, em1: 0.2 });
    cylY(core, 0, 0, 1.55 * sc, 2.05 * sc, 0.07 * sc, 0.03 * sc, 8, dark, { cap1: F.light, em1: 0.55 });
    core.light(0, 2.05 * sc, 0, 0.16 * sc);
    torusArc(core, 0.62 * sc, 0.16 * sc, 0, Math.PI * 2, 20, 8, hull2, 0, 'xz');
    cylY(core, 0, 0, -0.08 * sc, 0.28 * sc, 0.55 * sc, 0.58 * sc, 14, hull, { open: true });
    cylY(core, 0, 0, -0.22 * sc, -0.08 * sc, 0.48 * sc, 0.55 * sc, 12, dark, { open: true });
    if (size !== 1) {
      torusArc(core, 0.42 * sc, 0.11 * sc, 0, Math.PI * 2, 16, 7, hull2, 0, 'xz');
      cylY(core, 0, 0, -0.85 * sc, -0.48 * sc, 0.28 * sc, 0.36 * sc, 10, hull, { open: true });
    }
    if (size === 3) torusArc(core, 0.38 * sc, 0.06 * sc, 0, Math.PI * 2, 14, 6, dark, 0, 'xz');
    const winN = fac === 'aurel' ? 14 : 10;
    for (let i = 0; i < winN; i++) {
      const a = i / winN * Math.PI * 2 + 0.1;
      core.port(Math.cos(a) * 0.60 * sc, 0.12 * sc, Math.sin(a) * 0.60 * sc, 1.6 * sc);
    }
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      core.port(Math.cos(a) * 0.20 * sc, 0.9 * sc, Math.sin(a) * 0.20 * sc, 1.1 * sc);
    }
    const bx = 0.95 * sc, by = -0.02 * sc;
    core.emBox(bx, by, 0, 0.42 * sc, 0.20 * sc, 0.26 * sc, hull2, 0);
    core.emBox(bx + 0.08 * sc, by, 0, 0.28 * sc, 0.15 * sc, 0.20 * sc, dark, 0);
    core.emBox(bx + 0.32 * sc, by, 0, 0.06 * sc, 0.13 * sc, 0.17 * sc, F.mid, 0.2);
    core.emBox(bx + 0.40 * sc, by, 0, 0.03 * sc, 0.10 * sc, 0.13 * sc, F.light, 0.8);
    core.light(bx + 0.46 * sc, by, 0, 0.22 * sc);
    core.emBox(bx, by + 0.22 * sc, 0, 0.36 * sc, 0.03 * sc, 0.28 * sc, acc, 0.15);
    core.emBox(bx, by - 0.22 * sc, 0, 0.36 * sc, 0.03 * sc, 0.28 * sc, acc, 0.1);
    core.emBox(-0.85 * sc, 0.35 * sc, 0, 0.10 * sc, 0.08 * sc, 0.10 * sc, hull2, 0);
    core.emBox(-1.02 * sc, 0.35 * sc, 0, 0.08 * sc, 0.02 * sc, 0.16 * sc, dark, 0);
    core.emBox(-1.08 * sc, 0.35 * sc, 0, 0.03 * sc, 0.03 * sc, 0.03 * sc, F.light, 0.5);
    const spokeN = size === 3 ? 6 : 4;
    for (let i = 0; i < spokeN; i++) {
      const a = i / spokeN * Math.PI * 2;
      const x1 = Math.cos(a) * 0.62 * sc, z1 = Math.sin(a) * 0.62 * sc;
      const x2 = Math.cos(a) * 1.28 * sc, z2 = Math.sin(a) * 1.28 * sc;
      const ca = Math.cos(a), sa = Math.sin(a);
      for (let k = 0; k < 3; k++) {
        const t = (k + 0.5) / 3;
        const x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t;
        core.emBox(x, 0.05 * sc, z, 0.045 * sc + 0.10 * sc * Math.abs(ca), 0.03 * sc, 0.045 * sc + 0.10 * sc * Math.abs(sa), hull2, 0);
      }
    }
    if (fac === 'kastra') {
      core.emBox(0.0, 0.55 * sc, 0.55 * sc, 0.12 * sc, 0.35 * sc, 0.12 * sc, hull2, 0);
      core.emBox(0.0, 0.55 * sc, -0.55 * sc, 0.12 * sc, 0.35 * sc, 0.12 * sc, hull2, 0);
    } else if (fac === 'nordin') {
      core.emBox(0.45 * sc, -0.7 * sc, 0.45 * sc, 0.16 * sc, 0.14 * sc, 0.16 * sc, hull2, 0);
      core.emBox(-0.45 * sc, -0.7 * sc, -0.45 * sc, 0.16 * sc, 0.14 * sc, 0.16 * sc, hull2, 0);
    } else if (fac === 'raven') {
      core.mast(0.18 * sc, 1.4 * sc, 0.12 * sc, 0.7 * sc, 0.018 * sc, dark);
    } else if (fac === 'void') {
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2;
        core.spine(Math.cos(a) * 0.2 * sc, 1.3 * sc, Math.sin(a) * 0.2 * sc, 0.45 * sc, 0.03 * sc, dark);
      }
    } else core.mast(0, 1.9 * sc, 0, 0.35 * sc, 0.02 * sc, dark);
    core.greeble(1100 + size * 17 + fac.length * 31, -0.4 * sc, 1.1 * sc, 0.5 * sc, 0.4 * sc, size === 3 ? 16 : 10, dark);
    const RR = (size === 3 ? 1.72 : 1.52) * sc;
    torusArc(ring, RR, (size === 1 ? 0.055 : 0.07) * sc, 0, Math.PI * 2, 24, 8, hull, 0, 'xz');
    torusArc(ring, RR, 0.028 * sc, 0, Math.PI * 2, 20, 6, acc, 0.08, 'xz');
    for (let i = 0; i < spokeN; i++) {
      const a = (i + 0.5) / spokeN * Math.PI * 2;
      ring.emBox(Math.cos(a) * RR, 0.0, Math.sin(a) * RR, 0.10 * sc, 0.06 * sc, 0.10 * sc, hull2, 0);
      ring.emBox(Math.cos(a) * RR, 0.08 * sc, Math.sin(a) * RR, 0.04 * sc, 0.02 * sc, 0.04 * sc, F.light, 0.45);
      ring.light(Math.cos(a) * RR, 0.1 * sc, Math.sin(a) * RR, 0.08 * sc);
    }
    if (size === 3) torusArc(ring, 1.05 * sc, 0.045 * sc, 0, Math.PI * 2, 18, 6, hull2, 0, 'xz');
    if (fac === 'nordin') {
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * Math.PI * 2 + 0.4;
        ring.emBox(Math.cos(a) * RR, -0.12 * sc, Math.sin(a) * RR, 0.14 * sc, 0.08 * sc, 0.10 * sc, hull2, 0);
      }
    }
    return { core: packMesh(core), ring: packMesh(ring), tint: F.tint, key: size + ':' + fac + ':frontier' };
  }
  function buildStCrystal(size, fac) {
    const sc = size === 1 ? 0.78 : size === 3 ? 1.18 : 1;
    const core = new Mesh(), ring = new Mesh();
    const ivory = hex('#d8d0c4'), ivory2 = hex('#c4b49a'), bronze = hex('#c49652'), bronzeD = hex('#6a5240');
    const cyan = hex('#8ec8dc'), cyanH = hex('#d0eef6');
    cylY(core, 0, 0, -0.9 * sc, 1.9 * sc, 0.16 * sc, 0.07 * sc, 14, ivory, { smooth: true, cap0: bronzeD, cap1: bronze, em1: 0.2 });
    cylY(core, 0, 0, 1.85 * sc, 2.35 * sc, 0.05 * sc, 0.018 * sc, 8, bronzeD, { cap1: cyanH, em1: 0.6 });
    core.light(0, 2.35 * sc, 0, 0.18 * sc);
    octa(core, 0, 2.42 * sc, 0, 0.07 * sc, cyanH, 0.7);
    torusArc(core, 0.52 * sc, 0.11 * sc, 0, Math.PI * 2, 22, 8, ivory2, 0, 'xz');
    cylY(core, 0, 0, -0.06 * sc, 0.22 * sc, 0.44 * sc, 0.48 * sc, 14, ivory, { open: true, smooth: true });
    // 결정 버팀대
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2 + 0.2;
      octa(core, Math.cos(a) * 0.52 * sc, 0.22 * sc, Math.sin(a) * 0.52 * sc, 0.06 * sc, i % 2 ? cyan : cyanH, 0.5);
    }
    // 우아한 도킹 알cove
    core.emBox(0.85 * sc, 0, 0, 0.32 * sc, 0.14 * sc, 0.20 * sc, ivory2, 0);
    core.emBox(1.08 * sc, 0, 0, 0.08 * sc, 0.10 * sc, 0.14 * sc, bronzeD, 0);
    core.emBox(1.16 * sc, 0, 0, 0.03 * sc, 0.07 * sc, 0.09 * sc, cyan, 0.7);
    core.light(1.22 * sc, 0, 0, 0.16 * sc);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      core.port(Math.cos(a) * 0.48 * sc, 0.1 * sc, Math.sin(a) * 0.48 * sc, 1.4 * sc);
    }
    const RR = (size === 3 ? 1.65 : 1.42) * sc;
    torusArc(ring, RR, 0.05 * sc, 0, Math.PI * 2, 28, 8, ivory, 0, 'xz');
    torusArc(ring, RR, 0.02 * sc, 0, Math.PI * 2, 24, 6, bronze, 0.12, 'xz');
    const n = size === 3 ? 8 : 6;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      octa(ring, Math.cos(a) * RR, 0.08 * sc, Math.sin(a) * RR, 0.055 * sc, cyan, 0.55);
      ring.light(Math.cos(a) * RR, 0.1 * sc, Math.sin(a) * RR, 0.08 * sc);
    }
    if (size === 3) torusArc(ring, 0.95 * sc, 0.035 * sc, 0, Math.PI * 2, 20, 6, ivory2, 0, 'xz');
    return { core: packMesh(core), ring: packMesh(ring), tint: [1.05, 1.0, 0.94], key: size + ':' + fac + ':crystal' };
  }
  function buildStForge(size, fac) {
    const sc = size === 1 ? 0.78 : size === 3 ? 1.18 : 1;
    const core = new Mesh(), ring = new Mesh();
    const steel = hex('#6a7178'), steel2 = hex('#4a5158'), rust = hex('#6a4a38'), dark = hex('#2a2c30');
    const amber = hex('#d49a48'), haz = hex('#c9a24a'), blk = hex('#1a1c1e');
    // 각진 중심 탑
    core.emBox(0, 0.2 * sc, 0, 0.28 * sc, 1.15 * sc, 0.28 * sc, steel, 0);
    core.emBox(0, 1.4 * sc, 0, 0.18 * sc, 0.22 * sc, 0.18 * sc, steel2, 0);
    core.emBox(0, 1.7 * sc, 0, 0.08 * sc, 0.16 * sc, 0.08 * sc, dark, 0);
    core.emBox(0, 1.88 * sc, 0, 0.04 * sc, 0.04 * sc, 0.04 * sc, amber, 0.7);
    core.light(0, 1.92 * sc, 0, 0.16 * sc);
    // 블록 몸체
    core.emBox(0, -0.05 * sc, 0, 0.72 * sc, 0.28 * sc, 0.55 * sc, steel2, 0);
    core.emBox(0, -0.45 * sc, 0, 0.55 * sc, 0.18 * sc, 0.45 * sc, rust, 0);
    // 경고 줄무늬
    for (let i = 0; i < 6; i++) {
      const z = -0.4 * sc + i * 0.16 * sc;
      core.emBox(0.72 * sc, 0.08 * sc, z, 0.02 * sc, 0.06 * sc, 0.06 * sc, i % 2 ? haz : blk, i % 2 ? 0.15 : 0);
    }
    // 리벳
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      core.emBox(Math.cos(a) * 0.70 * sc, 0.18 * sc, Math.sin(a) * 0.52 * sc, 0.03 * sc, 0.025 * sc, 0.03 * sc, dark, 0);
    }
    // 두꺼운 도킹 베이
    core.emBox(0.95 * sc, 0, 0, 0.40 * sc, 0.22 * sc, 0.30 * sc, steel, 0);
    core.emBox(1.22 * sc, 0, 0, 0.12 * sc, 0.16 * sc, 0.22 * sc, dark, 0);
    core.emBox(1.34 * sc, 0, 0, 0.03 * sc, 0.12 * sc, 0.16 * sc, amber, 0.75);
    core.light(1.40 * sc, 0, 0, 0.2 * sc);
    core.emBox(0.95 * sc, 0.24 * sc, 0, 0.36 * sc, 0.025 * sc, 0.28 * sc, haz, 0.1);
    // 굴뚝
    core.emBox(-0.35 * sc, 0.7 * sc, 0.25 * sc, 0.08 * sc, 0.4 * sc, 0.08 * sc, rust, 0);
    core.emBox(-0.35 * sc, 1.1 * sc, 0.25 * sc, 0.05 * sc, 0.04 * sc, 0.05 * sc, amber, 0.4);
    const RR = (size === 3 ? 1.7 : 1.48) * sc;
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, a2 = (i + 1) / n * Math.PI * 2;
      const mx = (Math.cos(a) + Math.cos(a2)) * 0.5 * RR, mz = (Math.sin(a) + Math.sin(a2)) * 0.5 * RR;
      ring.emBox(mx, 0, mz, 0.16 * sc, 0.08 * sc, 0.16 * sc, i % 2 ? steel : steel2, 0);
      if (i % 4 === 0) {
        ring.emBox(Math.cos(a) * RR, 0.1 * sc, Math.sin(a) * RR, 0.06 * sc, 0.04 * sc, 0.06 * sc, amber, 0.5);
        ring.light(Math.cos(a) * RR, 0.12 * sc, Math.sin(a) * RR, 0.09 * sc);
      }
      if (i % 2 === 0) ring.emBox(Math.cos(a) * RR, -0.08 * sc, Math.sin(a) * RR, 0.05 * sc, 0.02 * sc, 0.05 * sc, i % 4 === 0 ? haz : blk, 0);
    }
    if (size === 3) {
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * Math.PI * 2;
        ring.emBox(Math.cos(a) * 1.0 * sc, -0.15 * sc, Math.sin(a) * 1.0 * sc, 0.1 * sc, 0.05 * sc, 0.1 * sc, rust, 0);
      }
    }
    return { core: packMesh(core), ring: packMesh(ring), tint: [1.0, 0.98, 0.94], key: size + ':' + fac + ':forge' };
  }
  function buildStVeil(size, fac) {
    const sc = size === 1 ? 0.78 : size === 3 ? 1.18 : 1;
    const core = new Mesh(), ring = new Mesh();
    const flesh = hex('#6a3a48'), flesh2 = hex('#4a2a38'), chitin = hex('#3a2430'), vein = hex('#8a4060');
    const glow = hex('#c06090'), glowH = hex('#e8a0c0');
    cylY(core, 0, 0, -1.0 * sc, 1.55 * sc, 0.26 * sc, 0.09 * sc, 12, flesh, { smooth: true, cap0: chitin, cap1: vein, em1: 0.25 });
    cylY(core, 0, 0, 1.45 * sc, 1.95 * sc, 0.08 * sc, 0.04 * sc, 8, chitin, { cap1: glow, em1: 0.55, smooth: true });
    core.light(0, 1.95 * sc, 0, 0.16 * sc);
    // 유기 몸통
    cylY(core, 0, 0, -0.2 * sc, 0.35 * sc, 0.58 * sc, 0.42 * sc, 12, flesh2, { smooth: true, open: true });
    cylY(core, 0, 0, -0.55 * sc, -0.15 * sc, 0.40 * sc, 0.55 * sc, 12, flesh, { smooth: true, open: true });
    // 결절
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + 0.15;
      octa(core, Math.cos(a) * 0.48 * sc, 0.15 * sc, Math.sin(a) * 0.48 * sc, 0.07 * sc, i % 2 ? glow : vein, 0.45);
    }
    // 찢어진 듯한 입구
    cylY(core, 0.7 * sc, 0, -0.12 * sc, 0.12 * sc, 0.16 * sc, 0.12 * sc, 8, chitin, { open: true, smooth: true });
    core.emBox(1.0 * sc, 0, 0, 0.16 * sc, 0.10 * sc, 0.14 * sc, chitin, 0);
    core.emBox(1.14 * sc, 0, 0, 0.04 * sc, 0.07 * sc, 0.08 * sc, glow, 0.7);
    core.light(1.18 * sc, 0, 0, 0.16 * sc);
    const RR = (size === 3 ? 1.6 : 1.38) * sc;
    const rFn = (t) => (0.07 + 0.035 * Math.sin(t * Math.PI * 6)) * sc;
    torusArc(ring, RR, rFn, 0, Math.PI * 2, 24, 8, flesh, 0, 'xz');
    torusArc(ring, RR * 0.98, 0.025 * sc, 0, Math.PI * 2, 20, 6, vein, 0.15, 'xz');
    const n = size === 3 ? 8 : 6;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      octa(ring, Math.cos(a) * RR, 0.06 * sc, Math.sin(a) * RR, 0.06 * sc, glowH, 0.5);
      ring.light(Math.cos(a) * RR, 0.08 * sc, Math.sin(a) * RR, 0.08 * sc);
    }
    if (size === 3) {
      const r2 = (t) => (0.04 + 0.02 * Math.sin(t * Math.PI * 5)) * sc;
      torusArc(ring, 0.95 * sc, r2, 0, Math.PI * 2, 18, 6, flesh2, 0, 'xz');
    }
    return { core: packMesh(core), ring: packMesh(ring), tint: [1.02, 0.92, 1.04], key: size + ':' + fac + ':veil' };
  }
  function gateMeshes(style) {
    style = style || 'frontier';
    if (style !== 'crystal' && style !== 'forge' && style !== 'veil') style = 'frontier';
    if (gateCache[style]) return gateCache[style];
    const built = style === 'crystal' ? buildGtCrystal() : style === 'forge' ? buildGtForge() : style === 'veil' ? buildGtVeil() : buildGtFrontier();
    return (gateCache[style] = built);
  }
  function buildGtFrontier() {
    const ivory = hex('#d6cfc4'), ivory2 = hex('#c4b8a8'), bronze = hex('#c49652'), bronzeD = hex('#6a5240');
    const cyan = hex('#8ec8dc'), cyanD = hex('#3a6a80'), cyanH = hex('#d0eef6');
    const body = new Mesh(), field = new Mesh();
    const R = 1.18, deg = Math.PI / 180;
    const armR = (t) => 0.095 + 0.07 * Math.sin(t * Math.PI);
    torusArc(body, R, armR, 18 * deg, 162 * deg, 18, 8, ivory, 0, 'xy');
    torusArc(body, R, armR, 198 * deg, 342 * deg, 18, 8, ivory, 0, 'xy');
    const railR = (t) => 0.036 + 0.02 * Math.sin(t * Math.PI);
    torusArc(body, R * 0.90, railR, 20 * deg, 160 * deg, 16, 6, bronze, 0.08, 'xy');
    torusArc(body, R * 0.90, railR, 200 * deg, 340 * deg, 16, 6, bronze, 0.08, 'xy');
    [[40, 70], [110, 140], [220, 250], [290, 320]].forEach(([a, b], i) => {
      torusArc(body, R * 1.22, 0.04, a * deg, b * deg, 8, 6, i % 2 ? ivory2 : ivory, 0, 'xy');
    });
    for (let i = 0; i < 6; i++) {
      const a = (i + 0.5) / 6 * Math.PI * 2, rr = R * 1.34;
      body.emBox(Math.cos(a) * rr, Math.sin(a) * rr, 0, 0.06, 0.045, 0.035, bronzeD, 0);
    }
    [18, 162, 198, 342, 90, 270].forEach((d, i) => {
      const a = d * deg, s = i < 4 ? 0.075 : 0.095;
      octa(body, Math.cos(a) * R, Math.sin(a) * R, 0, s, i < 4 ? cyan : cyanH, i < 4 ? 0.55 : 0.7);
    });
    torusArc(body, R, 0.018, 30 * deg, 150 * deg, 14, 5, bronze, 0.12, 'xy');
    torusArc(body, R, 0.018, 210 * deg, 330 * deg, 14, 5, bronze, 0.12, 'xy');
    discXY(field, R * 0.72, 20, cyanD, 0.28, 0);
    discXY(field, R * 0.42, 16, cyan, 0.42, 0);
    discXY(field, R * 0.16, 12, cyanH, 0.55, 0);
    torusArc(field, R * 0.78, 0.018, 0, Math.PI * 2, 20, 6, cyan, 0.4, 'xy');
    torusArc(field, R * 0.52, 0.012, 0, Math.PI * 2, 16, 5, cyanH, 0.5, 'xy');
    field.light(0, 0, 0, 0.55);
    return { body: packMesh(body), field: packMesh(field), tint: [1.02, 0.99, 0.96] };
  }
  function buildGtCrystal() {
    // 쓸려 나가는 날개형 팔 — 닫힌 고리가 아니라 양옆에서 넓게 휘어 나감
    const ivory = hex('#e2d8c8'), ivory2 = hex('#c8b8a0'), bronze = hex('#c49652'), bronzeD = hex('#6a5240');
    const cyan = hex('#8ec8dc'), cyanD = hex('#3a6a80'), cyanH = hex('#d8f2f8');
    const body = new Mesh(), field = new Mesh();
    const deg = Math.PI / 180;
    // 안쪽 초승달 (문 가장자리)
    const inner = (t) => 0.08 + 0.05 * Math.sin(t * Math.PI);
    torusArc(body, 1.02, inner, 28 * deg, 152 * deg, 20, 8, ivory, 0, 'xy');
    torusArc(body, 1.02, inner, 208 * deg, 332 * deg, 20, 8, ivory, 0, 'xy');
    // 바깥으로 크게 쓸리는 날개
    const wing = (t) => 0.07 + 0.09 * Math.sin(t * Math.PI);
    torusArc(body, 1.48, wing, 38 * deg, 142 * deg, 22, 8, ivory, 0, 'xy');
    torusArc(body, 1.48, wing, 218 * deg, 322 * deg, 22, 8, ivory, 0, 'xy');
    // 더 바깥의 얇은 부유 날개 끝
    const tip = (t) => 0.04 + 0.05 * Math.sin(t * Math.PI);
    torusArc(body, 1.82, tip, 55 * deg, 125 * deg, 16, 6, ivory2, 0, 'xy');
    torusArc(body, 1.82, tip, 235 * deg, 305 * deg, 16, 6, ivory2, 0, 'xy');
    // 청동 리브
    torusArc(body, 1.02, 0.02, 32 * deg, 148 * deg, 16, 5, bronze, 0.12, 'xy');
    torusArc(body, 1.48, 0.018, 42 * deg, 138 * deg, 16, 5, bronze, 0.1, 'xy');
    torusArc(body, 1.02, 0.02, 212 * deg, 328 * deg, 16, 5, bronze, 0.12, 'xy');
    torusArc(body, 1.48, 0.018, 222 * deg, 318 * deg, 16, 5, bronze, 0.1, 'xy');
    // 날개 끝·어깨 결정
    const crystals = [
      [28, 1.02, 0.08], [152, 1.02, 0.08], [208, 1.02, 0.08], [332, 1.02, 0.08],
      [90, 1.48, 0.1], [270, 1.48, 0.1],
      [55, 1.82, 0.07], [125, 1.82, 0.07], [235, 1.82, 0.07], [305, 1.82, 0.07],
    ];
    crystals.forEach(([d, rr, s], i) => {
      const a = d * deg;
      octa(body, Math.cos(a) * rr, Math.sin(a) * rr, 0, s, i < 4 ? cyan : cyanH, i < 4 ? 0.5 : 0.7);
    });
    // 어깨 부유 판
    [[70, 85, 1.62], [95, 110, 1.62], [250, 265, 1.62], [275, 290, 1.62]].forEach(([a, b, rr]) => {
      torusArc(body, rr, 0.032, a * deg, b * deg, 6, 5, bronzeD, 0, 'xy');
    });
    discXY(field, 0.78, 22, cyanD, 0.28, 0);
    discXY(field, 0.46, 16, cyan, 0.45, 0);
    discXY(field, 0.16, 12, cyanH, 0.58, 0);
    torusArc(field, 0.86, 0.016, 0, Math.PI * 2, 22, 6, cyan, 0.4, 'xy');
    field.light(0, 0, 0, 0.6);
    return { body: packMesh(body), field: packMesh(field), tint: [1.06, 1.01, 0.94] };
  }
  function buildGtForge() {
    const steel = hex('#6a7178'), steel2 = hex('#4a5158'), rust = hex('#6a4a38'), dark = hex('#222428');
    const amber = hex('#d49a48'), haz = hex('#c9a24a'), blk = hex('#151618'), cyan = hex('#7a9aaa'), cyanD = hex('#3a4a58'), cyanH = hex('#c8d8e0');
    const body = new Mesh(), field = new Mesh();
    // 각진 사각 틀 (위·아래·옆 들보)
    const W = 1.15, H = 1.05, T = 0.11;
    body.emBox(0, H, 0, W + T, T, T, steel, 0);
    body.emBox(0, -H, 0, W + T, T, T, steel, 0);
    body.emBox(W, 0, 0, T, H, T, steel2, 0);
    body.emBox(-W, 0, 0, T, H, T, steel2, 0);
    // 모서리 보강
    [[W, H], [W, -H], [-W, H], [-W, -H]].forEach(([x, y]) => {
      body.emBox(x, y, 0, 0.16, 0.16, 0.12, rust, 0);
      body.emBox(x, y, 0.08, 0.05, 0.05, 0.04, amber, 0.45);
    });
    // 경고 줄
    for (let i = 0; i < 7; i++) {
      body.emBox(-W + i * 0.38, H, 0.08, 0.12, 0.03, 0.03, i % 2 ? haz : blk, i % 2 ? 0.2 : 0);
      body.emBox(-W + i * 0.38, -H, 0.08, 0.12, 0.03, 0.03, i % 2 ? blk : haz, i % 2 ? 0 : 0.2);
    }
    // 옆 타워
    body.emBox(W + 0.22, 0.35, 0, 0.12, 0.35, 0.12, steel2, 0);
    body.emBox(-(W + 0.22), -0.25, 0, 0.12, 0.35, 0.12, steel2, 0);
    body.emBox(W + 0.22, 0.7, 0, 0.05, 0.05, 0.05, amber, 0.6);
    body.light(W + 0.22, 0.74, 0, 0.14);
    body.emBox(-(W + 0.22), 0.12, 0, 0.05, 0.05, 0.05, amber, 0.5);
    discXY(field, 0.72, 16, cyanD, 0.25, 0);
    discXY(field, 0.38, 12, cyan, 0.4, 0);
    discXY(field, 0.14, 10, cyanH, 0.5, 0);
    field.light(0, 0, 0, 0.45);
    return { body: packMesh(body), field: packMesh(field), tint: [0.98, 0.98, 1.0] };
  }
  function buildGtVeil() {
    const flesh = hex('#6a3a48'), flesh2 = hex('#4a2a38'), chitin = hex('#3a2430'), vein = hex('#8a4060');
    const glow = hex('#c06090'), glowH = hex('#e8a0c0'), deep = hex('#3a1830');
    const body = new Mesh(), field = new Mesh();
    const deg = Math.PI / 180;
    const rib = (t) => 0.10 + 0.07 * Math.sin(t * Math.PI * 3);
    torusArc(body, 1.15, rib, 22 * deg, 158 * deg, 20, 8, flesh, 0, 'xy');
    torusArc(body, 1.15, rib, 202 * deg, 338 * deg, 20, 8, flesh, 0, 'xy');
    const inner = (t) => 0.05 + 0.03 * Math.sin(t * Math.PI * 4);
    torusArc(body, 0.98, inner, 24 * deg, 156 * deg, 16, 6, vein, 0.15, 'xy');
    torusArc(body, 0.98, inner, 204 * deg, 336 * deg, 16, 6, vein, 0.15, 'xy');
    // 가시·결절
    [30, 90, 150, 210, 270, 330].forEach((d, i) => {
      const a = d * deg, rr = 1.15;
      octa(body, Math.cos(a) * rr, Math.sin(a) * rr, 0, i % 2 ? 0.09 : 0.07, i % 2 ? glowH : glow, 0.55);
    });
    // 바깥 힘줄
    torusArc(body, 1.38, 0.035, 50 * deg, 130 * deg, 12, 5, chitin, 0, 'xy');
    torusArc(body, 1.38, 0.035, 230 * deg, 310 * deg, 12, 5, chitin, 0, 'xy');
    discXY(field, 0.78, 20, deep, 0.32, 0);
    discXY(field, 0.44, 14, glow, 0.42, 0);
    discXY(field, 0.16, 10, glowH, 0.55, 0);
    torusArc(field, 0.82, 0.02, 0, Math.PI * 2, 18, 5, vein, 0.4, 'xy');
    field.light(0, 0, 0, 0.55);
    return { body: packMesh(body), field: packMesh(field), tint: [1.04, 0.92, 1.02] };
  }

    function liveUploadMd(key, md) {
    if (L3.buf[key]) return L3.buf[key];
    const gl = L3.gl, m = md.m;
    const mk = (arr) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); return b; };
    const gp = [], gr = [], gk = []; (m.glow || []).forEach(g => { gp.push(g[0], g[1], g[2]); gr.push(g[3]); gk.push(g[4] ? 1 : 0); });
    return (L3.buf[key] = { p: mk(m.p), n: mk(m.n), c: mk(m.c), e: mk(m.e), gp: gp.length ? mk(gp) : null, gr: gr.length ? mk(gr) : null, gk: gk.length ? mk(gk) : null, count: m.p.length / 3, gcount: (m.glow || []).length, R: md.R });
  }
  function orbitMx(dist, camPitch, camYaw, spinY) {
    const pitch = camPitch == null ? Math.PI / 2 : camPitch;
    const cyaw = camYaw || 0;
    const ct = Math.cos(pitch), st = Math.sin(pitch);
    const sf = Math.sin(cyaw), cf = Math.cos(cyaw);
    const ex = dist * ct * sf, ey = dist * ct * cf, ez = dist * st;
    const upx = st * sf, upy = st * cf, upz = -ct;
    const world = M4.mul(M4.rz(Math.PI / 2), M4.mul(M4.rx(Math.PI / 2), spinY ? M4.ry(spinY) : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]));
    return M4.mul(M4.lookAt(ex, ey, ez, 0, 0, 0, upx, upy, upz), world);
  }
  const SC = { cv: null, ctx: null, key: '' };
  function blitStruct(c, x, y, src, size, alpha, after, opts) {
    c.save(); c.translate(x, y); c.globalAlpha = alpha; c.scale(1, -1);
    c.drawImage(src, -size / 2, -size / 2, size, size);
    c.restore();
    if (after) after(c, x, y, size, opts);
  }
  function drawStruct(c, x, y, parts, opts) {
    opts = opts || {};
    if (!liveInit()) return false;
    const gl = L3.gl; if (!gl) return false;
    const size = opts.size || 64, alpha = opts.alpha == null ? 1 : opts.alpha;
    const lang = opts.lightAng == null ? -0.7 : opts.lightAng;
    const tint = opts.tint || [1, 1, 1];
    const mobile = typeof window !== 'undefined' && window.innerWidth <= 820;
    const cap = mobile ? 256 : 512;
    const res = Math.max(mobile ? 128 : 160, Math.min(cap, Math.round((opts.res || size * 1.35) / 32) * 32));
    const qYaw = Math.round((opts.camYaw || 0) * 48);
    const qPitch = Math.round((opts.camPitch == null ? 1.57 : opts.camPitch) * 48);
    const qSpin = parts.reduce((s, p) => s + Math.round((p.spinY || 0) * 24), 0);
    const qTint = parts.map(p => (p.tint || tint).map(v => Math.round(v * 20)).join(',')).join('|');
    const cacheKey = parts.map(p => p.key).join('+') + ':' + res + ':' + qYaw + ':' + qPitch + ':' + qSpin + ':' + qTint;
    const sliced = !!opts.slice;
    if (!sliced && SC.cv && SC.key === cacheKey) {
      blitStruct(c, x, y, SC.cv, size, alpha, opts.after, opts);
      return true;
    }
    if (L3.cv.width !== res) { L3.cv.width = L3.cv.height = res; }
    gl.viewport(0, 0, res, res); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const fov = 0.54;
    let maxR = 0.8;
    const uploaded = parts.map((p, i) => { const u = liveUploadMd(p.key, p.md); maxR = Math.max(maxR, u.R); return u; });
    const dist = (maxR / Math.sin(fov / 2)) * (opts.distK || 1.28);
    const P = M4.persp(fov, 1, 0.05, 50);
    // 깊이 자르기: 카메라 앞뒤 거리(세계 m, +가 먼 쪽)로 [far, near) 구간의 조각만 그림 → 사이에 함선을 끼워 넣을 수 있음
    let sLo = 0, sHi = 0;
    if (sliced) {
      const um = (2 * dist * Math.tan(fov / 2) / size) * (opts.pxScale || 1); // 세계 1m 당 모델 단위
      sLo = opts.slice.far == null ? -1e5 : -dist - opts.slice.far * um;
      sHi = opts.slice.near == null ? 1e5 : -dist - opts.slice.near * um;
      if (!(sHi > sLo)) sHi = sLo + 1e-4;
    }
    const attrB = (pr, name, buf, sizeN) => { const l = gl.getAttribLocation(pr, name); if (l < 0) return; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, sizeN, gl.FLOAT, false, 0, 0); };
    const el = 0.55;
    const key = [Math.cos(lang) * 0.9, -Math.sin(lang) * 0.9, el];
    const fill = [-Math.cos(lang) * 0.35, Math.sin(lang) * 0.2, 0.4];
    const rimc = [0.42, 0.6, 0.88];
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    parts.forEach((p, i) => {
      const u = uploaded[i];
      const Mx = orbitMx(dist, opts.camPitch, opts.camYaw, p.spinY || 0);
      gl.useProgram(L3.P1); attrB(L3.P1, 'p', u.p, 3); attrB(L3.P1, 'n', u.n, 3); attrB(L3.P1, 'c', u.c, 3); attrB(L3.P1, 'e', u.e, 1);
      L3.uM.set(Mx); L3.uP.set(P);
      gl.uniformMatrix4fv(gl.getUniformLocation(L3.P1, 'M'), false, L3.uM);
      gl.uniformMatrix4fv(gl.getUniformLocation(L3.P1, 'P'), false, L3.uP);
      L3.uKey.set(key); L3.uFill.set(fill); L3.uRim.set(rimc); L3.uTint.set(p.tint || tint);
      gl.uniform3fv(gl.getUniformLocation(L3.P1, 'uKey'), L3.uKey);
      gl.uniform3fv(gl.getUniformLocation(L3.P1, 'uFill'), L3.uFill);
      gl.uniform3fv(gl.getUniformLocation(L3.P1, 'uRim'), L3.uRim);
      gl.uniform3fv(gl.getUniformLocation(L3.P1, 'uTint'), L3.uTint);
      const uf = gl.getUniformLocation(L3.P1, 'uFog'); if (uf) gl.uniform1f(uf, 0);
      const us1 = gl.getUniformLocation(L3.P1, 'uSlice'); if (us1) gl.uniform2f(us1, sLo, sHi);
      gl.disable(gl.BLEND); gl.depthMask(true);
      gl.drawArrays(gl.TRIANGLES, 0, u.count);
      if (u.gcount && u.gp) {
        gl.useProgram(L3.P2); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
        attrB(L3.P2, 'p', u.gp, 3); attrB(L3.P2, 'r', u.gr, 1); attrB(L3.P2, 'k', u.gk, 1);
        gl.uniformMatrix4fv(gl.getUniformLocation(L3.P2, 'M'), false, L3.uM);
        gl.uniformMatrix4fv(gl.getUniformLocation(L3.P2, 'P'), false, L3.uP);
        gl.uniform1f(gl.getUniformLocation(L3.P2, 'S'), res * 7.5); gl.uniform1f(gl.getUniformLocation(L3.P2, 'T'), opts.t || 0);
        const us2 = gl.getUniformLocation(L3.P2, 'uSlice'); if (us2) gl.uniform2f(us2, sLo, sHi);
        gl.drawArrays(gl.POINTS, 0, u.gcount); gl.depthMask(true);
        if (us2) gl.uniform2f(us2, 0, 0);
      }
    });
    { const us1 = gl.getUniformLocation(L3.P1, 'uSlice'); if (us1) { gl.useProgram(L3.P1); gl.uniform2f(us1, 0, 0); } }
    if (sliced) { blitStruct(c, x, y, L3.cv, size, alpha, opts.noAfter ? null : opts.after, opts); return true; }
    if (!SC.cv) { SC.cv = (typeof document !== 'undefined') ? document.createElement('canvas') : L3.cv; SC.ctx = SC.cv.getContext && SC.cv.getContext('2d'); }
    if (SC.cv && SC.cv.width !== res) { SC.cv.width = SC.cv.height = res; if (SC.ctx) SC.ctx = SC.cv.getContext('2d'); }
    if (SC.ctx) { SC.ctx.clearRect(0, 0, res, res); SC.ctx.drawImage(L3.cv, 0, 0); SC.key = cacheKey; }
    blitStruct(c, x, y, L3.cv, size, alpha, opts.after, opts);
    return true;
  }
  function reduced3d() { try { return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function drawStation3D(c, x, y, opts) {
    opts = opts || {};
    const st = stationMeshes(opts.scale || 2, opts.faction || 'aurel', opts.style || 'frontier');
    const spin = reduced3d() ? 0 : (opts.t || 0) * 0.18;
    const door = opts.door || 0;
    return drawStruct(c, x, y, [
      { key: 'stC:' + st.key, md: st.core, spinY: 0, tint: st.tint },
      { key: 'stR:' + st.key, md: st.ring, spinY: spin, tint: st.tint },
    ], Object.assign({}, opts, { tint: st.tint, after: door > 0.05 ? (ctx, px, py, sz) => {
      ctx.save(); ctx.translate(px, py); ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(sz * 0.12, 0, 0, sz * 0.12, 0, sz * 0.22);
      g.addColorStop(0, `rgba(255,200,130,${0.45 * door})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sz * 0.12, 0, sz * 0.22, 0, 7); ctx.fill(); ctx.restore();
    } : null }));
  }
  function drawGate3D(c, x, y, opts) {
    opts = opts || {};
    const g = gateMeshes(opts.style || 'frontier');
    const reduce = reduced3d();
    return drawStruct(c, x, y, [
      { key: 'gtB:' + (opts.style || 'frontier'), md: g.body, spinY: 0, tint: g.tint },
      { key: 'gtF:' + (opts.style || 'frontier'), md: g.field, spinY: 0, tint: [1.02, 1.04, 1.08] },
    ], Object.assign({}, opts, { tint: g.tint, after: (ctx, px, py, sz, o) => {
      // 정면일수록 문 빛무리를 조금 더. 옆에서 보면 가늘게.
      const pitch = o.camPitch == null ? Math.PI / 2 : o.camPitch;
      const yaw = o.camYaw || 0;
      // 문 법선은 모델 +Z → 세계 +X(yaw=0 변환). 카메라 전방과 내적.
      const ct = Math.cos(pitch), st = Math.sin(pitch);
      const fx = -ct * Math.sin(yaw), fy = -ct * Math.cos(yaw), fz = -st;
      // 세계 +X
      const face = Math.abs(fx); // 0..1, 옆이면 0에 가깝고 수평 정면이면 큼. 위에서 보면 ct=0.
      const k = Math.max(0.15, face * 0.75 + (1 - st) * 0.2);
      const flux = o.flux || 0;
      const a = (reduce ? 0.16 : 0.14 + 0.10 * Math.sin((o.t || 0) * 2.1)) * (0.55 + k) * (1 + 1.6 * flux);
      ctx.save(); ctx.translate(px, py); ctx.globalCompositeOperation = 'lighter';
      const rx = sz * (0.16 + 0.16 * k + 0.18 * flux), ry = sz * (0.20 + 0.22 * flux);
      const grd = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(rx, ry));
      if (flux > 0.08) {
        grd.addColorStop(0, `rgba(255,252,245,${Math.min(0.95, a * 0.7 + 0.35 * flux)})`);
        grd.addColorStop(0.22, `rgba(240,210,90,${0.28 * flux})`);
        grd.addColorStop(0.45, `rgba(70,160,255,${0.22 * flux})`);
        grd.addColorStop(0.7, `rgba(160,80,230,${0.14 * flux})`);
        grd.addColorStop(1, 'rgba(0,0,0,0)');
      } else {
        grd.addColorStop(0, `rgba(210,240,255,${Math.min(0.95, a * 0.85)})`);
        grd.addColorStop(0.45, `rgba(80,160,190,${a * 0.35})`);
        grd.addColorStop(1, 'rgba(0,0,0,0)');
      }
      ctx.fillStyle = grd; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, 7); ctx.fill();
      ctx.restore();
    } }));
  }

  // 화면의 자리(host)에 3D 보기를 붙임 — 화면을 다시 그려도 같은 캔버스를 다시 붙여서 WebGL을 새로 만들지 않음

  // ---------- 도킹 연출: 격납고 안으로 들어오는 함선 (고정 카메라, 각도만 회전) ----------
  const VS_SKY = `attribute vec2 a;varying vec2 vU;void main(){vU=a*0.5+0.5;gl_Position=vec4(a,0.999,1.0);}`;
  const FS_SKY = `precision mediump float;varying vec2 vU;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){
  vec2 uv=vU; vec3 col=vec3(0.01,0.014,0.035);
  float n=0.5+0.5*sin(uv.x*3.8+0.4)*sin(uv.y*2.6);
  n+=0.35*sin(uv.x*8.5-1.1)*sin(uv.y*5.5+0.6);
  col+=vec3(0.14,0.05,0.2)*smoothstep(0.45,0.98,n)*0.55;
  col+=vec3(0.03,0.08,0.18)*smoothstep(0.35,0.9,1.0-n)*0.4;
  col+=vec3(0.1,0.05,0.03)*smoothstep(0.6,1.0,n*uv.y)*0.2;
  vec2 pc=uv-vec2(0.80,0.60); float pr=length(pc);
  col+=vec3(0.28,0.16,0.10)*smoothstep(0.13,0.08,pr)*0.85;
  col+=vec3(0.12,0.06,0.04)*smoothstep(0.24,0.10,pr)*0.45;
  vec2 g=floor(uv*230.0); float s=h(g);
  if(s>0.984){ float d=length(fract(uv*230.0)-0.5); col+=vec3(0.95,0.97,1.0)*smoothstep(0.42,0.0,d)*((s-0.984)/0.016); }
  gl_FragColor=vec4(col,1.0);
}`;
  const FS_SHAFT = `precision mediump float;varying vec3 vC;varying float vE;void main(){float a=vE*0.045;gl_FragColor=vec4(vC*a,a);}`;
  const C3 = { ok: null, cv: null, gl: null, bay: null, P1: null, P2: null, buf: {}, uM: new Float32Array(16), uP: new Float32Array(16), uKey: new Float32Array(3), uFill: new Float32Array(3), uRim: new Float32Array(3), uTint: new Float32Array([1, 1, 1]) };
  function cineInit() {
    if (C3.ok !== null) return C3.ok;
    if (typeof document === 'undefined' || (typeof window !== 'undefined' && window.__no3d)) { C3.ok = false; return false; }
    const cv = C3.cv = document.createElement('canvas'); cv.width = 960; cv.height = 400;
    let gl = null; try { gl = cv.getContext('webgl', { antialias: true, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: true }) || cv.getContext('experimental-webgl'); } catch (e) { gl = null; }
    if (!gl) { C3.ok = false; return false; }
    try {
      C3.P1 = prog(gl, VS, FS_LIVE); C3.P2 = prog(gl, GVS, GFS);
      C3.PSK = prog(gl, VS_SKY, FS_SKY); C3.PSH = prog(gl, VS, FS_SHAFT);
      const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); C3.skyQ = qb;
    } catch (e) { C3.ok = false; return false; }
    C3.gl = gl; C3.ok = true; return true;
  }
  function bufOf(m) {
    const gl = C3.gl;
    const mk = (arr) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); return b; };
    const gp = [], gr = [], gk = []; (m.glow || []).forEach(g => { gp.push(g[0], g[1], g[2]); gr.push(g[3]); gk.push(g[4] ? 1 : 0); });
    return { p: mk(m.p), n: mk(m.n), c: mk(m.c), e: mk(m.e), gp: gp.length ? mk(gp) : null, gr: gr.length ? mk(gr) : null, gk: gk.length ? mk(gk) : null, count: m.p.length / 3, gcount: (m.glow || []).length };
  }
  function bayMesh() {
    if (C3.bay) return C3.bay;
    const m = new Mesh();
    const wall = hex('#0b0d12'), floor = hex('#07080b'), ceil = hex('#090b10'), rib = hex('#161c24'), stripe = hex('#6a5228'), trim = hex('#222830'), lit = hex('#f0e0b0');
    const slab = (x, y, z, sx, sy, sz, col, em) => { m.emBox(x, y, z, sx, sy, sz, col, em || 0); };
    slab(0, 0, 0, 11, 0.05, 5.2, floor, 0);
    slab(0, 4.45, 0, 11, 0.06, 5.2, ceil, 0);
    slab(0, 2.2, -5.2, 11, 2.25, 0.1, wall, 0);
    slab(0, 2.2, 5.2, 11, 2.25, 0.1, wall, 0);
    slab(9.25, 2.2, 0, 0.14, 2.25, 5.2, wall, 0);
    for (let i = -8; i <= 8; i += 2) {
      slab(i, 2.2, -5.05, 0.08, 2.2, 0.12, rib, 0);
      slab(i, 2.2, 5.05, 0.08, 2.2, 0.12, rib, 0);
      slab(i, 4.32, 0, 0.07, 0.1, 5.05, rib, 0);
      slab(i, 0.12, 0, 0.06, 0.08, 5.0, rib, 0);
    }
    for (let z = -3.5; z <= 3.5; z += 3.5) slab(0, 4.32, z, 11, 0.08, 0.08, rib, 0);
    slab(-9.0, 2.2, -3.45, 0.22, 2.25, 1.75, trim, 0);
    slab(-9.0, 2.2, 3.45, 0.22, 2.25, 1.75, trim, 0);
    slab(-9.0, 3.95, 0, 0.22, 0.5, 5.2, trim, 0);
    slab(-9.0, 0.22, 0, 0.22, 0.22, 5.2, trim, 0);
    slab(-8.85, 3.95, 0, 0.06, 0.06, 5.0, PAL.accent, 0.25);
    for (let i = -6; i < 7; i += 4) slab(i, 0.055, 0, 0.02, 0.006, 1.15, stripe, 0.12);
    slab(0, 0.055, 1.35, 7.5, 0.006, 0.012, stripe, 0.14);
    slab(0, 0.055, -1.35, 7.5, 0.006, 0.012, stripe, 0.14);
    const shaftLights = [];
    for (let i = -7; i <= 6; i += 2.2) { slab(i, 4.28, 0, 0.7, 0.04, 0.1, lit, 1); m.light(i, 4.12, 0, 0.4); shaftLights.push(i); }
    for (let i = -6; i <= 6; i += 3) { m.light(i, 3.5, -4.7, 0.2); m.light(i, 3.5, 4.7, 0.2); slab(i, 3.9, -5.0, 0.12, 0.35, 0.08, lit, 0.8); slab(i, 3.9, 5.0, 0.12, 0.35, 0.08, lit, 0.8); }
    for (let i = -5; i <= 5; i += 5) { slab(i, 1.3, -4.7, 0.22, 1.3, 0.28, rib, 0); slab(i, 1.3, 4.7, 0.22, 1.3, 0.28, rib, 0); }
    slab(7.2, 1.1, -4.5, 0.16, 0.9, 0.4, PAL.hull2, 0);
    m.emBox(7.2, 1.5, -4.25, 0.12, 0.25, 0.3, hex('#6a8a88'), 0.55);
    slab(7.4, 0.4, 3.6, 0.5, 0.4, 0.45, PAL.hull2, 0);
    m.emBox(9.1, 2.4, 0, 0.04, 0.35, 1.6, hex('#7aa0b8'), 0.45);
    C3.bay = bufOf(m);
    const door = (sign) => {
      const d = new Mesh();
      d.emBox(0, 0, 0, 0.09, 1.52, 1.58, hex('#2a3038'), 0);
      for (let k = -1.2; k <= 1.2; k += 0.6) d.emBox(0.01, 0, k, 0.1, 1.48, 0.04, hex('#12161c'), 0);
      for (let k = -1.05; k <= 1.05; k += 0.7) d.emBox(0.05, 0, k, 0.03, 1.2, 0.22, hex('#1c222a'), 0);
      d.emBox(0.06, 0, 0, 0.02, 1.35, 0.03, PAL.accent, 0.35);
      for (let k = -1; k <= 1; k++) d.emBox(0.07, k * 0.75, 0, 0.02, 0.06, 1.4, lit, 0.65);
      const o = bufOf(d); o.sign = sign; return o;
    };
    C3.doors = [door(-1), door(1)];
    const sh = new Mesh();
    const sc = hex('#f2e4b8');
    shaftLights.forEach((x) => {
      sh.emBox(x, 2.15, 0, 0.035, 2.05, 0.16, sc, 0.55);
      sh.emBox(x, 2.15, 0, 0.16, 2.05, 0.03, sc, 0.35);
    });
    C3.shafts = bufOf(sh);
    return C3.bay;
  }
  function cineUpload(type) {
    if (C3.buf[type]) return C3.buf[type];
    const md = model(type); const o = bufOf(md.m); o.R = md.R; return (C3.buf[type] = o);
  }
  function drawMesh(gl, buf, M, P, key, fill, rim, tint, t, fog) {
    const attrB = (p, name, bufb, sizeN) => { const l = gl.getAttribLocation(p, name); if (l < 0) return; gl.bindBuffer(gl.ARRAY_BUFFER, bufb); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, sizeN, gl.FLOAT, false, 0, 0); };
    C3.uM.set(M); C3.uP.set(P); C3.uKey.set(key); C3.uFill.set(fill); C3.uRim.set(rim); C3.uTint.set(tint || [1, 1, 1]);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(true);
    gl.useProgram(C3.P1); attrB(C3.P1, 'p', buf.p, 3); attrB(C3.P1, 'n', buf.n, 3); attrB(C3.P1, 'c', buf.c, 3); attrB(C3.P1, 'e', buf.e, 1);
    gl.uniformMatrix4fv(gl.getUniformLocation(C3.P1, 'M'), false, C3.uM);
    gl.uniformMatrix4fv(gl.getUniformLocation(C3.P1, 'P'), false, C3.uP);
    gl.uniform3fv(gl.getUniformLocation(C3.P1, 'uKey'), C3.uKey);
    gl.uniform3fv(gl.getUniformLocation(C3.P1, 'uFill'), C3.uFill);
    gl.uniform3fv(gl.getUniformLocation(C3.P1, 'uRim'), C3.uRim);
    gl.uniform3fv(gl.getUniformLocation(C3.P1, 'uTint'), C3.uTint);
    const uf = gl.getUniformLocation(C3.P1, 'uFog'); if (uf) gl.uniform1f(uf, fog == null ? 0.04 : fog);
    gl.drawArrays(gl.TRIANGLES, 0, buf.count);
    if (buf.gcount) {
      gl.useProgram(C3.P2); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
      attrB(C3.P2, 'p', buf.gp, 3); attrB(C3.P2, 'r', buf.gr, 1); attrB(C3.P2, 'k', buf.gk, 1);
      gl.uniformMatrix4fv(gl.getUniformLocation(C3.P2, 'M'), false, C3.uM);
      gl.uniformMatrix4fv(gl.getUniformLocation(C3.P2, 'P'), false, C3.uP);
      gl.uniform1f(gl.getUniformLocation(C3.P2, 'S'), C3.cv.height * 5.0); gl.uniform1f(gl.getUniformLocation(C3.P2, 'T'), t || 0);
      gl.drawArrays(gl.POINTS, 0, buf.gcount); gl.depthMask(true); gl.disable(gl.BLEND);
    }
  }
  // t=0..1. 카메라 위치는 고정, 함선 뱃머리를 따라 각도만 살짝 오른쪽으로.
  function drawDockCine(c, W, H, type, t) {
    if (!cineInit()) return false;
    const gl = C3.gl; bayMesh(); const ship = cineUpload(type || 'sprout'); if (!ship) return false;
    const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
    const door = ease((t - 0.02) / 0.2);
    const enter = ease((t - 0.14) / 0.7);
    const sx = -8.6 + 11.2 * enter, sy = Math.max(0.45, ship.R * 0.28), sz = 0;
    const scale = 1.35 / Math.max(1.15, ship.R);
    const ey = 2.15, eY = 1.42, ez = 3.25;
    const noseX = sx + 1.15, noseY = sy + 0.1, noseZ = sz;
    const lookX = -8.2 * (1 - enter) + noseX * enter, lookY = 1.15 * (1 - enter) + noseY * enter, lookZ = 0 * (1 - enter) + noseZ * enter;
    const Wgl = C3.cv.width, Hgl = C3.cv.height;
    gl.viewport(0, 0, Wgl, Hgl); gl.clearColor(0.01, 0.012, 0.03, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND);
    gl.useProgram(C3.PSK);
    const la = gl.getAttribLocation(C3.PSK, 'a'); gl.bindBuffer(gl.ARRAY_BUFFER, C3.skyQ); gl.enableVertexAttribArray(la); gl.vertexAttribPointer(la, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disableVertexAttribArray(la);
    const P = M4.persp(0.72, Wgl / Hgl, 0.15, 40);
    const Vw = M4.lookAt(ey, eY, ez, lookX, lookY, lookZ, 0, 1, 0);
    const key = [-0.85, 0.32, 0.12], fill = [0.08, 0.55, 0.04], rimc = [0.25, 0.32, 0.42];
    const ident = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const Mbay = M4.mul(Vw, ident);
    drawMesh(gl, C3.bay, Mbay, P, key, fill, rimc, [0.72, 0.7, 0.66], t * 5, 0.04);
    C3.doors.forEach(d => {
      const open = door * 2.6;
      const Md = M4.mul(Vw, M4.tr(-9.0, 1.7, d.sign * (1.55 + open)));
      drawMesh(gl, d, Md, P, key, fill, rimc, [1, 1, 1], t, 0.03);
    });
    const Ms = M4.mul(Vw, M4.mul(M4.tr(sx, sy, sz), M4.mul(M4.sc(scale), M4.ry(-Math.PI / 2))));
    drawMesh(gl, ship, Ms, P, [0.55, 0.45, 0.35], [-0.15, 0.55, -0.25], [0.45, 0.7, 1.0], [1, 1, 1], t * 8, 0.02);
    if (C3.shafts) {
      const attrB = (p, name, bufb, sizeN) => { const l = gl.getAttribLocation(p, name); if (l < 0) return; gl.bindBuffer(gl.ARRAY_BUFFER, bufb); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, sizeN, gl.FLOAT, false, 0, 0); };
      gl.useProgram(C3.PSH); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.enable(gl.DEPTH_TEST);
      attrB(C3.PSH, 'p', C3.shafts.p, 3); attrB(C3.PSH, 'n', C3.shafts.n, 3); attrB(C3.PSH, 'c', C3.shafts.c, 3); attrB(C3.PSH, 'e', C3.shafts.e, 1);
      gl.uniformMatrix4fv(gl.getUniformLocation(C3.PSH, 'M'), false, new Float32Array(Mbay));
      gl.uniformMatrix4fv(gl.getUniformLocation(C3.PSH, 'P'), false, new Float32Array(P));
      gl.drawArrays(gl.TRIANGLES, 0, C3.shafts.count);
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
    c.drawImage(C3.cv, 0, 0, W, H);
    return true;
  }

  G.Ship3D = {
    mount(host, type) { if (!host) return; initGL(); if (V.cv.parentNode !== host) host.appendChild(V.cv);
      if (type !== V.type) { V.type = type; if (V.ok) upload(type); V.zoom = 1; }
      host.classList.toggle('flat', !V.ok); if (!V.raf) { V.last = 0; V.raf = requestAnimationFrame(draw); } },
    pose(yaw, pitch, zoom) { if (yaw != null) V.yaw = yaw; if (pitch != null) V.pitch = pitch; if (zoom != null) V.zoom = zoom; V.vyaw = V.vpitch = 0; V.idleAt = 1e15; },
    info: () => ({ ok: V.ok, type: V.type, frames: V.frames, yaw: V.yaw, pitch: V.pitch, zoom: V.zoom, tris: V.type ? model(V.type).tris : 0, mounted: !!(V.cv && V.cv.isConnected) }),
    model, KIND, drawSprite, spriteSheet, enhanceFrame, drawLive, liveOk: () => liveInit(), drawDockCine, cineOk: () => cineInit(), BAKE_N, LIVE_S, drawStation: drawStation3D, drawGate: drawGate3D, stationMeshes, gateMeshes,
  };
})(typeof window !== 'undefined' ? window.G : globalThis.G);
