/* Інтерфейс: навігація, меню, локації, магазин, профіль, правила */
(function () {
  const B = (window.B = window.B || {});
  const $ = (id) => document.getElementById(id);
  const S = () => B.store.get();
  const esc = B.esc;
  const tg = B.tg;

  const UI = (B.ui = {});
  const stack = ['screen-menu'];
  let current = 'screen-menu';

  /* ---------------- Навігація ---------------- */
  UI.show = (id, push) => {
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
    if (push !== false && id !== current) stack.push(id);
    current = id;
    const inGame = id === 'screen-game';
    $('topbar').classList.toggle('hidden', inGame);
    document.body.classList.toggle('ingame', inGame);
    if (tg && tg.BackButton) { if (id === 'screen-menu' || inGame) tg.BackButton.hide(); else tg.BackButton.show(); }
    if (id === 'screen-locs') renderLocs();
    if (id === 'screen-shop') renderShop();
    if (id === 'screen-profile') renderProfile();
    if (id === 'screen-menu') renderMenu();
  };
  UI.back = () => {
    if (current === 'screen-friend' && B.match) B.match.cancelFriend();
    stack.pop(); const to = stack[stack.length - 1] || 'screen-menu'; UI.show(to, false);
    if (!stack.length) stack.push('screen-menu');
  };
  UI.home = () => { stack.length = 0; stack.push('screen-menu'); UI.show('screen-menu', false); };

  /* ---------------- Модальні ---------------- */
  UI.modal = (html, onClose) => {
    $('modalCard').innerHTML = html; $('modal').classList.remove('hidden');
    $('modal')._onClose = onClose || null;
  };
  UI.closeModal = () => { const m = $('modal'); m.classList.add('hidden'); const f = m._onClose; m._onClose = null; f && f(); };

  /* ---------------- Верхня панель ---------------- */
  UI.refreshChips = () => { $('chipsVal').textContent = B.fmt(S().chips); };
  function refreshToggles() {
    const st = S();
    [['btnMusic', 'gmMusic']].forEach(([a, b]) => [a, b].forEach((id) => { $(id).textContent = st.music ? '🎵' : '🔇'; $(id).classList.toggle('off', !st.music); }));
    [['btnSfx', 'gmSfx']].forEach(([a, b]) => [a, b].forEach((id) => { $(id).textContent = st.sfx ? '🔊' : '🔈'; $(id).classList.toggle('off', !st.sfx); }));
  }
  function toggleMusic() { S().music = !S().music; B.store.save(); B.audio.unlock(); B.audio.applyMusic(); refreshToggles(); }
  function toggleSfx() { S().sfx = !S().sfx; B.store.save(); B.audio.unlock(); refreshToggles(); B.audio.click(); }

  /* ---------------- Меню ---------------- */
  function setMode(m) {
    S().mode = m; B.store.save();
    document.querySelectorAll('#modeSeg button, #modeSeg2 button').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
  }
  function renderMenu() {
    setMode(S().mode);
    let extra = $('bonusBtn');
    if (B.store.bonusReady()) {
      if (!extra) {
        extra = document.createElement('button'); extra.id = 'bonusBtn'; extra.className = 'big gold';
        extra.textContent = '🎁 Безкоштовний бонус +' + B.CFG.BONUS_AMOUNT + ' 🪙';
        extra.onclick = () => { if (B.store.claimBonus()) { B.audio.buy(); UI.refreshChips(); extra.remove(); } };
        document.querySelector('#screen-menu .menu').prepend(extra);
      }
    } else if (extra) extra.remove();
  }

  /* ---------------- Локації ---------------- */
  function renderLocs() {
    const wins = S().wins, un = B.store.unlockedIndex();
    const next = B.LOC[un];
    $('locProgress').innerHTML = next
      ? `Перемог: <b>${wins}</b> · наступна локація «${next.name}» — <b>${wins} / ${next.needWins}</b> перемог`
      : `Перемог: <b>${wins}</b> · усі локації відкрито 🎉`;
    $('locList').innerHTML = B.LOC.map((l, i) => {
      const open = B.store.isUnlocked(l);
      const pct = Math.min(100, Math.round(wins / Math.max(1, l.needWins) * 100));
      const rng = l.opponents[0].rating + '–' + l.opponents[3].rating;
      return `<button class="loc ${open ? '' : 'locked'}" data-i="${i}" style="--a:${l.bg[0]};--b:${l.bg[1]};--felt:${l.felt}">
        <span class="em">${l.emoji}</span>
        <span class="lt"><b>${l.name}</b><small>${l.tag}</small><small class="rt">Рейтинг ${rng}</small></span>
        ${open ? '<span class="go">›</span>' : `<span class="lock"><i>🔒</i><span class="need">${wins} / ${l.needWins} перемог</span><span class="pb"><span style="width:${pct}%"></span></span></span>`}
      </button>`;
    }).join('');
    $('locList').querySelectorAll('.loc').forEach((b) => (b.onclick = () => {
      const l = B.LOC[+b.dataset.i];
      if (!B.store.isUnlocked(l)) { B.haptic('err'); B.audio.foul(); UI.toastIn(b, `Потрібно ${l.needWins} перемог (зараз ${S().wins})`); return; }
      B.audio.click(); openOpponents(l);
    }));
  }
  UI.toastIn = (el, t) => {
    let n = el.querySelector('.tip'); if (!n) { n = document.createElement('span'); n.className = 'tip'; el.appendChild(n); }
    n.textContent = t; n.classList.add('show'); clearTimeout(n._t); n._t = setTimeout(() => n.classList.remove('show'), 1800);
  };
  const chipHTML = (n, ua) => `<span class="cp ${ua ? 'ua' : ''}"><i></i>${B.fmt(n)}</span>`;

  function openOpponents(loc) {
    const mode = S().mode;
    UI.modal(`<h3>${loc.emoji} ${loc.name} <small>· ${mode === '8' ? 'Вісімка' : 'Дев\'ятка'}</small></h3>
      <div class="opps">${loc.opponents.map((o, i) => `
        <div class="opp">
          ${B.avatarHTML(o.name, '', 46)}
          <div class="oi"><b>${esc(o.name)}</b><small>Рейтинг ${o.rating}</small>
            <small>Внесок ${chipHTML(o.stake, o.ua)} → нагорода ${chipHTML(o.reward, o.ua)}</small></div>
          <button class="btn ${S().chips >= o.stake ? 'primary' : ''}" data-i="${i}" ${S().chips >= o.stake ? '' : 'disabled'}>${S().chips >= o.stake ? 'Грати' : 'Мало 🪙'}</button>
        </div>`).join('')}</div>
      <button class="btn wide" id="mClose">Закрити</button>`);
    $('modalCard').querySelectorAll('.opp .btn').forEach((b) => (b.onclick = () => { UI.closeModal(); B.match.startBot(loc, loc.opponents[+b.dataset.i]); }));
    $('mClose').onclick = UI.closeModal;
  }

  /* ---------------- Магазин ---------------- */
  function bar(v, max) { return `<span class="sb"><span style="width:${Math.round(v / max * 100)}%"></span></span>`; }
  function renderShop() {
    const st = S();
    $('cueList').innerHTML = B.CUES.map((c) => {
      const owned = st.ownedCues.includes(c.lv), eq = st.cue === c.lv;
      const btn = eq ? '<button class="btn" disabled>✔ Обрано</button>'
        : owned ? `<button class="btn primary" data-act="eq" data-lv="${c.lv}">Обрати</button>`
        : `<button class="btn ${st.chips >= c.price ? 'gold' : ''}" data-act="buy" data-lv="${c.lv}">${chipHTML(c.price)} Купити</button>`;
      const pr = ['лише лінія', '+ напрям шару', '+ відхилення битка', '+ відскок від борту'][c.predict];
      return `<div class="cue ${eq ? 'eq' : ''}">
        <div class="ch"><b>Рівень ${c.lv} · ${c.name}</b>${btn}</div>
        <canvas class="cp" data-lv="${c.lv}"></canvas>
        <div class="stats">
          <div><label>Лінія прицілу</label>${bar(c.aimLen, 1400)}</div>
          <div><label>Сила удару</label>${bar(c.maxPower, 5300)}</div>
          <div><label>Підкрутка</label>${bar(c.spin, 1)}</div>
          <div><label>Точність</label>${bar(1 - c.err / 0.7, 1)}</div>
        </div><small class="pr">Прогноз: ${pr}</small>
      </div>`;
    }).join('');
    $('cueList').querySelectorAll('canvas.cp').forEach((cv) => B.renderCuePreview(cv, B.CUES[+cv.dataset.lv - 1]));
    $('cueList').querySelectorAll('button[data-act]').forEach((b) => (b.onclick = () => {
      const lv = +b.dataset.lv, c = B.CUES[lv - 1];
      if (b.dataset.act === 'eq') { st.cue = lv; B.store.save(); B.audio.click(); renderShop(); return; }
      if (!B.store.spend(c.price)) { B.audio.foul(); B.haptic('err'); UI.toastIn(b.parentElement, `Не вистачає ${B.fmt(c.price - st.chips)} 🪙`); return; }
      st.ownedCues.push(lv); st.cue = lv; B.store.save(); B.audio.buy(); B.haptic('ok'); renderShop();
    }));
  }

  /* ---------------- Профіль ---------------- */
  function renderProfile() {
    const st = S(), u = B.user, c = B.store.cue();
    const un = B.store.unlockedIndex(), nxt = B.LOC[un];
    $('profileBox').innerHTML = `
      <div class="pcard">
        ${B.avatarHTML(u.name, u.photo, 84)}
        <h3>${esc(u.name)}</h3>
        <div class="handle">${u.username ? '@' + esc(u.username) : (u.inTelegram ? 'username не вказано' : 'Гість (поза Telegram)')}</div>
        <div class="prow">
          <button class="btn primary" id="pOpen" ${u.link ? '' : 'disabled'}>Профіль у Telegram</button>
          <button class="btn" id="pShare" ${u.link ? '' : 'disabled'}>Поділитися</button>
        </div>
      </div>
      <div class="grid4">
        <div><b>${B.fmt(st.chips)}</b><small>🪙 фішок</small></div>
        <div><b>${st.wins}</b><small>перемог</small></div>
        <div><b>${st.losses}</b><small>поразок</small></div>
        <div><b>${st.games}</b><small>ігор</small></div>
      </div>
      <div class="pline"><span>Обраний кий</span><b>Рівень ${c.lv} · ${c.name}</b></div>
      <canvas class="cp wide" id="pCue"></canvas>
      <div class="pline"><span>Відкрито локацій</span><b>${un} / ${B.LOC.length}</b></div>
      <div class="pline"><span>${nxt ? 'До «' + nxt.name + '»' : 'Прогрес'}</span><b>${nxt ? st.wins + ' / ' + nxt.needWins + ' перемог' : 'усе відкрито'}</b></div>
      <div class="pline"><span>Процент перемог</span><b>${st.games ? Math.round(st.wins / st.games * 100) : 0}%</b></div>`;
    B.renderCuePreview($('pCue'), c);
    $('pOpen').onclick = () => u.link && B.openLink(u.link.startsWith('tg://') ? u.link : u.link);
    $('pShare').onclick = () => {
      if (!u.link) return;
      B.openLink('https://t.me/share/url?url=' + encodeURIComponent(u.link) + '&text=' + encodeURIComponent('Мій профіль — грай зі мною в більярд! 🎱'));
    };
  }

  /* ---------------- Правила ---------------- */
  UI.openRules = (tab) => {
    const t8 = `
      <h4>Мета</h4><p>Забити всі кулі своєї групи (суцільні 1–7 або смугасті 9–15), а потім чорну <b>№8</b>.</p>
      <h4>Розбиття</h4><p>Розбиття виконує перший гравець (биток можна поставити за лінією). Забита на розбитті «вісімка» повертається на стіл. Якщо на розбитті нічого не забито — хід переходить без фолу.</p>
      <h4>Розподіл груп</h4><p>Стіл відкритий, доки хтось не забиває першу кулю (не №8) після розбиття — ця група стає вашою, а суперник отримує протилежну.</p>
      <h4>Хід</h4><p>Забили свою кулю без фолу — б'єте далі. Не забили або забили чужу — хід переходить.</p>
      <h4>Фоли</h4><ul><li>Биток забито в лузу.</li><li>Перший дотик — не до кулі своєї групи (до «вісімки» — лише коли вся група забита).</li><li>Жодного дотику до кулі (промах).</li><li>Після дотику жодна куля не забита і не торкнулась борту.</li></ul>
      <p>Після фолу суперник отримує <b>кулю в руках</b> — ставить биток де завгодно.</p>
      <h4>Перемога і поразка</h4><p>Ви виграєте, забивши №8 після всієї своєї групи без фолу. Програєте, якщо №8 забито раніше, разом із фолом (наприклад, биток у лузу) або при здачі.</p>`;
    const t9 = `
      <h4>Мета</h4><p>Куль 9 (№1–9). Першим торкатись потрібно <b>найменшої кулі на столі</b>. Виграє той, хто забив <b>№9</b> легальним ударом.</p>
      <h4>Розбиття</h4><p>Першим має бути торкнутий шар №1. Якщо на розбитті забито №9 — перемога.</p>
      <h4>Хід</h4><p>Забили будь-яку кулю без фолу — б'єте далі. Якщо ні — хід переходить.</p>
      <h4>Комбінації</h4><p>Дев'ятку можна забити після першого дотику до найменшої кулі: прямо, комбінацією або «вдалим» відскоком — усе це перемога, якщо удар без фолу.</p>
      <h4>Фоли</h4><ul><li>Биток у лузі.</li><li>Перший дотик не до найменшої кулі.</li><li>Промах або жодна куля не забита/не торкнулась борту після дотику.</li></ul>
      <p>Після фолу суперник ставить биток де завгодно. Якщо №9 забито з фолом — вона повертається на стіл.</p>`;
    const reward = `
      <h4>Економіка</h4>
      <ul><li>Старт: <b>50 🪙</b> та кий 1-го рівня.</li>
      <li>Проти ботів: кожен вносить ставку, переможець забирає банк (нагорода = 2 × ставка).</li>
      <li>Гра з другом: перемога <b>+50 🪙</b>, поразка <b>−50 🪙</b>. Потрібно мати щонайменше 50 🪙.</li>
      <li>Вихід із гри під час партії зараховується як поразка.</li>
      <li>Нові локації відкриваються за кількістю перемог (Прага — 10).</li></ul>
      <h4>Керування</h4>
      <ul><li><b>Прицілювання:</b> проведіть пальцем по столу; кнопки ⟲ ⟳ — тонке налаштування.</li>
      <li><b>Сила:</b> потягніть повзунок праворуч вниз і відпустіть.</li>
      <li><b>Підкрутка:</b> червона точка на білому колі (накат/відтяжка, бокова). Подвійний тап — скинути.</li>
      <li><b>Куля в руках:</b> перетягніть биток у зручне місце.</li>
      <li>Кращі киї — довша лінія, сильніший удар, більше підкрутки, точніший удар.</li></ul>`;
    const tabs = [['8', 'Вісімка', t8], ['9', 'Дев\'ятка', t9], ['e', 'Нагороди та керування', reward]];
    const cur = tab || S().mode;
    UI.modal(`<h3>📖 Правила гри</h3>
      <div class="tabs">${tabs.map((t) => `<button data-t="${t[0]}" class="${t[0] === cur ? 'on' : ''}">${t[1]}</button>`).join('')}</div>
      <div class="rules" id="rulesBody">${tabs.find((t) => t[0] === cur)[2]}</div>
      <button class="btn wide" id="mClose">Закрити</button>`);
    $('modalCard').querySelectorAll('.tabs button').forEach((b) => (b.onclick = () => {
      $('modalCard').querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
      $('rulesBody').innerHTML = tabs.find((t) => t[0] === b.dataset.t)[2];
    }));
    $('mClose').onclick = UI.closeModal;
  };

  /* ---------------- Ініціалізація ---------------- */
  function init() {
    if (tg) {
      try {
        tg.ready(); tg.expand();
        tg.setHeaderColor && tg.setHeaderColor('#0b1d2a'); tg.setBackgroundColor && tg.setBackgroundColor('#0b1d2a');
        tg.disableVerticalSwipes && tg.disableVerticalSwipes();
        tg.BackButton && tg.BackButton.onClick(() => { if (current === 'screen-game') return; UI.back(); });
      } catch (e) {}
    }
    $('tbAvatar').innerHTML = B.avatarHTML(B.user.name, B.user.photo, 30);
    $('tbName').textContent = B.user.name;
    $('tbUser').onclick = () => UI.show('screen-profile');
    $('btnMusic').onclick = $('gmMusic').onclick = toggleMusic;
    $('btnSfx').onclick = $('gmSfx').onclick = toggleSfx;
    document.querySelectorAll('#modeSeg button, #modeSeg2 button').forEach((b) => (b.onclick = () => { B.audio.click(); setMode(b.dataset.mode); }));
    document.querySelectorAll('[data-back]').forEach((b) => (b.onclick = () => { B.audio.click(); UI.back(); }));
    $('mPlay').onclick = () => { B.audio.click(); UI.show('screen-locs'); };
    $('mFriend').onclick = () => { B.audio.click(); UI.show('screen-friend'); B.match.openFriend(); };
    $('mShop').onclick = () => { B.audio.click(); UI.show('screen-shop'); };
    $('mProfile').onclick = () => { B.audio.click(); UI.show('screen-profile'); };
    $('mRules').onclick = () => { B.audio.click(); UI.openRules(); };
    $('modal').addEventListener('pointerdown', (e) => { if (e.target === $('modal')) UI.closeModal(); });
    $('gmMenu').onclick = () => {
      UI.modal(`<h3>Пауза</h3><p class="c">Вийти з партії? Це буде зараховано як поразка, ставку буде втрачено.</p>
        <button class="btn primary wide" id="gmCont">Продовжити</button>
        <button class="btn wide" id="gmRules">📖 Правила</button>
        <button class="btn danger wide" id="gmQuit">Здатися</button>`);
      $('gmCont').onclick = UI.closeModal;
      $('gmRules').onclick = () => UI.openRules();
      $('gmQuit').onclick = () => { UI.closeModal(); B.Game.resign(); };
    };
    // «розблокування» звуку на першу взаємодію
    const unlock = () => { B.audio.unlock(); };
    ['pointerdown', 'touchend', 'click', 'keydown'].forEach((n) => document.addEventListener(n, unlock, { passive: true }));
    // заборона контекстного меню/виділення в грі
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    B.Game.bind();
    refreshToggles(); UI.refreshChips(); renderMenu();
    $('verLine').textContent = B.user.inTelegram ? '' : 'Відкрито поза Telegram — гостьовий режим';
    B.match && B.match.boot();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
