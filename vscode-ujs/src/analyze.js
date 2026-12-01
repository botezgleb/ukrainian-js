// Аналіз коду UJS для редактора: переклад у JS, розбір через acorn,
// перевірки, специфічні для UJS. Не залежить від VS Code — тестується окремо.
import { Parser } from 'acorn';
import jsx from 'acorn-jsx';
import { transpile } from '../../src/transpiler.js';
import { keywords, dictionary as ALL_WORDS } from '../../src/dictionary.js';

const JsParser = Parser;
const JsxParser = Parser.extend(jsx());

const ID_PART = /[\p{L}\p{N}_$‌‍ʼ']/u;

// Слова, які в JS можна використовувати як назви (контекстні ключові слова).
// Решта — зарезервовані, і назва з ними не розбереться взагалі.
const CONTEXTUAL = new Set(['from', 'as', 'of', 'async', 'static', 'undefined']);
const DECLARATIONS = new Set(['let', 'const', 'var', 'function', 'class']);

// «нехай в = 1» -> «let in = 1»: acorn вкаже на «let», а справжня причина — «в».
// Шукаємо зарезервоване слово одразу після оголошення.
function findReservedBinding(text, points) {
  for (let k = 0; k + 1 < points.length; k++) {
    const declaration = text.slice(points[k].src, points[k].srcEnd);
    const name = text.slice(points[k + 1].src, points[k + 1].srcEnd);
    const between = text.slice(points[k].srcEnd, points[k + 1].src);
    if (DECLARATIONS.has(keywords[declaration]) && /^\s+$/.test(between) && Object.hasOwn(keywords, name) && !CONTEXTUAL.has(keywords[name])) {
      return { start: points[k + 1].src, end: points[k + 1].srcEnd, name };
    }
  }
  return null;
}

const ACORN_MESSAGES = [
  [/^Unexpected token/, 'Неочікуваний символ'],
  [/^Unexpected keyword '(.+)'/, 'Неочікуване ключове слово «$1»'],
  [/^Unterminated string constant/, 'Незакритий рядок'],
  [/^Unterminated template/, 'Незакритий шаблонний рядок'],
  [/^Unterminated regular expression/, 'Незакритий регулярний вираз'],
  [/^Unterminated comment/, 'Незакритий коментар'],
  [/^Identifier '(.+)' has already been declared/, 'Назву «$1» вже оголошено'],
  [/^Assigning to rvalue/, 'Присвоєння тому, чому не можна присвоїти значення'],
  [/^'return' outside of function/, '«return» поза функцією'],
  [/^Cannot use keyword 'await' outside an async function/, '«чекати» можна лише в асинхронній функції'],
  [/^The keyword '(.+)' is reserved/, 'Слово «$1» зарезервоване'],
  [/^Expected corresponding JSX closing tag for (.+)/, 'Очікувався закривальний тег для $1'],
];

function translateAcornMessage(message) {
  const clean = message.replace(/\s*\(\d+:\d+\)$/, '');
  for (const [pattern, uk] of ACORN_MESSAGES) {
    if (pattern.test(clean)) return clean.replace(pattern, uk);
  }
  return clean;
}

// Зіставлення позицій: зміщення в JS -> зміщення у вихідному UJS
function createPositionMap() {
  const points = []; // [{ src, srcEnd, out, outEnd }] у порядку зростання
  return {
    points,
    record(src, srcEnd, out, outEnd) {
      points.push({ src, srcEnd, out, outEnd });
    },
    toSource(offset) {
      let lo = 0;
      let hi = points.length - 1;
      let found = -1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (points[mid].out <= offset) {
          found = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      if (found === -1) return offset;
      const p = points[found];
      if (offset < p.outEnd) return p.src + Math.min(offset - p.out, p.srcEnd - p.src - 1);
      return p.srcEnd + (offset - p.outEnd);
    },
  };
}

function wordAt(text, offset) {
  let end = offset;
  while (end < text.length && ID_PART.test(text[end])) end++;
  return { word: text.slice(offset, end), end };
}

// Назви, що оголошуються: змінні, параметри, функції, класи, імпорти
function collectBindings(pattern, out) {
  if (!pattern) return;
  switch (pattern.type) {
    case 'Identifier':
      out.push(pattern);
      break;
    case 'ObjectPattern':
      for (const p of pattern.properties) collectBindings(p.type === 'RestElement' ? p.argument : p.value, out);
      break;
    case 'ArrayPattern':
      for (const el of pattern.elements) collectBindings(el, out);
      break;
    case 'RestElement':
      collectBindings(pattern.argument, out);
      break;
    case 'AssignmentPattern':
      collectBindings(pattern.left, out);
      break;
  }
}

function walk(node, visit) {
  if (!node || typeof node.type !== 'string') return;
  visit(node);
  for (const key in node) {
    if (key === 'loc' || key === 'start' || key === 'end') continue;
    const value = node[key];
    if (Array.isArray(value)) {
      for (const child of value) walk(child, visit);
    } else if (value && typeof value.type === 'string') {
      walk(value, visit);
    }
  }
}

/**
 * @typedef {{ start: number, end: number, message: string, severity: 'error' | 'warning' | 'info' }} Problem
 * @param {string} text  код UJS
 * @param {{ jsx?: boolean }} [options]
 * @returns {Problem[]}  позиції — зміщення у `text`
 */
export function analyze(text, { jsx: isJsx = false } = {}) {
  const map = createPositionMap();
  let js;
  try {
    js = transpile(text, undefined, { jsx: isJsx, onReplace: map.record });
  } catch (error) {
    const start = error.position ?? 0;
    return [{ start, end: Math.min(start + 1, text.length), message: error.reason ?? error.message, severity: 'error' }];
  }

  const parser = isJsx ? JsxParser : JsParser;
  let ast;
  try {
    ast = parser.parse(js, {
      ecmaVersion: 'latest',
      sourceType: 'module',
      allowHashBang: true,
      allowAwaitOutsideFunction: true,
    });
  } catch (error) {
    const reserved = findReservedBinding(text, map.points);
    if (reserved) {
      return [{
        start: reserved.start,
        end: reserved.end,
        message: `«${reserved.name}» — ключове слово UJS (${keywords[reserved.name]}), його не можна використати як назву. Оберіть іншу назву.`,
        severity: 'error',
      }];
    }
    const start = map.toSource(error.pos ?? 0);
    const { word, end } = wordAt(text, start);
    // Показуємо слово так, як його написали, а не англійський переклад
    let message = translateAcornMessage(error.message);
    if (Object.hasOwn(ALL_WORDS, word)) {
      message = message.replace(`«${ALL_WORDS[word]}»`, `«${word}»`);
    }
    return [{
      start,
      end: end > start ? end : Math.min(start + 1, text.length),
      message,
      severity: 'error',
    }];
  }

  const problems = [];
  const sourceWord = (node) => {
    const start = map.toSource(node.start);
    const { word, end } = wordAt(text, start);
    return { word, start, end };
  };

  const bindings = [];
  const properties = [];
  walk(ast, (node) => {
    switch (node.type) {
      case 'VariableDeclarator':
        collectBindings(node.id, bindings);
        break;
      case 'FunctionDeclaration':
      case 'FunctionExpression':
      case 'ArrowFunctionExpression':
        if (node.id) bindings.push(node.id);
        for (const p of node.params) collectBindings(p, bindings);
        break;
      case 'ClassDeclaration':
      case 'ClassExpression':
        if (node.id) bindings.push(node.id);
        break;
      case 'CatchClause':
        collectBindings(node.param, bindings);
        break;
      case 'ImportSpecifier':
      case 'ImportDefaultSpecifier':
      case 'ImportNamespaceSpecifier':
        bindings.push(node.local);
        break;
      case 'MemberExpression':
        if (!node.computed && node.property.type === 'Identifier') properties.push(node.property);
        break;
      case 'Property':
        if (!node.computed && !node.shorthand && node.key.type === 'Identifier') properties.push(node.key);
        break;
    }
  });

  for (const id of bindings) {
    const { word, start, end } = sourceWord(id);
    if (Object.hasOwn(keywords, word)) {
      problems.push({
        start,
        end,
        message: `«${word}» — ключове слово UJS (${keywords[word]}). Як назва воно працює, але читати такий код важко — краще обрати іншу назву.`,
        severity: 'warning',
      });
    }
  }

  for (const id of properties) {
    const { word, start, end } = sourceWord(id);
    if (Object.hasOwn(keywords, word)) {
      problems.push({
        start,
        end,
        message: `Властивість «${word}» буде перекладена як «${keywords[word]}». Якщо це поле з JSON чи бібліотеки, пишіть ["${word}"].`,
        severity: 'info',
      });
    }
  }

  return problems;
}
