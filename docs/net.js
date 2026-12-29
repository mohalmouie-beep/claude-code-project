// طبقة الاتصال. وضعان بنفس الواجهة { send, close, wake, hosting }:
//   server : كل اللاعبين يتصلون بخادم (server.js)
//   p2p    : جهاز صاحب الغرفة يشغّل اللعبة، والبقية يتصلون به مباشرة عبر WebRTC.
//            خدمة PeerJS المجانية تعرّف الأجهزة ببعضها فقط.
const PREFIX = 'kalak-ar-v1-';
const peerOpts = () => ({ ...(window.KALAK_PEER ?? {}) }); // تُستبدل في الاختبارات بخادم محلي
const PING = 4000, DEAD = 13000;

export function openLink(o) {
  if (document.documentElement.dataset.net === 'server') return serverLink(o);
  const saved = o.tab.get('hosting');
  if (o.hello.t === 'create' || (saved && saved.room.code === String(o.hello.code))) return hostLink(o, o.hello.t === 'create' ? null : saved);
  return guestLink(o);
}

function serverLink({ hello, onmessage, onclose }) {
  const s = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  const send = m => { if (s.readyState === 1) s.send(JSON.stringify(m)); };
  let ended = false;
  const beat = setInterval(() => send({ t: 'ping' }), 20000);
  const over = () => { if (ended) return; ended = true; clearInterval(beat); onclose(); };
  s.onopen = () => send(hello);
  s.onmessage = e => onmessage(JSON.parse(e.data));
  s.onclose = over;
  return { send, close: () => { ended = true; clearInterval(beat); s.close(); }, wake: () => { if (s.readyState > 1) over(); } };
}

function guestLink({ hello, onmessage, onclose }) {
  let ended = false, conn, heard = Date.now(), img;
  const peer = new Peer(peerOpts());
  const stop = () => { ended = true; clearInterval(beat); setTimeout(() => peer.destroy(), 400); }; // مهلة لتصل آخر رسالة
  const over = () => { if (!ended) { stop(); onclose(); } };
  const send = m => { if (conn?.open) conn.send(m); };
  const beat = setInterval(() => { if (Date.now() - heard > DEAD) over(); else send({ t: 'ping' }); }, PING);
  peer.on('open', () => {
    if (ended) return;
    conn = peer.connect(PREFIX + hello.code, { reliable: true });
    conn.on('open', () => { heard = Date.now(); send(hello); });
    conn.on('data', m => {
      if (ended || !m || typeof m !== 'object') return;
      heard = Date.now();
      if (m.t === 'pong') return;
      if (m.q) { if (m.q.sameImg) m.q.img = img; else img = m.q.img; }
      onmessage(m);
    });
    conn.on('close', over);
    conn.on('error', over);
  });
  // انقطاع خدمة التعارف بعد نجاح الاتصال لا يؤثر على اللعب
  peer.on('error', () => { if (!conn?.open) over(); });
  return { send, close: () => { if (!ended) stop(); }, wake: () => { if (Date.now() - heard > DEAD || !conn?.open) over(); } };
}

function hostLink({ hello, tab, onmessage }, saved) {
  let ended = false, room, me, peer, code = saved?.room.code, lock;
  const key = saved?.key ?? Math.random().toString(36).slice(2) + Date.now().toString(36);
  const conns = new Set();
  const load = Promise.all([import('./game/room.js'), import('./game/bank.js')]);
  const giveUp = setTimeout(() => { if (!room) fail('تعذّر فتح الغرفة، تأكد من اتصالك بالإنترنت وحاول مرة ثانية'); }, 20000);
  const fail = m => { if (!ended) { onmessage({ t: 'noroom', m }); } };
  const mine = m => { if (!ended) onmessage(m); };

  async function begin() {
    if (room || ended) return;
    const [{ Room }, { bank }] = await load;
    if (room || ended) return;
    room = saved ? Room.restore(saved.room, bank) : new Room(code, bank);
    room.onchange = () => { if (!ended) tab.set('hosting', { key, room: room.save() }); };
    const out = room.join(hello, mine);
    if (out.error) return fail(out.error);
    me = out.player;
    awake();
  }
  function open() {
    if (ended) return;
    peer?.destroy();
    if (!saved && !room) code = String(10000 + crypto.getRandomValues(new Uint32Array(1))[0] % 90000);
    const p = peer = new Peer(PREFIX + code, { ...peerOpts(), token: key });
    p.on('open', begin);
    p.on('connection', accept);
    p.on('disconnected', () => setTimeout(revive, 1500));
    p.on('error', e => {
      if (p !== peer || ended) return;
      // الرمز مستخدم: غرفة جديدة تأخذ رمزًا آخر، والغرفة القائمة تنتظر تحرّر رمزها
      if (e.type === 'unavailable-id') setTimeout(open, room || saved ? 2500 : 0);
      else setTimeout(revive, 3000);
    });
  }
  function revive() {
    if (ended || !peer) return;
    if (peer.destroyed) open(); else if (peer.disconnected) peer.reconnect();
  }
  function accept(conn) {
    let player, budget = 40, heard = Date.now(), img;
    const send = m => {
      if (!conn.open) return;
      if (m.q?.img) { // لا نعيد إرسال الصورة نفسها مع كل تحديث
        if (m.q.img === img) { const { img: _, ...q } = m.q; m = { ...m, q: { ...q, sameImg: true } }; } else img = m.q.img;
      }
      conn.send(m);
    };
    const c = { send, conn, gone: () => { conns.delete(c); clearInterval(t); if (player) room.drop(player, send); player = null; } };
    const t = setInterval(() => { budget = 40; if (Date.now() - heard > DEAD * 1.5) { conn.close(); c.gone(); } }, 5000);
    conns.add(c);
    conn.on('data', m => {
      heard = Date.now();
      if (ended || --budget < 0 || !m || typeof m !== 'object' || JSON.stringify(m).length > 4096) return;
      if (m.t === 'ping') return send({ t: 'pong' });
      if (m.t === 'join') {
        if (player || !room || typeof m.token !== 'string' || m.token.length < 16 || m.token.length > 64) return;
        const out = room.join(m, send);
        if (out.error) return send({ t: 'noroom', m: out.error });
        player = out.player;
        return;
      }
      if (player && player.send === send) { room.handle(player, m); if (m.t === 'leave') player = null; }
    });
    conn.on('close', c.gone);
    conn.on('error', c.gone);
  }
  // نمنع انطفاء الشاشة، لأن اللعبة تتوقف إذا نام جهاز صاحب الغرفة
  async function awake() { try { lock = await navigator.wakeLock?.request('screen'); } catch {} }
  const warn = e => { if (conns.size) e.preventDefault(); };
  addEventListener('beforeunload', warn);

  function close() {
    if (ended) return;
    for (const c of conns) c.send({ t: 'out', m: 'أنهى صاحب الغرفة اللعبة' });
    ended = true;
    clearTimeout(giveUp); removeEventListener('beforeunload', warn);
    room?.close(); lock?.release().catch(() => {});
    setTimeout(() => { for (const c of conns) c.gone(); peer?.destroy(); }, 500);
  }
  if (saved) begin();
  open();
  return {
    hosting: true, close,
    send: m => { if (room && me && m.t !== 'leave') room.handle(me, m); },
    wake: () => { revive(); awake(); },
  };
}
