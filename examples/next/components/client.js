"use client";

// Межа клієнтських компонентів.
// Turbopack (типовий бандлер Next.js 16) не бачить "use client" у файлах .ujsx,
// тому директива стоїть тут, а самі компоненти написані на UJS.
// З `next dev --webpack` директиву можна писати прямо в .ujsx.
export { default as Counter } from "./Counter.ujsx";
