/* Збереження стану в localStorage + інтеграція з Telegram WebApp */
(function () {
  const B = (window.B = window.B || {});
  const KEY = B.CFG.STORE_KEY;

  const defaults = () => ({
    v: 1,
    chips: B.CFG.START_CHIPS,
    wins: 0,
    losses: 0,
    games: 0,
    ownedCues: [1],
    cue: 1,
    music: true,
    sfx: true,
    escrow: 0,          // фішки, «заморожені» у поточній грі з другом
    lastBonus: 0,
    mode: '8',
    beaten: {}          // ключ суперника -> кількість перемог
  });

  let S = defaults();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) S = Object.assign(defaults(), JSON.parse(raw));
  } catch (e) { /* localStorage недоступний — працюємо в пам'яті */ }

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

  B.store = {
    get: () => S,
    save,
    addChips(n) { S.chips = Math.max(0, S.chips + n); save(); B.ui && B.ui.refreshChips && B.ui.refreshChips(); },
    spend(n) { if (S.chips < n) return false; S.chips -= n; save(); B.ui && B.ui.refreshChips && B.ui.refreshChips(); return true; },
    owns: (lv) => S.ownedCues.includes(lv),
    cue: () => B.CUES[S.cue - 1],
    unlockedIndex() { // кількість відкритих локацій
      let n = 0;
      B.LOC.forEach((l) => { if (S.wins >= l.needWins) n++; });
      return n;
    },
    isUnlocked: (loc) => S.wins >= loc.needWins,
    recordResult(win) {
      S.games++; if (win) S.wins++; else S.losses++; save();
    },
    // Бонус, якщо фішок не вистачає навіть на найдешевшу гру
    bonusReady() {
      return S.chips < 5 && Date.now() - S.lastBonus > B.CFG.BONUS_COOLDOWN_H * 3600e3;
    },
    claimBonus() {
      if (!this.bonusReady()) return false;
      S.lastBonus = Date.now(); S.chips += B.CFG.BONUS_AMOUNT; save(); return true;
    }
  };

  /* ---------------- Telegram ---------------- */
  const tg = window.Telegram && window.Telegram.WebApp;
  B.tg = tg || null;
  const u = (tg && tg.initDataUnsafe && tg.initDataUnsafe.user) || null;

  B.user = {
    id: u ? u.id : 0,
    first: u ? (u.first_name || '') : '',
    last: u ? (u.last_name || '') : '',
    username: u ? (u.username || '') : '',
    photo: u ? (u.photo_url || '') : '',
    inTelegram: !!(tg && tg.initData)
  };
  B.user.name = (B.user.first + ' ' + B.user.last).trim() || B.user.username || 'Гравець';
  B.user.link = B.user.username ? 'https://t.me/' + B.user.username : (B.user.id ? 'tg://user?id=' + B.user.id : '');

  B.startParam = (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) ||
    new URLSearchParams(location.search).get('room') || '';

  B.openLink = (url) => {
    if (tg && /^https:\/\/t\.me\//.test(url) && tg.openTelegramLink) tg.openTelegramLink(url);
    else if (tg && tg.openLink) tg.openLink(url);
    else window.open(url, '_blank');
  };

  B.haptic = (kind) => {
    try {
      const h = tg && tg.HapticFeedback;
      if (!h) return;
      if (kind === 'ok') h.notificationOccurred('success');
      else if (kind === 'err') h.notificationOccurred('error');
      else h.impactOccurred(kind || 'light');
    } catch (e) {}
  };

  B.esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* Колір-аватар за ім'ям (запасний варіант) */
  B.avatarHTML = (name, photo, size, extra) => {
    size = size || 44;
    name = String(name || '?');
    const initials = B.esc(name.trim().split(/\s+/).map((w) => w[0] || '').slice(0, 2).join('').toUpperCase());
    if (photo && !/^https:\/\/[\w.\-]+\/[\w\-./%?=&]*$/i.test(photo)) photo = '';
    let h = 0; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
    const bg = `linear-gradient(135deg,hsl(${h},70%,50%),hsl(${(h + 50) % 360},70%,35%))`;
    const img = photo ? `<img src="${photo}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : '';
    return `<span class="avatar ${extra || ''}" style="width:${size}px;height:${size}px;background:${bg};font-size:${size * 0.38}px"><b>${initials}</b>${img}</span>`;
  };
})();
