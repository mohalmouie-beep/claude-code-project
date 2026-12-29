// مقارنة الإجابات العربية: نتجاهل التشكيل والهمزات و"ال" التعريف والأخطاء الإملائية البسيطة.
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

const NUM = { واحد: '1', واحده: '1', اثنان: '2', اثنين: '2', اثنتان: '2', ثلاث: '3', ثلاثه: '3', اربع: '4', اربعه: '4', خمس: '5', خمسه: '5',
  سته: '6', سبعه: '7', ثمان: '8', ثماني: '8', ثمانيه: '8', تسع: '9', تسعه: '9', عشر: '10', عشره: '10' };

export function normalize(s) {
  return String(s ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u0610-\u061a\u064b-\u065f\u0670\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[٠-٩]/g, d => AR_DIGITS.indexOf(d))
    .replace(/[۰-۹]/g, d => FA_DIGITS.indexOf(d))
    .replace(/(\d)[,٬](?=\d{3})/g, '$1')
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ء/g, '')
    .replace(/[گ]/g, 'ك').replace(/[ڤ]/g, 'ف').replace(/[پ]/g, 'ب').replace(/[چ]/g, 'ج')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim().split(/\s+/)
    .map(w => (w.length > 3 && w.startsWith('ال') ? w.slice(2) : w))
    .map(w => NUM[w] ?? w)
    .join(' ');
}

function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

/** هل النصّان نفس الإجابة؟ */
export function same(a, b) {
  const x = normalize(a), y = normalize(b);
  if (!x || !y) return false;
  if (x === y || x.replace(/ /g, '') === y.replace(/ /g, '')) return true;
  if (/\d/.test(x) || /\d/.test(y)) return false; // الأرقام لا تحتمل التقريب
  // نقارن كلمة بكلمة حتى لا يُحسب "فيتامين أ" مثل "فيتامين د"
  const p = x.split(' '), q = y.split(' ');
  return p.length === q.length && p.every((w, i) => {
    const n = Math.min(w.length, q[i].length);
    return distance(w, q[i]) <= (n >= 12 ? 2 : n >= 5 ? 1 : 0);
  });
}

/** هل إجابة اللاعب صحيحة؟ تُقبل أيضًا إذا احتوت الإجابة الصحيحة كاملة ("نهر النيل" = "النيل"). */
export function isCorrect(text, accepted) {
  const words = normalize(text).split(' ');
  return accepted.some(ans => {
    if (same(text, ans)) return true;
    const key = normalize(ans), need = key.split(' ');
    return (key.length >= 3 || /\d/.test(key)) && need.every(w => words.includes(w));
  });
}
