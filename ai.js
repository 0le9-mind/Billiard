/* Суперник-бот: вибір удару, сила, похибка залежно від рейтингу */
(function () {
  const B = (window.B = window.B || {});
  const P = B.Physics, Rl = B.Rules;
  const { W, H, R, POCKETS } = P;

  const segDist = (px, py, ax, ay, bx, by) => {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  };
  const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

  function pocketPoint(p) { // трохи всередину столу від центру лузі
    const ix = p.x < W / 2 ? 14 : -14, iy = p.y < H / 2 ? 14 : -14;
    if (p.x === W / 2) return { x: p.x, y: p.y + (p.y < H / 2 ? 10 : -10) };
    return { x: p.x + ix, y: p.y + iy };
  }

  /* Усі кандидати ударів з позиції (cx,cy) */
  function candidates(balls, cx, cy, targets) {
    const out = [];
    for (const tid of targets) {
      const t = balls.find((b) => b.id === tid); if (!t || t.pocketed) continue;
      for (let pi = 0; pi < 6; pi++) {
        const pp = pocketPoint(POCKETS[pi]);
        let dx = pp.x - t.x, dy = pp.y - t.y; const d2 = Math.hypot(dx, dy); if (d2 < 1) continue;
        dx /= d2; dy /= d2;
        const gx = t.x - dx * 2 * R, gy = t.y - dy * 2 * R;
        if (gx < R || gx > W - R || gy < R || gy > H - R) continue;
        const vx = gx - cx, vy = gy - cy, d1 = Math.hypot(vx, vy); if (d1 < 2 * R) continue;
        const cos = (vx * dx + vy * dy) / d1;        // косинус кута різання
        if (cos < 0.2) continue;
        let blocked = false;
        for (const o of balls) {
          if (o.pocketed || o.id === 0 || o.id === tid) continue;
          if (segDist(o.x, o.y, cx, cy, gx, gy) < 2 * R - 1 || segDist(o.x, o.y, t.x, t.y, pp.x, pp.y) < 2 * R - 1) { blocked = true; break; }
        }
        if (blocked) continue;
        const score = cos * cos / (1 + (d1 + d2) / 900);
        out.push({ tid, pi, angle: Math.atan2(vy, vx), d1, d2, cos, score });
      }
    }
    return out.sort((a, b) => b.score - a.score);
  }

  const lerp = (a, b, k) => a + (b - a) * k;

  /* Позиція для биткового шару при «кулі в руках» */
  function placeCue(state, balls, targets) {
    const zoneMaxX = state.hand === 'head' ? Rl.HEAD.x : W - R;
    if (state.breaking) return { x: Rl.HEAD.x, y: H / 2 + (Math.random() - 0.5) * 200 };
    let best = null, bs = -1;
    for (let x = R + 30; x <= zoneMaxX; x += 70) {
      for (let y = R + 30; y <= H - R - 30; y += 70) {
        if (!P.freeSpot(balls, x, y, 0)) continue;
        const c = candidates(balls, x, y, targets);
        const s = c.length ? c[0].score + (c[1] ? c[1].score * 0.3 : 0) : 0;
        if (s > bs) { bs = s; best = { x, y }; }
      }
    }
    return best || { x: Rl.HEAD.x, y: H / 2 };
  }

  /* Рішення бота. rating 350..8550 */
  B.AI = {
    plan(state, balls, player, rating, cueLv) {
      const skill = Math.min(1, Math.max(0, (rating - 300) / 8300));
      const maxPow = B.CUES[Math.min(9, cueLv - 1)].maxPower;
      const targets = Rl.legalTargets(state, balls, player);
      let place = null;
      if (state.hand) {
        place = placeCue(state, balls, targets);
        balls[0].x = place.x; balls[0].y = place.y;
      }
      const cue = balls[0];
      let angle, power, spin = [0, 0];

      if (state.breaking) {
        const head = balls.filter((b) => b.id !== 0).sort((a, b) => a.x - b.x)[0];
        angle = Math.atan2(head.y - cue.y, head.x - cue.x);
        power = maxPow * lerp(0.82, 0.97, skill);
        spin = [0, lerp(0.0, 0.15, skill)];
      } else {
        const cand = candidates(balls, cue.x, cue.y, targets);
        if (cand.length) {
          // слабші боти іноді вибирають не найкращий варіант
          let pick = 0;
          if (cand.length > 1 && Math.random() < (1 - skill) * 0.55) pick = Math.min(cand.length - 1, 1 + Math.floor(Math.random() * Math.min(3, cand.length - 1)));
          const c = cand[pick];
          angle = c.angle;
          const need = Math.sqrt(2 * 190 * (c.d1 + c.d2 * 1.25)) * (1.1 + (1 - c.cos) * 0.9) + 380;
          power = Math.min(maxPow, Math.max(650, need));
          // легкий накат на дальні удари для кращого положення
          spin = [0, c.d2 > 500 ? 0.1 * skill : 0];
        } else {
          // захисний удар: найближча «законна» куля, середня сила
          const tg = balls.filter((b) => !b.pocketed && targets.includes(b.id))
            .sort((a, b) => Math.hypot(a.x - cue.x, a.y - cue.y) - Math.hypot(b.x - cue.x, b.y - cue.y))[0] || balls.find((b) => !b.pocketed && b.id !== 0);
          angle = Math.atan2(tg.y - cue.y, tg.x - cue.x);
          power = Math.min(maxPow, 700 + Math.hypot(tg.x - cue.x, tg.y - cue.y) * 0.45);
        }
      }
      // похибка за рейтингом
      const sdDeg = lerp(3.4, 0.1, Math.pow(skill, 0.8));
      angle += gauss() * sdDeg * Math.PI / 180;
      power *= 1 + gauss() * (1 - skill) * 0.07;
      power = Math.min(maxPow, Math.max(400, power));
      return { angle, power, spin, place };
    }
  };
})();
