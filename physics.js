/* 2D-фізика більярду: фіксований крок, зіткнення куль, борти, лузи, підкрутка */
(function () {
  const B = (window.B = window.B || {});

  const W = 2000, H = 1000, R = 24;
  const POCKETS = [
    { x: 0, y: 0, r: 54 }, { x: W, y: 0, r: 54 }, { x: 0, y: H, r: 54 }, { x: W, y: H, r: 54 },
    { x: W / 2, y: -6, r: 46 }, { x: W / 2, y: H + 6, r: 46 }
  ];
  const DT = 1 / 240;
  const ROLL_DECEL = 150;      // стала втрата швидкості, од/с²
  const DRAG = 0.22;           // пропорційне гальмування, 1/с
  const STOP_V = 6;
  const BALL_REST = 0.965, WALL_REST = 0.76;

  const P = (B.Physics = { W, H, R, POCKETS, DT });

  P.newBall = (id, x, y) => ({ id, x, y, vx: 0, vy: 0, pocketed: false, spinT: 0, spinS: 0, pocketAnim: null });

  /* Новий запис про удар для правил */
  P.newShot = () => ({ first: null, cushionAfter: 0, cushionBalls: new Set(), pocketed: [], cuePocketed: false, contactMade: false, moved: 0 });

  P.moving = (balls) => balls.some((b) => !b.pocketed && (b.vx * b.vx + b.vy * b.vy) > STOP_V * STOP_V);

  /* Виконує удар: змінює швидкість биткового шару */
  P.strike = (cue, angle, power, spinX, spinY) => {
    // power у од/с; spinX/spinY у [-1..1] (X – бокова, Y – верхня(+)/нижня(-))
    cue.vx = Math.cos(angle) * power; cue.vy = Math.sin(angle) * power;
    const k = Math.min(1.6, power / 2000);
    cue.spinT = spinY * 520 * (0.6 + k);      // накат/відтяжка, од/с
    cue.spinS = spinX * 1.0;                  // безрозмірна «бокова»
    cue.aimDir = angle;
  };

  /* Один фіксований крок. ev: {ball(v), cushion(v), pocket(ball)} ; shot — запис для правил */
  P.step = (balls, shot, ev) => {
    const n = balls.length;
    for (let i = 0; i < n; i++) {
      const b = balls[i];
      if (b.pocketed) continue;
      b.x += b.vx * DT; b.y += b.vy * DT;
    }

    // борти
    for (let i = 0; i < n; i++) {
      const b = balls[i];
      if (b.pocketed) continue;
      let hit = false, vn = 0;
      // у пащі лузи борт не діє (м'яч піде в лузу)
      let inMouth = false;
      for (let p = 0; p < 6; p++) {
        const dx = b.x - POCKETS[p].x, dy = b.y - POCKETS[p].y;
        if (dx * dx + dy * dy < POCKETS[p].r * POCKETS[p].r) { inMouth = true; break; }
      }
      if (!inMouth) {
        if (b.x < R) { b.x = R; if (b.vx < 0) { vn = -b.vx; b.vx = -b.vx * WALL_REST; sideSpin(b, 'y', 1); hit = true; } }
        else if (b.x > W - R) { b.x = W - R; if (b.vx > 0) { vn = b.vx; b.vx = -b.vx * WALL_REST; sideSpin(b, 'y', -1); hit = true; } }
        if (b.y < R) { b.y = R; if (b.vy < 0) { vn = -b.vy; b.vy = -b.vy * WALL_REST; sideSpin(b, 'x', -1); hit = true; } }
        else if (b.y > H - R) { b.y = H - R; if (b.vy > 0) { vn = b.vy; b.vy = -b.vy * WALL_REST; sideSpin(b, 'x', 1); hit = true; } }
      }
      if (hit) {
        if (shot) { shot.cushionBalls.add(b.id); if (shot.contactMade) shot.cushionAfter++; }
        if (ev && ev.cushion) ev.cushion(Math.min(1, vn / 1400));
      }
    }

    // зіткнення куль
    for (let i = 0; i < n; i++) {
      const a = balls[i]; if (a.pocketed) continue;
      for (let j = i + 1; j < n; j++) {
        const c = balls[j]; if (c.pocketed) continue;
        const dx = c.x - a.x, dy = c.y - a.y, d2 = dx * dx + dy * dy, min = 2 * R;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
        const ov = (min - d) / 2; a.x -= nx * ov; a.y -= ny * ov; c.x += nx * ov; c.y += ny * ov;
        const rv = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;       // відносна швидкість по нормалі
        if (rv >= 0) continue;
        const imp = -(1 + BALL_REST) * rv / 2;
        const spd = Math.abs(rv);
        // биток з підкруткою
        const cueB = a.id === 0 ? a : (c.id === 0 ? c : null);
        let preDirX = 0, preDirY = 0, preSpeed = 0;
        if (cueB) { preSpeed = Math.hypot(cueB.vx, cueB.vy) || 1; preDirX = cueB.vx / preSpeed; preDirY = cueB.vy / preSpeed; }
        a.vx -= imp * nx; a.vy -= imp * ny; c.vx += imp * nx; c.vy += imp * ny;
        if (cueB && Math.abs(cueB.spinT) > 1) {
          const add = cueB.spinT * Math.min(1, spd / 900);
          cueB.vx += preDirX * add * 0.9; cueB.vy += preDirY * add * 0.9;
          cueB.spinT *= 0.2;
        }
        if (cueB) cueB.spinS *= 0.6;
        if (shot && !shot.contactMade && cueB) {
          shot.contactMade = true; shot.first = cueB === a ? c.id : a.id;
        }
        if (ev && ev.ball) ev.ball(Math.min(1, spd / 1300));
      }
    }

    // лузи
    for (let i = 0; i < n; i++) {
      const b = balls[i]; if (b.pocketed) continue;
      for (let p = 0; p < 6; p++) {
        const dx = b.x - POCKETS[p].x, dy = b.y - POCKETS[p].y;
        if (dx * dx + dy * dy < POCKETS[p].r * POCKETS[p].r) {
          b.pocketed = true; b.vx = b.vy = 0; b.pocketAnim = { p, t: 0, x: b.x, y: b.y };
          if (shot) { shot.pocketed.push(b.id); if (b.id === 0) shot.cuePocketed = true; }
          if (ev && ev.pocket) ev.pocket(b, p);
          break;
        }
      }
    }

    // тертя і затухання підкрутки
    for (let i = 0; i < n; i++) {
      const b = balls[i]; if (b.pocketed) continue;
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > 0) {
        let ns = sp - ROLL_DECEL * DT; ns *= (1 - DRAG * DT);
        if (ns < STOP_V * 0.5) { b.vx = b.vy = 0; b.spinT = b.spinS = 0; }
        else { const k = ns / sp; b.vx *= k; b.vy *= k; }
      }
      if (b.spinT) b.spinT *= (1 - 0.5 * DT);
    }
  };

  // бокова підкрутка змінює кут відскоку від борту
  function sideSpin(b, axis, sign) {
    if (!b.spinS || b.id !== 0) return;
    const sp = Math.hypot(b.vx, b.vy);
    const push = b.spinS * sp * 0.28 * sign;
    if (axis === 'y') b.vy += push; else b.vx += push;
    b.spinS *= 0.5;
  }

  /* Стіл поставити: стойка 8-ball або 9-ball. Повертає масив куль (id 0 = биток). */
  P.rack = (mode, seed) => {
    let s = (seed >>> 0) || 1;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const balls = [P.newBall(0, W * 0.25, H / 2)];
    const fx = W * 0.72, dx = R * 2 * 0.866 + 0.6, dy = R * 2 + 0.6;
    const place = (ids) => {
      let k = 0;
      for (let col = 0; col < 5; col++) {
        for (let row = 0; row <= col; row++) {
          const x = fx + col * dx, y = H / 2 + (row - col / 2) * dy;
          balls.push(P.newBall(ids[k++], x, y));
        }
      }
    };
    if (mode === '8') {
      // 15 куль: 8 у центрі 3-го ряду, по кутах — різні групи
      const solids = [1, 2, 3, 4, 5, 6, 7], stripes = [9, 10, 11, 12, 13, 14, 15];
      const shuf = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
      shuf(solids); shuf(stripes);
      const ids = new Array(15);
      ids[4] = 8;                       // центр 3-го ряду (позиція №5 у порядку 1..15)
      const corners = [10, 14];         // нижні кути трикутника: одна суцільна, одна смугаста
      ids[10] = solids.pop(); ids[14] = stripes.pop();
      const rest = shuf(solids.concat(stripes));
      for (let i = 0; i < 15; i++) if (ids[i] === undefined) ids[i] = rest.pop();
      place(ids);
    } else {
      // ромб: 1 попереду, 9 у центрі
      const rows = [[1], [2, 3], [4, 9, 5], [6, 7], [8]];
      rows.forEach((r, col) => r.forEach((id, k) => {
        balls.push(P.newBall(id, fx + col * dx, H / 2 + (k - (r.length - 1) / 2) * dy));
      }));
    }
    return balls;
  };

  /* Чи вільна позиція для биткового шару */
  P.freeSpot = (balls, x, y, ignoreId) => {
    if (x < R || x > W - R || y < R || y > H - R) return false;
    for (const b of balls) {
      if (b.pocketed || b.id === ignoreId) continue;
      if ((b.x - x) ** 2 + (b.y - y) ** 2 < (2 * R + 1) ** 2) return false;
    }
    for (let p = 0; p < 6; p++) {
      if ((x - POCKETS[p].x) ** 2 + (y - POCKETS[p].y) ** 2 < (POCKETS[p].r + 6) ** 2) return false;
    }
    return true;
  };

  /* Промінь від биткового шару: перше зіткнення з кулею або бортом. Повертає {t, ball|null, wall, nx,ny, gx,gy} */
  P.cast = (balls, ox, oy, dx, dy, maxT) => {
    let best = { t: maxT, ball: null };
    for (const b of balls) {
      if (b.pocketed || b.id === 0) continue;
      const fx = b.x - ox, fy = b.y - oy, proj = fx * dx + fy * dy;
      if (proj <= 0) continue;
      const d2 = fx * fx + fy * fy - proj * proj, rr = 4 * R * R;
      if (d2 > rr) continue;
      const t = proj - Math.sqrt(rr - d2);
      if (t >= 0 && t < best.t) best = { t, ball: b };
    }
    // борти
    const tx = dx > 1e-9 ? (W - R - ox) / dx : (dx < -1e-9 ? (R - ox) / dx : Infinity);
    const ty = dy > 1e-9 ? (H - R - oy) / dy : (dy < -1e-9 ? (R - oy) / dy : Infinity);
    const tw = Math.min(tx, ty);
    if (tw >= 0 && tw < best.t) best = { t: tw, ball: null, wall: tx < ty ? 'x' : 'y' };
    best.gx = ox + dx * best.t; best.gy = oy + dy * best.t;
    return best;
  };

  P.simulate = (balls, shot, ev, maxSeconds) => {
    let t = 0; const lim = maxSeconds || 25;
    while (P.moving(balls) && t < lim) { P.step(balls, shot, ev); t += DT; }
    // згасити залишки
    balls.forEach((b) => { if (!b.pocketed && Math.hypot(b.vx, b.vy) <= STOP_V) { b.vx = b.vy = 0; } });
    return t;
  };

  P.clone = (balls) => balls.map((b) => Object.assign({}, b, { pocketAnim: null }));
})();
