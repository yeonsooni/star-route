// ===== 성간 개척 일지 : 우주 화면 궤도 카메라 (게임은 평면, 그리기만 원근) =====
(function (G) {
  'use strict';
  const PITCH_MIN = 15 * Math.PI / 180;
  const PITCH_MAX = 90 * Math.PI / 180;
  const PITCH_DEFAULT = 62 * Math.PI / 180;

  function clampPitch(p) { return Math.max(PITCH_MIN, Math.min(PITCH_MAX, p)); }
  function wrapAngle(a) {
    a = (a + Math.PI) % (Math.PI * 2);
    if (a < 0) a += Math.PI * 2;
    return a - Math.PI;
  }
  function focalOf(W, H) { return Math.max(240, Math.min(W || 800, H || 800) * 0.95); }

  // 시선 목표(tx,ty)를 바라보는 궤도 카메라. pitch=90° 이면 예전 위→아래 보기와 같은 식.
  // yaw=0 이면 카메라가 목표의 +Y 쪽에 있음. 세계 Z는 평면 위쪽.
  function build(o) {
    const W = o.W || 800, H = o.H || 600;
    const z = Math.max(o.z || 0, 1e-12);
    const yaw = o.yaw || 0;
    const pitch = clampPitch(o.pitch == null ? PITCH_DEFAULT : o.pitch);
    const tx = o.tx || 0, ty = o.ty || 0;
    const cx = o.cx == null ? W / 2 : o.cx;
    const cy = o.cy == null ? H / 2 : o.cy;
    const focal = o.focal || focalOf(W, H);
    const dist = focal / z;
    const ct = Math.cos(pitch), st = Math.sin(pitch);
    const sf = Math.sin(yaw), cf = Math.cos(yaw);
    const alongX = sf, alongY = cf;
    const rX = cf, rY = -sf, rZ = 0;
    const eyeX = tx + dist * ct * alongX;
    const eyeY = ty + dist * ct * alongY;
    const eyeZ = dist * st;
    let fX = tx - eyeX, fY = ty - eyeY, fZ = 0 - eyeZ;
    const fl = Math.hypot(fX, fY, fZ) || 1;
    fX /= fl; fY /= fl; fZ /= fl;
    // 화면 아래 = sin(pitch)*along + cos(pitch)*(-Z). 수평이면 아래가 지면, 수직이면 아래가 +Y(yaw=0).
    let dX = st * alongX, dY = st * alongY, dZ = -ct;
    const df = dX * fX + dY * fY + dZ * fZ;
    dX -= fX * df; dY -= fY * df; dZ -= fZ * df;
    const dl = Math.hypot(dX, dY, dZ) || 1;
    dX /= dl; dY /= dl; dZ /= dl;
    return {
      tx, ty, z, yaw, pitch, cx, cy, W, H, focal, dist,
      eyeX, eyeY, eyeZ, rX, rY, rZ, dX, dY, dZ, fX, fY, fZ,
    };
  }

  function project(cam, wx, wy, wz) {
    wz = wz || 0;
    const rx = wx - cam.eyeX, ry = wy - cam.eyeY, rz = wz - cam.eyeZ;
    const depth = rx * cam.fX + ry * cam.fY + rz * cam.fZ;
    const near = cam.dist * 0.04;
    if (depth < near) return { x: cam.cx, y: cam.cy, depth, visible: false, scale: 0, behind: true };
    const camx = rx * cam.rX + ry * cam.rY + rz * cam.rZ;
    const camy = rx * cam.dX + ry * cam.dY + rz * cam.dZ;
    const s = cam.focal / depth;
    const x = cam.cx + camx * s;
    const y = cam.cy + camy * s;
    const m = 80;
    const on = x > -m && x < cam.W + m && y > -m && y < cam.H + m;
    return { x, y, depth, visible: on, scale: s, behind: false };
  }

  function unproject(cam, sx, sy) {
    const ux = (sx - cam.cx) / cam.focal;
    const uy = (sy - cam.cy) / cam.focal;
    const dirX = cam.fX + cam.rX * ux + cam.dX * uy;
    const dirY = cam.fY + cam.rY * ux + cam.dY * uy;
    const dirZ = cam.fZ + cam.rZ * ux + cam.dZ * uy;
    if (Math.abs(dirZ) < 1e-12) return null;
    const t = -cam.eyeZ / dirZ;
    if (t <= 1e-6) return null;
    return { x: cam.eyeX + dirX * t, y: cam.eyeY + dirY * t, t };
  }

  function zoomAt(cam, newZ, sx, sy) {
    const z = Math.max(newZ, 1e-12);
    const p = unproject(cam, sx, sy);
    const next = build({ tx: cam.tx, ty: cam.ty, z, yaw: cam.yaw, pitch: cam.pitch, cx: cam.cx, cy: cam.cy, W: cam.W, H: cam.H, focal: cam.focal });
    if (!p) return { tx: cam.tx, ty: cam.ty, z };
    const p2 = unproject(next, sx, sy);
    if (!p2) return { tx: cam.tx, ty: cam.ty, z };
    return { tx: cam.tx + (p.x - p2.x), ty: cam.ty + (p.y - p2.y), z };
  }

  function panBy(cam, sx0, sy0, sx1, sy1) {
    const a = unproject(cam, sx0, sy0);
    const b = unproject(cam, sx1, sy1);
    if (a && b) return { tx: cam.tx + (a.x - b.x), ty: cam.ty + (a.y - b.y) };
    // 지평선 아래(광선이 평면을 못 만날 때): 시선 목표를 화면 축으로만 조금 옮김
    const dx = (sx0 - sx1) / Math.max(cam.z, 1e-12);
    const dy = (sy0 - sy1) / Math.max(cam.z, 1e-12);
    return { tx: cam.tx + cam.rX * dx + cam.dX * dy, ty: cam.ty + cam.rY * dx + cam.dY * dy };
  }

  // 무한히 먼 방향(하늘). 이동·확대에는 안 움직이고, 시점 각도에만 따름.
  function projectDir(cam, dx, dy, dz) {
    dz = dz || 0;
    const len = Math.hypot(dx, dy, dz) || 1;
    dx /= len; dy /= len; dz /= len;
    const depth = dx * cam.fX + dy * cam.fY + dz * cam.fZ;
    if (depth < 0.04) return { x: cam.cx, y: cam.cy, depth, visible: false, scale: 0, behind: true };
    const camx = dx * cam.rX + dy * cam.rY + dz * cam.rZ;
    const camy = dx * cam.dX + dy * cam.dY + dz * cam.dZ;
    const s = cam.focal / depth;
    const x = cam.cx + camx * s, y = cam.cy + camy * s;
    const m = 80;
    const on = x > -m && x < cam.W + m && y > -m && y < cam.H + m;
    return { x, y, depth, visible: on, behind: false, scale: s };
  }
  // 하늘 위치: 시선 가운데(가까운 우주)와 겹치지 않게, 화면 위쪽 하늘에 실제 방위로 둔다.
  // 이동·확대에는 안 움직이고 yaw/pitch만 따른다. 기본 기울기에서는 지평선이 화면 밖이라 살짝 보정한다.
  function projectSky(cam, ang, el) {
    const half = Math.atan((Math.min(cam.H, cam.W) * 0.42) / Math.max(1, cam.focal));
    const lookAz = Math.atan2(-Math.sin(cam.yaw), -Math.cos(cam.yaw));
    const rel = Math.atan2(Math.sin(ang - lookAz), Math.cos(ang - lookAz));
    if (Math.abs(rel) > 1.45) return { x: cam.cx, y: cam.cy, depth: -1, visible: false, scale: 0, behind: true };
    const e = Math.min(half * 0.88, Math.max(el == null ? 0.16 : el, 0.1));
    const ca = Math.cos(rel), sa = Math.sin(rel), ce = Math.cos(e), se = Math.sin(e);
    const ux = -cam.dX, uy = -cam.dY, uz = -cam.dZ;
    const dx = cam.fX * ce + (ux * ca + cam.rX * sa) * se;
    const dy = cam.fY * ce + (uy * ca + cam.rY * sa) * se;
    const dz = cam.fZ * ce + (uz * ca + cam.rZ * sa) * se;
    return projectDir(cam, dx, dy, dz);
  }
  function vanish(cam, dx, dy) {
    const L = Math.max(1e6, 8e6 / Math.max(cam.z, 1e-9));
    const p = project(cam, cam.tx + dx * L, cam.ty + dy * L);
    return p;
  }

  function projectRing(cam, x, y, r, n) {
    n = n || 64;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const a = i / n * Math.PI * 2;
      pts.push(project(cam, x + Math.cos(a) * r, y + Math.sin(a) * r));
    }
    return pts;
  }

  // ents: { id, x, y, r, worldR, pad }  r은 worldR이면 미터, 아니면 화면 픽셀.
  function pickNearest(cam, mx, my, ents) {
    let best = null, bestD = Infinity;
    for (let i = 0; i < ents.length; i++) {
      const e = ents[i];
      const p = project(cam, e.x, e.y);
      if (!p || p.behind) continue;
      const rad = (e.r || 20) * (e.worldR ? p.scale : 1) + (e.pad || 0);
      const d = Math.hypot(p.x - mx, p.y - my);
      if (d <= Math.max(rad, 1) && d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  G.Cam3 = {
    PITCH_MIN, PITCH_MAX, PITCH_DEFAULT,
    clampPitch, wrapAngle, focalOf, build, project, unproject, zoomAt, panBy, projectDir, projectSky, vanish, projectRing, pickNearest,
  };
})(typeof window !== 'undefined' ? (window.G = window.G || {}) : (globalThis.G = globalThis.G || {}));
