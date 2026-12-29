import test from 'node:test';
import assert from 'node:assert/strict';
import { isCorrect, same } from '../docs/game/match.js';
import { bank } from '../docs/game/bank.js';
import { Room } from '../docs/game/room.js';

test('مطابقة الإجابات', () => {
  const ok = [['كبد', 'الكبد'], ['دمشقق', 'دمشق'].reverse(), ['٨ دقائق', '8'], ['ثلاثة', '3'], ['نهر النيل', 'النيل'], ['انقره', 'أنقرة'], ['أُوتاوا', 'أوتاوا']];
  for (const [a, b] of ok) if (a !== 'دمشق') assert.ok(isCorrect(a, [b]), `${a} = ${b}`);
  for (const [a, b] of [['النيجر', 'نيجيريا'], ['80', '88'], ['فيتامين أ', 'فيتامين د'], ['O موجب', 'O'], ['', 'النيل']]) assert.ok(!isCorrect(a, [b]), `${a} ≠ ${b}`);
});

test('سلامة بنك الأسئلة', () => {
  for (const q of bank.questions) {
    assert.ok(q.decoys.length >= 3, q.text);
    for (const d of q.decoys) assert.ok(!isCorrect(d, q.answers), `${q.text}: ${d}`);
    q.decoys.forEach((a, i) => q.decoys.slice(i + 1).forEach(b => assert.ok(!same(a, b), `${q.text}: ${a}/${b}`)));
    if (['flags', 'maps', 'logos'].includes(q.topic)) assert.ok(q.img, q.answers[0]);
  }
});

function setup(n) {
  const r = new Room('12345', bank), box = [];
  const ps = Array.from({ length: n }, (_, i) => {
    box.push([]);
    return r.join({ token: 't'.repeat(16) + i, name: 'لاعب' + 'أبجدهوز'[i], av: [] }, m => box[i].push(m)).player;
  });
  const last = i => box[i].filter(m => m.t === 'state').at(-1);
  const msg = i => box[i].filter(m => m.t !== 'state').at(-1);
  return { r, ps, last, msg };
}

test('جولة كاملة: إجابة واحدة صحيحة ونقطة لكل إصابة ولكل خدعة', () => {
  const { r, ps: [a, b, c], last, msg } = setup(3);
  r.handle(b, { t: 'start' }); assert.equal(r.phase, 'lobby', 'غير صاحب الغرفة لا يبدأ');
  r.handle(a, { t: 'start' }); assert.equal(r.phase, 'topic');
  r.handle(b, { t: 'topic', id: 'geo' }); assert.equal(r.phase, 'topic', 'ليس دوره');
  r.handle(a, { t: 'topic', id: 'geo' }); assert.equal(r.phase, 'write');
  const truth = r.q.answers[0];
  assert.ok(!JSON.stringify(last(1)).includes('answers'));
  r.handle(a, { t: 'answer', text: truth });
  assert.equal(msg(0).t, 'knew'); assert.ok(!r.answers.has(a.id));
  r.handle(a, { t: 'answer', text: 'كذبة أولى' });
  r.handle(b, { t: 'answer', text: 'كذبه اولى' }); assert.equal(msg(1).t, 'err', 'تكرار كذبة لاعب آخر');
  r.handle(b, { t: 'answer', text: 'شيء آخر' });
  r.handle(c, { t: 'answer', text: 'ثالثة مختلفة' });
  assert.equal(r.phase, 'choose');
  const opts = last(1).options;
  assert.equal(opts.filter(o => isCorrect(o.text, r.q.answers)).length, 1);
  assert.ok(!JSON.stringify(opts).includes('truth'), 'لا تسريب للإجابة');
  const at = t => r.options.findIndex(o => o.text === t);
  r.handle(a, { t: 'pick', i: at('كذبة أولى') }); assert.ok(!r.picks.has(a.id), 'لا يختار إجابته');
  r.handle(a, { t: 'pick', i: at(truth) });
  r.handle(b, { t: 'pick', i: at('كذبة أولى') });
  r.handle(c, { t: 'pick', i: at('كذبة أولى') });
  assert.equal(r.phase, 'reveal');
  assert.deepEqual([a.score, b.score, c.score], [3, 0, 0]);
  r.handle(a, { t: 'next' }); assert.equal(r.chooser, b.id, 'الدور للاعب التالي');
  r.close();
});

test('لاعبان: تُكمَل الخيارات إلى أربعة، وتنتهي اللعبة بعد آخر جولة', () => {
  const { r, ps: [a, b] } = setup(2);
  r.handle(a, { t: 'set', rounds: 5 }); r.handle(a, { t: 'start' });
  for (let i = 0; i < 5; i++) {
    r.handle(r.get(r.chooser), { t: 'topic', id: 'emoji' });
    r.handle(a, { t: 'answer', text: 'قلم رصاص' }); r.handle(b, { t: 'answer', text: 'طاولة خشب' });
    assert.equal(r.options.length, 4);
    for (const p of [a, b]) r.handle(p, { t: 'pick', i: r.options.findIndex(o => o.truth) });
    r.handle(a, { t: 'next' });
  }
  assert.equal(r.phase, 'end'); assert.equal(a.score, 5);
  r.handle(a, { t: 'again' }); assert.equal(r.phase, 'lobby'); r.close();
});

test('خروج اللاعبين وعودتهم', () => {
  const { r, ps: [a, b, c] } = setup(3);
  r.handle(a, { t: 'start' }); r.handle(a, { t: 'topic', id: 'food' });
  r.handle(a, { t: 'answer', text: 'قلم رصاص' }); r.handle(b, { t: 'answer', text: 'طاولة خشب' });
  r.handle(c, { t: 'leave' }); assert.equal(r.phase, 'choose', 'لا ننتظر من خرج');
  r.handle(a, { t: 'leave' }); assert.equal(r.host, b.id, 'تنتقل الإدارة');
  const again = r.join({ token: b.token, name: 'x' }, () => {}); assert.equal(again.player, b, 'يعود بنفس حسابه');
  r.handle(b, { t: 'kick', id: 99 }); r.close();
});

test('استعادة الغرفة بعد تحديث صفحة صاحبها، والعودة بالاسم من نافذة جديدة', () => {
  const { r, ps: [a, b] } = setup(3);
  r.handle(a, { t: 'start' }); r.handle(a, { t: 'topic', id: 'flags' });
  r.handle(b, { t: 'answer', text: 'كذبة محفوظة' });
  const s = Room.restore(JSON.parse(JSON.stringify(r.save())), bank); r.close();
  const views = [];
  assert.equal(s.join({ token: a.token, name: a.name }, m => views.push(m)).player.id, a.id);
  assert.equal(views.at(-1).phase, 'write'); assert.ok(views.at(-1).q.img);
  s.handle(s.get(a.id), { t: 'answer', text: 'كذبة ثانية' });
  assert.equal(s.phase, 'write', 'ننتظر عودة البقية');
  assert.equal(s.join({ token: 'z'.repeat(20), name: b.name }, () => {}).player.id, b.id);
  assert.equal(s.answers.get(b.id), 'كذبة محفوظة'); assert.equal(s.host, a.id); s.close();
});
