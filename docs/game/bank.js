import { TEXT, FLAGS, MAPS, LOGOS, TOPICS } from './questions.js?v=my93rxpq';
import { IMG } from './images.js?v=my93rxpq';

// الصورة تُرسل كرقم فقط، وكل جهاز يعرضها من نسخته
const keys = Object.keys(IMG);

const questions = [];
const add = (topic, text, answers, decoys, extra) =>
  questions.push({ id: questions.length, topic, text, answers: answers.split('|'), decoys, ...extra });

for (const [id, [, , list]] of Object.entries(TEXT)) {
  for (const [text, ans, dec, emoji] of list) add(id, text, ans, dec.split('|'), emoji && { emoji });
}
const visual = (id, text, key, table) => {
  const names = Object.values(table).map(v => v.split('|')[0]);
  for (const [k, ans] of Object.entries(table)) add(id, text, ans, names.filter(n => n !== ans.split('|')[0]), { img: keys.indexOf(`${key}:${k}`) + 1 });
};
visual('flags', 'لأي دولة هذا العلم؟', 'flag', FLAGS);
visual('maps', 'ما الدولة التي لها هذا الشكل؟', 'map', MAPS);
visual('logos', 'لمن هذا الشعار؟', 'logo', LOGOS);

export const bank = { topics: TOPICS, questions };
