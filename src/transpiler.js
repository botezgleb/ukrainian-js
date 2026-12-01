import { dictionary as defaultDictionary } from './dictionary.js';

const ID_START = /[\p{L}_$]/u;
const ID_PART = /[\p{L}\p{N}_$‌‍ʼ']/u; // ʼ та ' — для слів типу «обʼєкт»

// Після цих токенів «/» — це ділення, а не початок регулярного виразу.
const DIVISION_AFTER = /^([\p{L}\p{N}_$]+|\)|\]|\})$/u;
const REGEX_KEYWORDS = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await']);

// "./модуль.ujs" -> "./модуль.js", "./модуль" -> "./модуль.js" (лише відносні шляхи)
function rewriteImportPath(literal) {
  const quote = literal[0];
  const path = literal.slice(1, -1);
  if (!/^\.{1,2}\//.test(path)) return literal;
  if (path.endsWith('.ujs')) return quote + path.slice(0, -4) + '.js' + quote;
  const lastSegment = path.slice(path.lastIndexOf('/') + 1);
  if (lastSegment && lastSegment !== '.' && lastSegment !== '..' && !lastSegment.includes('.')) {
    return quote + path + '.js' + quote;
  }
  return literal;
}

/**
 * Перекладає код UJS у JavaScript.
 * Слова замінюються лише поза рядками, шаблонами, коментарями та регулярними виразами.
 */
export function transpile(source, dictionary = defaultDictionary, { rewriteImports = false } = {}) {
  let out = '';
  let i = 0;
  let lastToken = ''; // останній значущий токен (уже перекладений)
  let prevToken = ''; // токен перед ним — щоб упізнати `import(`
  // Стек для шаблонних рядків: кількість відкритих «{» всередині ${ ... }
  const templateStack = [];

  const n = source.length;

  const readString = (quote) => {
    let j = i + 1;
    while (j < n && source[j] !== quote) {
      if (source[j] === '\\') j++;
      else if (source[j] === '\n') throw new SyntaxError(`Незакритий рядок (позиція ${i})`);
      j++;
    }
    if (j >= n) throw new SyntaxError(`Незакритий рядок (позиція ${i})`);
    let literal = source.slice(i, j + 1);
    // При компіляції: `from "./модуль.ujs"` -> `from "./модуль.js"`
    const isImportPath = lastToken === 'from' || lastToken === 'import' || (lastToken === '(' && prevToken === 'import');
    if (rewriteImports && isImportPath) literal = rewriteImportPath(literal);
    out += literal;
    i = j + 1;
  };

  // Читає частину шаблонного рядка до «`» або «${»
  const readTemplateChunk = () => {
    let j = i;
    while (j < n) {
      if (source[j] === '\\') { j += 2; continue; }
      if (source[j] === '`') { out += source.slice(i, j + 1); i = j + 1; return; }
      if (source[j] === '$' && source[j + 1] === '{') {
        out += source.slice(i, j + 2);
        i = j + 2;
        templateStack.push(0);
        prevToken = lastToken; lastToken = '{';
        return;
      }
      j++;
    }
    throw new SyntaxError('Незакритий шаблонний рядок');
  };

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
      if (end === -1) throw new SyntaxError('Незакритий коментар');
      out += source.slice(i, end + 2);
      i = end + 2;
      continue;
    }

    // Рядки
    if (ch === '"' || ch === "'") { readString(ch); prevToken = lastToken; lastToken = 'str'; continue; }

    // Шаблонні рядки
    if (ch === '`') { out += '`'; i++; readTemplateChunk(); prevToken = lastToken; lastToken = 'str'; continue; }

    // Дужки всередині ${ ... }
    if (templateStack.length) {
      if (ch === '{') templateStack[templateStack.length - 1]++;
      if (ch === '}') {
        if (templateStack[templateStack.length - 1] === 0) {
          templateStack.pop();
          out += '}';
          i++;
          readTemplateChunk();
          prevToken = lastToken; lastToken = 'str';
          continue;
        }
        templateStack[templateStack.length - 1]--;
      }
    }

    // Регулярні вирази
    if (ch === '/' && !(DIVISION_AFTER.test(lastToken) && !REGEX_KEYWORDS.has(lastToken))) {
      let j = i + 1, inClass = false;
      while (j < n && (inClass || source[j] !== '/')) {
        if (source[j] === '\\') j++;
        else if (source[j] === '[') inClass = true;
        else if (source[j] === ']') inClass = false;
        else if (source[j] === '\n') throw new SyntaxError('Незакритий регулярний вираз');
        j++;
      }
      j++;
      while (j < n && /[a-z]/i.test(source[j])) j++;
      out += source.slice(i, j);
      i = j;
      prevToken = lastToken; lastToken = 'regex';
      continue;
    }

    // Ідентифікатори та ключові слова
    if (ID_START.test(ch)) {
      let j = i + 1;
      while (j < n && ID_PART.test(source[j])) j++;
      const word = source.slice(i, j);
      // Після «.» це властивість: перекладаємо тільки вбудовані назви (друк, довжина…)
      const translated = Object.hasOwn(dictionary, word) ? dictionary[word] : word;
      out += translated;
      prevToken = lastToken; lastToken = translated;
      i = j;
      continue;
    }

    // Числа
    if (/[0-9]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[0-9a-zA-Z_.]/.test(source[j])) j++;
      out += source.slice(i, j);
      prevToken = lastToken; lastToken = '0';
      i = j;
      continue;
    }

    out += ch;
    if (!/\s/.test(ch)) { prevToken = lastToken; lastToken = ch; }
    i++;
  }

  return out;
}
