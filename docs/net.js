// طبقة الاتصال. وضعان بنفس الواجهة { send, close, wake, hosting }:
//   server : كل اللاعبين يتصلون بخادم (server.js)
//   p2p    : جهاز صاحب الغرفة يشغّل اللعبة، والبقية يتصلون به مباشرة عبر WebRTC.
//            خدمة PeerJS المجانية تعرّف الأجهزة ببعضها، وإن منعت الشبكة ذلك نستعمل relay.js.
import { openChannels, randomId } from './relay.js?v=my93rxpq';

const PREFIX = 'kalak-ar-v1-';
const peerOpts = () => ({ ...(window.KALAK_PEER ?? {}) }); // تُستبدل في الاختبارات بخادم محلي
const ROOM_AGE = 6 * 3600e3;
const PING = 4000, DEAD = 16000;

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

function guestLink({ hello, onmessage, onclose, onfound }) {
  // نجرّب الاتصال المباشر أولًا ثم الوسطاء. أول طريق يرد نلعب عبره ونغلق البقية.
  let ended = false, route = null, heard = Date.now(), seen = 0, conn;
  const channels = [];
  const id = randomId(), peer = new Peer(peerOpts());
  const drop = keep => {
    if (keep !== 'p2p') setTimeout(() => peer.destroy(), 400); // مهلة لتصل آخر رسالة
    for (const c of channels) if (c !== keep) c.close();
  };
  const stop = () => { ended = true; clearInterval(beat); clearTimeout(slow); drop(); };
  const over = () => { if (!ended) { stop(); onclose(); } };
  const send = m => route?.send(m);
  const beat = setInterval(() => { if (Date.now() - heard > DEAD) over(); else send({ t: 'ping', n: seen }); }, PING);
  const choose = (keep, tx) => {
    if (ended || route) return;
    route = { send: tx }; heard = Date.now();
    drop(keep);
    send(hello);
  };
  const hear = m => {
    if (ended || !m || typeof m !== 'object') return;
    heard = Date.now();
    if (m.t === 'pong') return;
    if (m.t === 'who') return over(); // صاحب الغرفة حدّث صفحته ولا يعرفنا، ندخل من جديد
    if (m.n) seen = m.n;
    onmessage(m);
  };
  peer.on('open', () => {
    if (ended || route) return;
    conn = peer.connect(PREFIX + hello.code, { reliable: true });
    conn.on('open', () => choose('p2p', m => { if (conn.open) conn.send(m); }));
    conn.on('data', hear);
    conn.on('close', () => { if (route && !channels.includes(route.via)) over(); });
  });
  peer.on('error', () => {}); // الوسطاء يكملون إن فشل الطريق المباشر
  // نسأل عن صاحب الغرفة في كل طريق، ومن يصل منه الرد أولًا نعتمده
  const guide = c => {
    const probe = () => { if (!route && !ended) { if (c.ready) c.send('h', { id, m: { t: 'probe' } }); setTimeout(probe, 1500); } };
    let asked = false;
    return {
      onready: () => { if (!asked) { asked = true; probe(); } },
      onmessage: m => {
        // الغرفة موجودة لكن جهاز صاحبها لا يرد الآن (خرج من الصفحة مثلًا)
        if (m.t === 'room') { if (Date.now() - m.at < ROOM_AGE) onfound?.(); return; }
        if (m.t !== 'here') { if (route?.via === c) hear(m); return; }
        if (route || ended) return;
        choose(c, x => c.send('h', { id, m: x }));
        route.via = c;
      },
    };
  };
  const slow = setTimeout(() => { if (!route && !ended) channels.push(...openChannels(hello.code, 'g/' + id, guide)); }, 2000);
  return {
    send, close: () => { if (!ended) stop(); },
    wake: () => { if (route && Date.now() - heard > DEAD) over(); },
  };
}

function hostLink({ hello, tab, onmessage }, saved) {
  let ended = false, room, me, peer, code = saved?.room.code, lock;
  const key = saved?.key ?? Math.random().toString(36).slice(2) + Date.now().toString(36);
  const conns = new Set(), remote = new Map();
  let channels = [];
  const load = Promise.all([import('./game/room.js?v=my93rxpq'), import('./game/bank.js?v=my93rxpq')]);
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
    listen();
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
  // نستمع للضيوف الذين يصلون عبر الوسطاء
  function listen() {
    for (const c of channels) c.close();
    channels = openChannels(code, 'h', serve);
  }
  function serve(ch) {
    return {
      onready: () => { setTimeout(begin, 3000); ch.send('room', { t: 'room', at: Date.now() }, true); }, // تكفي الوسطاء لو تعطلت خدمة PeerJS
      onmessage: ({ id, m }) => {
        if (ended || !room || typeof id !== 'string' || !/^[0-9a-f]{24}$/.test(id) || !m) return;
        const reply = x => ch.send('g/' + id, x);
        if (m.t === 'probe') return reply({ t: 'here' });
        let conn = remote.get(id);
        if (!conn) {
          if (m.t !== 'join') return reply({ t: 'who' });
          if (remote.size > 40) return;
          const on = {};
          conn = { open: true, send: reply, on: (k, f) => { on[k] = f; }, emit: (k, x) => on[k]?.(x), close: () => { conn.open = false; remote.delete(id); } };
          remote.set(id, conn);
          accept(conn);
        }
        conn.emit('data', m);
      },
    };
  }
  function revive() {
    if (ended || !peer) return;
    if (peer.destroyed) open(); else if (peer.disconnected) peer.reconnect();
  }
  function accept(conn) {
    let player, budget = 40, heard = Date.now(), n = 0, sentAt = 0;
    const send = m => {
      if (!conn.open) return;
      if (m.t === 'state') { m = { ...m, n: ++n }; sentAt = Date.now(); }
      conn.send(m);
    };
    const c = { send, conn, gone: () => { conns.delete(c); clearInterval(t); if (player) room.drop(player, send); player = null; } };
    const t = setInterval(() => { budget = 40; if (Date.now() - heard > DEAD * 1.5) { conn.close(); c.gone(); } }, 5000);
    conns.add(c);
    conn.on('data', m => {
      heard = Date.now();
      if (ended || --budget < 0 || !m || typeof m !== 'object' || JSON.stringify(m).length > 4096) return;
      if (m.t === 'ping') {
        // ضاعت رسالة في الطريق؟ نعيد إرسال الوضع الحالي
        if (player?.send === send && m.n !== n && Date.now() - sentAt > 1500) return send(room.viewFor(player));
        return send({ t: 'pong' });
      }
      if (m.t === 'join') {
        if (player || !room || typeof m.token !== 'string' || m.token.length < 16 || m.token.length > 64) return;
        const out = room.join(m, send);
        if (out.error) return send({ t: 'noroom', m: out.error });
        player = out.player;
        return;
      }
      if (player && player.send === send) { room.handle(player, m); if (m.t === 'leave') { player = null; conn.close(); c.gone(); } }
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
    for (const c of channels) c.forget('room');
    ended = true;
    clearTimeout(giveUp); removeEventListener('beforeunload', warn);
    room?.close(); lock?.release().catch(() => {});
    setTimeout(() => { for (const c of conns) c.gone(); for (const c of channels) c.close(); peer?.destroy(); }, 500);
  }
  if (saved) begin();
  open();
  return {
    hosting: true, close,
    get online() { return channels.some(c => c.ready); },
    send: m => { if (room && me && m.t !== 'leave') room.handle(me, m); },
    wake: () => { revive(); for (const c of channels) c.wake(); awake(); },
  };
}
