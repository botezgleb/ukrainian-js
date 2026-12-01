// Плагін Vite для файлів .ujs та .ujsx
//
//   // vite.config.js
//   import { defineConfig } from 'vite';
//   import react from '@vitejs/plugin-react';
//   import ujs from 'mova-js/vite';
//
//   export default defineConfig({
//     plugins: [ujs(), react({ include: /\.(ujsx|[jt]sx?)$/ })],
//   });
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { transpile } from './transpiler.js';

const UJS_RE = /\.ujsx?$/;
const EXTENSIONS = ['.ujs', '.ujsx'];

/**
 * @param {{ dictionary?: Record<string, string> }} [options]
 * @returns {import('vite').Plugin}
 */
export default function ujs(options = {}) {
  let vite; // беремо Vite з проєкту користувача, а не поруч із цим файлом
  let development = false;

  return {
    name: 'ujs',
    enforce: 'pre',

    // Дозволяє імпорт без розширення: "./Кнопка" -> "./Кнопка.ujsx"
    config(userConfig) {
      const extensions = userConfig.resolve?.extensions ?? ['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json'];
      return { resolve: { extensions: [...new Set([...extensions, ...EXTENSIONS])] } };
    },

    async configResolved(config) {
      const require = createRequire(join(config.root, 'package.json'));
      vite = await import(pathToFileURL(require.resolve('vite')).href);
      development = !config.isProduction;
    },

    // Dev-сервер віддає файли з невідомим розширенням як статичні.
    // Позначаємо запити до .ujs/.ujsx як імпорт модуля, щоб їх обробили плагіни
    // (потрібно для <script src="/src/головний.ujsx"> в index.html).
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const [path, query] = req.url.split('?');
        if (UJS_RE.test(path) && !/(^|&)(import|raw|url)(&|=|$)/.test(query ?? '')) {
          req.url = path + '?' + (query ? query + '&import' : 'import');
        }
        next();
      });
    },

    async transform(code, id) {
      const [file] = id.split('?');
      if (!UJS_RE.test(file)) return;

      const isJsx = file.endsWith('.ujsx');
      let js;
      try {
        js = transpile(code, options.dictionary, { jsx: isJsx });
      } catch (error) {
        this.error(`${file}: ${error.message}`);
      }
      if (!isJsx) return { code: js, map: null, moduleType: 'js' };

      // JSX -> JS. Налаштування JSX (runtime, importSource) беремо з конфігу,
      // які виставив, наприклад, @vitejs/plugin-react. Fast Refresh додасть
      // сам Vite, якщо .ujsx входить у react({ include }).
      const jsxConfig = this.environment.config.oxc?.jsx;
      const result = await vite.transformWithOxc(js, file, {
        lang: 'jsx',
        jsx: {
          runtime: 'automatic',
          ...(typeof jsxConfig === 'object' ? jsxConfig : {}),
          development,
          refresh: false,
        },
        sourcemap: true,
      });
      return { code: result.code, map: result.map, moduleType: 'js' };
    },
  };
}
