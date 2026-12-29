// غرفة لعب واحدة. لا تعرف شيئًا عن الشبكة: تستقبل أوامر وترسل عبر الدالة send.
import { isCorrect, same, normalize } from './match.js?v=my93rxpq';

export const MAX_PLAYERS = 12;
const MIN_PLAYERS = 2;
const MIN_OPTIONS = 4;
const ROUNDS = [5, 8, 10, 15, 20];
const TIMES = [45, 60, 90, 120];
const TOPIC_S = 25, CHOOSE_S = 40, GRACE_MS = 8000;

const shuffle = a => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const pick = a => a[Math.floor(Math.random() * a.length)];
const clean = (s, n) => String(s ?? '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const cleanAvatar = av => Array.from({ length: 5 }, (_, i) => Math.min(20, Math.max(0, (Array.isArray(av) ? av[i] : 0) | 0)));

export class Room {
  /** @param bank {topics:[{id,name}], questions:[{id,topic,text,answers,decoys,img,emoji}]} */
  constructor(code, bank, speed = 1) {
    this.code = code; this.bank = bank; this.speed = speed;
    this.players = []; this.nextId = 1;
    this.phase = 'lobby'; this.rounds = 8; this.time = 60;
    this.round = 0; this.turn = -1; this.used = new Set();
    this.timer = null; this.deadline = 0; this.touched = Date.now();
  }

  // ---------- اللاعبون ----------
  get active() { return this.players.filter(p => !p.gone); }
  get online() { return this.active.filter(p => p.send); }
  get(id) { return this.players.find(p => p.id === id); }

  join({ token, name, av }, send) {
    this.touched = Date.now();
    let p = this.players.find(x => x.token === token);
    // من أغلق الصفحة وعاد من نافذة جديدة يستعيد مقعده باسمه
    if (!p) {
      p = this.active.find(x => !x.send && x.id !== this.host && normalize(x.name) === normalize(name));
      if (p) p.token = token;
    }
    if (p?.kicked) return { error: 'أخرجك صاحب الغرفة منها' };
    if (p && !p.gone) {
      p.send?.({ t: 'out', m: 'فُتحت اللعبة في نافذة أخرى' });
    } else {
      name = clean(name, 16);
      if (!name) return { error: 'اكتب اسمك أولًا' };
      if (this.active.length >= MAX_PLAYERS) return { error: 'الغرفة ممتلئة' };
      if (this.active.some(x => normalize(x.name) === normalize(name))) return { error: 'الاسم مأخوذ، اختر اسمًا آخر' };
      if (p) { p.gone = false; p.name = name; }
      else this.players.push(p = { id: this.nextId++, token, name, score: 0, fooled: 0, right: 0 });
      p.av = cleanAvatar(av);
    }
    p.send = send;
    if (!this.get(this.host) || this.get(this.host).gone) this.host = p.id;
    this.broadcast();
    return { player: p };
  }

  drop(p, send) {
    if (p.send !== send) return; // استُبدل الاتصال بآخر أحدث
    p.send = null; this.touched = Date.now();
    this.broadcast();
    setTimeout(() => {
      if (p.send || p.gone) return;
      if (this.phase === 'lobby') this.remove(p);
      else { this.fixHost(); this.settle(); }
    }, this.phase === 'lobby' ? 45000 : GRACE_MS).unref?.();
  }

  remove(p) {
    p.gone = true; p.send = null;
    if (this.phase === 'lobby') this.players = this.players.filter(x => !x.gone || x.kicked);
    this.fixHost(); this.settle(); this.broadcast();
  }

  fixHost() {
    const h = this.get(this.host);
    if (h && !h.gone && h.send) return;
    const next = this.online[0] ?? this.active[0];
    if (next && next.id !== this.host) { this.host = next.id; this.broadcast(); }
  }

  // ---------- الأوامر ----------
  handle(p, m) {
    this.touched = Date.now();
    const isHost = p.id === this.host;
    const fail = (msg, k = 'err') => p.send?.({ t: k, m: msg });
    switch (m.t) {
      case 'set':
        if (!isHost || this.phase !== 'lobby') return;
        if (ROUNDS.includes(m.rounds)) this.rounds = m.rounds;
        if (TIMES.includes(m.time)) this.time = m.time;
        return this.broadcast();
      case 'start':
        if (!isHost || this.phase !== 'lobby') return;
        if (this.online.length < MIN_PLAYERS) return fail('تحتاج لاعبَين على الأقل');
        for (const x of this.players) x.score = x.fooled = x.right = 0;
        this.round = 0; this.turn = -1;
        return this.startRound();
      case 'topic':
        if (this.phase !== 'topic' || p.id !== this.chooser) return;
        return this.startQuestion(this.bank.topics.some(t => t.id === m.id) ? m.id : null);
      case 'answer': return this.answer(p, m.text, fail);
      case 'pick': {
        if (this.phase !== 'choose' || this.picks.has(p.id)) return;
        const o = this.options[m.i];
        if (!o) return;
        if (o.by === p.id) return fail('هذه إجابتك أنت، اختر غيرها');
        this.picks.set(p.id, m.i);
        this.broadcast();
        return this.settle();
      }
      case 'next':
        if (isHost && this.phase === 'reveal') this.afterReveal();
        return;
      case 'again':
        if (!isHost || this.phase !== 'end') return;
        this.phase = 'lobby';
        this.players = this.players.filter(x => !x.gone || x.kicked);
        return this.broadcast();
      case 'kick': {
        const x = this.get(m.id);
        if (!isHost || !x || x.gone || x === p) return;
        x.send?.({ t: 'out', m: 'أخرجك صاحب الغرفة منها' });
        x.kicked = true;
        return this.remove(x);
      }
      case 'leave': return this.remove(p);
    }
  }

  answer(p, raw, fail) {
    if (this.phase !== 'write' || this.answers.has(p.id)) return;
    const text = clean(raw, 50);
    if (!normalize(text)) return fail('اكتب إجابة أولًا');
    if (isCorrect(text, this.q.answers)) {
      this.knew.add(p.id);
      return fail('إجابتك صحيحة! اكتب الآن إجابة خاطئة تخدعهم بها', 'knew');
    }
    for (const t of this.answers.values()) if (same(t, text)) return fail('سبقك لاعب إلى هذه الإجابة، اكتب غيرها');
    this.answers.set(p.id, text);
    this.broadcast();
    this.settle();
  }

  // ---------- سير الجولة ----------
  go(phase, seconds) {
    this.phase = phase;
    this.arm(seconds * 1000 / this.speed);
    this.broadcast();
  }

  arm(ms) {
    clearTimeout(this.timer);
    this.deadline = Date.now() + ms;
    this.timer = setTimeout(() => ({
      topic: () => this.startQuestion(null), write: () => this.startChoose(),
      choose: () => this.startReveal(), reveal: () => this.afterReveal(),
    })[this.phase]?.(), ms);
  }

  startRound() {
    this.round++;
    const list = this.online.length ? this.online : this.active;
    if (!list.length) return this.finish();
    // الدور يمشي بترتيب الدخول حتى لو خرج أحد اللاعبين
    const next = list.find(p => p.id > this.turn) ?? list[0];
    this.turn = this.chooser = next.id;
    this.go('topic', TOPIC_S);
  }

  startQuestion(topic) {
    topic ??= pick(this.bank.topics).id;
    let pool = this.bank.questions.filter(q => q.topic === topic);
    if (pool.every(q => this.used.has(q.id))) pool.forEach(q => this.used.delete(q.id));
    this.q = pick(pool.filter(q => !this.used.has(q.id)));
    this.used.add(this.q.id);
    this.answers = new Map(); this.picks = new Map(); this.knew = new Set();
    this.options = []; this.gains = {};
    this.go('write', this.time);
  }

  startChoose() {
    const opts = [...this.answers].map(([by, text]) => ({ text, by }));
    opts.push({ text: this.q.answers[0], by: null, truth: true });
    for (const d of shuffle([...this.q.decoys])) {
      if (opts.length >= MIN_OPTIONS) break;
      if (!opts.some(o => same(o.text, d))) opts.push({ text: d, by: null });
    }
    this.options = shuffle(opts);
    this.go('choose', CHOOSE_S);
  }

  startReveal() {
    this.gains = {};
    const give = (id, k) => {
      const p = this.get(id);
      if (!p) return;
      p.score++; p[k]++;
      const g = this.gains[id] ??= { right: 0, fooled: 0 };
      g[k]++;
    };
    for (const [pid, i] of this.picks) {
      const o = this.options[i];
      if (o.truth) give(pid, 'right');
      else if (o.by) give(o.by, 'fooled');
    }
    // الخدع المختارة أولًا، ثم المتروكة، والإجابة الصحيحة في الختام
    const hits = i => [...this.picks.values()].filter(v => v === i).length;
    this.order = this.options.map((_, i) => i).sort((a, b) =>
      (!!this.options[a].truth - !!this.options[b].truth) || hits(a) - hits(b));
    this.go('reveal', 14 + this.options.length * 1.6);
  }

  afterReveal() { return this.round >= this.rounds ? this.finish() : this.startRound(); }

  finish() {
    clearTimeout(this.timer);
    this.phase = 'end'; this.deadline = 0;
    this.broadcast();
  }

  /** ينتقل للمرحلة التالية إذا انتهى جميع المتصلين. */
  settle() {
    const on = this.online;
    if (Date.now() < (this.hold ?? 0)) return;
    if (this.phase === 'topic' && !this.get(this.chooser)?.send) return this.startQuestion(null);
    if (!on.length) return;
    if (this.phase === 'write' && on.every(p => this.answers.has(p.id))) return this.startChoose();
    if (this.phase === 'choose' && on.every(p => this.picks.has(p.id))) return this.startReveal();
  }

  close() { clearTimeout(this.timer); }

  // ---------- الحفظ والاستعادة (حين يحدّث صاحب الغرفة صفحته) ----------
  save() {
    const { code, nextId, host, phase, rounds, time, round, turn, chooser, deadline, options, order, gains } = this;
    return { code, nextId, host, phase, rounds, time, round, turn, chooser, deadline, options, order, gains,
      players: this.players.map(({ send, ...p }) => p), used: [...this.used], q: this.q?.id,
      answers: [...this.answers ?? []], picks: [...this.picks ?? []], knew: [...this.knew ?? []] };
  }

  static restore(d, bank) {
    const r = new Room(d.code, bank);
    Object.assign(r, d, { used: new Set(d.used), q: bank.questions[d.q], answers: new Map(d.answers), picks: new Map(d.picks), knew: new Set(d.knew) });
    if (!['lobby', 'end'].includes(r.phase)) {
      r.hold = Date.now() + GRACE_MS; // مهلة ليعود بقية اللاعبين قبل احتساب من انتهى
      r.arm(Math.max(GRACE_MS + 2000, r.deadline - Date.now()));
      setTimeout(() => r.settle(), GRACE_MS + 100).unref?.();
    }
    return r;
  }

  // ---------- ما يراه كل لاعب ----------
  viewFor(p) {
    const ph = this.phase, inQ = ['write', 'choose', 'reveal'].includes(ph);
    const done = x => ph === 'write' ? this.answers.has(x.id) : ph === 'choose' ? this.picks.has(x.id) : false;
    const v = {
      t: 'state', code: this.code, phase: ph, you: p.id, host: this.host,
      rounds: this.rounds, time: this.time, round: this.round,
      left: this.deadline ? Math.max(0, this.deadline - Date.now()) : 0,
      players: this.players.filter(x => !x.kicked || ph !== 'lobby').map(x => ({
        id: x.id, name: x.name, av: x.av, score: x.score, right: x.right, fooled: x.fooled,
        on: !!x.send, gone: !!x.gone, done: done(x),
      })),
    };
    if (ph === 'topic') v.chooser = this.chooser;
    if (inQ) {
      const { topic, text, img, emoji } = this.q;
      v.q = { topic, text, img, emoji };
      v.mine = this.answers.get(p.id) ?? null;
      v.knew = this.knew.has(p.id);
    }
    if (ph === 'choose') {
      v.options = this.options.map(o => ({ text: o.text, mine: o.by === p.id }));
      v.pick = this.picks.get(p.id) ?? null;
    }
    if (ph === 'reveal') {
      v.reveal = this.order.map(i => {
        const o = this.options[i];
        return { text: o.text, by: o.by, truth: !!o.truth, picks: [...this.picks].filter(([, x]) => x === i).map(([id]) => id) };
      });
      v.gains = this.gains; v.knewAll = [...this.knew];
    }
    return v;
  }

  broadcast() {
    for (const p of this.active) p.send?.(this.viewFor(p));
    this.onchange?.();
  }
}
