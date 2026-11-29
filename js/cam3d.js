// ===== 성간 개척 일지 : 우주 화면 궤도 카메라 (게임은 평면, 그리기만 원근) =====
(function (G) {
  'use strict';
  const PITCH_MIN = -75 * Math.PI / 180;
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
  // yaw=0 이면 카메라가 목표의 +Y 쪽에 있음. 세계 Z는 평면 위쪽. 음수 pitch는 평면 아래에서 올려다봄.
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
    if (Math.abs(dirZ) < 1e-5) return null;
    const t = -cam.eyeZ / dirZ;
    if (t <= 1e-6 || !isFinite(t)) return null;
    // 수평에 가까우면 교점이 무한대로 달려가므로 잘라 냄
    const maxT = Math.max(cam.dist * 80, 250000);
    if (t > maxT) return null;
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
  // 하늘 위치: 실제 방향이 화면에 들어오면 그대로 쓰고, 아니면 화면 위쪽 하늘에 방위로 보정.
  // 이동·확대에는 안 움직이고 yaw/pitch만 따른다.
  function projectSky(cam, ang, el) {
    const tru = projectDir(cam, Math.cos(ang), Math.sin(ang), 0);
    if (tru && tru.visible && !tru.behind) return tru;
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
  // 워프·관문 통과용 소실점: 진행 방향이되, 반드시 화면 안(함선 앞쪽)에 둔다.
  function focusAhead(cam, dx, dy, shipX, shipY, W, H) {
    const m = Math.max(28, Math.min(W, H) * 0.12);
    const x0 = m, y0 = m, x1 = W - m, y1 = H - m;
    const far = vanish(cam, dx, dy);
    let x, y;
    if (far && !far.behind && isFinite(far.x) && isFinite(far.y)) { x = far.x; y = far.y; }
    else { x = shipX; y = shipY - Math.max(80, H * 0.22); }
    const clip = clipSeg(shipX, shipY, x, y, x0, y0, x1, y1);
    const vx = clip.x - shipX, vy = clip.y - shipY;
    const d = Math.hypot(vx, vy);
    const minD = Math.max(72, H * 0.16);
    if (d < 8) {
      return { x: clamp(shipX, x0, x1), y: clamp(shipY - minD, y0, y1), onScreen: true };
    }
    if (d < minD) {
      const s = minD / d;
      return { x: clamp(shipX + vx * s, x0, x1), y: clamp(shipY + vy * s, y0, y1), onScreen: true };
    }
    return { x: clip.x, y: clip.y, onScreen: true };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function clipSeg(ax, ay, bx, by, x0, y0, x1, y1) {
    if (bx >= x0 && bx <= x1 && by >= y0 && by <= y1) return { x: bx, y: by };
    const dx = bx - ax, dy = by - ay;
    // 함선→목표 직선이 상자 변과 만나는 가장 가까운 출구
    const ts = [];
    if (Math.abs(dx) > 1e-9) {
      ts.push((x0 - ax) / dx);
      ts.push((x1 - ax) / dx);
    }
    if (Math.abs(dy) > 1e-9) {
      ts.push((y0 - ay) / dy);
      ts.push((y1 - ay) / dy);
    }
    let best = 1, found = false;
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i];
      if (t <= 1e-6 || t > 1) continue;
      const x = ax + dx * t, y = ay + dy * t;
      if (x >= x0 - 0.5 && x <= x1 + 0.5 && y >= y0 - 0.5 && y <= y1 + 0.5) {
        if (!found || t < best) { best = t; found = true; }
      }
    }
    if (!found) return { x: clamp(bx, x0, x1), y: clamp(by, y0, y1) };
    return { x: ax + dx * best, y: ay + dy * best };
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
    clampPitch, wrapAngle, focalOf, build, project, unproject, zoomAt, panBy, projectDir, projectSky, vanish, focusAhead, projectRing, pickNearest,
  };
})(typeof window !== 'undefined' ? (window.G = window.G || {}) : (globalThis.G = globalThis.G || {}));
