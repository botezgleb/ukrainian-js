import { test } from 'node:test';
import assert from 'node:assert/strict';
import { transpile } from '../src/transpiler.js';

test('ключові слова', () => {
  assert.equal(transpile('нехай а = істина;'), 'let а = true;');
});

test('рядки та коментарі не змінюються', () => {
  assert.equal(transpile('"якщо" // якщо\n/* інакше */'), '"якщо" // якщо\n/* інакше */');
});

test('шаблонні рядки: текст лишається, вирази перекладаються', () => {
  assert.equal(transpile('`якщо ${а ? істина : хиба}`'), '`якщо ${a ? true : false}`'.replace('a', 'а'));
});

test('регулярний вираз проти ділення', () => {
  assert.equal(transpile('повернути /якщо/g'), 'return /якщо/g');
  assert.equal(transpile('а / 2 / б'), 'а / 2 / б');
});

test('вкладені дужки в ${}', () => {
  assert.equal(transpile('`${ {а: істина}.а }`'), '`${ {а: true}.а }`');
});

test('компіляція: шляхи імпорту .ujs -> .js', () => {
  const opts = { rewriteImports: true };
  assert.equal(transpile('імпорт а з "./а.ujs";', undefined, opts), 'import а from "./а.js";');
  assert.equal(transpile("імпорт б з '../б';", undefined, opts), "import б from '../б.js';");
  assert.equal(transpile('імпорт "./стилі.css";', undefined, opts), 'import "./стилі.css";');
  assert.equal(transpile('імпорт х з "node:fs";', undefined, opts), 'import х from "node:fs";');
  assert.equal(transpile('чекати import("./м.ujs")', undefined, opts), 'await import("./м.js")');
  // без опції та не в імпорті — рядки не змінюються
  assert.equal(transpile('імпорт а з "./а.ujs";'), 'import а from "./а.ujs";');
  assert.equal(transpile('стала ф = "./а.ujs";', undefined, opts), 'const ф = "./а.ujs";');
});

test('onReplace повідомляє позиції перекладених слів', () => {
  const calls = [];
  const code = transpile('якщо (а) повернути;', undefined, { onReplace: (...args) => calls.push(args) });
  assert.equal(code, 'if (а) return;');
  assert.deepEqual(calls, [[0, 4, 0, 2], [9, 18, 7, 13]]);
});

test('помилки мають поле position', () => {
  try {
    transpile('нехай а = "незакритий');
    assert.fail('мала бути помилка');
  } catch (error) {
    assert.equal(error.position, 10);
    assert.equal(error.reason, 'Незакритий рядок');
  }
});
