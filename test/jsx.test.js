import { test } from 'node:test';
import assert from 'node:assert/strict';
import { transpile } from '../src/transpiler.js';

const jsx = (code) => transpile(code, undefined, { jsx: true });

test('текст у JSX не перекладається, вирази — так', () => {
  assert.equal(
    jsx('повернути <p>якщо щось, don\'t panic {а ? істина : хиба}</p>;'),
    'return <p>якщо щось, don\'t panic {а ? true : false}</p>;',
  );
});

test('атрибути: рядки як є, вирази перекладаються, назви не чіпаємо', () => {
  assert.equal(
    jsx('<Кнопка для="якщо" onClick={() => консоль.друк(цей)} disabled {...пропси} />'),
    '<Кнопка для="якщо" onClick={() => console.log(this)} disabled {...пропси} />',
  );
});

test('вкладені елементи, фрагменти, JSX у виразах', () => {
  assert.equal(
    jsx('<>\n  <ul>{список.map((х) => <li key={х}>пункт {х}</li>)}</ul>\n  {умова && <b>так</b>}\n</>'),
    '<>\n  <ul>{список.map((х) => <li key={х}>пункт {х}</li>)}</ul>\n  {умова && <b>так</b>}\n</>',
  );
  assert.equal(jsx('стала а = умова ? <a.B /> : ніщо;'), 'const а = умова ? <a.B /> : null;');
});

test('коментарі в JSX і шаблони в атрибутах', () => {
  assert.equal(
    jsx('<div className={`к ${активний ? "так" : хиба}`}>{/* якщо */}</div>'),
    '<div className={`к ${активний ? "так" : false}`}>{/* якщо */}</div>',
  );
});

test('«<» як порівняння не плутається з JSX', () => {
  assert.equal(jsx('якщо (а <б) повернути а<б;'), 'if (а <б) return а<б;');
  assert.equal(jsx('для (нехай і = 0; і < довжина; і++) {}'), 'for (let і = 0; і < length; і++) {}');
});

test('без опції jsx «<» не чіпається', () => {
  assert.equal(transpile('повернути <p>якщо</p>'), 'return <p>if</p>');
});

test('помилки з номером рядка', () => {
  assert.throws(() => jsx('стала а = 1;\nповернути <div><span></div>;'), /Очікувався <\/span>.*рядок 2/);
  assert.throws(() => jsx('<p>текст'), /Незакритий тег <p>/);
});
