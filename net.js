/* Гра з другом: P2P через PeerJS (публічний сигнальний сервер, бекенд не потрібен) */
(function () {
  const B = (window.B = window.B || {});
  let peer = null, conn = null, loading = null, lastRx = 0, pinger = 0, handlers = {};

  function loadLib() {
    if (window.Peer) return Promise.resolve();
    if (loading) return loading;
    loading = new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = B.CFG.PEER_CDN; s.onload = res;
      s.onerror = () => rej(new Error('Не вдалося завантажити мережевий модуль. Перевірте інтернет.')); document.head.appendChild(s);
    });
    return loading;
  }
  const rand = (n) => { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; let s = ''; for (let i = 0; i < n; i++) s += a[Math.floor(Math.random() * a.length)]; return s; };

  function wire(c) {
    conn = c; lastRx = Date.now();
    c.on('open', () => { handlers.onOpen && handlers.onOpen(); startPing(); });
    c.on('data', (m) => { lastRx = Date.now(); if (m && m.t === 'ping') return; handlers.onData && handlers.onData(m); });
    c.on('close', () => { stopPing(); handlers.onClose && handlers.onClose(); });
    c.on('error', () => { handlers.onClose && handlers.onClose(); });
    if (c.open) { handlers.onOpen && handlers.onOpen(); startPing(); }
  }
  function startPing() {
    stopPing();
    pinger = setInterval(() => {
      if (!conn || !conn.open) return;
      try { conn.send({ t: 'ping' }); } catch (e) {}
      if (Date.now() - lastRx > 15000) { stopPing(); handlers.onClose && handlers.onClose(); }
    }, 3000);
  }
  const stopPing = () => clearInterval(pinger);

  B.Net = {
    makeParam: (mode) => 'r' + mode + rand(6),
    parseParam: (s) => { const m = /^r([89])([a-z0-9]{6})$/i.exec(s || ''); return m ? { mode: m[1] === '8' ? '8' : '9', code: m[2].toLowerCase() } : null; },
    linkFor(param) {
      const bot = B.CFG.BOT_USERNAME, app = B.CFG.APP_NAME;
      if (bot && bot !== 'YOUR_BOT_USERNAME') return `https://t.me/${bot}/${app}?startapp=${param}`;
      return location.origin + location.pathname + '?room=' + param;
    },
    async host(param, h) {
      this.close(); handlers = h; const { code } = this.parseParam(param);
      await loadLib();
      peer = new Peer(B.CFG.PEER_PREFIX + code);
      peer.on('open', () => h.onReady && h.onReady());
      peer.on('connection', (c) => { if (conn && conn.open) { c.close(); return; } wire(c); });
      peer.on('error', (e) => h.onError && h.onError(e));
    },
    async join(param, h) {
      this.close(); handlers = h; const { code } = this.parseParam(param);
      await loadLib();
      peer = new Peer();
      peer.on('open', () => {
        const c = peer.connect(B.CFG.PEER_PREFIX + code, { reliable: true });
        const to = setTimeout(() => { if (!c.open) h.onError && h.onError(new Error('timeout')); }, 14000);
        c.on('open', () => clearTimeout(to));
        wire(c);
      });
      peer.on('error', (e) => h.onError && h.onError(e));
    },
    send(m) { try { if (conn && conn.open) conn.send(m); } catch (e) {} },
    setHandlers(h) { handlers = h; },
    close() {
      stopPing(); handlers = {};
      try { conn && conn.close(); } catch (e) {} try { peer && peer.destroy(); } catch (e) {}
      conn = peer = null;
    }
  };
})();
