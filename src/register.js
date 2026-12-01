// Реєструє в Node завантажувач файлів .ujs.
// Після цього `імпорт ... з "./модуль.ujs"` (і `import` з .js) працює як зі звичайними модулями.
//
//   node --import mova-js/register програма.ujs
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { transpile } from './transpiler.js';

const isUjs = (url) => url.startsWith('file:') && url.endsWith('.ujs');

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      // Дозволяємо імпорт без розширення: «./модуль» -> «./модуль.ujs»
      const relative = specifier.startsWith('./') || specifier.startsWith('../') || specifier.startsWith('/');
      if (error.code === 'ERR_MODULE_NOT_FOUND' && relative && !specifier.endsWith('.ujs')) {
        return nextResolve(specifier + '.ujs', context);
      }
      throw error;
    }
  },

  load(url, context, nextLoad) {
    if (!isUjs(url)) return nextLoad(url, context);
    const path = fileURLToPath(url);
    let source;
    try {
      source = transpile(readFileSync(path, 'utf8'));
    } catch (error) {
      error.message = `${path}: ${error.message}`;
      throw error;
    }
    return { format: 'module', source, shortCircuit: true };
  },
});
