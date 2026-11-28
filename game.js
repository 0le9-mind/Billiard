/* Ігровий контролер: цикл, хід гравця/бота/друга, керування, табло */
(function () {
  const B = (window.B = window.B || {});
  const P = B.Physics, Rl = B.Rules, Rn = B.Render;
  const { W, H, R } = P;
  const $ = (id) => document.getElementById(id);
  const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const gauss = () => { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); };

  const G = (B.Game = {
    balls: [], state: null, aim: { angle: 0, pull: 0, strike: 0 }, aimVisible: false, cueVisible: false,
    placing: false, placeValid: true, cueDef: null, phase: 'idle', running: false
  });

  let cfg = null, me = 0, players = [], shot = null, pendingResult = null, authority = false;
  let power = 0, spin = [0, 0], lastTime = 0, acc = 0, raf = 0, turnLeft = 0, lastAimSent = 0, tweenFn = null, timers = [];
  let dragMode = null, lastValidPos = null, lastBall = 0, toastT = 0;

  const later = (fn, ms) => { const id = setTimeout(() => { timers = timers.filter((t) => t !== id); fn(); }, ms); timers.push(id); };

  const ev = {
    ball: (v) => { const n = performance.now(); if (n - lastBall > 18) { B.audio.ball(v); lastBall = n; } },
    cushion: (v) => B.audio.cushion(v),
    pocket: () => { B.audio.pocket(); B.haptic('medium'); }
  };

  /* ---------------- Запуск / зупинка ---------------- */
  G.start = (c) => {
    G.stop();
    cfg = c; players = c.players; me = c.me;
    G.balls = P.rack(c.mode, c.seed);
    G.state = Rl.newState(c.mode, c.first);
    G.running = true; G.phase = 'idle'; authority = false; pendingResult = null; power = 0; spin = [0, 0];
    G.cueDef = B.CUES[players[G.state.turn].cueLv - 1];
    Rn.setLocation(c.loc || null);
    $('screen-game').classList.toggle('nine', c.mode === '9');
    setupHUD();
    requestAnimationFrame(() => { Rn.resize(); lastTime = performance.now(); loop(lastTime); beginTurn(true); });
  };
  G.stop = () => {
    G.running = false; cancelAnimationFrame(raf); timers.forEach(clearTimeout); timers = []; G.phase = 'idle'; G.aimVisible = G.cueVisible = false;
  };
  G.resign = () => { if (G.phase === 'over') return; if (cfg.net) cfg.net.send({ t: 'leave' }); finish(1 - me, 'Ви здалися'); };

  /* ---------------- Цикл ---------------- */
  function loop(now) {
    if (!G.running) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - lastTime) / 1000); lastTime = now;
    if (tweenFn) tweenFn(now);
    if (G.phase === 'sim') {
      acc += dt;
      let n = 0;
      while (acc >= P.DT && n < 24) { P.step(G.balls, shot, ev); acc -= P.DT; n++; if (!P.moving(G.balls)) break; }
      if (!P.moving(G.balls)) { acc = 0; simDone(); }
    }
    if (G.phase === 'aim' && isMyInput()) {
      turnLeft -= dt; updateTimer();
      if (turnLeft <= 0) onTimeout();
    }
    Rn.draw(G, dt);
  }

  const isMyInput = () => G.state && G.state.turn === me && !players[me].isBot && !G.state.winner;

  /* ---------------- Початок ходу ---------------- */
  function beginTurn(first) {
    const st = G.state; if (st.winner !== null) return;
    G.phase = 'aim'; G.aimVisible = false; G.cueVisible = true; G.placing = false;
    G.cueDef = B.CUES[players[st.turn].cueLv - 1];
    const cue = G.balls[0];
    if (!P.freeSpot(G.balls.filter((b) => b.id !== 0), cue.x, cue.y, -1)) { /* биток стоїть на кулі — шукаємо вільне місце */ const s = findFree(); cue.x = s.x; cue.y = s.y; }
    power = 0; G.aim.pull = 0; G.aim.strike = 0; setPowerUI(0);
    // кут за замовчуванням: на найближчу «законну» кулю
    const t = Rl.legalTargets(st, G.balls, st.turn).map((id) => G.balls.find((b) => b.id === id)).filter(Boolean)[0] || G.balls.find((b) => b.id && !b.pocketed);
    if (t && (first || !isMyInput() || G.aim.angle === undefined)) G.aim.angle = Math.atan2(t.y - cue.y, t.x - cue.x);
    updateHUD();
    if (isMyInput()) {
      turnLeft = B.CFG.TURN_SECONDS; G.aimVisible = true; G.placing = !!st.hand; G.placeValid = true; lastValidPos = { x: cue.x, y: cue.y };
      lockControls(false);
      if (st.hand) toast(st.hand === 'head' ? 'Можна перемістити биток (за лінією)' : 'Куля в руках — поставте биток куди завгодно');
    } else {
      lockControls(true);
      if (players[st.turn].isBot) later(botTurn, 800);
    }
  }
  function findFree() {
    for (let r = 0; r < 600; r += 30) for (let a = 0; a < 6.3; a += 0.5) {
      const x = Rl.HEAD.x + Math.cos(a) * r, y = H / 2 + Math.sin(a) * r;
      if (P.freeSpot(G.balls.filter((b) => b.id !== 0), x, y, -1)) return { x, y };
    }
    return Rl.HEAD;
  }

  /* ---------------- Бот ---------------- */
  function botTurn() {
    if (!G.running || G.phase !== 'aim') return;
    const st = G.state, p = players[st.turn];
    const plan = B.AI.plan(st, G.balls, st.turn, p.rating, p.cueLv);
    const from = G.aim.angle, d = wrapA(plan.angle - from), t0 = performance.now(), dur = 650 + Math.abs(d) * 250;
    G.aimVisible = false; G.cueVisible = true;
    tweenFn = (now) => {
      const k = Math.min(1, (now - t0) / dur), e = k * k * (3 - 2 * k);
      G.aim.angle = from + d * e;
      if (k >= 1) { tweenFn = null; pullThenShoot(plan); }
    };
  }
  function pullThenShoot(plan) {
    const t0 = performance.now(), maxPull = 150 * (plan.power / B.CUES[players[G.state.turn].cueLv - 1].maxPower) + 20;
    tweenFn = (now) => {
      const k = Math.min(1, (now - t0) / 520); G.aim.pull = maxPull * k;
      if (k >= 1) { tweenFn = null; launch({ angle: plan.angle, power: plan.power, spin: plan.spin, place: plan.place, ratio: plan.power / G.cueDef.maxPower }, true); }
    };
  }

  /* ---------------- Удар ---------------- */
  function launch(p, auth) {
    if (G.phase === 'sim') return;
    authority = auth; shot = P.newShot(); pendingResult = authority ? null : pendingResult;
    const cue = G.balls[0];
    if (p.place) { cue.x = p.place.x; cue.y = p.place.y; }
    G.aimVisible = false; G.placing = false; lockControls(true);
    G.aim.angle = p.angle;
    const t0 = performance.now(), from = G.aim.pull || 0;
    // анімація удару кия
    tweenFn = (now) => {
      const k = Math.min(1, (now - t0) / 90);
      G.aim.strike = -5 * k; G.aim.pull = from * (1 - k);
      if (k >= 1) {
        tweenFn = null; G.aim.strike = 0; G.aim.pull = 0;
        B.audio.cue(p.ratio !== undefined ? p.ratio : Math.min(1, p.power / 5300)); B.haptic('light');
        G.state.hand = null;
        P.strike(cue, p.angle, p.power, p.spin[0], p.spin[1]);
        G.phase = 'sim'; acc = 0; G.cueVisible = true;
        later(() => { if (G.phase === 'sim') G.cueVisible = false; }, 140);
      }
    };
    if (authority && cfg.net && !players[G.state.turn].isBot) {
      cfg.net.send({ t: 'shot', angle: p.angle, power: p.power, spin: p.spin, place: p.place || null, ratio: p.ratio });
    }
    updateHUD();
  }

  function simDone() {
    G.phase = 'post'; G.cueVisible = false;
    if (authority) {
      const res = Rl.evaluate(G.state, G.balls, shot);
      afterResult(res);
      if (cfg.net) cfg.net.send({ t: 'result', snap: Rl.snapshot(G.state, G.balls), foul: res.foul });
    } else if (pendingResult) {
      applyRemote(pendingResult); pendingResult = null;
    } else G.phase = 'waitResult';
  }
  function applyRemote(m) {
    Rl.restore(m.snap, G.state, G.balls);
    afterResult({ foul: m.foul, winner: G.state.winner });
  }
  function afterResult(res) {
    const st = G.state;
    if (res.foul) { B.audio.foul(); }
    if (st.msg) toast(st.msg, res.foul);
    updateHUD();
    if (st.winner !== null) { later(() => finish(st.winner, st.msg), 1100); return; }
    later(() => { if (G.running) beginTurn(false); }, st.msg ? 1000 : 450);
  }
  function onTimeout() {
    turnLeft = 99; G.state.foul = true; G.state.hand = 'any'; G.state.turn = 1 - me; G.state.msg = 'Час вийшов — хід переходить';
    toast(G.state.msg, true); B.audio.foul();
    if (cfg.net) cfg.net.send({ t: 'timeout', snap: Rl.snapshot(G.state, G.balls) });
    G.aimVisible = false; lockControls(true);
    later(() => beginTurn(false), 800);
  }

  function finish(winner, why) {
    if (G.phase === 'over') return;
    G.phase = 'over'; G.aimVisible = G.cueVisible = false; lockControls(true);
    cfg.onEnd && cfg.onEnd({ win: winner === me, winner, why, mode: cfg.mode });
  }

  /* ---------------- Мережа ---------------- */
  G.onNet = (m) => {
    if (!G.running) return;
    if (m.t === 'aim') {
      if (G.phase === 'aim' && G.state.turn !== me) {
        G.aim.angle = m.a; G.aim.pull = m.pull || 0; G.cueVisible = true;
        if (m.x) { G.balls[0].x = m.x; G.balls[0].y = m.y; }
      }
    } else if (m.t === 'shot') {
      if (G.state.turn === me) return;       // чужий удар у мій хід — ігноруємо
      tweenFn = null; G.aim.pull = m.pull || 0;
      launch({ angle: m.angle, power: m.power, spin: m.spin, place: m.place, ratio: m.ratio }, false);
    } else if (m.t === 'result') {
      if (G.phase === 'waitResult') applyRemote(m); else pendingResult = m;
    } else if (m.t === 'timeout') {
      Rl.restore(m.snap, G.state, G.balls); toast(G.state.msg, true); B.audio.foul(); tweenFn = null; later(() => beginTurn(false), 800);
    } else if (m.t === 'leave') finish(me, 'Суперник покинув гру');
  };
  G.onNetClosed = () => { if (G.running && G.phase !== 'over' && G.state.winner === null) finish(me, "Зв'язок із суперником втрачено"); };

  /* ---------------- Керування ---------------- */
  const stage = () => $('stage');
  function pointerWorld(e) { const r = $('cv').getBoundingClientRect(); return Rn.toWorld(e.clientX - r.left, e.clientY - r.top); }

  function lockControls(lock) { $('powerWrap').classList.toggle('locked', lock); $('fine').classList.toggle('locked', lock); $('spinWrap').classList.toggle('locked', lock); }

  function sendAim() {
    if (!cfg || !cfg.net || !isMyInput()) return;
    const n = performance.now(); if (n - lastAimSent < 70) return; lastAimSent = n;
    cfg.net.send({ t: 'aim', a: +G.aim.angle.toFixed(4), pull: +(G.aim.pull || 0).toFixed(1), x: +G.balls[0].x.toFixed(1), y: +G.balls[0].y.toFixed(1) });
  }

  function onDown(e) {
    B.audio.unlock();
    if (G.phase !== 'aim' || !isMyInput()) return;
    const w = pointerWorld(e), cue = G.balls[0];
    if (G.state.hand && Math.hypot(w.x - cue.x, w.y - cue.y) < R * 3) dragMode = 'place'; else dragMode = 'aim';
    $('cv').setPointerCapture && $('cv').setPointerCapture(e.pointerId);
    onMove(e);
  }
  function onMove(e) {
    if (!dragMode || G.phase !== 'aim') return;
    const w = pointerWorld(e), cue = G.balls[0];
    if (dragMode === 'place') {
      const maxX = G.state.hand === 'head' ? Rl.HEAD.x : W - R;
      const x = Math.max(R, Math.min(maxX, w.x)), y = Math.max(R, Math.min(H - R, w.y));
      cue.x = x; cue.y = y;
      G.placeValid = P.freeSpot(G.balls, x, y, 0); if (G.placeValid) lastValidPos = { x, y };
    } else {
      const dx = w.x - cue.x, dy = w.y - cue.y;
      if (Math.hypot(dx, dy) > 8) G.aim.angle = Math.atan2(dy, dx);
    }
    sendAim();
  }
  function onUp() {
    if (dragMode === 'place' && !G.placeValid && lastValidPos) { G.balls[0].x = lastValidPos.x; G.balls[0].y = lastValidPos.y; G.placeValid = true; }
    dragMode = null;
  }

  /* Шкала сили */
  function setPowerUI(v) { $('powerFill').style.height = (v * 100) + '%'; $('powerKnob').style.top = (v * 100) + '%'; $('powerVal').textContent = Math.round(v * 100); }
  function powerFromEvent(e) { const r = $('powerBar').getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)); }
  let powerDrag = false;
  function pDown(e) {
    B.audio.unlock();
    if (G.phase !== 'aim' || !isMyInput()) return;
    powerDrag = true; $('powerBar').setPointerCapture && $('powerBar').setPointerCapture(e.pointerId); pMove(e);
  }
  function pMove(e) {
    if (!powerDrag) return;
    power = powerFromEvent(e); setPowerUI(power); G.aim.pull = power * 170; sendAim();
  }
  function pUp() {
    if (!powerDrag) return; powerDrag = false;
    if (G.phase !== 'aim') return;
    if (power < 0.04) { power = 0; setPowerUI(0); G.aim.pull = 0; return; }
    if (G.state.hand && !G.placeValid) { toast('Биток не можна ставити сюди', true); G.aim.pull = 0; setPowerUI(0); return; }
    fire();
  }
  function fire() {
    const cue = G.cueDef, cb = G.balls[0];
    const ratio = 0.06 + 0.94 * power;
    let ang = G.aim.angle + gauss() * (cue.err * (0.35 + 0.65 * power)) * Math.PI / 180 * 0.5;
    const place = (G.state.hand || G.state.breaking) ? { x: cb.x, y: cb.y } : null;
    const msg = { angle: ang, power: cue.maxPower * ratio, spin: spin.slice(), place, ratio };
    launch(msg, true);
    power = 0; setTimeout(() => setPowerUI(0), 150);
  }

  /* Підкрутка */
  function spinFromEvent(e) {
    const c = $('spin'), r = c.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, rad = r.width / 2 * 0.78;
    let x = (e.clientX - cx) / rad, y = (e.clientY - cy) / rad;
    const lim = (G.cueDef ? G.cueDef.spin : 0.2), l = Math.hypot(x, y);
    if (l > lim) { x = x / l * lim; y = y / l * lim; }
    spin = [x, -y];       // y вгору = накат
    drawSpin();
  }
  function drawSpin() {
    const c = $('spin'), d = Math.min(2, window.devicePixelRatio || 1), s = c.clientWidth || 70;
    if (c.width !== s * d) { c.width = c.height = s * d; }
    const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, s, s);
    const r = s / 2 - 3, lim = G.cueDef ? G.cueDef.spin : 0.2;
    const g = x.createRadialGradient(s * 0.4, s * 0.35, 2, s / 2, s / 2, r); g.addColorStop(0, '#fff'); g.addColorStop(1, '#c9c9c0');
    x.fillStyle = g; x.beginPath(); x.arc(s / 2, s / 2, r, 0, 7); x.fill();
    x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 1; x.beginPath(); x.moveTo(s / 2, 3); x.lineTo(s / 2, s - 3); x.moveTo(3, s / 2); x.lineTo(s - 3, s / 2); x.stroke();
    x.strokeStyle = 'rgba(40,120,255,.9)'; x.setLineDash([3, 3]); x.beginPath(); x.arc(s / 2, s / 2, r * lim, 0, 7); x.stroke(); x.setLineDash([]);
    x.fillStyle = '#e02020'; x.beginPath(); x.arc(s / 2 + spin[0] * r, s / 2 - spin[1] * r, Math.max(4, s * 0.07), 0, 7); x.fill();
  }
  let spinDrag = false;

  /* Тонке прицілювання */
  let fineTimer = 0;
  function fineStart(dir) {
    if (G.phase !== 'aim' || !isMyInput()) return;
    const stepF = () => { G.aim.angle += dir * 0.0016; sendAim(); }; stepF();
    clearInterval(fineTimer); fineTimer = setInterval(stepF, 16);
  }
  const fineStop = () => clearInterval(fineTimer);

  /* ---------------- HUD ---------------- */
  function setupHUD() {
    [0, 1].forEach((i) => {
      const p = players[i];
      $('p' + i + 'av').innerHTML = B.avatarHTML(p.name, p.photo, 38);
      $('p' + i + 'name').textContent = p.name + (i === me ? ' (ви)' : '');
      $('p' + i + 'sub').textContent = p.rating ? 'Рейтинг ' + p.rating : (p.isMe ? 'Telegram' : '');
    });
    $('modeTag').textContent = cfg.mode === '8' ? '8 Ball' : '9 Ball';
    $('stakeTag').innerHTML = cfg.stake ? '🪙 ' + B.fmt(cfg.stake) : '';
    spin = [0, 0]; drawSpin();
  }
  function updateHUD() {
    const st = G.state; if (!st) return;
    [0, 1].forEach((i) => $('pl' + i).classList.toggle('active', st.turn === i && st.winner === null));
    if (cfg.mode === '8') {
      [0, 1].forEach((i) => {
        const g = st.groups[i], el = $('p' + i + 'tray');
        if (!g) { el.innerHTML = '<em>' + (st.breaking ? 'розбиття' : 'відкритий стіл') + '</em>'; return; }
        const ids = g === 'solid' ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15];
        if (G.balls.find((b) => b.id === 8 && !b.pocketed) && ids.every((id) => G.balls.find((b) => b.id === id).pocketed)) ids.length = 0, ids.push(8);
        el.innerHTML = (g === 'solid' ? '<em>суцільні</em>' : '<em>смугасті</em>') + ids.map((id) => {
          const pk = G.balls.find((b) => b.id === id).pocketed; return '<span class="' + (pk ? 'out' : '') + '">' + B.ballHTML(id, 15) + '</span>';
        }).join('');
      });
    } else {
      const lowest = Math.min(...G.balls.filter((b) => b.id && !b.pocketed).map((b) => b.id));
      $('nineRow').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((id) => {
        const pk = G.balls.find((b) => b.id === id).pocketed;
        return '<span class="' + (pk ? 'out' : '') + (id === lowest ? ' next' : '') + '">' + B.ballHTML(id, 20) + '</span>';
      }).join('');
      [0, 1].forEach((i) => ($('p' + i + 'tray').innerHTML = ''));
    }
    updateTimer();
  }
  function updateTimer() {
    const on = isMyInput() && G.phase === 'aim';
    $('tbar').style.width = on ? Math.max(0, turnLeft / B.CFG.TURN_SECONDS * 100) + '%' : '0%';
    $('turnTxt').textContent = G.state.winner !== null ? '' : (G.state.turn === me ? 'Ваш хід' : 'Хід: ' + players[G.state.turn].name);
  }
  function toast(t, bad) {
    const el = $('toast'); el.textContent = t; el.classList.toggle('bad', !!bad); el.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2200);
  }
  G.toast = toast;

  /* ---------------- Прив'язка подій ---------------- */
  G.bind = () => {
    const cv = $('cv');
    cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onUp);
    const pb = $('powerBar');
    pb.addEventListener('pointerdown', pDown); pb.addEventListener('pointermove', pMove);
    pb.addEventListener('pointerup', pUp); pb.addEventListener('pointercancel', pUp);
    const sp = $('spin');
    sp.addEventListener('pointerdown', (e) => { if (G.phase !== 'aim' || !isMyInput()) return; spinDrag = true; sp.setPointerCapture(e.pointerId); spinFromEvent(e); });
    sp.addEventListener('pointermove', (e) => { if (spinDrag) spinFromEvent(e); });
    sp.addEventListener('pointerup', () => (spinDrag = false));
    sp.addEventListener('dblclick', () => { spin = [0, 0]; drawSpin(); });
    ['fineL', 'fineR'].forEach((id, i) => {
      const b = $(id), d = i ? 1 : -1;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); fineStart(d); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((n) => b.addEventListener(n, fineStop));
    });
    window.addEventListener('resize', () => { if (G.running) Rn.resize(); });
    Rn.init(cv);
  };
})();
