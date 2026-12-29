import { avatar, PARTS, randomAv } from './avatar.js?v=my93rxpq';
import { ICONS } from './icons.js?v=my93rxpq';
import { TOPICS } from './game/questions.js?v=my93rxpq';
import { openLink } from './net.js?v=my93rxpq';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ar = s => String(s).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const latin = s => String(s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/\D/g, '');
const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] ?? ''}</svg>`;
const count = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : `${ar(n)} ${n >= 3 && n <= 10 ? few : many}`;
const points = n => n === 0 ? 'لا نقاط' : count(n, 'نقطة', 'نقطتان', 'نقاط', 'نقطة');
let pics = [];
import('./game/images.js?v=my93rxpq').then(m => { pics = Object.values(m.IMG); if (st) draw(); });
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('kalak.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('kalak.' + k, JSON.stringify(v)); } catch {} },
};

// المقعد والغرفة محفوظان لكل نافذة على حدة، فيمكن لنافذتين أن تكونا لاعبين مختلفين
const tab = {
  get(k) { try { return JSON.parse(sessionStorage.getItem('kalak.' + k)); } catch { return null; } },
  set(k, v) { try { v == null ? sessionStorage.removeItem('kalak.' + k) : sessionStorage.setItem('kalak.' + k, JSON.stringify(v)); } catch {} },
};
let token = tab.get('token');
if (!token) { token = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); tab.set('token', token); }
let me = { name: store.get('name', ''), av: store.get('av') ?? randomAv() };
let linkCode = latin(new URLSearchParams(location.search).get('r') ?? '').slice(0, 5);
let st = null, ws = null, want = null, notice = '', phaseKey = '', endsAt = 0, span = 1, shownAt = 0, timers = [], retry = 0, began = 0, found = false, muted = store.get('muted', false), busy = false;

// ---------- الصوت ----------
let ac;
function tone(notes, type = 'triangle') {
  if (muted) return;
  try {
    ac ??= new AudioContext();
    if (ac.state === 'suspended') ac.resume();
    notes.forEach(([f, at, len = .12]) => {
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
    });
  } catch {}
}
const SFX = {
  tap: () => tone([[420, 0, .06]]), go: () => tone([[330, 0], [440, .1], [587, .2, .2]]), tick: () => tone([[880, 0, .05]], 'square'),
  trick: () => tone([[300, 0, .14], [210, .13, .25]], 'sawtooth'), truth: () => tone([[523, 0], [659, .1], [784, .2, .3]]),
  win: () => tone([[523, 0], [659, .13], [784, .26], [1047, .4, .5]]),
};

// ---------- الاتصال ----------
function connect(msg) {
  want = msg;
  ws?.close();
  const s = ws = openLink({
    hello: { ...msg, token, name: me.name, av: me.av }, joined: !!st, tab,
    onfound: () => { if (s === ws && !st && !found) { found = true; draw(); } },
    onmessage: m => {
      if (s !== ws) return;
      if (m.t === 'state') { retry = 0; return onState(m); }
      if (m.t === 'err') toast(m.m);
      if (m.t === 'knew') { notice = m.m; SFX.truth(); draw(); const i = $('#ans'); if (i) { i.value = ''; i.focus(); } }
      if (m.t === 'noroom' || m.t === 'out') { quit(); toast(m.m, 5000); }
    },
    onclose: () => {
      if (s !== ws || !want) return;
      // غرفة لم ندخلها بعد: نحاول قليلًا ثم نخبر اللاعب. غرفة كنا فيها: نستمر في المحاولة
      if (!st && Date.now() - began > (found ? 30 * 60e3 : 40000)) { const code = linkCode; quit(); linkCode = code; draw(); toast('لم نجد هذه الغرفة. تأكد من الرمز، وأن اللعبة مفتوحة عند صاحبها', 6000); return; }
      if (st) toast('انقطع الاتصال، نعيد المحاولة…', 5000);
      setTimeout(() => { if (s === ws && want) connect(want); }, Math.min(4000, 500 * 2 ** retry++));
    },
  });
}
const send = m => ws?.send(m);
function quit() {
  found = false; $('#toast').classList.remove('on');
  want = null; st = null; notice = ''; phaseKey = ''; busy = false; clearTimers();
  const s = ws; ws = null; s?.close();
  tab.set('room', null); tab.set('hosting', null);
  linkCode = '';
  history.replaceState(null, '', location.pathname);
  draw();
}
document.addEventListener('visibilitychange', () => {
  // الهواتف تغلق الاتصال في الخلفية؛ نعود فور رجوع اللاعب
  if (!document.hidden && want) ws?.wake();
});


function onState(m) {
  const first = !st;
  st = m; busy = false;
  want = { t: 'join', code: m.code };
  if (first) { $('#toast').classList.remove('on'); tab.set('room', m.code); history.replaceState(null, '', '?r=' + m.code); }
  endsAt = Date.now() + m.left;
  const key = m.phase + m.round;
  if (key !== phaseKey) {
    phaseKey = key; notice = ''; span = Math.max(1, m.left); shownAt = Date.now(); clearTimers();
    scrollTo(0, 0);
    if (m.phase === 'reveal') stageReveal();
    if (m.phase === 'end') SFX.win(); else if (m.phase !== 'lobby') SFX.go();
  }
  draw();
}
const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

// ---------- الرسم ----------
const last = {};
function put(id, html) {
  if (last[id] === html) return;
  last[id] = html;
  const el = $('#' + id);
  const act = document.activeElement?.id, val = act && $('#' + act)?.value;
  el.innerHTML = html;
  if (act && val !== undefined) { const n = $('#' + act); if (n) { n.value = val; n.focus({ preventScroll: true }); } }
}
const P = id => st.players.find(p => p.id === id) ?? { name: 'لاعب خرج', av: [10, 0, 0, 0, 0] };
const isHost = () => st.you === st.host;

function draw() {
  if (!st) { put('top', ''); put('foot', ''); put('main', want ? seeking() : home()); return; }
  const inGame = !['lobby', 'end'].includes(st.phase);
  put('top', `<div class="bar"><button class="ib" data-do="exit" aria-label="خروج">${icon('exit')}</button><button class="ib" data-do="mute" aria-label="${muted ? 'تشغيل الصوت' : 'كتم الصوت'}">${icon(muted ? 'mute' : 'sound')}</button><span class="sp"></span>${st.round && st.phase !== 'lobby' ? `<b>الجولة ${ar(st.round)} من ${ar(st.rounds)}</b>` : ''}${st.phase !== 'lobby' ? `<span class="sp"></span><b>غرفة ${ar(st.code)}</b>` : ''}</div>${inGame && st.phase !== 'reveal' ? '<div class="clock"><i></i><span></span></div>' : ''}`);
  put('main', { lobby, topic, write, choose, reveal, end }[st.phase]());
  if (st.phase === 'reveal') $('.rv')?.style.setProperty('--e', (Date.now() - shownAt) / 1000);
  put('foot', ['write', 'choose'].includes(st.phase) ? `<div class="strip">${st.players.filter(p => !p.gone).map(p => `<div class="${p.done ? 'ok' : ''} ${p.on ? '' : 'off'}" title="${esc(p.name)}">${avatar(p.av)}</div>`).join('')}</div>` : '');
  tick();
}

let lastSec = 0;
function tick() {
  const c = $('.clock');
  if (!c || !st) return;
  const left = Math.max(0, endsAt - Date.now()), sec = Math.ceil(left / 1000);
  c.querySelector('i').style.setProperty('--p', Math.min(1, left / span));
  c.querySelector('span').textContent = ar(sec);
  c.classList.toggle('hot', sec <= 10);
  if (sec !== lastSec && sec <= 5 && sec > 0) SFX.tick();
  lastSec = sec;
}
setInterval(tick, 250);
setInterval(() => { if (st?.phase === 'lobby' && ws?.hosting) draw(); }, 1500);

function seeking() {
  if (want.t === 'create') return `<div class="center">${avatar(me.av)}<h2>نجهّز الغرفة…</h2></div>`;
  return `<div class="center">${avatar(me.av)}<h2>${found ? 'وجدنا الغرفة' : 'ندخل الغرفة…'}</h2><p>${found ? 'صاحبها خارج صفحة اللعبة الآن. ابقَ هنا، وستدخل وحدك فور رجوعه إليها.' : 'لحظات قليلة'}</p><button class="btn plain small" style="width:auto" data-do="cancel">إلغاء</button></div>`;
}
const GANG = [[0, 1, 6, 1, 0], [5, 0, 7, 0, 1], [3, 2, 3, 5, 7], [6, 3, 1, 3, 4], [4, 1, 5, 2, 5]];
function home() {
  return `<section class="hero"><h1>كلك</h1><p>ألّف إجابة كاذبة، واخدع أصحابك بها</p><div class="gang">${GANG.map(a => avatar(a)).join('')}</div></section>
  <section class="card stack" style="position:relative">
    <div class="maker" id="maker">${maker()}</div>
    <div><label for="name">اسمك</label><input id="name" maxlength="16" autocomplete="off" placeholder="اكتب اسمك هنا" value="${esc(me.name)}"></div>
    ${linkCode ? `<button class="btn" data-do="join">ادخل غرفة ${ar(linkCode)}</button><div class="or">أو</div><button class="btn plain small" data-do="create">أنشئ غرفة جديدة</button>`
    : `<button class="btn" data-do="create">أنشئ غرفة</button><div class="or">أو ادخل غرفة أصحابك</div><div class="join"><input id="code" inputmode="numeric" maxlength="5" autocomplete="off" aria-label="رمز الغرفة" placeholder="رمز الغرفة"><button class="btn plain" data-do="join">ادخل</button></div>`}
  </section>
  <ul class="how"><li>${icon('arabic')}<span>يظهر سؤال غريب، وكل لاعب يكتب إجابة كاذبة تبدو حقيقية.</span></li><li>${icon('general')}<span>تختلط الأكاذيب بالإجابة الصحيحة، وتختار ما تظنه صحيحًا.</span></li><li>${icon('sports')}<span>نقطة إذا أصبت، ونقطة عن كل لاعب صدّق كذبتك.</span></li></ul>`;
}
function maker() {
  return `${avatar(me.av)}<div class="parts">${PARTS.map(([n], i) => `<button data-part="${i}">${n}</button>`).join('')}<button data-part="r" aria-label="شخصية عشوائية">${icon('dice')}عشوائي</button></div>`;
}
const link = () => `${location.origin}${location.pathname}?r=${st.code}`;
let qrCache = {};
function qr() {
  if (qrCache.for !== st.code) {
    const q = window.qrcode(0, 'M');
    q.addData(link()); q.make();
    qrCache = { for: st.code, svg: q.createSvgTag({ cellSize: 4, margin: 4, scalable: true }) };
  }
  return qrCache.svg;
}
function lobby() {
  const on = st.players.filter(p => !p.gone), h = isHost();
  const seg = (name, vals, cur, unit) => `<div class="seg" role="group" aria-label="${unit}">${vals.map(v => `<button data-set="${name}" data-v="${v}" aria-pressed="${v === cur}" ${h ? '' : 'disabled'}>${ar(v)}</button>`).join('')}</div>`;
  return `<div class="stack">
  <section class="card invite"><div class="qr" role="img" aria-label="رمز للمسح بالكاميرا يفتح الغرفة">${qr()}</div>
    <div class="stack"><div><span class="lab">رمز الغرفة</span><div class="code">${ar(st.code)}</div></div>
    <p>امسح المربع بالكاميرا أو أرسل الرابط لأصحابك.</p>${ws?.hosting ? `<p class="live" role="status"><b>${ws.online ? 'الغرفة مفتوحة. ارجع إلى هذه الصفحة بعد إرسال الرابط، فأصحابك لا يدخلون وهي مغلقة.' : 'نوصل الغرفة بالإنترنت…'}</b></p>` : ''}
    <div class="row"><button class="btn small" data-do="share">${icon('share')}أرسل الرابط</button><button class="btn small plain" style="width:auto" data-do="copy" aria-label="انسخ الرابط">${icon('copy')}</button></div></div></section>
  <h2>اللاعبون ${ar(on.length)}</h2>
  <div class="people">${on.map(p => `<div class="${p.on ? '' : 'off'}">${avatar(p.av)}${p.id === st.host ? `<span class="tag" title="صاحب الغرفة">${icon('crown')}</span>` : h ? `<button class="tag kick" data-kick="${p.id}" aria-label="أخرج ${esc(p.name)}">${icon('x')}</button>` : ''}${esc(p.name)}</div>`).join('')}</div>
  <section class="card stack"><div><span class="lab">عدد الجولات</span>${seg('rounds', [5, 8, 10, 15, 20], st.rounds, 'عدد الجولات')}</div><div><span class="lab">وقت الكتابة بالثواني</span>${seg('time', [45, 60, 90, 120], st.time, 'وقت الكتابة')}</div></section>
  ${h ? `<button class="btn" data-do="start" ${on.filter(p => p.on).length < 2 ? 'disabled' : ''}>${on.filter(p => p.on).length < 2 ? 'ننتظر لاعبًا آخر' : 'ابدأ اللعب'}</button>` : `<p class="note">ننتظر ${esc(P(st.host).name)} ليبدأ اللعب</p>`}</div>`;
}
function topic() {
  const c = P(st.chooser);
  if (st.chooser !== st.you) return `<div class="center">${avatar(c.av)}<h2>${esc(c.name)} يختار الموضوع</h2><p>جهّز كذبتك…</p></div>`;
  return `<h2>دورك، اختر الموضوع</h2><div class="topics">${TOPICS.map(t => `<button data-topic="${t.id}">${icon(t.id)}${t.name}</button>`).join('')}<button class="rnd" data-topic="?">${icon('dice')}على الحظ</button></div>`;
}
function question(small) {
  const { q } = st, t = TOPICS.find(x => x.id === q.topic);
  return `<section class="card q ${small ? 'sm' : ''}"><div class="t">${icon(t.id)}${t.name}</div>${q.img ? `<img src="${pics[q.img - 1] ?? ''}" alt="صورة السؤال">` : ''}${q.emoji ? `<div class="emo">${q.emoji}</div>` : ''}<h2>${ar(q.text)}</h2></section>`;
}
function write() {
  if (st.mine) return `<div class="stack">${question(true)}<div class="card sent">كذبتك<b>${esc(ar(st.mine))}</b>ننتظر بقية اللاعبين</div></div>`;
  const n = notice || (st.knew ? 'إجابتك صحيحة! اكتب الآن إجابة خاطئة تخدعهم بها' : '');
  return `<div class="stack">${question()}${n ? `<div class="knew">${n}</div>` : ''}<form class="stack" id="f"><input id="ans" maxlength="50" autocomplete="off" enterkeyhint="send" aria-label="إجابتك" placeholder="${n ? 'إجابة خاطئة تبدو صحيحة' : 'اكتب إجابتك'}"><button class="btn">أرسل</button></form></div>`;
}
function choose() {
  const picked = st.pick != null;
  return `<div class="stack">${question(true)}<h2>${picked ? 'ننتظر بقية اللاعبين' : 'أيها الإجابة الصحيحة؟'}</h2><div class="opts">${st.options.map((o, i) => `<button data-pick="${i}" class="${st.pick === i ? 'on' : ''}" ${o.mine || picked ? 'disabled' : ''}><bdi>${esc(ar(o.text))}</bdi>${o.mine ? '<small>كذبتك</small>' : st.pick === i ? '<small>اختيارك</small>' : ''}</button>`).join('')}</div></div>`;
}
const STEP = 1.7;
const staged = () => st.reveal.filter(o => o.picks.length || o.truth);
function stageReveal() {
  staged().forEach((o, i) => timers.push(setTimeout(() => {
    $(`.rv [data-n="${i}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    o.truth ? SFX.truth() : SFX.trick();
  }, (.5 + i * STEP) * 1000)));
  timers.push(setTimeout(() => $('#sc')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), (staged().length * STEP + 3) * 1000));
}
function reveal() {
  const face = id => { const p = P(id); return `<span>${avatar(p.av)}${esc(p.name)}</span>`; };
  const miss = st.reveal.filter(o => !o.picks.length && !o.truth), list = staged(), end = list.length * STEP + 1;
  const names = st.knewAll.map(id => esc(P(id).name));
  return `<div class="rv">${question(true)}
  ${miss.length ? `<div class="o miss" style="--d:.1">لم يصدّقها أحد<p>${miss.map(o => esc(ar(o.text))).join('، ')}</p></div>` : ''}
  ${list.map((o, i) => o.truth
    ? `<div class="o truth" data-n="${i}" style="--d:${.5 + i * STEP}"><span class="l">الإجابة الصحيحة</span><b>${esc(ar(o.text))}</b><div class="who">${o.picks.length ? o.picks.map(face).join('') : 'لم يعرفها أحد!'}</div>${names.length ? `<p>كتبها من البداية: ${names.join('، ')}</p>` : ''}</div>`
    : `<div class="o" data-n="${i}" style="--d:${.5 + i * STEP}"><b>${esc(ar(o.text))}</b><div class="who">${o.picks.map(face).join('')}</div><div class="by">${o.by ? `${avatar(P(o.by).av)}كذبة ${esc(P(o.by).name)}` : 'كذبة من اللعبة'}</div></div>`).join('')}
  <div class="late stack" id="sc" style="--d:${end}"><h2>الترتيب</h2>${board(true)}${isHost() ? `<button class="btn" data-do="next">${st.round >= st.rounds ? 'النتيجة النهائية' : 'الجولة التالية'}</button>` : ''}</div></div>`;
}
const ranked = () => st.players.filter(p => !p.gone).sort((a, b) => b.score - a.score);
function board(gains) {
  return `<ol class="card board">${ranked().map(p => {
    const g = gains && st.gains[p.id], n = g ? g.right + g.fooled : 0;
    const sub = gains ? '' : `<small>أصاب ${ar(p.right)}، وخدع ${ar(p.fooled)}</small>`;
    return `<li class="${p.id === st.you ? 'me' : ''}">${avatar(p.av)}<span class="n">${esc(p.name)}${sub}</span>${n ? `<span class="g">زاد ${points(n)}</span>` : ''}<span class="s">${ar(p.score)}</span></li>`;
  }).join('')}</ol>`;
}
function end() {
  const r = ranked(), top = r[0]?.score, wins = r.filter(p => p.score === top);
  const liar = [...r].sort((a, b) => b.fooled - a.fooled)[0];
  const title = !top ? 'لا فائز هذه المرة' : wins.length > 1 ? `تعادل: ${wins.map(p => esc(p.name)).join(' و')}` : `الفائز ${esc(r[0].name)}`;
  // المركز = عدد من نقاطهم أعلى + ١، حتى يتشارك المتعادلون المركز نفسه
  const place = p => 1 + r.filter(x => x.score > p.score).length;
  const pod = [r[1], r[0], r[2]].map((p, i) => p ? `<div class="${['s2', 'w', 's3'][i]}">${avatar(p.av)}${esc(p.name)}<u>${ar(place(p))}</u></div>` : '<div></div>').join('');
  return `<div class="stack"><h2 style="font-size:40px;text-align:center">${title}</h2><div><div class="pod">${pod}</div>${board(false)}</div>
  ${liar?.fooled ? `<p class="note">أكبر كذّاب: ${esc(liar.name)}، خدع أصحابه ${count(liar.fooled, 'مرة واحدة', 'مرتين', 'مرات', 'مرة')}</p>` : ''}
  ${isHost() ? '<button class="btn" data-do="again">العبوا مرة ثانية</button>' : `<p class="note">ننتظر ${esc(P(st.host).name)} ليبدأ لعبة جديدة</p>`}</div>`;
}

// ---------- التفاعل ----------
let toastT;
function toast(m, ms = 2800) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }
function ask(text) {
  const d = $('#ask'); d.querySelector('p').textContent = text; d.returnValue = 'no'; d.showModal();
  return new Promise(r => d.addEventListener('close', () => r(d.returnValue === 'yes'), { once: true }));
}
$('#ask').addEventListener('click', e => { const b = e.target.closest('button'); if (b) $('#ask').close(b.value); });

function enter(msg) {
  if (busy) return;
  me.name = $('#name').value.trim();
  if (!me.name) { toast('اكتب اسمك أولًا'); $('#name').focus(); return; }
  store.set('name', me.name); store.set('av', me.av);
  busy = true; setTimeout(() => { busy = false; }, 3000);

  began = Date.now(); retry = 0;
  connect(msg);
  draw();
}
async function copy() {
  try { await navigator.clipboard.writeText(link()); toast('نُسخ الرابط'); } catch { toast(link(), 8000); }
}
const DO = {
  create: () => enter({ t: 'create' }),
  join: () => { const code = linkCode || latin($('#code').value); if (code.length !== 5) { toast('رمز الغرفة خمسة أرقام'); $('#code')?.focus(); return; } enter({ t: 'join', code }); },
  cancel: () => { const code = linkCode; quit(); linkCode = code; draw(); },
  start: () => send({ t: 'start' }), next: () => send({ t: 'next' }), again: () => send({ t: 'again' }),
  mute: () => { muted = !muted; store.set('muted', muted); draw(); },
  copy,
  share: async () => { if (navigator.share) { try { await navigator.share({ title: 'كلك', text: 'ادخل والعب معنا كلك', url: link() }); } catch {} } else copy(); },
  exit: async () => {
    if (!await ask(ws?.hosting ? 'اللعبة تعمل من جهازك، وإذا خرجت تنتهي للجميع. تخرج؟' : 'تخرج من الغرفة؟')) return;
    send({ t: 'leave' }); quit();
  },
};
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.do !== 'mute' && b.type !== 'submit') SFX.tap();
  if (d.do) DO[d.do]();
  else if (d.part) {
    if (d.part === 'r') me.av = randomAv(); else me.av[d.part] = (me.av[d.part] + 1) % PARTS[d.part][1].length;
    $('#maker .av').outerHTML = avatar(me.av); store.set('av', me.av);
  } else if (d.set) send({ t: 'set', [d.set]: +d.v });
  else if (d.topic) send({ t: 'topic', id: d.topic });
  else if (d.pick) send({ t: 'pick', i: +d.pick });
  else if (d.kick) { if (await ask(`تُخرج ${P(+d.kick).name} من الغرفة؟`)) send({ t: 'kick', id: +d.kick }); }
});
document.addEventListener('submit', e => { e.preventDefault(); const v = $('#ans')?.value.trim(); if (v) send({ t: 'answer', text: v }); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.target.id === 'code' || (e.target.id === 'name' && linkCode))) DO.join(); });

// من حدّث الصفحة أو أغلقها أثناء اللعب يعود إلى مكانه مباشرة
if (linkCode && tab.get('room') === linkCode && me.name) { began = Date.now(); connect({ t: 'join', code: linkCode }); }
draw();
