# UJS — JavaScript українською

UJS — це JavaScript, у якому ключові слова написані українською. Транспілятор перекладає `.ujs`-файли у звичайний JavaScript, тому працює все, що вміє JS: npm-пакети, класи, `async`/`await`, модулі.

```js
стала імʼя = "Світ";
консоль.друк(`Привіт, ${імʼя}!`);

функція факторіал(н) {
  якщо (н <= 1) повернути 1;
  повернути н * факторіал(н - 1);
}

для (нехай і = 1; і <= 5; і++) {
  консоль.друк(і, "! =", факторіал(і));
}
```

## Встановлення

Потрібен Node.js 22.15 або новіший.

```bash
npm install -g mova-js     # команда `ujs` у терміналі
npm install -D mova-js     # або як залежність проєкту (для Vite / Next.js)
```

Пакет називається `mova-js`, а команда — `ujs`.

## Використання

```bash
ujs програма.ujs [аргументи]             # виконати програму
ujs запуск програма.ujs [аргументи]      # те саме
ujs компіляція програма.ujs [вихід.js]   # перекласти файл у JavaScript
ujs компіляція Кнопка.ujsx               # → Кнопка.jsx
ujs компіляція src/ dist/                # перекласти всю папку (.ujs і .ujsx)
ujs допомога                             # довідка
```

Англійські назви команд теж працюють: `run`, `build`.

Файли `.ujsx` команда `ujs` не запускає, бо Node не вміє виконувати JSX. Для них є [плагін Vite](#react-і-vite) або компіляція в `.jsx`.

### Без команди `ujs`

Завантажувач можна підключити до Node напряму:

```bash
node --import mova-js/register програма.ujs
```

### Як бібліотека

```js
import { transpile } from 'mova-js';

transpile('нехай а = істина;'); // 'let а = true;'
```

Третій аргумент — опції:

| Опція | Що робить |
|---|---|
| `jsx: true` | розпізнавати JSX (для `.ujsx`) |
| `rewriteImports: true` | переписати шляхи імпортів `.ujs` → `.js` (для компіляції); можна передати функцію `шлях => новийШлях` |
| `onReplace(srcStart, srcEnd, outStart, outEnd)` | викликається для кожного перекладеного слова — щоб зіставити позиції в JS з позиціями в UJS (для редакторів і лінтерів) |

```js
transpile('якщо (а) повернути;', undefined, {
  onReplace: (srcStart, srcEnd, outStart, outEnd) => console.log(srcStart, srcEnd, outStart, outEnd),
});
// 0 4 0 2     якщо -> if
// 9 18 7 13   повернути -> return
```

Помилки — `SyntaxError` з полями `position` (зміщення у вихідному коді) і `reason` (текст без номера рядка):

```js
try {
  transpile('нехай а = "незакритий');
} catch (error) {
  error.reason;   // 'Незакритий рядок'
  error.position; // 10
}
```

## Модулі

Кожен `.ujs`-файл — окремий ES-модуль. Імпортувати можна інші `.ujs`-файли (з розширенням або без), звичайні `.js`-модулі та npm-пакети:

```js
// утиліти/математика.ujs
експорт функція сума(...числа) {
  повернути числа.reduce((а, б) => а + б, 0);
}
експорт типово функція привітання(імʼя) {
  повернути `Привіт, ${імʼя}!`;
}
```

```js
// головний.ujs
імпорт привітання, { сума } з "./утиліти/математика.ujs";
імпорт * як мат з "./утиліти/математика";
імпорт { readFileSync } з "node:fs";

стала модуль = чекати import("./утиліти/математика.ujs");
```

Під час компіляції шляхи в імпортах переписуються (`"./модуль.ujs"` і `"./модуль"` стають `"./модуль.js"`), тож скомпільований проєкт запускається звичайним `node` без UJS.

Повний приклад лежить у [examples/модулі](examples/модулі).

## React і Vite

Компоненти з JSX пишуться у файлах `.ujsx`, звичайна логіка — у `.ujs`. Текст усередині тегів не перекладається, а код у `{...}` — перекладається:

```jsx
// Лічильник.ujsx
імпорт { useState } з "react";

експорт типово функція Лічильник({ початок = 0 }) {
  стала [число, змінити] = useState(початок);

  повернути (
    <button onClick={() => змінити(число + 1)}>
      Натиснуто {число} разів {число > 10 ? "— досить!" : ""}
    </button>
  );
}
```

Підключення до Vite (потрібен Vite 8 або новіший):

```bash
npm install -D mova-js vite @vitejs/plugin-react
```

```js
// vite.config.js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import ujs from 'mova-js/vite';

export default defineConfig({
  plugins: [
    ujs(),
    react({ include: /\.(ujsx|[jt]sx?)$/ }),
  ],
});
```

```html
<!-- index.html -->
<script type="module" src="/src/головний.ujsx"></script>
```

Файли `.ujs` і `.ujsx` можна імпортувати без розширення (`імпорт Кнопка з "./Кнопка"`), а також змішувати зі звичайними `.js`/`.jsx`.

Повний приклад — застосунок зі списком задач у [examples/react](examples/react):

```bash
cd examples/react
npm install
npm run dev
```

### Fast Refresh

React оновлює компонент без перезавантаження сторінки лише тоді, коли назва компонента починається з **латинської** великої літери. Це обмеження самого React.

- `функція Counter()` — Fast Refresh працює, стан зберігається.
- `функція Лічильник()` — після зміни файлу сторінка перезавантажується повністю, стан скидається.

Решта працює однаково: компоненти з кириличними назвами рендеряться й збираються без обмежень.

## Next.js

Підтримуються Next.js 15+ (перевірено на 16.4) з обома бандлерами — Turbopack (типовий) і webpack (`--webpack`). На UJS можна писати сторінки, layout, серверні та клієнтські компоненти й API-маршрути.

```bash
npm install -D mova-js
```

```js
// next.config.mjs
import { withUjs } from 'mova-js/next';

export default withUjs({
  // ваші звичайні налаштування Next.js
});
```

`withUjs` додає `.ujs`/`.ujsx` до `pageExtensions`, налаштовує правила Turbopack і webpack та дозволяє імпорт без розширення.

```
app/
  layout.ujsx              кореневий layout
  page.ujsx                головна сторінка (серверний компонент)
  about/page.ujsx
  api/greeting/route.ujs   API-маршрут: експорт асинхронна функція GET(запит) { ... }
components/
  Counter.ujsx             клієнтський компонент
  client.js                "use client" для Turbopack (див. нижче)
lib/
  цитати.ujs               спільний код
```

Назви, які шукає Next.js, лишаються англійськими: файли (`page`, `layout`, `route`), експорти (`metadata`, `generateStaticParams`, `GET`, `POST`) і директиви (`"use client"`, `"use server"`). Транспілятор їх не змінює.

### `"use client"` і Turbopack

Turbopack не застосовує до файлів з нестандартним розширенням перетворення Next.js для клієнтських компонентів. Тому директиву `"use client"` треба винести у звичайний `.js`-файл:

```js
// components/client.js
"use client";
export { default as Counter } from "./Counter.ujsx";
```

```jsx
// app/page.ujsx
імпорт { Counter } з "../components/client";
```

Якщо написати `"use client"` прямо в `.ujsx`, збірка зупиниться з підказкою, як це виправити.

З webpack (`next dev --webpack`, `next build --webpack`) директиву можна писати прямо в `.ujsx`, окремий файл не потрібен.

Повний приклад — у [examples/next](examples/next):

```bash
cd examples/next
npm install
npm run dev            # Turbopack
npm run dev:webpack    # webpack
```

### Інші бандлери на webpack

Для власного конфігу webpack (не Next.js) є загрузчик `mova-js/loader`:

```js
{ test: /\.ujsx?$/, enforce: 'pre', loader: 'mova-js/loader' }
```

JSX після нього компілює ваш звичайний загрузчик (babel-loader, swc-loader), тому `.ujsx` треба додати і до його `test`.

## Словник

### Ключові слова

| UJS | JavaScript | | UJS | JavaScript |
|---|---|---|---|---|
| `нехай` | `let` | | `спробувати` | `try` |
| `стала` | `const` | | `зловити` | `catch` |
| `змінна` | `var` | | `нарешті` | `finally` |
| `функція` | `function` | | `кинути` | `throw` |
| `повернути` | `return` | | `новий` | `new` |
| `якщо` | `if` | | `цей` | `this` |
| `інакше` | `else` | | `клас` | `class` |
| `для` | `for` | | `розширює` | `extends` |
| `поки` | `while` | | `батько` | `super` |
| `роби` | `do` | | `статичний` | `static` |
| `перервати` | `break` | | `імпорт` | `import` |
| `продовжити` | `continue` | | `експорт` | `export` |
| `перемикач` | `switch` | | `з` | `from` |
| `випадок` | `case` | | `як` | `as` |
| `типово` | `default` | | `асинхронна` | `async` |
| `істина` | `true` | | `чекати` | `await` |
| `хиба` | `false` | | `видати` | `yield` |
| `ніщо` | `null` | | `типу` | `typeof` |
| `невизначено` | `undefined` | | `екземпляр` | `instanceof` |
| `в` | `in` | | `видалити` | `delete` |
| `із` | `of` | | | |

### Вбудовані об'єкти та методи

| UJS | JavaScript | | UJS | JavaScript |
|---|---|---|---|---|
| `консоль` | `console` | | `Масив` | `Array` |
| `друк` | `log` | | `Обʼєкт` | `Object` |
| `помилка` | `error` | | `Рядок` | `String` |
| `попередження` | `warn` | | `Число` | `Number` |
| `Математика` | `Math` | | `Обіцянка` | `Promise` |
| `випадкове` | `random` | | `Помилка` | `Error` |
| `заокруглити` | `round` | | `довжина` | `length` |
| `вниз` | `floor` | | `додати` | `push` |

Англійські слова теж можна писати, наприклад `constructor` або `числа.reduce(...)`.

## Як це працює

[src/transpiler.js](src/transpiler.js) читає код посимвольно й замінює слова зі словника лише в коді. Рядки, коментарі та регулярні вирази лишаються без змін:

```js
консоль.друк("якщо це рядок — його не чіпаємо"); // і коментар теж
```

```js
console.log("якщо це рядок — його не чіпаємо"); // і коментар теж
```

У шаблонних рядках перекладається лише вміст `${...}`. У `.ujsx` так само: текст між тегами, назви тегів і атрибутів лишаються як є, перекладається лише код у `{...}`.

[src/vite.js](src/vite.js) — плагін Vite. Він перекладає `.ujs`/`.ujsx` у JavaScript, а JSX компілює через Oxc, вбудований у Vite.

Кількість рядків після перекладу не змінюється, тому номери рядків у помилках збігаються з `.ujs`-файлом.

[src/register.js](src/register.js) реєструє хуки завантаження модулів Node (`module.registerHooks`): коли Node завантажує `.ujs`, файл перекладається в пам'яті.

## Обмеження

- Слова зі словника замінюються всюди, зокрема в назвах властивостей: `обʼєкт.з` стане `обʼєкт.from`.
- Короткі слова `з`, `в`, `із` не можна використовувати як імена змінних.
- `require()` не працює з `.ujs`, лише `імпорт` та `import()`.
- У `.ujsx` знак `<` після імені змінної чи `)` — це порівняння, а в інших місцях — початок JSX-тегу. TypeScript-дженерики (`<T>`) не підтримуються.
- Fast Refresh працює лише для компонентів з латинськими назвами (див. [Fast Refresh](#fast-refresh)).
- У Next.js з Turbopack `"use client"` треба виносити в `.js`-файл (див. [Next.js](#use-client-і-turbopack)).

## VS Code

Розширення **[UJS — JavaScript українською](https://marketplace.visualstudio.com/items?itemName=botezgleb.mova-js)** (`botezgleb.mova-js`) — шукайте «UJS» у вкладці Extensions.

- Підсвітка `.ujs` і `.ujsx` (разом з JSX-тегами).
- Автодоповнення ключових слів з перекладом (`повернути → return`), після крапки — вбудовані методи (`консоль.друк`).
- Підказка при наведенні: що означає слово.
- Перевірка помилок під час набору — з позицією у вашому коді й поясненням українською, а також попередження UJS (`нехай в = 1`, `дані.з`).
- Сніпети: `якщо`, `якщоі`, `для`, `дляіз`, `поки`, `функція`, `клас`, `спробувати`, `кд` (`консоль.друк`). У `.ujsx` додатково: `компонент`, `стан` (`useState`), `ефект` (`useEffect`), `список` (`map` з `key`).

Код розширення лежить у [vscode-ujs/](vscode-ujs/). Транспілятор воно бере з [src/](src/) під час збірки.

```bash
cd vscode-ujs
npm install
npm run build                # dist/extension.js
npm test                     # тести аналізатора
npx @vscode/vsce package     # .vsix для встановлення чи публікації
```

Щоб спробувати зміни, відкрийте папку `vscode-ujs` у VS Code і натисніть F5 — запуститься окреме вікно з розширенням.

## Додати нове слово

1. Додай пару в [src/dictionary.js](src/dictionary.js).
2. Якщо це ключове слово, вкажи його групу в `groups` у [scripts/build-grammar.js](scripts/build-grammar.js). Від групи залежить колір підсвітки.
3. Онови граматику VS Code і перезбери розширення (автодоповнення бере слова зі словника):
   ```bash
   npm run grammar
   cd vscode-ujs && npm run build
   ```

## Розробка

```bash
npm link          # команда `ujs` з локальної копії
npm test          # тести
npm run grammar   # згенерувати граматику VS Code зі словника
```

```
bin/ujs.js                 команда ujs
src/transpiler.js          перекладач UJS -> JS
src/dictionary.js          словник
src/register.js            завантажувач .ujs для Node
src/vite.js                плагін Vite (.ujs, .ujsx)
src/next.js                withUjs() для Next.js
src/loader.cjs             загрузчик для webpack і Turbopack
scripts/build-grammar.js   генератор граматик VS Code
vscode-ujs/                розширення VS Code
examples/                  приклади
test/                      тести
```
