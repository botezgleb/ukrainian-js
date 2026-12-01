// Розширення VS Code для UJS: автодоповнення, підказки, перевірка помилок
import * as vscode from 'vscode';
import { keywords, builtins } from '../../src/dictionary.js';
import { analyze } from './analyze.js';
import { docs } from './docs.js';

const LANGUAGES = ['ujs', 'ujsx'];
const SELECTOR = LANGUAGES.map((language) => ({ language }));
const WORD_RE = /[\p{L}_$][\p{L}\p{N}_$ʼ']*/u;

// Вбудовані назви, що йдуть після крапки (консоль.друк, масив.довжина)
const MEMBERS = new Set(['друк', 'помилка', 'попередження', 'випадкове', 'заокруглити', 'вниз', 'довжина', 'додати']);
const ALL = { ...keywords, ...builtins };

function describe(word) {
  const js = ALL[word];
  const md = new vscode.MarkdownString();
  md.appendMarkdown(`**${word}** → \`${js}\``);
  if (docs[js]) md.appendMarkdown(`\n\n${docs[js]}`);
  return md;
}

function completionItem(word, kind) {
  const item = new vscode.CompletionItem({ label: word, description: ALL[word] }, kind);
  item.documentation = describe(word);
  return item;
}

function provideCompletions(document, position) {
  const before = document.lineAt(position).text.slice(0, position.character);
  // Після крапки — лише вбудовані методи й властивості
  if (/\.\s*[\p{L}_$]*$/u.test(before)) {
    return [...MEMBERS].map((word) => completionItem(word, vscode.CompletionItemKind.Method));
  }
  const items = Object.keys(keywords).map((word) => completionItem(word, vscode.CompletionItemKind.Keyword));
  for (const word of Object.keys(builtins)) {
    if (!MEMBERS.has(word)) items.push(completionItem(word, vscode.CompletionItemKind.Class));
  }
  return items;
}

function provideHover(document, position) {
  const range = document.getWordRangeAtPosition(position, WORD_RE);
  if (!range) return;
  const word = document.getText(range);
  if (!Object.hasOwn(ALL, word)) return;
  return new vscode.Hover(describe(word), range);
}

const SEVERITY = {
  error: vscode.DiagnosticSeverity.Error,
  warning: vscode.DiagnosticSeverity.Warning,
  info: vscode.DiagnosticSeverity.Information,
};

function lint(document, collection) {
  if (!LANGUAGES.includes(document.languageId)) return;
  const text = document.getText();
  const problems = analyze(text, { jsx: document.languageId === 'ujsx' });
  collection.set(document.uri, problems.map((p) => {
    const range = new vscode.Range(document.positionAt(p.start), document.positionAt(Math.max(p.end, p.start + 1)));
    const diagnostic = new vscode.Diagnostic(range, p.message, SEVERITY[p.severity]);
    diagnostic.source = 'UJS';
    return diagnostic;
  }));
}

export function activate(context) {
  const collection = vscode.languages.createDiagnosticCollection('ujs');
  const timers = new Map();

  const schedule = (document) => {
    const key = document.uri.toString();
    clearTimeout(timers.get(key));
    timers.set(key, setTimeout(() => {
      timers.delete(key);
      lint(document, collection);
    }, 300));
  };

  context.subscriptions.push(
    collection,
    vscode.languages.registerCompletionItemProvider(SELECTOR, { provideCompletionItems: provideCompletions }, '.'),
    vscode.languages.registerHoverProvider(SELECTOR, { provideHover }),
    vscode.workspace.onDidOpenTextDocument((document) => lint(document, collection)),
    vscode.workspace.onDidChangeTextDocument((event) => schedule(event.document)),
    vscode.workspace.onDidCloseTextDocument((document) => collection.delete(document.uri)),
  );

  for (const document of vscode.workspace.textDocuments) lint(document, collection);
}

export function deactivate() {}
