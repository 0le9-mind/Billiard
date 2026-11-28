/* Матчі: проти бота та з другом (кімнати, ставки, результати) */
(function () {
  const B = (window.B = window.B || {});
  const $ = (id) => document.getElementById(id);
  const S = () => B.store.get();
  const esc = B.esc;
  const M = (B.match = {});
  let last = null;          // параметри останнього матчу (для реваншу)
  let friend = null;        // стан кімнати друга

  const me = () => ({ name: B.user.name, photo: B.user.photo, isMe: true, cueLv: S().cue, rating: 0 });

  /* ---------------- Бот ---------------- */
  M.startBot = (loc, opp, modeOverride) => {
    const mode = modeOverride || S().mode;
    if (!B.store.spend(opp.stake)) { B.ui.modal('<h3>Недостатньо фішок</h3><p class="c">Потрібно ' + opp.stake + ' 🪙 для цього столу.</p><button class="btn wide" id="mClose">Ок</button>'); $('mClose').onclick = B.ui.closeModal; return; }
    last = { kind: 'bot', loc, opp, mode };
    const first = Math.random() < 0.5 ? 0 : 1;
    B.ui.show('screen-game');
    B.Game.start({
      mode, loc, seed: (Math.random() * 1e9) | 0, first, me: 0, stake: opp.stake,
      players: [me(), { name: opp.name, photo: '', isBot: true, rating: opp.rating, cueLv: opp.cueLevel }],
      onEnd: (r) => {
        B.store.recordResult(r.win);
        if (r.win) B.store.addChips(opp.reward);
        result(r, r.win ? opp.reward : 0, -opp.stake, opp.stake);
      }
    });
  };

  /* ---------------- Результат ---------------- */
  function result(r, got, lost, stake) {
    const win = r.win;
    win ? B.audio.win() : B.audio.lose(); B.haptic(win ? 'ok' : 'err');
    const net = win ? (got - stake) : -stake;
    const canAgain = last && last.kind === 'bot' && S().chips >= last.opp.stake;
    const nextLoc = B.LOC.find((l) => l.needWins === S().wins && l.needWins > 0);
    B.ui.modal(`<div class="res ${win ? 'win' : 'lose'}">
      <div class="big">${win ? '🏆' : '😔'}</div>
      <h3>${win ? 'Перемога!' : 'Поразка'}</h3>
      <p class="c">${esc(r.why || '')}</p>
      <div class="delta ${net >= 0 ? 'plus' : 'minus'}">${net >= 0 ? '+' : '−'}${B.fmt(Math.abs(net))} 🪙</div>
      ${nextLoc && win ? `<p class="c">🔓 Відкрито локацію «${nextLoc.name}»!</p>` : ''}
      <p class="c small">Баланс: ${B.fmt(S().chips)} 🪙 · Перемог: ${S().wins}</p>
      ${canAgain ? '<button class="btn primary wide" id="rAgain">Реванш</button>' : ''}
      <button class="btn wide" id="rMenu">До меню</button></div>`, () => {});
    if ($('rAgain')) $('rAgain').onclick = () => { B.ui.closeModal(); M.startBot(last.loc, last.opp, last.mode); };
    $('rMenu').onclick = () => { B.ui.closeModal(); B.Game.stop(); B.ui.home(); };
  }

  /* ---------------- Гра з другом ---------------- */
  M.openFriend = () => { friend = { mode: S().mode }; drawFriendHome(); };
  M.cancelFriend = () => { if (friend && !friend.playing) { B.Net.close(); friend = null; } };

  function drawFriendHome(msg) {
    const box = $('friendBox'), st = S(), ok = st.chips >= B.CFG.FRIEND_STAKE;
    box.innerHTML = `
      <div class="card2">
        <h3>Створити партію</h3>
        <div class="seg" id="fSeg"><button data-mode="8" class="${friend.mode === '8' ? 'on' : ''}">Вісімка</button><button data-mode="9" class="${friend.mode === '9' ? 'on' : ''}">Дев'ятка</button></div>
        <p class="c">Ставка: <b>50 🪙</b> з кожного. Переможець +50, програвший −50.</p>
        ${ok ? '' : '<p class="warn">Потрібно щонайменше 50 🪙 (зараз ' + B.fmt(st.chips) + ').</p>'}
        <button class="btn primary wide" id="fCreate" ${ok ? '' : 'disabled'}>🔗 Створити посилання-запрошення</button>
      </div>
      <div class="card2">
        <h3>Приєднатися за кодом</h3>
        <input id="fCode" placeholder="Вставте посилання або код (напр. r8abc123)" autocomplete="off" autocapitalize="off">
        <button class="btn wide" id="fJoin" ${ok ? '' : 'disabled'}>Приєднатися</button>
      </div>
      ${msg ? '<p class="warn c">' + esc(msg) + '</p>' : ''}`;
    $('fSeg').querySelectorAll('button').forEach((b) => (b.onclick = () => { friend.mode = b.dataset.mode; drawFriendHome(); }));
    $('fCreate').onclick = createRoom;
    $('fJoin').onclick = () => {
      const m = /r[89][a-z0-9]{6}/i.exec($('fCode').value || '');
      if (!m) return drawFriendHome('Не знайдено код кімнати у тексті.');
      joinRoom(m[0].toLowerCase());
    };
  }

  const hello = () => ({ t: 'hello', name: B.user.name, photo: B.user.photo, cueLv: S().cue, chips: S().chips });

  async function createRoom() {
    B.audio.click();
    const param = B.Net.makeParam(friend.mode);
    friend.param = param; friend.role = 'host';
    $('friendBox').innerHTML = '<div class="card2 c"><div class="spin"></div><p>Створюю кімнату…</p></div>';
    try {
      await B.Net.host(param, {
        onReady: () => showInvite(param),
        onData: (m) => onHostData(m),
        onClose: () => onNetClosed(),
        onError: (e) => drawFriendHome('Помилка мережі: ' + (e && e.type ? e.type : 'не вдалося створити кімнату'))
      });
    } catch (e) { drawFriendHome(e.message); }
  }

  function showInvite(param) {
    const link = B.Net.linkFor(param);
    $('friendBox').innerHTML = `<div class="card2 c">
      <h3>${friend.mode === '8' ? 'Вісімка' : 'Дев\'ятка'} · очікуємо друга</h3>
      <div class="spin"></div>
      <p class="c small">Надішліть посилання другові. Не закривайте цей екран, доки він не приєднається.</p>
      <input id="fLink" readonly value="${esc(link)}">
      <div class="prow"><button class="btn" id="fCopy">Копіювати</button><button class="btn primary" id="fShare">Поділитися в Telegram</button></div>
      <button class="btn danger wide" id="fCancel">Скасувати</button></div>`;
    $('fCopy').onclick = async () => {
      try { await navigator.clipboard.writeText(link); } catch (e) { $('fLink').select(); document.execCommand && document.execCommand('copy'); }
      $('fCopy').textContent = 'Скопійовано ✔';
    };
    $('fShare').onclick = () => B.openLink('https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent('Грай зі мною в більярд 🎱 (' + (friend.mode === '8' ? 'Вісімка' : 'Дев\'ятка') + ', ставка 50 🪙)'));
    $('fCancel').onclick = () => { B.Net.close(); friend = null; B.ui.back(); };
  }

  function onHostData(m) {
    if (!friend) return;
    if (m.t === 'hello') {
      if (friend.playing) return;
      if (!(m.chips >= B.CFG.FRIEND_STAKE)) { B.Net.send({ t: 'reject', why: 'У вас недостатньо фішок (потрібно 50).' }); return; }
      if (S().chips < B.CFG.FRIEND_STAKE) { B.Net.send({ t: 'reject', why: 'У господаря недостатньо фішок.' }); return; }
      const seed = (Math.random() * 1e9) | 0, first = seed % 2;
      B.Net.send({ t: 'start', mode: friend.mode, seed, first, host: { name: B.user.name, photo: B.user.photo, cueLv: S().cue } });
      const guest = { name: String(m.name || 'Друг').slice(0, 40), photo: m.photo || '', cueLv: clampLv(m.cueLv), isMe: false };
      startFriend({ mode: friend.mode, seed, first, me: 0, players: [me(), guest] });
    } else if (friend.playing) B.Game.onNet(m);
  }

  async function joinRoom(param) {
    B.audio.click();
    const p = B.Net.parseParam(param);
    if (!p) return drawFriendHome('Невірний код кімнати.');
    if (S().chips < B.CFG.FRIEND_STAKE) return drawFriendHome('Потрібно щонайменше 50 🪙, щоб грати з другом.');
    friend = friend || {}; friend.mode = p.mode; friend.param = param; friend.role = 'guest';
    B.ui.show('screen-friend', false);
    $('friendBox').innerHTML = '<div class="card2 c"><div class="spin"></div><p>Підключаюсь до друга…</p><button class="btn wide" id="fCancel">Скасувати</button></div>';
    $('fCancel').onclick = () => { B.Net.close(); friend = null; B.ui.home(); };
    try {
      await B.Net.join(param, {
        onOpen: () => B.Net.send(hello()),
        onData: (m) => onGuestData(m),
        onClose: () => onNetClosed(),
        onError: () => { B.Net.close(); B.ui.show('screen-friend', false); friend = { mode: p.mode }; drawFriendHome('Кімнату не знайдено або друг уже закрив її. Попросіть нове посилання.'); }
      });
    } catch (e) { drawFriendHome(e.message); }
  }

  function onGuestData(m) {
    if (!friend) return;
    if (m.t === 'start' && !friend.playing) {
      const host = { name: String(m.host.name || 'Друг').slice(0, 40), photo: m.host.photo || '', cueLv: clampLv(m.host.cueLv), isMe: false };
      if (S().chips < B.CFG.FRIEND_STAKE) { B.Net.send({ t: 'leave' }); return drawFriendHome('Недостатньо фішок.'); }
      startFriend({ mode: m.mode === '9' ? '9' : '8', seed: m.seed | 0, first: m.first ? 1 : 0, me: 1, players: [host, me()] });
    } else if (m.t === 'reject') { B.Net.close(); friend = { mode: friend.mode }; drawFriendHome(m.why || 'Кімнату відхилено.'); }
    else if (friend.playing) B.Game.onNet(m);
  }
  const clampLv = (n) => Math.max(1, Math.min(10, n | 0 || 1));

  function startFriend(cfg) {
    friend.playing = true;
    const stake = B.CFG.FRIEND_STAKE;
    B.store.spend(stake); S().escrow = stake; B.store.save();     // «заморожуємо» ставку; вихід = поразка
    last = { kind: 'friend', mode: cfg.mode };
    B.Net.setHandlers({
      onData: (m) => (cfg.me === 0 ? onHostData(m) : onGuestData(m)),
      onClose: () => onNetClosed()
    });
    B.ui.show('screen-game');
    B.Game.start(Object.assign({
      loc: null, stake, net: B.Net,
      onEnd: (r) => {
        S().escrow = 0;
        B.store.recordResult(r.win);
        if (r.win) B.store.addChips(stake * 2); else B.store.save();
        B.Net.close(); friend = null;
        result(r, r.win ? stake * 2 : 0, -stake, stake);
      }
    }, cfg));
  }

  function onNetClosed() {
    if (friend && friend.playing) { B.Game.onNetClosed(); return; }
    if (friend && !friend.playing && friend.role === 'guest') { /* кімната закрита до початку */ }
  }

  /* ---------------- Запуск застосунку ---------------- */
  M.boot = () => {
    const st = S();
    if (st.escrow > 0) {    // додаток закрито під час гри з другом — зараховуємо поразку
      st.escrow = 0; st.games++; st.losses++; B.store.save();
      B.ui.modal('<h3>Незавершена гра</h3><p class="c">Минулу гру з другом було перервано — її зараховано як поразку (−50 🪙).</p><button class="btn wide" id="mClose">Ок</button>');
      $('mClose').onclick = B.ui.closeModal;
    }
    const p = B.Net.parseParam(B.startParam);
    if (p) { friend = { mode: p.mode }; B.ui.show('screen-friend'); joinRoom(p.code ? 'r' + p.mode + p.code : B.startParam); }
  };
})();
