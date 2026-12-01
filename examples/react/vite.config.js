import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import ujs from 'ujs/vite';

export default defineConfig({
  plugins: [
    ujs(),
    // .ujsx у include вмикає Fast Refresh для компонентів на UJS
    react({ include: /\.(ujsx|[jt]sx?)$/ }),
  ],
});
