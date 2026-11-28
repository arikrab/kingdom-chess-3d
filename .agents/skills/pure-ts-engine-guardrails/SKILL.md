---
name: pure-ts-engine-guardrails
description: Enforces zero-DOM/CSS, strict-mode, pure, JSON-serializable engine code under src/engine. Load before creating or editing any file in src/engine.
---

# Pure TypeScript Engine Guardrails

## When to use
Any creation or edit under `src/engine/`. The engine is the portability core: it
must run under `node` for tests and later inside Capacitor/Tauri with no changes.

## Hard rules
1. **No DOM / CSS / browser globals.** Do not import `src/ui`, `src/app`, React,
   DOM, CSS, or any browser API (`window`, `document`, `localStorage`,
   `requestAnimationFrame`, `navigator`, `HTMLElement`, etc.).
2. **No side effects at import.** Module top-level code may only declare
   constants/functions/types. All effects happen inside called functions.
3. **Pure functions.** Given the same inputs, return the same outputs; do not
   mutate inputs; prefer `readonly` data and new-object returns.
4. **JSON-serializable state.** Public state objects contain only primitives,
   plain objects, and arrays — never `Map`, `Set`, `Date`, functions, or class
   instances. (This keeps save/load and session resets context-light.)
5. **Strict TypeScript.** No `any`, no `@ts-ignore`/`@ts-expect-error`, no unsafe
   casts that bypass the type system; prefer discriminated unions.

## Verification
- `npm run typecheck` runs `tsc -p tsconfig.engine.json` with `lib: ["ES2022"]`
  and `types: []`, so any DOM reference is a compile error.
- Engine tests run in Vitest `environment: 'node'` (no jsdom), proving no browser
  runtime is required.

## Conventions
- Public API is exported from `src/engine/index.ts`; no default exports.
- Type-only imports must use `import type` (`verbatimModuleSyntax` is on).
- Colocate unit tests as `*.test.ts` next to the source.
