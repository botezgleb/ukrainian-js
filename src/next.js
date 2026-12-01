// Підтримка UJS у Next.js (Turbopack і webpack)
//
//   // next.config.mjs
//   import { withUjs } from 'mova-js/next';
//   export default withUjs({ /* ваш конфіг */ });
import { fileURLToPath } from 'node:url';

const loader = fileURLToPath(new URL('./loader.cjs', import.meta.url));
const turbopackLoader = { loader: 'mova-js/loader', options: { turbopack: true } };
const DEFAULT_PAGE_EXTENSIONS = ['tsx', 'ts', 'jsx', 'js'];
const RESOLVE_EXTENSIONS = ['.ujsx', '.ujs', '.tsx', '.ts', '.jsx', '.js', '.mjs', '.json'];

// Знаходить правила webpack, що спрацьовують на .jsx, і додає до них .ujs/.ujsx
const UJS_RE = /\.ujsx?$/;
const matchesJsx = (condition) => condition instanceof RegExp && condition.test('a.jsx') && !condition.test('a.ujsx');

function extendCondition(condition) {
  if (matchesJsx(condition)) return { or: [condition, UJS_RE] };
  // Next.js використовує { or: [/\.(tsx|ts|js|cjs|mjs|jsx)$/, ...] } — спільний обʼєкт для багатьох правил
  if (condition && Array.isArray(condition.or) && condition.or.some(matchesJsx) && !condition.or.includes(UJS_RE)) {
    condition.or.push(UJS_RE);
  }
  return condition;
}

function extendJsRules(rules) {
  for (const rule of rules ?? []) {
    if (!rule || typeof rule !== 'object') continue;
    if (rule.test) rule.test = extendCondition(rule.test);
    extendJsRules(rule.oneOf);
    extendJsRules(rule.rules);
  }
}

/**
 * @param {import('next').NextConfig} [nextConfig]
 * @returns {import('next').NextConfig}
 */
export function withUjs(nextConfig = {}) {
  const pageExtensions = nextConfig.pageExtensions ?? DEFAULT_PAGE_EXTENSIONS;
  const turbopack = nextConfig.turbopack ?? {};

  return {
    ...nextConfig,
    // app/page.ujsx, app/layout.ujsx, app/api/.../route.ujs
    pageExtensions: [...new Set(['ujsx', 'ujs', ...pageExtensions])],

    turbopack: {
      ...turbopack,
      resolveExtensions: [...new Set([...RESOLVE_EXTENSIONS, ...(turbopack.resolveExtensions ?? [])])],
      rules: {
        ...turbopack.rules,
        '*.ujsx': { loaders: [turbopackLoader], type: 'ecmascript' },
        '*.ujs': { loaders: [turbopackLoader], type: 'ecmascript' },
      },
    },

    // Для `next dev --webpack` / `next build --webpack`
    webpack(config, context) {
      config.resolve.extensions = [...new Set(['.ujsx', '.ujs', ...config.resolve.extensions])];
      // Правила Next.js для .js/.jsx (SWC, серверні/клієнтські компоненти)
      // мають обробляти й .ujs/.ujsx — так само, як звичайний JSX
      extendJsRules(config.module.rules);
      // А перед ними — переклад UJS -> JS/JSX
      config.module.rules.unshift({ test: UJS_RE, enforce: 'pre', loader });
      return typeof nextConfig.webpack === 'function' ? nextConfig.webpack(config, context) : config;
    },
  };
}

export default withUjs;
