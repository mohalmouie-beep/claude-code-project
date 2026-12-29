// يضع رقم إصدار على ملفات الواجهة حتى لا تستعمل الهواتف نسخة قديمة محفوظة. شغّله قبل كل نشر: npm run stamp
import { readFileSync as rd, writeFileSync as wr } from 'node:fs';
const v = Date.now().toString(36);
for (const f of ['app.js', 'net.js', 'relay.js', 'check.html', 'index.html', 'game/room.js', 'game/bank.js']) {
  const p = 'docs/' + f;
  wr(p, rd(p, 'utf8')
    .replace(/((?:from |import\()'\.\/[\w/]+\.js)(?:\?v=\w+)?'/g, `$1?v=${v}'`)
    .replace(/((?:src|href)="[\w.]+\.(?:js|css))(?:\?v=\w+)?"/g, `$1?v=${v}"`));
}
console.log('الإصدار', v);
