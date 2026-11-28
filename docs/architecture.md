# Architecture — Engine Isolation & Data Flow

## Layers

```
┌─────────────────────────────────────────────────────────┐
│ src/ui  (Vite + TS + CSS 3D, the ONLY DOM/CSS layer)    │
│   CubeScene · FaceBoard · CubeControls · main           │
└───────────────────────────┬─────────────────────────────┘
                            │ reads (imports engine only)
┌───────────────────────────▼─────────────────────────────┐
│ src/engine  (PURE TS — zero DOM/CSS/browser globals)    │
│   types.ts · cube/{faces,transitions,rotation}.ts       │
│   (later) game/{types,board,movegen,rules,turn,serialize}│
└─────────────────────────────────────────────────────────┘
```

The dependency arrow points one way: **UI → engine**, never the reverse. The
engine exposes a pure, typed API from `src/engine/index.ts`.

## Enforcing isolation
- `tsconfig.engine.json` compiles `src/engine` with `lib: ["ES2022"]` and
  `types: []`, so any `document`/`window`/DOM reference is a **compile error**.
- Engine tests run in Vitest `environment: 'node'` — no jsdom, no browser runtime.
- `pure-ts-engine-guardrails` skill codifies the rules for every engine edit.

## Data flow (cube scope)
1. `faces.ts` → `FACE_ORIENTATIONS` (normal/up/right per face).
2. `transitions.ts` → `Topology` (24 cardinal + 48 diagonal entries, corner
   blocking) derived from the orientations.
3. `rotation.ts` → `SnapRotation` table (which container rotation brings a face
   front).
4. UI reads these constants to (a) place the 6 CSS faces and (b) snap/focus, so
   the CSS transforms and the engine geometry can never drift apart.

## State & serialization
Engine state is plain JSON-serializable (primitives, objects, arrays only — no
`Map`/`Set`/`Date`/functions/class instances). This keeps save/load trivial and
lets sessions be reset/compacted between DeepSeek batches without losing
progress.

## Portability
- `vite.config.ts` sets `base: './'` so the production build is self-contained.
- The engine has no platform assumptions, so Capacitor (Android/iOS) and Tauri
  (desktop) wrap the same UI without engine changes.
