/* Малювання: стіл, кулі, кий (спільна функція для гри та магазину), прицільна лінія */
(function () {
  const B = (window.B = window.B || {});
  const P = B.Physics;
  const { W, H, R, POCKETS } = P;
  const RAIL = 78;                  // ширина борту в одиницях столу
  const COLORS = ['#f2f2ec', '#f5c518', '#1f4fd8', '#d62828', '#6a2c91', '#f77f00', '#1b8a3a', '#7b1e1e', '#141414'];
  const colorOf = (id) => COLORS[id === 0 ? 0 : ((id - 1) % 8) + 1];
  B.ballColor = colorOf;

  /* HTML-міні куля для табло */
  B.ballHTML = (id, size) => {
    const c = colorOf(id), stripe = id > 8;
    const bg = stripe ? `linear-gradient(#f4f4ee 0 24%,${c} 24% 76%,#f4f4ee 76%)` : c;
    return `<span class="mb" style="width:${size}px;height:${size}px;background:${bg};font-size:${size * 0.5}px"><i>${id}</i></span>`;
  };

  /* ---------- Кий ---------- */
  // Малює кий горизонтально: кінчик у x=0, комель у x=len; центральна лінія y=0. u — «товщина кия» в px.
  B.drawCueShape = (ctx, cue, len, u) => {
    const [bar, shaft, acc, hi] = cue.c, lv = cue.lv;
    const tipW = u * 0.55, buttW = u * 1.5, split = len * 0.58;
    const wAt = (x) => tipW + (buttW - tipW) * (x / len);
    ctx.save();
    if (lv >= 8) { ctx.shadowColor = acc; ctx.shadowBlur = u * (lv === 10 ? 3.2 : 1.8); }
    // тіло
    const body = (x0, x1, fill) => {
      ctx.beginPath(); ctx.moveTo(x0, -wAt(x0) / 2); ctx.lineTo(x1, -wAt(x1) / 2); ctx.lineTo(x1, wAt(x1) / 2); ctx.lineTo(x0, wAt(x0) / 2); ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
    };
    const g1 = ctx.createLinearGradient(0, -buttW / 2, 0, buttW / 2);
    g1.addColorStop(0, shade(shaft, 20)); g1.addColorStop(0.5, shaft); g1.addColorStop(1, shade(shaft, -30));
    body(u * 3.2, split, g1);
    const g2 = ctx.createLinearGradient(0, -buttW / 2, 0, buttW / 2);
    if (lv === 10) { g2.addColorStop(0, '#ff5fd2'); g2.addColorStop(0.33, '#ffd700'); g2.addColorStop(0.66, '#4cc9f0'); g2.addColorStop(1, '#7b2cbf'); }
    else { g2.addColorStop(0, shade(bar, 25)); g2.addColorStop(0.5, bar); g2.addColorStop(1, shade(bar, -35)); }
    ctx.shadowBlur = lv >= 8 ? ctx.shadowBlur : 0;
    body(split, len, g2);
    ctx.shadowBlur = 0;
    // ферула і наконечник
    body(u * 0.9, u * 3.2, '#f3efe6');
    ctx.fillStyle = '#2c6fb7'; ctx.beginPath(); ctx.rect(0, -tipW / 2, u * 0.9, tipW); ctx.fill();
    // оздоблення за рівнем
    ctx.fillStyle = acc; ctx.strokeStyle = acc;
    const ring = (x, wd) => { ctx.fillRect(x, -wAt(x) / 2, wd, wAt(x)); };
    if (lv >= 2) ring(split - u * 0.2, u * 0.5);
    if (lv >= 3) { ring(split + u * 1.1, u * 0.35); ring(len - u * 1.2, u * 0.7); }
    if (lv >= 4) { // «шпліси» — трикутники на передпліччі
      ctx.fillStyle = shade(acc, -10);
      for (let i = -1; i <= 1; i += 2) {
        ctx.beginPath(); ctx.moveTo(split, 0); ctx.lineTo(split + u * 9, i * wAt(split + u * 9) / 2); ctx.lineTo(split + u * 6, i * wAt(split + u * 6) / 2); ctx.closePath(); ctx.fill();
      }
    }
    if (lv >= 5) { // ромбові вставки
      ctx.fillStyle = hi;
      for (let i = 0; i < 4; i++) { const x = split + u * (11 + i * 3.2), w = wAt(x) * 0.2; diamond(ctx, x, 0, u * 0.9, w); }
    }
    if (lv === 6) { // карбонове плетіння
      ctx.save(); ctx.globalAlpha = 0.35; ctx.strokeStyle = '#000'; ctx.lineWidth = u * 0.12;
      for (let x = u * 4; x < split; x += u * 1.2) { ctx.beginPath(); ctx.moveTo(x, -wAt(x) / 2); ctx.lineTo(x + u * 1.2, wAt(x) / 2); ctx.stroke(); }
      ctx.restore();
    }
    if (lv >= 7) { // золоті кільця + камені
      ctx.fillStyle = lv === 7 ? '#ffd24a' : hi;
      for (let i = 0; i < 5; i++) { const x = len - u * (4 + i * 2.4); ctx.beginPath(); ctx.arc(x, 0, wAt(x) * 0.26, 0, 7); ctx.fill(); }
    }
    if (lv >= 9) { // блиск
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 6; i++) { const x = split + (len - split) * (i + 0.5) / 6; star(ctx, x, (i % 2 ? 1 : -1) * wAt(x) * 0.18, u * 0.55); }
    }
    // блік вздовж
    const gl = ctx.createLinearGradient(0, -buttW / 2, 0, buttW / 2);
    gl.addColorStop(0, 'rgba(255,255,255,.32)'); gl.addColorStop(0.35, 'rgba(255,255,255,0)'); gl.addColorStop(1, 'rgba(0,0,0,.22)');
    ctx.fillStyle = gl; ctx.beginPath();
    ctx.moveTo(u * 0.9, -wAt(u * 0.9) / 2); ctx.lineTo(len, -buttW / 2); ctx.lineTo(len, buttW / 2); ctx.lineTo(u * 0.9, wAt(u * 0.9) / 2); ctx.closePath(); ctx.fill();
    ctx.restore();
  };
  function diamond(ctx, x, y, w, h) { ctx.beginPath(); ctx.moveTo(x - w, y); ctx.lineTo(x, y - h); ctx.lineTo(x + w, y); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill(); }
  function star(ctx, x, y, r) { ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r * 0.3 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); }
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    r = Math.max(0, Math.min(255, r + amt)); g = Math.max(0, Math.min(255, g + amt)); b = Math.max(0, Math.min(255, b + amt));
    return `rgb(${r},${g},${b})`;
  }

  /* ---------- Рендерер столу ---------- */
  const Rn = (B.Render = {});
  let cv, ctx, dpr = 1, cw = 0, ch = 0, V = { rot: false, s: 1, ox: 0, oy: 0 }, sprites = {}, loc = null, tableCache = null;

  Rn.view = () => V;
  Rn.toScreen = (x, y) => V.rot ? { x: V.ox + y * V.s, y: V.oy + (W - x) * V.s } : { x: V.ox + x * V.s, y: V.oy + y * V.s };
  Rn.toWorld = (sx, sy) => V.rot ? { x: W - (sy - V.oy) / V.s, y: (sx - V.ox) / V.s } : { x: (sx - V.ox) / V.s, y: (sy - V.oy) / V.s };
  Rn.screenAngle = (a) => V.rot ? a - Math.PI / 2 : a;        // кут у світі → кут на екрані

  Rn.init = (canvas) => { cv = canvas; ctx = cv.getContext('2d'); };
  Rn.setLocation = (l) => { loc = l; tableCache = null; };

  Rn.resize = () => {
    const r = cv.parentElement.getBoundingClientRect();
    dpr = Math.min(2.5, window.devicePixelRatio || 1);
    cw = Math.max(50, r.width); ch = Math.max(50, r.height);
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
    V.rot = ch > cw * 1.05;
    const M = RAIL + 6;
    const tw = (V.rot ? H : W) + 2 * M, th = (V.rot ? W : H) + 2 * M;
    V.s = Math.min(cw / tw, ch / th);
    V.ox = (cw - (V.rot ? H : W) * V.s) / 2; V.oy = (ch - (V.rot ? W : H) * V.s) / 2;
    sprites = {}; tableCache = null;
  };

  function sprite(id) {
    if (sprites[id]) return sprites[id];
    const d = Math.ceil(2 * R * V.s * dpr) + 2, c = document.createElement('canvas'); c.width = c.height = d;
    const x = c.getContext('2d'), r = d / 2 - 1, col = colorOf(id);
    x.translate(d / 2, d / 2);
    x.save(); x.beginPath(); x.arc(0, 0, r, 0, 7); x.clip();
    x.fillStyle = id > 8 ? '#f4f4ee' : col; x.fillRect(-r, -r, d, d);
    if (id > 8) { x.fillStyle = col; x.fillRect(-r, -r * 0.55, d, r * 1.1); }
    if (id > 0) {
      x.fillStyle = '#f7f7f2'; x.beginPath(); x.arc(0, 0, r * 0.46, 0, 7); x.fill();
      x.fillStyle = '#111'; x.font = `bold ${Math.round(r * 0.62)}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(String(id), 0, r * 0.04);
    } else { x.fillStyle = '#d33'; x.beginPath(); x.arc(0, -r * 0.0, r * 0.1, 0, 7); x.fill(); }
    const g = x.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.05, 0, 0, r * 1.05);
    g.addColorStop(0, 'rgba(255,255,255,.75)'); g.addColorStop(0.25, 'rgba(255,255,255,.08)'); g.addColorStop(0.7, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.45)');
    x.fillStyle = g; x.fillRect(-r, -r, d, d);
    x.restore();
    return (sprites[id] = c);
  }

  function buildTable() {
    const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
    const x = c.getContext('2d'); x.scale(dpr, dpr);
    const felt = (loc && loc.felt) || '#0f6b47', rail = (loc && loc.rail) || '#5b3a1e';
    const bg = (loc && loc.bg) || ['#1a1a1a', '#333'];
    const bgr = x.createLinearGradient(0, 0, 0, ch); bgr.addColorStop(0, bg[0]); bgr.addColorStop(1, bg[1]);
    x.fillStyle = bgr; x.fillRect(0, 0, cw, ch);
    // атмосфера: м'які «вогні»
    for (let i = 0; i < 7; i++) {
      const g = x.createRadialGradient(cw * (i / 6), ch * 0.08, 0, cw * (i / 6), ch * 0.08, ch * 0.5);
      g.addColorStop(0, 'rgba(255,230,170,.10)'); g.addColorStop(1, 'rgba(255,230,170,0)'); x.fillStyle = g; x.fillRect(0, 0, cw, ch);
    }
    const A = Rn.toScreen(-RAIL, -RAIL), Bp = Rn.toScreen(W + RAIL, H + RAIL);
    const rx = Math.min(A.x, Bp.x), ry = Math.min(A.y, Bp.y), rw = Math.abs(Bp.x - A.x), rh = Math.abs(Bp.y - A.y);
    const rr = RAIL * V.s * 0.45;
    // тінь і рама
    x.save(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 24; x.shadowOffsetY = 8;
    rrect(x, rx, ry, rw, rh, rr); const wg = x.createLinearGradient(rx, ry, rx + rw, ry + rh);
    wg.addColorStop(0, shade(rail, 25)); wg.addColorStop(0.5, rail); wg.addColorStop(1, shade(rail, -30)); x.fillStyle = wg; x.fill(); x.restore();
    // сукно
    const F0 = Rn.toScreen(-R * 0.6, -R * 0.6), F1 = Rn.toScreen(W + R * 0.6, H + R * 0.6);
    const fx = Math.min(F0.x, F1.x), fy = Math.min(F0.y, F1.y), fw = Math.abs(F1.x - F0.x), fh = Math.abs(F1.y - F0.y);
    const fg = x.createRadialGradient(fx + fw / 2, fy + fh / 2, 10, fx + fw / 2, fy + fh / 2, Math.max(fw, fh) * 0.7);
    fg.addColorStop(0, shade(felt, 22)); fg.addColorStop(1, shade(felt, -28));
    x.fillStyle = fg; x.fillRect(fx, fy, fw, fh);
    // борти (м'які смуги)
    x.strokeStyle = shade(felt, -45); x.lineWidth = Math.max(2, R * 0.55 * V.s); x.strokeRect(fx, fy, fw, fh);
    // ромби на бортах
    x.fillStyle = 'rgba(240,230,200,.8)';
    for (let i = 1; i < 8; i++) for (const yy of [-RAIL * 0.55, H + RAIL * 0.55]) { if (i === 4) continue; dot(x, Rn.toScreen(W * i / 8, yy)); }
    for (let i = 1; i < 4; i++) for (const xx of [-RAIL * 0.55, W + RAIL * 0.55]) dot(x, Rn.toScreen(xx, H * i / 4));
    function dot(c2, p) { c2.beginPath(); c2.arc(p.x, p.y, Math.max(1.5, 4 * V.s), 0, 7); c2.fill(); }
    // лузи
    POCKETS.forEach((p, i) => {
      const s = Rn.toScreen(p.x, p.y), pr = (i < 4 ? 50 : 44) * V.s;
      x.fillStyle = '#050505'; x.beginPath(); x.arc(s.x, s.y, pr, 0, 7); x.fill();
      x.strokeStyle = 'rgba(255,255,255,.12)'; x.lineWidth = 2; x.stroke();
    });
    // відмітки: головна лінія та точка
    x.strokeStyle = 'rgba(255,255,255,.16)'; x.lineWidth = 1.5;
    const l1 = Rn.toScreen(W * 0.25, R), l2 = Rn.toScreen(W * 0.25, H - R); x.beginPath(); x.moveTo(l1.x, l1.y); x.lineTo(l2.x, l2.y); x.stroke();
    const sp = Rn.toScreen(W * 0.72, H / 2); x.fillStyle = 'rgba(255,255,255,.2)'; x.beginPath(); x.arc(sp.x, sp.y, 3 * V.s * 2, 0, 7); x.fill();
    // емблема міста
    if (loc) {
      x.save(); const c0 = Rn.toScreen(W * 0.5, H * 0.5); x.globalAlpha = 0.08; x.font = `${Math.round(260 * V.s)}px serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.translate(c0.x, c0.y); x.fillText(loc.emoji, 0, 0); x.restore();
    }
    return c;
  }
  function rrect(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }

  /* Основне малювання кадру. g — об'єкт гри */
  Rn.draw = (g, dt) => {
    if (!ctx) return;
    if (!tableCache) tableCache = buildTable();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(tableCache, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const rad = R * V.s;

    // тіні куль
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    for (const b of g.balls) {
      if (b.pocketed && !(b.pocketAnim && b.pocketAnim.t < 0.3)) continue;
      const s = Rn.toScreen(b.x, b.y); ctx.beginPath(); ctx.arc(s.x + rad * 0.18, s.y + rad * 0.22, rad * 0.98, 0, 7); ctx.fill();
    }

    // прицілювання (під кулями)
    if (g.aimVisible && g.aim) drawAim(g);

    // кулі
    for (const b of g.balls) {
      if (b.pocketed) {
        const a = b.pocketAnim; if (!a || a.t >= 0.3) continue;
        a.t += dt; const k = Math.min(1, a.t / 0.3), pc = POCKETS[a.p];
        const x = a.x + (pc.x - a.x) * k, y = a.y + (pc.y - a.y) * k, s = Rn.toScreen(x, y), sc = 1 - k * 0.7;
        const sp = sprite(b.id), d = sp.width / dpr * sc; ctx.globalAlpha = 1 - k * 0.5;
        ctx.drawImage(sp, s.x - d / 2, s.y - d / 2, d, d); ctx.globalAlpha = 1; continue;
      }
      const s = Rn.toScreen(b.x, b.y), sp = sprite(b.id), d = sp.width / dpr;
      ctx.drawImage(sp, s.x - d / 2, s.y - d / 2, d, d);
    }

    // підсвічування биткового шару при розміщенні
    if (g.placing) {
      const c = g.balls[0], s = Rn.toScreen(c.x, c.y);
      ctx.strokeStyle = g.placeValid ? 'rgba(80,255,140,.95)' : 'rgba(255,80,80,.95)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(s.x, s.y, rad * 1.5, 0, 7); ctx.stroke();
      if (g.state.hand === 'head') {
        ctx.fillStyle = 'rgba(80,255,140,.08)'; const a = Rn.toScreen(0, 0), b2 = Rn.toScreen(P.W * 0.25, H);
        ctx.fillRect(Math.min(a.x, b2.x), Math.min(a.y, b2.y), Math.abs(b2.x - a.x), Math.abs(b2.y - a.y));
      }
    }

    // кий
    if (g.cueVisible && g.aim && g.cueDef) {
      const c = g.balls[0], s = Rn.toScreen(c.x, c.y), ang = Rn.screenAngle(g.aim.angle);
      const gap = rad + 5 + (g.aim.pull || 0) * V.s;
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(ang + Math.PI);
      ctx.translate(gap + (g.aim.strike || 0) * V.s, 0);
      const len = Math.min(cw, ch) * 1.1;
      B.drawCueShape(ctx, g.cueDef, len, Math.max(5, R * 0.34 * V.s));
      ctx.restore();
    }
  };

  function drawAim(g) {
    const c = g.balls[0], a = g.aim, cueDef = g.cueDef || B.CUES[0];
    const dx = Math.cos(a.angle), dy = Math.sin(a.angle);
    const hit = P.cast(g.balls, c.x, c.y, dx, dy, 3000);
    const len = Math.min(hit.t, cueDef.aimLen);
    const s0 = Rn.toScreen(c.x, c.y), s1 = Rn.toScreen(c.x + dx * len, c.y + dy * len);
    const rad = R * V.s;
    ctx.save();
    ctx.setLineDash([Math.max(6, rad * 0.7), Math.max(5, rad * 0.5)]); ctx.lineWidth = Math.max(1.6, rad * 0.14);
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.moveTo(s0.x, s0.y); ctx.lineTo(s1.x, s1.y); ctx.stroke();
    ctx.setLineDash([]);
    if (hit.t <= cueDef.aimLen) {
      // «примарний» шар (ghost ball)
      const gs = Rn.toScreen(hit.gx, hit.gy);
      ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = Math.max(1.5, rad * 0.12);
      ctx.beginPath(); ctx.arc(gs.x, gs.y, rad, 0, 7); ctx.stroke();
      if (hit.ball && cueDef.predict >= 1) {
        const ox = hit.ball.x - hit.gx, oy = hit.ball.y - hit.gy, ol = Math.hypot(ox, oy) || 1, ux = ox / ol, uy = oy / ol;
        const L = cueDef.predict >= 2 ? 330 : 220;
        const p1 = Rn.toScreen(hit.ball.x, hit.ball.y), p2 = Rn.toScreen(hit.ball.x + ux * L, hit.ball.y + uy * L);
        ctx.strokeStyle = 'rgba(255,230,120,.95)'; ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
        if (cueDef.predict >= 2) { // напрям биткового шару після удару (по дотичній)
          const tx = -uy, ty = ux, sgn = (dx * tx + dy * ty) >= 0 ? 1 : -1;
          const q2 = Rn.toScreen(hit.gx + tx * sgn * 180, hit.gy + ty * sgn * 180);
          ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.moveTo(gs.x, gs.y); ctx.lineTo(q2.x, q2.y); ctx.stroke();
        }
      } else if (!hit.ball && cueDef.predict >= 3) { // відскок від борту
        const rx = hit.wall === 'x' ? -dx : dx, ry = hit.wall === 'y' ? -dy : dy;
        const q2 = Rn.toScreen(hit.gx + rx * 260, hit.gy + ry * 260);
        ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.moveTo(gs.x, gs.y); ctx.lineTo(q2.x, q2.y); ctx.stroke();
      }
    }
    ctx.restore();
  }

  /* Мініатюра кия для магазину */
  B.renderCuePreview = (canvas, cue) => {
    const d = Math.min(2, window.devicePixelRatio || 1), w = canvas.clientWidth || 260, h = canvas.clientHeight || 44;
    canvas.width = w * d; canvas.height = h * d;
    const x = canvas.getContext('2d'); x.scale(d, d); x.clearRect(0, 0, w, h);
    x.translate(6, h / 2); B.drawCueShape(x, cue, w - 12, h * 0.17);
  };
})();
