// Генерує TextMate-граматику для VS Code зі словника мови.
// Запуск: npm run grammar
import { writeFileSync } from 'node:fs';
import { keywords, builtins } from '../src/dictionary.js';

// Групи ключових слів -> TextMate scope (від нього залежить колір у темі)
const groups = {
  'keyword.control.ujs': [
    'якщо', 'інакше', 'для', 'поки', 'роби', 'перервати', 'продовжити',
    'перемикач', 'випадок', 'типово', 'повернути', 'кинути',
    'спробувати', 'зловити', 'нарешті', 'чекати', 'видати',
  ],
  'keyword.control.import.ujs': ['імпорт', 'експорт', 'з', 'як'],
  'storage.type.ujs': ['нехай', 'стала', 'змінна', 'функція', 'клас'],
  'storage.modifier.ujs': ['розширює', 'статичний', 'асинхронна'],
  'keyword.operator.expression.ujs': ['новий', 'типу', 'екземпляр', 'в', 'із', 'видалити'],
  'constant.language.ujs': ['істина', 'хиба', 'ніщо', 'невизначено'],
  'variable.language.ujs': ['цей', 'батько'],
};

// Перевірка: кожне ключове слово має бути в якійсь групі
const grouped = new Set(Object.values(groups).flat());
const missing = Object.keys(keywords).filter((k) => !grouped.has(k));
const unknown = [...grouped].filter((k) => !(k in keywords));
if (missing.length || unknown.length) {
  console.error('Не в групах:', missing, '\nНемає в словнику:', unknown);
  process.exit(1);
}

const ID = "[\\p{L}_$][\\p{L}\\p{N}_$ʼ']*";
const B = "(?<![\\p{L}\\p{N}_$ʼ'])"; // межа слова зліва (працює з кирилицею)
const E = "(?![\\p{L}\\p{N}_$ʼ'])"; // межа слова справа
const words = (list) => `${B}(?:${[...list].sort((a, b) => b.length - a.length).join('|')})${E}`;

// Вбудовані: з великої/«обʼєкти» — класи, решта — функції/властивості
const builtinObjects = Object.keys(builtins).filter((w) => /^\p{Lu}/u.test(w) || w === 'консоль');
const builtinMembers = Object.keys(builtins).filter((w) => !builtinObjects.includes(w));

const grammar = {
  $schema: 'https://raw.githubusercontent.com/martinring/tmlanguage/master/tmlanguage.json',
  name: 'UJS',
  scopeName: 'source.ujs',
  fileTypes: ['ujs'],
  patterns: [
    { include: '#comments' },
    { include: '#strings' },
    { include: '#regex' },
    { include: '#declarations' },
    { include: '#keywords' },
    { include: '#builtins' },
    { include: '#numbers' },
    { include: '#function-call' },
    { include: '#braces' },
    { include: '#operators' },
  ],
  repository: {
    comments: {
      patterns: [
        { name: 'comment.block.documentation.ujs', begin: '/\\*\\*(?!/)', end: '\\*/' },
        { name: 'comment.block.ujs', begin: '/\\*', end: '\\*/' },
        { name: 'comment.line.double-slash.ujs', match: '//.*$' },
      ],
    },
    strings: {
      patterns: [
        { name: 'string.quoted.double.ujs', begin: '"', end: '"|$', patterns: [{ include: '#escape' }] },
        { name: 'string.quoted.single.ujs', begin: "'", end: "'|$", patterns: [{ include: '#escape' }] },
        {
          name: 'string.template.ujs',
          begin: '`',
          end: '`',
          patterns: [
            { include: '#escape' },
            {
              name: 'meta.template.expression.ujs',
              begin: '\\$\\{',
              end: '\\}',
              beginCaptures: { 0: { name: 'punctuation.definition.template-expression.begin.ujs' } },
              endCaptures: { 0: { name: 'punctuation.definition.template-expression.end.ujs' } },
              contentName: 'meta.embedded.line.ujs',
              patterns: [{ include: '$self' }],
            },
          ],
        },
      ],
    },
    escape: { name: 'constant.character.escape.ujs', match: '\\\\(?:u\\{[0-9a-fA-F]+\\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|.)' },
    regex: {
      // «/» після оператора, дужки або «повернути» — це регулярний вираз
      match: `(?:(?<=^|[=(,:;!&|?{\\[}])|(?<=повернути)|(?<=кинути))\\s*(/(?![/*])(?:[^/\\\\\\[\\n]|\\\\.|\\[(?:[^\\]\\\\\\n]|\\\\.)*\\])+/[dgimsuyv]*)`,
      captures: { 1: { name: 'string.regexp.ujs' } },
    },
    declarations: {
      patterns: [
        {
          match: `${B}(клас)\\s+(${ID})(?:\\s+(розширює)\\s+(${ID}))?`,
          captures: {
            1: { name: 'storage.type.class.ujs' },
            2: { name: 'entity.name.type.class.ujs' },
            3: { name: 'storage.modifier.ujs' },
            4: { name: 'entity.other.inherited-class.ujs' },
          },
        },
        {
          match: `${B}(функція)(\\s*\\*)?\\s+(${ID})`,
          captures: {
            1: { name: 'storage.type.function.ujs' },
            2: { name: 'keyword.generator.asterisk.ujs' },
            3: { name: 'entity.name.function.ujs' },
          },
        },
        {
          match: `${B}(нехай|стала|змінна)\\s+(${ID})`,
          captures: {
            1: { name: 'storage.type.ujs' },
            2: { name: 'variable.other.readwrite.ujs' },
          },
        },
      ],
    },
    keywords: {
      patterns: Object.entries(groups).map(([name, list]) => ({ name, match: words(list) })),
    },
    builtins: {
      patterns: [
        { name: 'support.class.builtin.ujs', match: words(builtinObjects) },
        { match: `(?<=\\.)\\s*(${builtinMembers.join('|')})${E}`, captures: { 1: { name: 'support.function.ujs' } } },
      ],
    },
    numbers: {
      name: 'constant.numeric.ujs',
      match: `${B}(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|[0-9][0-9_]*(?:\\.[0-9_]+)?(?:[eE][+-]?[0-9]+)?n?|\\.[0-9]+)${E}`,
    },
    'function-call': {
      match: `(${ID})(?=\\s*\\()`,
      captures: { 1: { name: 'entity.name.function.ujs' } },
    },
    braces: {
      // Потрібно, щоб «}» усередині ${ {...} } не закривала вираз шаблону
      begin: '\\{',
      end: '\\}',
      beginCaptures: { 0: { name: 'punctuation.definition.block.ujs' } },
      endCaptures: { 0: { name: 'punctuation.definition.block.ujs' } },
      patterns: [{ include: '$self' }],
    },
    operators: {
      patterns: [
        { name: 'storage.type.function.arrow.ujs', match: '=>' },
        { name: 'keyword.operator.comparison.ujs', match: '===|!==|==|!=|<=|>=|<|>' },
        { name: 'keyword.operator.logical.ujs', match: '&&|\\|\\||\\?\\?|!' },
        { name: 'keyword.operator.assignment.ujs', match: '[-+*/%&|^]?=' },
        { name: 'keyword.operator.arithmetic.ujs', match: '\\+\\+|--|\\*\\*|[-+*/%]' },
      ],
    },
  },
};

// ---------- UJSX: те саме + JSX ----------

const TAG = "[\\p{L}_$][\\p{L}\\p{N}_$.:\\-]*";

// JSX починається там, де очікується значення: після = ( , : ? & | { [ ; ! =>
// та після «повернути»/«типово». Після імені змінної «<» — це порівняння.
const JSX_START = "(?:^|(?<=[=(,:?&|{\\[;!>])|(?<=повернути)|(?<=типово))\\s*";

const jsxElement = (prefix) => ({
  name: 'meta.tag.jsx.ujs',
  begin: `${prefix}(<)(?=[\\p{L}_$>])(${TAG})?`,
  beginCaptures: {
    1: { name: 'punctuation.definition.tag.begin.ujs' },
    2: { name: 'entity.name.tag.ujs' },
  },
  end: '(</)(\\2)(>)|(/>)',
  endCaptures: {
    1: { name: 'punctuation.definition.tag.begin.ujs' },
    2: { name: 'entity.name.tag.ujs' },
    3: { name: 'punctuation.definition.tag.end.ujs' },
    4: { name: 'punctuation.definition.tag.end.ujs' },
  },
  patterns: [
    // Атрибути — від назви тегу до «>» або «/>»
    {
      begin: '\\G',
      end: '(?=/>)|(>)',
      endCaptures: { 1: { name: 'punctuation.definition.tag.end.ujs' } },
      patterns: [{ include: '#comments' }, { include: '#jsx-attributes' }],
    },
    { include: '#jsx-children' },
  ],
});

const jsxExpression = {
  name: 'meta.embedded.expression.ujs',
  begin: '\\{',
  end: '\\}',
  beginCaptures: { 0: { name: 'punctuation.section.embedded.begin.ujs' } },
  endCaptures: { 0: { name: 'punctuation.section.embedded.end.ujs' } },
  patterns: [{ include: '$self' }],
};

const ujsx = structuredClone(grammar);
Object.assign(ujsx, { name: 'UJSX', scopeName: 'source.ujsx', fileTypes: ['ujsx'] });
// JSX — одразу після коментарів і рядків, до ключових слів
ujsx.patterns.splice(2, 0, { include: '#jsx' });
Object.assign(ujsx.repository, {
  jsx: jsxElement(JSX_START),
  'jsx-element': jsxElement(''),
  'jsx-attributes': {
    patterns: [
      jsxExpression,
      { name: 'entity.other.attribute-name.ujs', match: TAG },
      { name: 'keyword.operator.assignment.ujs', match: '=' },
      { name: 'string.quoted.double.ujs', begin: '"', end: '"' },
      { name: 'string.quoted.single.ujs', begin: "'", end: "'" },
    ],
  },
  'jsx-children': {
    patterns: [
      { include: '#jsx-element' },
      jsxExpression,
      { name: 'constant.character.entity.ujs', match: '&(?:[a-zA-Z0-9]+|#\\d+|#x[0-9a-fA-F]+);' },
    ],
  },
});

for (const [file, data] of [['ujs', grammar], ['ujsx', ujsx]]) {
  const out = new URL(`../vscode-ujs/syntaxes/${file}.tmLanguage.json`, import.meta.url);
  writeFileSync(out, JSON.stringify(data, null, 2) + '\n');
  console.log('Граматику згенеровано:', out.pathname);
}
