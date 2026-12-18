/**
 * Engine contract. The types are NOT copied here any more: they are re-exported
 * from the engine source (`@lolgv/engine` → packages/engine/src/index.ts, see
 * tsconfig.json and vite.config.ts), so the UI cannot drift from the shipped API.
 * Type-only: nothing in this file ends up in the bundle.
 */
export type * from '@lolgv/engine';
