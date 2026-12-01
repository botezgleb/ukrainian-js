#!/usr/bin/env node
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { join, resolve, relative, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { transpile } from '../src/transpiler.js';

const usage = `UJS — JavaScript українською

Використання:
  ujs <файл.ujs> [аргументи]               виконати програму
  ujs запуск <файл.ujs> [аргументи]        те саме
  ujs компіляція <файл.ujs> [вихід.js]     перекласти файл у JavaScript
  ujs компіляція <папка> [вихідна-папка]   перекласти всі .ujs у папці

Англійські назви команд теж працюють: run, build.`;

const [first, ...rest] = process.argv.slice(2);

function fail(message) {
  console.error(message);
  process.exit(1);
}

async function run(file, args) {
  if (!file) fail(usage);
  // Програма бачить свої аргументи так само, як у `node файл.js ...`
  process.argv = [process.argv[0], resolve(file), ...args];
  await import('../src/register.js');
  await import(pathToFileURL(resolve(file)).href);
}

function compileFile(input, output) {
  let js;
  try {
    js = transpile(readFileSync(input, 'utf8'), undefined, { rewriteImports: true });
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
    return entry.name.endsWith('.ujs') ? [path] : [];
  });
}

function build(input, output) {
  if (!input) fail(usage);
  if (statSync(input).isDirectory()) {
    const outDir = output ?? input;
    const files = listUjs(input);
    if (!files.length) fail(`У ${input} немає файлів .ujs`);
    for (const file of files) {
      compileFile(file, join(outDir, relative(input, file)).replace(/\.ujs$/, '.js'));
    }
  } else {
    compileFile(input, output ?? input.replace(/\.ujs$/, '') + '.js');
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
    if (first.endsWith('.ujs')) await run(first, rest);
    else fail(`Невідома команда «${first}»\n\n${usage}`);
}
