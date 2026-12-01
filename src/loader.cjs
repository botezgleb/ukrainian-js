// Загрузчик для webpack і Turbopack: перекладає .ujs / .ujsx у JavaScript / JSX.
// JSX далі компілює сам бандлер (SWC у Next.js).
const { transpile } = require('./transpiler.js');

const DIRECTIVE_RE = /^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*["']use client["']/;

module.exports = function ujsLoader(source) {
  const options = (this.getOptions && this.getOptions()) || {};
  const jsx = this.resourcePath.endsWith('.ujsx');

  // Turbopack не застосовує до .ujs/.ujsx перетворення Next.js для "use client",
  // і компонент тихо виконався б на сервері. Краще одразу пояснити, що робити.
  if (options.turbopack && DIRECTIVE_RE.test(source)) {
    const name = this.resourcePath.split('/').pop();
    const base = name.replace(/\.ujsx?$/, '');
    this.callback(new Error(
      `${this.resourcePath}: Turbopack не підтримує "use client" у файлах UJS.\n` +
      `Приберіть директиву з ${name} і створіть поруч ${base}.js:\n\n` +
      `  "use client";\n  export { default } from "./${name}";\n\n` +
      `Або запускайте Next.js з webpack: next dev --webpack`,
    ));
    return;
  }

  try {
    return transpile(source, options.dictionary, { jsx });
  } catch (error) {
    this.callback(new Error(`${this.resourcePath}: ${error.message}`));
  }
};
