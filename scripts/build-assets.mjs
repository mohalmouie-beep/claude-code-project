// يولّد ملفات الصور والخطوط والأيقونات من حزم npm. شغّله بعد تعديل القوائم: npm run assets
import { readFileSync as rd, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { feature } from 'topojson-client';
import { geoMercator, geoPath } from 'd3-geo';
import * as simple from 'simple-icons';
import { TEXT, FLAGS, MAPS, LOGOS } from '../docs/game/questions.js';
const nm = 'node_modules/';
const uri = svg => 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
const img = {};
for (const c of Object.keys(FLAGS)) {
  // إزالة المعرّفات حتى لا يكشف الملف اسم الدولة
  img['flag:' + c] = uri(rd(`${nm}flag-icons/flags/4x3/${c}.svg`, 'utf8').replace(`id="flag-icons-${c}"`, '').replaceAll(`${c}-`, 'x-'));
}
const world = JSON.parse(rd(nm + 'world-atlas/countries-50m.json'));
const all = feature(world, world.objects.countries).features;
for (const id of Object.keys(MAPS)) {
  const f = all.find(x => x.id === id);
  if (!f) throw new Error('خريطة مفقودة ' + id);
  // دوران خط الطول لتفادي انقسام الدول عند خط التاريخ
  const proj = geoMercator().fitExtent([[12, 12], [388, 288]], f);
  const d = geoPath(proj).digits(1)(f);
  img['map:' + id] = uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><path fill="#b3202e" stroke="#1d1416" stroke-width="1.5" stroke-linejoin="round" d="${d}"/></svg>`);
}
for (const s of Object.keys(LOGOS)) {
  const i = Object.values(simple).find(x => x.slug === s);
  if (!i) throw new Error('شعار مفقود ' + s);
  img['logo:' + s] = uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -3 36 30"><path fill="#1d1416" d="${i.path}"/></svg>`);
}
writeFileSync('docs/game/images.js', 'export const IMG = ' + JSON.stringify(img, null, 1) + ';\n');
copyFileSync(nm + 'peerjs/dist/peerjs.min.js', 'docs/peerjs.min.js');
const lucide = n => rd(`${nm}lucide-static/icons/${n}.svg`, 'utf8').replace(/<!--.*?-->/s, '').replace(/[\s\S]*?<svg[^>]*>/, '').replace('</svg>', '').replace(/\s+/g, ' ').trim();
const icons = {};
for (const [id, [, n]] of Object.entries(TEXT)) icons[id] = lucide(n);
Object.assign(icons, { flags: lucide('flag'), maps: lucide('map'), logos: lucide('badge'), dice: lucide('dices'), sound: lucide('volume-2'), mute: lucide('volume-x'),
  check: lucide('check'), crown: lucide('crown'), copy: lucide('copy'), share: lucide('share-2'), x: lucide('x'), exit: lucide('log-out') });
writeFileSync('docs/icons.js', 'export const ICONS = ' + JSON.stringify(icons, null, 1) + ';\n');
mkdirSync('docs/fonts', { recursive: true });
for (const f of ['lalezar-arabic-400', 'lalezar-latin-400', 'baloo-bhaijaan-2-arabic-500', 'baloo-bhaijaan-2-arabic-700', 'baloo-bhaijaan-2-latin-500', 'baloo-bhaijaan-2-latin-700']) {
  const pkg = f.startsWith('lalezar') ? 'lalezar' : 'baloo-bhaijaan-2';
  copyFileSync(`${nm}@fontsource/${pkg}/files/${f}-normal.woff2`, `docs/fonts/${f}.woff2`);
}
const qr = ['dist/qrcode.js', 'qrcode.js'].map(x => { try { return rd(nm + 'qrcode-generator/' + x, 'utf8'); } catch {} }).find(Boolean);
writeFileSync('docs/qrcode.js', qr);
console.log(Object.keys(img).length, 'صورة');
