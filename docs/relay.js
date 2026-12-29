// الطريق البديل حين تمنع الشبكة الاتصال المباشر بين الأجهزة: رسائل عبر وسطاء MQTT عامين مجانيين.
// نتصل بأكثر من وسيط حتى لا يتوقف اللعب إذا تعطل أحدها، والرسائل مشفّرة بمفتاح من رمز الغرفة.
export const BROKERS = () => window.KALAK_RELAYS ?? [
  'wss://mqtt.eclipseprojects.io:443/mqtt',
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];
const enc = new TextEncoder(), dec = new TextDecoder();
const sha = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
export const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');

const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function packet(type, head, body = new Uint8Array(0)) {
  let n = head.length + body.length; const len = [];
  do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; len.push(b); } while (n);
  const out = new Uint8Array(1 + len.length + head.length + body.length);
  out.set([type, ...len, ...head]); out.set(body, 1 + len.length + head.length);
  return out;
}

/** قناة على وسيط واحد. inbox: ما نستمع إليه داخل الغرفة ('h' لصاحبها، 'g/المعرّف' للضيف) */
class Channel {
  constructor(url, code, inbox, { onready, onmessage }) {
    Object.assign(this, { url, inbox, onready, onmessage, ended: false, ready: false });
    this.tx = this.rx = Promise.resolve();
    this.room = Promise.all([sha('kalak-topic|' + code), sha('kalak-key|' + code)]).then(async ([t, k]) => {
      this.base = 'kalak1/' + Array.from(t.slice(0, 12), b => b.toString(16).padStart(2, '0')).join('') + '/';
      this.key = await crypto.subtle.importKey('raw', k, 'AES-GCM', false, ['encrypt', 'decrypt']);
    });
    this.room.then(() => this.open());
    this.beat = setInterval(() => this.check(), 10000);
  }
  open() {
    if (this.ended) return;
    this.ready = false;
    let s;
    try { s = this.ws = new WebSocket(this.url, 'mqtt'); } catch { return; }
    s.binaryType = 'arraybuffer';
    this.heard = Date.now();
    let buf = new Uint8Array(0);
    s.onopen = () => s.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 40, ...str('k' + randomId().slice(0, 20))]));
    s.onmessage = e => {
      this.heard = Date.now();
      const add = new Uint8Array(e.data), all = new Uint8Array(buf.length + add.length);
      all.set(buf); all.set(add, buf.length); buf = all;
      for (;;) {
        let n = 0, i = 1, shift = 0, b;
        do { if (i >= buf.length) return; b = buf[i++]; n += (b & 127) << shift; shift += 7; } while (b & 128);
        if (buf.length < i + n) return;
        this.packet(buf[0] >> 4, buf.slice(i, i + n), s);
        buf = buf.slice(i + n);
      }
    };
    s.onclose = () => { if (s !== this.ws || this.ended) return; this.ready = false; clearTimeout(this.again); this.again = setTimeout(() => this.open(), 2500); };
  }
  packet(type, b, s) {
    if (type === 2) { if (b[1] === 0) s.send(packet(0x82, [0, 1, ...str(this.base + this.inbox), 0, ...(this.inbox === 'h' ? [] : [...str(this.base + 'room'), 0])])); else s.close(); }
    else if (type === 9) { this.ready = b[2] !== 128; if (this.ready) this.onready?.(); }
    else if (type === 3) {
      const data = b.slice(2 + (b[0] << 8 | b[1]));
      this.rx = this.rx.then(async () => {
        const m = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, this.key, data.slice(12))));
        if (!this.ended) this.onmessage(m);
      }).catch(() => {});
    }
  }
  /** keep: يحتفظ الوسيط بآخر رسالة ويسلّمها لكل من يصل لاحقًا */
  send(to, m, keep) {
    this.tx = this.tx.then(async () => {
      if (!this.ready || this.ws.readyState !== 1) return;
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, enc.encode(JSON.stringify(m))));
      const body = new Uint8Array(12 + c.length); body.set(iv); body.set(c, 12);
      this.ws.send(packet(keep ? 0x31 : 0x30, str(this.base + to), body));
    }).catch(() => {});
  }
  forget(to) { this.tx = this.tx.then(() => { if (this.ready) this.ws.send(packet(0x31, str(this.base + to))); }).catch(() => {}); }
  check() {
    if (this.ended) return;
    if (!this.ws) return this.open();
    if (this.ws.readyState === 1) { try { this.ws.send(packet(0xc0, [])); } catch {} }
    if (Date.now() - this.heard > 24000) { const s = this.ws; this.ws = null; s.close(); this.open(); }
  }
  /** بعد رجوع الهاتف من الخلفية: نتأكد أن الاتصال حي */
  wake() {
    const since = Date.now();
    this.check();
    setTimeout(() => { if (!this.ended && this.heard < since) { const s = this.ws; this.ws = null; s?.close(); this.open(); } }, 2500);
  }
  close() { this.ended = true; clearInterval(this.beat); clearTimeout(this.again); this.tx.finally(() => this.ws?.close()); }
}
export const openChannels = (code, inbox, make, urls = BROKERS()) => urls.map(url => { const h = {}; const c = new Channel(url, code, inbox, h); Object.assign(c, make(c)); return c; });
