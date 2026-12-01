#!/usr/bin/env node
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve, relative, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { transpile, defaultImportRewrite } from '../src/transpiler.js';

const usage = `UJS — JavaScript українською

Використання:
  ujs <файл.ujs> [аргументи]               виконати програму
  ujs запуск <файл.ujs> [аргументи]        те саме
  ujs компіляція <файл.ujs> [вихід.js]     перекласти файл у JavaScript
                                           (.ujsx -> .jsx)
  ujs компіляція <папка> [вихідна-папка]   перекласти всі .ujs і .ujsx у папці

Для React (.ujsx) використовуйте плагін Vite: import ujs from 'mova-js/vite'.

Англійські назви команд теж працюють: run, build.`;

const [first, ...rest] = process.argv.slice(2);

function fail(message) {
  console.error(message);
  process.exit(1);
}

const outputName = (file) => file.replace(/\.ujsx$/, '.jsx').replace(/\.ujs$/, '.js');

async function run(file, args) {
  if (!file) fail(usage);
  if (file.endsWith('.ujsx')) {
    fail('Node не вміє виконувати JSX. Для .ujsx використовуйте плагін Vite (mova-js/vite)\nабо скомпілюйте файл: ujs компіляція ' + file);
  }
  // Програма бачить свої аргументи так само, як у `node файл.js ...`
  process.argv = [process.argv[0], resolve(file), ...args];
  await import('../src/register.js');
  await import(pathToFileURL(resolve(file)).href);
}

// Імпорт без розширення: дивимось, який файл лежить на диску
// ("./Кнопка" -> "./Кнопка.jsx", якщо поруч є Кнопка.ujsx)
function importRewriter(input) {
  return (path) => {
    if (/^\.{1,2}\//.test(path) && !/\.[^/]*$/.test(path)) {
      const base = resolve(dirname(input), path);
      if (existsSync(base + '.ujsx') || existsSync(base + '.jsx')) return path + '.jsx';
    }
    return defaultImportRewrite(path);
  };
}

function compileFile(input, output) {
  let js;
  try {
    js = transpile(readFileSync(input, 'utf8'), undefined, {
      rewriteImports: importRewriter(input),
      jsx: input.endsWith('.ujsx'),
    });
  } catch (e) {
    fail(`Помилка в ${input}: ${e.message}`);
  }
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, js);
  console.log(`${input} -> ${output}`);
}

function listUjs(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return listUjs(path);
    return /\.ujsx?$/.test(entry.name) ? [path] : [];
  });
}

function build(input, output) {
  if (!input) fail(usage);
  if (statSync(input).isDirectory()) {
    const outDir = output ?? input;
    const files = listUjs(input);
    if (!files.length) fail(`У ${input} немає файлів .ujs чи .ujsx`);
    for (const file of files) {
      compileFile(file, outputName(join(outDir, relative(input, file))));
    }
  } else {
    compileFile(input, output ?? (/\.ujsx?$/.test(input) ? outputName(input) : input + '.js'));
  }
}

switch (first) {
  case undefined:
  case '-h':
  case '--help':
  case 'допомога':
    console.log(usage);
    break;
  case 'запуск':
  case 'run':
    await run(rest[0], rest.slice(1));
    break;
  case 'компіляція':
  case 'build':
    build(rest[0], rest[1]);
    break;
  default:
    if (/\.ujsx?$/.test(first)) await run(first, rest);
    else fail(`Невідома команда «${first}»\n\n${usage}`);
}
