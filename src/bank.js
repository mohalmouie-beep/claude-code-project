import { readFileSync } from 'node:fs';
import { TEXT, FLAGS, MAPS, LOGOS } from './questions.js';
const IMG = JSON.parse(readFileSync(new URL('./images.json', import.meta.url)));

const topics = [], questions = [];
const add = (topic, text, answers, decoys, extra) =>
  questions.push({ id: questions.length, topic, text, answers: answers.split('|'), decoys, ...extra });

for (const [id, [name, , list]] of Object.entries(TEXT)) {
  topics.push({ id, name });
  for (const [text, ans, dec, emoji] of list) add(id, text, ans, dec.split('|'), emoji && { emoji });
}
const visual = (id, name, text, key, table) => {
  topics.push({ id, name });
  const names = Object.values(table).map(v => v.split('|')[0]);
  for (const [k, ans] of Object.entries(table)) add(id, text, ans, names.filter(n => n !== ans.split('|')[0]), { img: IMG[`${key}:${k}`] });
};
visual('flags', 'أعلام', 'لأي دولة هذا العلم؟', 'flag', FLAGS);
visual('maps', 'خرائط', 'ما الدولة التي لها هذا الشكل؟', 'map', MAPS);
visual('logos', 'شعارات', 'لمن هذا الشعار؟', 'logo', LOGOS);

export const bank = { topics, questions };
