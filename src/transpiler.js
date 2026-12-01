import { dictionary as defaultDictionary } from './dictionary.js';

const ID_START = /[\p{L}_$]/u;
const ID_PART = /[\p{L}\p{N}_$‌‍ʼ']/u; // ʼ та ' — для слів типу «обʼєкт»
const JSX_NAME_PART = /[\p{L}\p{N}_$\-.:]/u;

// Після цих токенів «/» — ділення, а «<» — порівняння.
// В інших місцях «/» починає регулярний вираз, а «<» — JSX-тег.
const VALUE_TOKEN = /^([\p{L}\p{N}_$]+|\)|\]|\})$/u;
const EXPRESSION_KEYWORDS = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await', 'default']);

// Шлях імпорту для скомпільованого коду (лише відносні шляхи):
//   "./модуль.ujs" -> "./модуль.js", "./модуль.ujsx" -> "./модуль.jsx",
//   "./модуль" -> "./модуль.js"
export function defaultImportRewrite(path) {
  if (!/^\.{1,2}\//.test(path)) return path;
  if (path.endsWith('.ujs')) return path.slice(0, -4) + '.js';
  if (path.endsWith('.ujsx')) return path.slice(0, -5) + '.jsx';
  const lastSegment = path.slice(path.lastIndexOf('/') + 1);
  if (lastSegment && lastSegment !== '.' && lastSegment !== '..' && !lastSegment.includes('.')) {
    return path + '.js';
  }
  return path;
}

/**
 * Перекладає код UJS у JavaScript.
 * Слова замінюються лише в коді: рядки, коментарі, регулярні вирази
 * та текст усередині JSX лишаються як є. Кількість рядків не змінюється.
 *
 * @param {string} source
 * @param {Record<string, string>} [dictionary]
 * @param {{
 *   rewriteImports?: boolean | ((path: string) => string),
 *   jsx?: boolean,
 *   onReplace?: (sourceStart: number, sourceEnd: number, outputStart: number, outputEnd: number) => void,
 * }} [options]
 *   rewriteImports — переписати шляхи імпортів .ujs -> .js (для компіляції);
 *     можна передати власну функцію шлях -> новий шлях
 *   jsx — розпізнавати JSX (для файлів .ujsx)
 *   onReplace — викликається для кожного перекладеного слова; дозволяє
 *     зіставити позиції в JS з позиціями у вихідному коді (для редакторів)
 *
 * Помилки — SyntaxError з полем `position` (зміщення у вихідному коді).
 */
export function transpile(source, dictionary = defaultDictionary, { rewriteImports = false, jsx = false, onReplace } = {}) {
  const n = source.length;
  let out = '';
  let i = 0;
  let lastToken = ''; // останній значущий токен (уже перекладений)
  let prevToken = ''; // токен перед ним — щоб упізнати `import(`

  const setToken = (token) => {
    prevToken = lastToken;
    lastToken = token;
  };

  const fail = (message, at = i) => {
    const before = source.slice(0, at);
    const line = before.split('\n').length;
    const column = at - before.lastIndexOf('\n');
    const error = new SyntaxError(`${message} (рядок ${line}, стовпець ${column})`);
    error.position = at;
    error.reason = message;
    throw error;
  };

  // Чи стоїть курсор там, де очікується значення (а не оператор)
  const atExpressionStart = () => !VALUE_TOKEN.test(lastToken) || EXPRESSION_KEYWORDS.has(lastToken);

  const copyWhitespace = () => {
    while (i < n && /\s/.test(source[i])) out += source[i++];
  };

  function readString(quote) {
    const start = i;
    let j = i + 1;
    while (j < n && source[j] !== quote) {
      if (source[j] === '\\') j++;
      else if (source[j] === '\n') fail('Незакритий рядок', start);
      j++;
    }
    if (j >= n) fail('Незакритий рядок', start);
    let literal = source.slice(i, j + 1);
    // При компіляції: `from "./модуль.ujs"` -> `from "./модуль.js"`
    const isImportPath = lastToken === 'from' || lastToken === 'import' || (lastToken === '(' && prevToken === 'import');
    if (rewriteImports && isImportPath) {
      const rewrite = typeof rewriteImports === 'function' ? rewriteImports : defaultImportRewrite;
      literal = literal[0] + rewrite(literal.slice(1, -1)) + literal[0];
    }
    out += literal;
    i = j + 1;
    setToken('str');
  }

  function readTemplate() {
    const start = i;
    out += '`';
    i++;
    while (i < n) {
      const ch = source[i];
      if (ch === '\\') {
        out += source.slice(i, i + 2);
        i += 2;
      } else if (ch === '`') {
        out += '`';
        i++;
        setToken('str');
        return;
      } else if (ch === '$' && source[i + 1] === '{') {
        out += '${';
        i += 2;
        readEmbedded();
      } else {
        out += ch;
        i++;
      }
    }
    fail('Незакритий шаблонний рядок', start);
  }

  function readRegex() {
    const start = i;
    let j = i + 1;
    let inClass = false;
    while (j < n && (inClass || source[j] !== '/')) {
      if (source[j] === '\\') j++;
      else if (source[j] === '[') inClass = true;
      else if (source[j] === ']') inClass = false;
      else if (source[j] === '\n') fail('Незакритий регулярний вираз', start);
      j++;
    }
    j++;
    while (j < n && /[a-z]/i.test(source[j])) j++;
    out += source.slice(i, j);
    i = j;
    setToken('regex');
  }

  // Код у «{ ... }» всередині шаблону чи JSX: перекладається до парної «}»
  function readEmbedded() {
    const start = i;
    setToken('{');
    readCode(true);
    if (source[i] !== '}') fail('Незакрита дужка «{»', start - 1);
    out += '}';
    i++;
  }

  function readJsxName() {
    const start = i;
    while (i < n && JSX_NAME_PART.test(source[i])) i++;
    return source.slice(start, i);
  }

  // JSX-елемент: <Назва атрибут="..." інший={код}>текст {код} <Дочірній/></Назва>
  function readJsxElement() {
    const start = i;
    out += '<';
    i++;
    copyWhitespace();

    // Фрагмент <>...</>
    if (source[i] === '>') {
      out += '>';
      i++;
      readJsxChildren('', start);
      return;
    }

    const name = readJsxName(); // назви тегів і компонентів не перекладаються
    if (!name) fail('Очікувалась назва JSX-тегу', start);
    out += name;

    while (i < n) {
      copyWhitespace();
      const ch = source[i];
      if (ch === '/' && source[i + 1] === '>') {
        out += '/>';
        i += 2;
        return;
      }
      if (ch === '>') {
        out += '>';
        i++;
        readJsxChildren(name, start);
        return;
      }
      if (ch === '{') {
        // {...властивості}
        out += '{';
        i++;
        readEmbedded();
        continue;
      }
      const attribute = readJsxName(); // назви атрибутів не перекладаються
      if (!attribute) fail(`Неочікуваний символ «${ch}» у тегу <${name}>`);
      out += attribute;
      copyWhitespace();
      if (source[i] !== '=') continue; // атрибут без значення: <input disabled />
      out += '=';
      i++;
      copyWhitespace();
      const value = source[i];
      if (value === '"' || value === "'") {
        const end = source.indexOf(value, i + 1);
        if (end === -1) fail('Незакритий рядок в атрибуті', i);
        out += source.slice(i, end + 1);
        i = end + 1;
      } else if (value === '{') {
        out += '{';
        i++;
        readEmbedded();
      } else if (value === '<') {
        readJsxElement();
      } else {
        fail(`Неочікуване значення атрибута «${attribute}»`);
      }
    }
    fail(`Незакритий тег <${name}>`, start);
  }

  // Вміст між <тег> і </тег>: текст копіюється як є
  function readJsxChildren(name, start) {
    while (i < n) {
      const ch = source[i];
      if (ch === '{') {
        out += '{';
        i++;
        readEmbedded();
      } else if (ch === '<') {
        let j = i + 1;
        while (j < n && /\s/.test(source[j])) j++;
        if (source[j] === '/') {
          // Закривальний тег </назва>
          out += source.slice(i, j + 1);
          i = j + 1;
          copyWhitespace();
          const closing = readJsxName();
          if (closing !== name) {
            fail(name ? `Очікувався </${name}>, а знайдено </${closing}>` : `Очікувався </>, а знайдено </${closing}>`);
          }
          out += closing;
          copyWhitespace();
          if (source[i] !== '>') fail('Очікувалась «>»');
          out += '>';
          i++;
          return;
        }
        readJsxElement();
      } else {
        out += ch;
        i++;
      }
    }
    fail(name ? `Незакритий тег <${name}>` : 'Незакритий фрагмент <>', start);
  }

  // Основний цикл. Якщо untilBrace — зупиняється перед непарною «}».
  function readCode(untilBrace) {
    let depth = 0;
    while (i < n) {
      const ch = source[i];

      // Коментарі
      if (ch === '/' && source[i + 1] === '/') {
        const end = source.indexOf('\n', i);
        const j = end === -1 ? n : end;
        out += source.slice(i, j);
        i = j;
        continue;
      }
      if (ch === '/' && source[i + 1] === '*') {
        const end = source.indexOf('*/', i + 2);
        if (end === -1) fail('Незакритий коментар');
        out += source.slice(i, end + 2);
        i = end + 2;
        continue;
      }

      if (ch === '"' || ch === "'") { readString(ch); continue; }
      if (ch === '`') { readTemplate(); continue; }
      if (ch === '/' && atExpressionStart()) { readRegex(); continue; }

      if (jsx && ch === '<' && atExpressionStart() && /[\p{L}_$>]/u.test(source[i + 1] ?? '')) {
        readJsxElement();
        setToken('jsx');
        continue;
      }

      // Ідентифікатори та ключові слова
      if (ID_START.test(ch)) {
        let j = i + 1;
        while (j < n && ID_PART.test(source[j])) j++;
        const word = source.slice(i, j);
        const translated = Object.hasOwn(dictionary, word) ? dictionary[word] : word;
        if (onReplace && translated !== word) onReplace(i, j, out.length, out.length + translated.length);
        out += translated;
        setToken(translated);
        i = j;
        continue;
      }

      // Числа
      if (/[0-9]/.test(ch)) {
        let j = i + 1;
        while (j < n && /[0-9a-zA-Z_.]/.test(source[j])) j++;
        out += source.slice(i, j);
        setToken('0');
        i = j;
        continue;
      }

      if (ch === '{') depth++;
      if (ch === '}') {
        if (untilBrace && depth === 0) return;
        depth--;
      }

      out += ch;
      if (!/\s/.test(ch)) setToken(ch);
      i++;
    }
  }

  readCode(false);
  return out;
}
