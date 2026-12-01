import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/analyze.js';

// Повертає [слово з тексту, серйозність, повідомлення] для зручного порівняння
const check = (text, opts) => analyze(text, opts).map((p) => [text.slice(p.start, p.end), p.severity, p.message]);

test('правильний код — без зауважень', () => {
  assert.deepEqual(check('стала а = [1, 2];\nдля (стала х із а) консоль.друк(х, а.довжина);'), []);
  assert.deepEqual(check('функція А() { повернути <p className="к">якщо {х}</p>; }', { jsx: true }), []);
});

test('помилка транспілятора: позиція у вихідному коді', () => {
  const [[word, severity, message]] = check('нехай а = 1;\nнехай б = "незакритий');
  assert.equal(severity, 'error');
  assert.equal(message, 'Незакритий рядок');
  assert.equal(word, '"');
});

test('синтаксична помилка JS: позиція перерахована з JS на UJS', () => {
  // у JS це «function ф() { if (а) return return; }» — помилка на другому return
  const text = 'функція ф() { якщо (а) повернути повернути; }';
  const [[word, severity, message]] = check(text);
  assert.equal(severity, 'error');
  assert.equal(word, 'повернути');
  assert.equal(analyze(text)[0].start, text.lastIndexOf('повернути'));
  assert.match(message, /^Неочікуван/);
});

test('«повернути» поза функцією', () => {
  const [[word, , message]] = check('нехай а = 1;\nповернути а;');
  assert.equal(word, 'повернути');
  assert.equal(message, '«повернути» поза функцією');
});

test('зарезервоване слово як назва — зрозуміле повідомлення', () => {
  const [[word, severity, message]] = check('нехай в = 1;');
  assert.equal(word, 'в');
  assert.equal(severity, 'error');
  assert.match(message, /«в» — ключове слово UJS \(in\), його не можна використати як назву/);
});

test('контекстне ключове слово як назва — попередження', () => {
  const problems = check('стала список = [1].map((з) => з + 1);');
  assert.deepEqual(problems.map(([w, s]) => [w, s]), [['з', 'warning']]);
  assert.match(problems[0][2], /«з» — ключове слово UJS \(from\)/);
});

test('ключове слово як властивість — інформація', () => {
  const problems = check('консоль.друк(дані.з, { як: 1 });');
  assert.deepEqual(problems.map(([w, s]) => [w, s]), [['з', 'info'], ['як', 'info']]);
  assert.match(problems[0][2], /буде перекладена як «from».*дані|\["з"\]/);
});

test('вбудовані назви після крапки не позначаються', () => {
  assert.deepEqual(check('консоль.помилка([].довжина); масив.додати(1);'), []);
});

test('JSX: незакритий тег і помилки в {виразі}', () => {
  const [[, severity, message]] = check('функція А() { повернути <div><span></div>; }', { jsx: true });
  assert.equal(severity, 'error');
  assert.match(message, /Очікувався <\/span>/);
  const [[word]] = check('функція А() { повернути <p>{а повернути}</p>; }', { jsx: true });
  assert.equal(word, 'повернути');
});

test('неочікуваний символ — повідомлення українською', () => {
  const [[word, severity, message]] = check('стала а = (1 + ;');
  assert.equal(severity, 'error');
  assert.equal(word, ';');
  assert.match(message, /^Неочікуваний символ/);
});
