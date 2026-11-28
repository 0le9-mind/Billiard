/* Правила: «Вісімка» (8-ball) та «Дев'ятка» (9-ball) */
(function () {
  const B = (window.B = window.B || {});
  const P = B.Physics;
  const { W, H, R } = P;

  const FOOT = { x: W * 0.72 + 2 * (R * 2 * 0.866 + 0.6), y: H / 2 };
  const HEAD = { x: W * 0.25, y: H / 2 };

  const groupOf = (id) => (id === 0 ? 'cue' : id === 8 ? 'eight' : id < 8 ? 'solid' : 'stripe');

  const Rules = (B.Rules = { groupOf, FOOT, HEAD });

  Rules.newState = (mode, firstPlayer) => ({
    mode, turn: firstPlayer || 0,
    groups: [null, null],
    breaking: true,
    hand: 'head',          // null | 'head' | 'any' — де можна поставити биток
    winner: null, msg: '', foul: false,
    out: [],               // забиті кулі (для табло)
    shots: 0
  });

  const alive = (balls, pred) => balls.filter((b) => !b.pocketed && b.id !== 0 && (!pred || pred(b.id)));

  function spotFree(balls, spot, ignore) {
    let x = spot.x, tries = 0;
    while (!P.freeSpot(balls, x, spot.y, ignore) && tries < 60) { x += 2 * R + 2; if (x > W - 2 * R) x = spot.x - (tries + 1) * 2 * R; tries++; }
    return { x, y: spot.y };
  }
  function respot(balls, id) {
    const b = balls.find((q) => q.id === id); if (!b) return;
    const s = spotFree(balls, FOOT, id);
    b.pocketed = false; b.pocketAnim = null; b.x = s.x; b.y = s.y; b.vx = b.vy = 0;
  }
  function resetCue(balls) {
    const c = balls[0];
    const s = spotFree(balls, HEAD, 0);
    c.pocketed = false; c.pocketAnim = null; c.x = s.x; c.y = s.y; c.vx = c.vy = 0; c.spinT = c.spinS = 0;
  }

  /* Які кулі зараз «законні» для першого дотику */
  Rules.legalTargets = (state, balls, player) => {
    if (state.mode === '9') {
      const a = alive(balls); if (!a.length) return [];
      return [Math.min(...a.map((b) => b.id))];
    }
    const g = state.groups[player];
    if (!g) return alive(balls, (id) => id !== 8).map((b) => b.id);
    const own = alive(balls, (id) => groupOf(id) === g).map((b) => b.id);
    return own.length ? own : [8];
  };
  Rules.ownLeft = (state, balls, player) => {
    const g = state.groups[player]; if (!g) return 7;
    return alive(balls, (id) => groupOf(id) === g).length;
  };

  /* Оцінка удару. Повертає {foul, msg, keep, winner}. Змінює state та balls (респот). */
  Rules.evaluate = (state, balls, shot) => {
    state.shots++;
    const me = state.turn, opp = 1 - me;
    const nonCue = shot.pocketed.filter((id) => id !== 0);
    const res = { foul: false, msg: '', keep: false, winner: null };
    const reasons = [];
    if (shot.cuePocketed) reasons.push('биток у лузі');
    if (shot.first === null) reasons.push('не торкнулись жодної кулі');

    let legalFirst;
    // «до удару» кулі на столі = ті, що є зараз + забиті цим ударом
    const before = balls.filter((b) => b.id !== 0 && (!b.pocketed || nonCue.includes(b.id))).map((b) => b.id);

    if (state.mode === '9') {
      const low = Math.min(...before);
      legalFirst = (id) => id === low;
      if (shot.first !== null && !legalFirst(shot.first)) reasons.push('першим має бути шар №' + low);
    } else {
      const g = state.groups[me];
      if (!g) legalFirst = (id) => id !== 8;
      else {
        const ownBefore = before.filter((id) => groupOf(id) === g);
        legalFirst = ownBefore.length ? (id) => groupOf(id) === g : (id) => id === 8;
      }
      if (shot.first !== null && !legalFirst(shot.first)) reasons.push('невірний перший шар');
    }

    // після дотику хоч одна куля має бути забита або торкнутись борту (на розбитті — поблажка)
    if (!state.breaking && shot.first !== null && nonCue.length === 0 && shot.cushionAfter === 0) {
      reasons.push('жодна куля не торкнулась борту');
    }

    const foul = reasons.length > 0;
    res.foul = foul;
    if (foul) res.msg = 'Фол: ' + reasons[0] + '.';

    /* ---------- Дев'ятка ---------- */
    if (state.mode === '9') {
      state.out.push(...nonCue);
      if (nonCue.includes(9)) {
        if (!foul) { res.winner = me; res.msg = 'Дев\'ятку забито!'; }
        else { respot(balls, 9); state.out = state.out.filter((i) => i !== 9); }
      }
      if (!res.winner) res.keep = !foul && nonCue.some((i) => i !== 9);
    }
    /* ---------- Вісімка ---------- */
    else {
      let eightHandled = false;
      if (nonCue.includes(8)) {
        eightHandled = true;
        if (state.breaking) {
          respot(balls, 8); nonCue.splice(nonCue.indexOf(8), 1);
        } else {
          const g = state.groups[me];
          const ownBefore = g ? before.filter((id) => groupOf(id) === g).length : 7;
          if (g && ownBefore === 0 && !foul) { res.winner = me; res.msg = 'Чорну вісімку забито!'; }
          else {
            res.winner = opp;
            res.msg = foul ? ('Вісімка забита з фолом (' + reasons[0] + ').') : 'Вісімку забито передчасно.';
          }
        }
      }
      if (!res.winner) {
        // розподіл груп
        if (!state.groups[me] && !foul && !state.breaking) {
          const first = nonCue.find((id) => id !== 8);
          if (first) {
            const gm = groupOf(first);
            state.groups[me] = gm; state.groups[opp] = gm === 'solid' ? 'stripe' : 'solid';
            res.msg = (me === 0 ? 'Ви граєте ' : 'Суперник грає ') + (gm === 'solid' ? 'суцільними (1–7)' : 'смугастими (9–15)') + '.';
          }
        }
        state.out.push(...nonCue);
        const g = state.groups[me];
        if (!foul) {
          if (!g) res.keep = nonCue.length > 0;
          else res.keep = nonCue.some((id) => groupOf(id) === g);
        }
        void eightHandled;
      } else state.out.push(...nonCue.filter((i) => i !== 8));
    }

    state.breaking = false;
    if (res.winner !== null) { state.winner = res.winner; state.hand = null; state.msg = res.msg; state.foul = foul; return res; }

    if (shot.cuePocketed) resetCue(balls);
    if (foul) { state.hand = 'any'; state.turn = opp; }
    else if (res.keep) { state.hand = null; }
    else { state.turn = opp; state.hand = null; }
    state.foul = foul;
    state.msg = res.msg;
    return res;
  };

  /* Знімок стану для мережі */
  Rules.snapshot = (state, balls) => ({
    s: JSON.parse(JSON.stringify(state)),
    b: balls.map((b) => [b.id, +b.x.toFixed(2), +b.y.toFixed(2), b.pocketed ? 1 : 0])
  });
  Rules.restore = (snap, state, balls) => {
    Object.keys(state).forEach((k) => delete state[k]);
    Object.assign(state, JSON.parse(JSON.stringify(snap.s)));
    snap.b.forEach(([id, x, y, p]) => {
      const b = balls.find((q) => q.id === id); if (!b) return;
      b.x = x; b.y = y; b.pocketed = !!p; b.vx = b.vy = 0; b.spinT = b.spinS = 0; if (!p) b.pocketAnim = null;
    });
  };
})();
