// شخصيات اللاعبين مرسومة بالكامل. av = [غطاء الرأس، البشرة، العيون، الفم، اللون]
const SKIN = ['#f3cfa8', '#e2ad7c', '#c68855', '#99603a', '#6b4028'];
const COLORS = ['#ffb22e', '#0b8f84', '#ef6a4c', '#5a4fcf', '#e58bb0', '#3c9be0', '#8bbf3f', '#f4e3c1'];
const K = '#1d1416';
const drape = (f, extra = '') => `<path d="M22 46C18 12 82 12 78 46L86 92 66 86V50H34V86L14 92Z" fill="${f}"/>${extra}`;
const checks = c => `<g stroke="${c}" stroke-width="1.6" opacity=".85"><path d="M20 58l12 4M19 68l13 4M17 78l15 4M80 58l-12 4M81 68l-13 4M83 78l-15 4M26 50l-5 38M74 50l5 38"/></g>`;
const cap = (f, c) => `<path d="M25 45C22 16 78 16 75 45 66 36 34 36 25 45Z" fill="${f}"/>${c ? `<path d="M33 24l6 13M44 20l3 16M56 20l-3 16M67 24l-6 13" stroke="${c}" stroke-width="1.6"/>` : ''}<path d="M26 34C36 25 64 25 74 34M25.500 39C36 30 64 30 74.500 39" stroke="${K}" stroke-width="3.6" fill="none"/>`;
const HEAD = [
  { n: 'شماغ', b: drape('#fff', checks('#c8283a')), f: cap('#fff', '#c8283a') },
  { n: 'غترة', b: drape('#fff'), f: cap('#fff') },
  { n: 'كوفية', b: drape('#fff', checks(K)), f: cap('#fff', K) },
  { n: 'طربوش', b: '', f: `<path d="M33 36 37 11H63L67 36C56 31 44 31 33 36Z" fill="#c8283a"/><path d="M50 11C62 10 71 14 72 30" stroke="${K}" stroke-width="2" fill="none"/><path d="M70 29h4l1.500 10h-7Z" fill="${K}"/>` },
  { n: 'عمامة', b: '', f: `<path d="M22 39C18 12 82 12 78 39 68 30 32 30 22 39Z" fill="#fff6e6"/><path d="M24 33C40 14 66 14 76 24M26 38C44 24 62 26 76 34M36 18C52 14 66 22 74 36" stroke="#c9b48c" stroke-width="2" fill="none"/><circle cx="50" cy="24" r="4.500" fill="#0b8f84"/>` },
  { n: 'حجاب', b: '<path d="M22 52C16 10 84 10 78 52 80 74 84 84 88 96H12C16 84 20 74 22 52Z" fill="#7d2e68"/>', f: '<path d="M27 56C22 20 78 20 73 56 70 36 62 31 50 31S30 36 27 56Z" fill="#7d2e68"/><path d="M28 60C34 82 66 82 72 60L78 78C64 92 36 92 22 78Z" fill="#93397b"/>' },
  { n: 'كيرلي', b: `<g fill="#3a231a"><circle cx="28" cy="42" r="11"/><circle cx="72" cy="42" r="11"/><circle cx="34" cy="28" r="12"/><circle cx="66" cy="28" r="12"/><circle cx="50" cy="22" r="13"/></g>`, f: `<g fill="#3a231a"><circle cx="36" cy="34" r="7"/><circle cx="47" cy="31" r="7"/><circle cx="58" cy="31" r="7"/><circle cx="66" cy="36" r="6"/></g>` },
  { n: 'شعر طويل', b: `<path d="M24 48C18 10 82 10 76 48L82 90H18Z" fill="${K}"/>`, f: `<path d="M27 52C24 20 76 20 73 52 70 40 62 38 54 31 48 40 32 40 27 52Z" fill="${K}"/>` },
  { n: 'طاقية', b: '', f: '<path d="M27 40C26 16 74 16 73 40 60 34 40 34 27 40Z" fill="#fff"/><path d="M29 34C42 28 58 28 71 34M34 27l4 5M44 23l2 6M56 23l-2 6M66 27l-4 5" stroke="#cbbfa8" stroke-width="1.8" fill="none"/>' },
  { n: 'كاب', b: `<path d="M26 40h48v14H26z" fill="#3a231a"/>`, f: '<path d="M26 40C24 14 76 14 74 40Z" fill="#0b6f9c"/><path d="M24 37H80C90 38 92 43 88 45 70 39 40 39 24 43Z" fill="#084f70"/><circle cx="50" cy="19" r="2.500" fill="#084f70"/>' },
  { n: 'أصلع', b: '', f: '<path d="M38 34C41 30 45 29 48 29" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".6" fill="none"/>' },
];
const S = `stroke="${K}" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round" fill="none"`;
const EYES = [
  ['نقطتان', `<g fill="${K}"><circle cx="41" cy="52" r="3"/><circle cx="59" cy="52" r="3"/></g>`],
  ['ضاحكة', `<path ${S} d="M36 53q5-6 10 0M54 53q5-6 10 0"/>`],
  ['واسعة', `<g fill="#fff" stroke="${K}" stroke-width="1.600"><circle cx="41" cy="52" r="6"/><circle cx="59" cy="52" r="6"/></g><circle cx="42.500" cy="53" r="2.800"/><circle cx="57.500" cy="53" r="2.800"/>`],
  ['نظارة شمسية', `<path d="M32 47H68V52C67 60 54 60 52.500 51H47.500C46 60 33 60 32 52Z" fill="${K}"/><path d="M36 50l4 5M56 50l4 5" stroke="#fff" stroke-width="1.500" opacity=".7"/>`],
  ['نظارة', `<g fill="${K}"><circle cx="41" cy="52" r="2.400"/><circle cx="59" cy="52" r="2.400"/></g><g fill="none" stroke="${K}" stroke-width="2"><circle cx="41" cy="52" r="7"/><circle cx="59" cy="52" r="7"/><path d="M48 51q2-2 4 0"/></g>`],
  ['غمزة', `<circle cx="41" cy="52" r="3" fill="${K}"/><path ${S} d="M54 52h10"/><path ${S} d="M36 45q5-4 9-1"/>`],
  ['شكّاك', `<g fill="#fff"><path d="M35 51h12a6 6 0 0 1-12 0ZM53 51h12a6 6 0 0 1-12 0Z"/></g><circle cx="44" cy="53" r="2.300"/><circle cx="62" cy="53" r="2.300"/><path ${S} d="M35 51h12M53 51h12M35 44l11 2M54 43q5-4 10 0"/>`],
  ['كحل', `<g fill="${K}"><circle cx="41" cy="52" r="3.200"/><circle cx="59" cy="52" r="3.200"/></g><path ${S} d="M34 49q7-6 13 1M66 49q-7-6-13 1M34 49l-3-3M66 49l3-3"/>`],
];
const MOUTH = [
  ['ابتسامة', `<path ${S} d="M42 64q8 8 16 0"/>`],
  ['شنب', `<path d="M50 60C44 57 38 60 34 65 41 67 47 67 50 64 53 67 59 67 66 65 62 60 56 57 50 60Z" fill="${K}"/><path ${S} d="M46 70q4 2 8 0"/>`],
  ['لحية', `<path d="M27 54C28 86 72 86 73 54 68 62 62 60 50 60S32 62 27 54Z" fill="#2b1a14"/><path d="M42 66q8 7 16 0Z" fill="#fff"/>`],
  ['ضحكة', `<path d="M39 62H61C60 74 40 74 39 62Z" fill="${K}"/><path d="M41 62H59V65H41Z" fill="#fff"/>`],
  ['لسان', `<path ${S} d="M41 64q9 6 18 0"/><path d="M48 67h9v4a4.500 4.500 0 0 1-9 0Z" fill="#ef6a4c"/>`],
  ['خبيثة', `<path ${S} d="M42 66q10 3 17-4l2-2"/>`],
  ['سكسوكة', `<path ${S} d="M43 64q7 5 14 0"/><path d="M44 71q6-3 12 0-1 10-6 10t-6-10Z" fill="#2b1a14"/>`],
  ['مندهش', `<ellipse cx="50" cy="67" rx="4.500" ry="5.500" fill="${K}"/>`],
];
export const PARTS = [
  ['اللبس', HEAD.map(h => h.n)], ['البشرة', SKIN], ['العيون', EYES.map(e => e[0])], ['الفم', MOUTH.map(m => m[0])], ['اللون', COLORS],
];
export const randomAv = () => PARTS.map(p => Math.floor(Math.random() * p[1].length));
export function avatar(av, cls = '') {
  const [h, s, e, m, c] = PARTS.map((p, i) => (av?.[i] | 0) % p[1].length);
  const H = HEAD[h], sk = SKIN[s];
  return `<svg class="av ${cls}" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" rx="26" fill="${COLORS[c]}"/>${H.b}<path d="M43 70H57V84H43Z" fill="${sk}"/><path d="M10 100C12 84 34 80 42 79L50 86 58 79C66 80 88 84 90 100Z" fill="${h === 5 ? '#7d2e68' : '#fff6e6'}"/><g fill="${sk}"><circle cx="27" cy="54" r="5"/><circle cx="73" cy="54" r="5"/><path d="M27 48C27 26 73 26 73 48 74 68 62 78 50 78S26 68 27 48Z"/></g>${MOUTH[m][1]}${EYES[e][1]}${H.f}</svg>`;
}
