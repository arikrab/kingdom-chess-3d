# Kingdoms — Workflow & Build Guide

Multi-platform Cube Chess. Six 8×8 "Kingdom" boards on the faces of a cube.
This file is the operational single source of truth for how work is broken down,
who does it, which skills they load, where the User QA gates are, and what was
committed.

---

## 1. Hard Gate (read first)

> **NO gameplay work** (move execution, piece rules, cooldowns, turn cycles,
> win/tie-breaker logic, interactive match flow) may start until a **visible
> rotatable CSS 3D cube** with 2D 8×8 boards renders in the app and **passes
> User QA**.

The gate lives in the task sequence (§3), the skills
(`git-checkpoint-workflow`, `css3d-board-ui`), and the commit checkpoints (§5).

**Status: passed** — the cube rendered, rotated, and snapped/focused in User QA
(Phase 4 sign-off), so gameplay work is unlocked (Phase 5 below).

---

## 2. Roles, models & skills

| Role | Model profile | Skills loaded | Owns |
|---|---|---|---|
| Planner/Architect (`lead`) | reasoning | `cube-topology-rules`, `git-checkpoint-workflow` | plan, topology design, review, QA gate decisions |
| Engine Coder | DeepSeek execution | `pure-ts-engine-guardrails`, `cube-topology-rules`, `vitest-verification-gate` | `src/engine` implementation |
| Test/QA Verifier | DeepSeek execution | `vitest-verification-gate`, `cube-topology-rules`, `pure-ts-engine-guardrails` | tests + gates |
| CSS 3D/UI Builder | DeepSeek execution | `css3d-board-ui`, `git-checkpoint-workflow` | `src/ui/cube` |
| Rules Auditor | DeepSeek execution | `kingdoms-rules-conformance`, `vitest-verification-gate` | `docs/`, skills, conformance audit |
| Self-Play Verifier | DeepSeek execution | `pure-ts-engine-guardrails`, `vitest-verification-gate`, `kingdoms-rules-conformance` | `src/engine/ai`, `setup.ts`, selfplay harness |
| Config Engineer | DeepSeek execution | `pure-ts-engine-guardrails`, `vitest-verification-gate` | config/movement/movegen |

Skills live in `.agents/skills/<name>/SKILL.md`.

---

## 3. Task & function breakdown

Each batch follows the **verify loop** (§4). Status: `[ ]` pending, `[x]` done,
`[GATE]` awaiting User QA.

### Phase 0 — Scaffold  `[x]`
| Task | Module | In → Out | Acceptance | Role |
|---|---|---|---|---|
| git init, npm, strict TS, Vite, Vitest | `package.json`, `tsconfig*.json`, `vite/vitest.config.ts`, `.gitignore`, `index.html` | — → runnable workspace | `npm run typecheck` + `npm test` green | Planner + Engine Coder |

### Phase 1 — Docs & skills  `[x]`
| Task | Module | In → Out | Acceptance | Role |
|---|---|---|---|---|
| workflow/plan/docs | `WORKFLOW.md`, `PLAN.md`, `docs/*.md` | plan → files | files match plan | Planner |
| 5 agent skills | `.agents/skills/*/SKILL.md` | §2 → skills | skills load in DSH | Planner |

### Phase 2 — Pure cube engine  `[x]`
> Scope note: Phase 2 delivers the 24 **cardinal** edge transitions + snap
> rotation for the cube. Diagonal transitions and 8-corner diagonal blocking are
> **movement rules**, deferred to Phase 5 (gameplay) per the "cube engine/UI
> first" direction. The `DiagonalDirection`/`AnyDirection` types are already
> reserved for that phase.
| Task | Module | In → Out | Acceptance | Role |
|---|---|---|---|---|
| types | `src/engine/types.ts` | — → `FaceId`, `Direction`, `Vec3`, `Square`, `FaceOrientation`, `EdgeTransition`, `Topology`, `SnapRotation` | strict types, no DOM | Engine Coder |
| face orientations | `src/engine/cube/faces.ts` | types → `FACE_ORIENTATIONS` | `right×up===normal` per face | Engine Coder |
| transitions | `src/engine/cube/transitions.ts` | faces → 24 cardinal + 48 diagonal + corner block | matches table; corners null | Engine Coder |
| rotation | `src/engine/cube/rotation.ts` | faces → snap table | snap maps face normal to +z | Engine Coder |
| tests | `*.test.ts` | engine → suite | §4 required suites green | QA Verifier |

### Phase 3 — CSS 3D cube UI  `[x]`
| Task | Module | In → Out | Acceptance | Role |
|---|---|---|---|---|
| cube scene | `src/ui/cube/CubeScene.ts` + `cube.css` | faces → 6 positioned boards | preserve-3d cube renders | UI Builder |
| face board | `src/ui/cube/FaceBoard.ts` + `board/BoardGrid.ts` | — → 8×8 grid + label | crisp 8×8 per face | UI Builder |
| controls | `src/ui/cube/CubeControls.ts` | snap table → drag/snap/focus + Z-roll + nudge/turn pads, unclamped pitch | rotate + snap + pad moves work (desktop+touch) | UI Builder |
| boot | `src/ui/main.ts` | scene+controls → app | cube shows in browser | UI Builder |

### Phase 4 — USER QA  `[x]` — signed off by user
User verified the cube is **visible**, **rotatable** (drag), and faces **snap/focus**
cleanly. Sign-off received; gameplay phases are unlocked (Phase 5 below). Follow-up UI request implemented: Z-axis roll, nudge/turn control pads,
and removal of the ±90° pitch limit.

### Phase 5 — Gameplay (replan — in progress)
> The king/kingdom distribution question is resolved: **12-Kings layout** —
> every kingdom hosts both colours, one King each, `homeKingdomId` = its face.
> Canonical rules: `docs/rules.md`; conformance checklist:
> `kingdoms-rules-conformance`. Current phases:

| Phase | Task | In → Out | Acceptance | Role |
|---|---|---|---|---|
| 5.1 Win pipeline | `win.ts` + applyMove/turn wiring: king capture → kingdom `WON` + `capturedKings` + cooldown (Pawn/King guest exception); 4-of-6 win; 3-3 tie-break (`DRAW` / `SUDDEN_DEATH_FIRST_KING` / `SUDDEN_DEATH_ALL_KINGS`, 0-Kings immediate loss); per-cycle cooldown decrement; no-moves → draw | state → winner | `npm test` win branches green, 112 existing tests stay green | Engine Coder |
| 5.2 Config-driven entry rules + self-play harness | config fields (14/80 defaults, same-side entry/exit, backward-capture lock) threaded through `canEnterTopBottom`/movegen; `setup.ts` (`createStandardSetup`, demo re-export); `src/engine/ai/selfplay.ts` + `npm run selfplay` (≥40 plies per difficulty, per-ply invariants, 0 violations) | config → rules | `npm test` + `npm run selfplay` green | Config Engineer + Self-Play Verifier |
| 5.3 Docs/skills | `docs/rules.md` canonical rules; `kingdoms-rules-conformance` skill; vitest gate + roles/plan updates | — → docs | docs match engine; skills load in DSH | Rules Auditor |
| 5.4 Improvements before app/multiplayer | polish + fixes before Capacitor/Tauri app and online multiplayer | — → app-ready | `typecheck` + tests + CDP verified | Planner (lead) |

**Phase 5.4 delivered** (app-readiness polish):
- **Save/resume**: the running game (state + bot opponent) is persisted to
  `localStorage` after every move/undo/mode change (`src/ui/game/save.ts`,
  engine `serializeGameState` v2), cleared on game over, and offered as
  **▶ Continue game** on the start menu. Rule-test scenarios never overwrite it.
- **Mobile/touch pass**: phone viewport (390×844) verified — bigger cube
  (`78vmin`), desktop-only corner-view buttons hidden, compact move log, wrapping
  plane-button rows, safe-area insets (`viewport-fit=cover`), and
  **two-finger pinch-to-zoom** on the cube. Tap-to-select and drag-to-rotate
  work with touch events.
- **Resign / Draw confirmation**: first press becomes *Confirm ⚑ resign /
  Confirm ½ draw* (4 s window), second press executes — a mis-tap can no longer
  end the game.
- **In-app How to play** screen (see v0.68) covers the rules for phones too.

### Phase 6 — App packaging (Capacitor) — in progress
| Phase | Task | Acceptance | Status |
|---|---|---|---|
| 6.1 Capacitor shell | `@capacitor/core/cli/ios/android`, `capacitor.config.ts` (`com.arikrab.kingdoms`, `webDir: dist`), native `ios/` (SPM) + `android/` projects, npm scripts (`app:build`, `cap:sync`, `cap:ios`, `cap:android`), `.gitignore` for native build artifacts, web assets copied + synced | projects generated + `cap sync` green; web build still passes | [x] |
| 6.2 Native storage + chrome | `@capacitor/preferences` for save/resume (localStorage fallback; legacy saves migrated), `@capacitor/status-bar` dark style, app icon + splash generated for both platforms (`resources/` + `@capacitor/assets`), README native section | app code builds; save works on web (verified) | [x] |
| 6.3 Ads + consent | `@capacitor-community/admob` (8.5.1), UMP consent + iOS ATT, interstitial after every 2nd finished game, privacy-options entry in Rules & settings, native app ids + ATT copy + SKAdNetwork (Google test ids; `TESTING = true`). Remaining: production AdMob ids + full SKAdNetwork list + hosted privacy policy | test ids wired, `cap sync` green, web stays ad-free | [~] |
| 6.4 Builds + store assets | **Android debug build verified locally** (JDK 21 + Android SDK 36 installed; APK `com.arikrab.kingdoms`, 19 MB, AdMob permissions bundled); **CI workflows** added for Android APK + iOS simulator; Xcode 26.3 present but licence needs `sudo xcodebuild -license accept` (user password). **Store kit drafted**: `docs/store/listing.md` (App Store + Play metadata, privacy answers, data-safety, review notes, checklist), `docs/store/privacy-policy.md` + hostable `docs/privacy-policy.html` (GitHub Pages), 9 store-sized screenshots (iPhone 6.9", iPad 12.9", Play phone) + Play feature graphic/icon 512 + reusable `render-screenshots.mjs`. Remaining: fill `{{placeholders}}`, host policy, signing/accounts | [~] |
| 6.5 Native QA | **iOS 26.3 simulator: running** (iPhone 17 Pro; licence accepted, platform 8.4 GB installed, app built/installed/launched). **Real Android device: running** (Samsung SM-S938B, Android 17, wireless debugging paired; APK installed/launched). Fixed Android 15+ edge-to-edge with `@capawesome/capacitor-android-edge-to-edge-support` (targetSdk 36): content now inset below status bar / above nav bar. Remaining: framerate/pinch/rotate checks on both, real iPhone | devices | [~] |

> Environment note: this Mac currently has **no full Xcode** (only
> CommandLineTools) and **no Android SDK/Android Studio**, so native
> builds/runs (6.4/6.5) must happen after installing them. The shell, projects,
> assets and plugins are generated and verified up to `cap sync`.

### Phase 7 — Multiplayer (in progress)
Stack: Node + TS (Fastify + Socket.IO) · Supabase (auth email/password + guest, Postgres)
· Redis in-container · Fly.io (server) · Cloudflare Pages (web). Server is
authoritative: clients send moves, the server validates with `isLegalMove` and
broadcasts v2 serialized states. Games/moves persist for public replay + live
spectate. Elo: start 800, base ±7, first 75 free, +1 per extra 50 (cap 5 levels,
max ±12), favourite wins/loses less. Matchmaking band ±75, +50 every 8 s, cap ±400.

| Milestone | Status |
|---|---|
| M0 Shared structure + server skeleton (Fastify + Socket.IO `/health` + engine reuse) | [x] |
| M1 Auth (Supabase email/password + guest, profiles, JWT) | [ ] |
| M2 Rating module (`src/shared/rating.ts`, 15 unit tests) | [x] |
| M3 Matchmaking + live game (queue, widening, rooms, authoritative moves, clocks, resign/draw) | [~] matchmaker logic + 11 tests done; queue/room wiring pending auth |
| M4 Persistence + replay + live spectate | [ ] |
| M5 Friends & presence | [ ] |
| M6 Client integration | [ ] |
| M7 Hardening, load test, deploy | [ ] |

---

## 4. Verify loop (per batch)

1. Load relevant skill(s) from §2.
2. Implement the batch.
3. `npm run typecheck` — green.
4. `npm test` — green (engine batches).
5. `npm run selfplay` — 0 violations (gameplay batches).
6. Stop at User QA gates when required.
7. Fix failures (never skip/only/silence tests).
8. Update status here + commit (§5).
9. Advance.

---

## 5. Git commit log / checkpoints

| # | Commit message | Verified by | Status |
|---|---|---|---|
| 1 | `chore: scaffold strict TS + Vite + Vitest workspace` | tsc + vitest | [x] |
| 2 | `docs: add workflow, plan, topology/rules/architecture docs and agent skills` | files present | [x] |
| 3 | `feat(engine): cube face orientations + edge transitions` | tsc + vitest | [x] |
| 4 | `test(engine): edge-wrap + rotation round-trip tests` | vitest | [x] |
| 5 | `feat(ui): rotatable CSS 3D cube with 6 boards + drag/snap controls` | tsc + CDP drag test + screenshots | [x] |
| 6 | `chore(qa): USER QA GATE — visible rotatable cube sign-off` | User sign-off | [x] |
| 7 | `feat(ui): z-axis roll + nudge/turn pads; unclamp pitch` | tsc + vitest + CDP | [x] |
| 8 | `feat(ui): spatial D-pad around board + 15°/90° step toggle` | tsc + vitest + CDP + mobile | [x] |
| 9 | `feat(ui): diagonal-corner rotation buttons; tap=15°, drag=90° (remove step toggle)` | tsc + vitest + CDP | [x] |
| 10 | `feat(ui): arrows at board sides; Z-rotate buttons on top diagonals` | tsc + vitest + CDP + mobile | [x] |
| 11 | `feat(ui): screen-space matrix rotation (no inverted controls); arrow sliders; Shift+mouse rotate` | tsc + vitest + CDP | [x] |
| 12 | `fix(ui): Shift + mouse/drag rotates on Z (board roll)` | tsc + vitest + CDP | [x] |
| 13 | `feat(ui): double-click on arrows/rotate = 90° (tap stays 15°)` | tsc + vitest + CDP | [x] |
| 14 | `feat(ui): green edge indicators on dominant face; triple-tap snaps that board flat with the edge at the bottom` | tsc + vitest + CDP | [x] |
| 15 | `feat(ui): double-tap edges with fast snap; edge indicators moved outward` | tsc + vitest + CDP | [x] |
| 16 | `feat(ui): per-tile coordinates on every board (a1..h8, ea1, wa1, ba1, ...)` | tsc + vitest + CDP | [x] |
| 17 | `docs: conversation log + rule adjustments (N/S/E/W cross, Top/Bottom isolated)` | docs | [x] |
| 18 | `feat(engine): gameplay foundation (types, config, board, turn, serialize, state) + tests` | tsc + vitest | [x] |
| 19 | `feat(ui): rank numbers on outer columns only (remove per-tile coords)` | tsc + vitest + CDP | [x] |
| 20 | `fix(ui): board border notation (letters a-h top/bottom, rank numbers 8-1 left/right)` | tsc + vitest + CDP | [x] |
| 21 | `feat(engine): movement core (belt cross-face, applyMove, Lock Rule) + cooldown + tie-breaker + tests` | tsc + vitest | [x] |
| 22 | `feat(engine): belt move generation (N/S/E/W ring) for all pieces + 13 movement tests` | tsc + vitest | [x] |
| 23 | `feat(ui): interactive gameplay (select, move highlights, move log, demo position)` | tsc + vitest + CDP | [x] |
| 24 | `feat(engine): castling (unmoved king/rook, clear path, check-safe) + tests` | tsc + vitest | [x] |
| 25 | `feat(engine): en passant (double-step target, capture) + tests` | tsc + vitest | [x] |
| 26 | `feat(ui): 3D camera-facing piece billboard (flat when face-on, stands up as the board tilts)` | tsc + vitest + CDP | [x] |
| 27 | `fix(ui): anchor pieces by bottom at tile centre, lift above board, fade away-facing pieces` | tsc + vitest + CDP | [x] |
| 28 | `fix(ui): pieces lie flat on their kingdom (bottom parallel), centred, tilt-driven lift slide` | tsc + vitest + CDP | [x] |
| 29 | `feat(ui): populate all four belt kingdoms with full armies (White N/S, Black E/W)` | tsc + vitest + CDP | [x] |
| 30 | `feat(ui): populate every belt kingdom with both colours (full chess set per face)` | tsc + vitest + CDP | [x] |
| 31 | `feat(engine): switch top/bottom layout + Top/Bottom entry rule (colour side, knight rows, 20-ply unlock)` | tsc + vitest | [x] |
| 32 | `feat(ui): populate Top and Bottom kingdoms too (all six faces with both colours)` | tsc + vitest + CDP | [x] |
| 33 | `fix(ui): restore White-bottom/Black-top layout (swap had blocked each side's pawns behind its own back rank)` | tsc + vitest + CDP | [x] |
| 34 | `feat(engine): make Top/Bottom kingdoms playable (within-face moves, cardinal exits to belt, pawn double-step) + tests` | tsc + vitest + CDP | [x] |
| 35 | `feat(ui): knight edge-entry turn counter on Top/Bottom kingdoms (plies/20, turns green at unlock)` | tsc + vitest + CDP | [x] |
| 36 | `feat(engine,ui): knight edge unlock = 14 board moves OR 80 total plies (whichever first)` | tsc + vitest + CDP | [x] |
| 37 | `fix(engine): knight own-side Top/Bottom entry is unrestricted; row limit only for cross-side entry` | tsc + vitest | [x] |
| 38 | `feat(ui): start menu (Play / Test rules) + in-app rule-test runner (scenario cards with descriptions, auto-play 1.5s, Stop button)` | tsc + vitest + CDP | [x] |
| 39 | `feat(engine,ui): belt→Top/Bottom entry crossing, promotion chooser bar, per-piece variation, entry + win scenarios` | tsc + vitest + CDP | [x] |
| 40 | `feat(engine,ui): Knight Top/Bottom entry jumps + can/can't entry markers on selection + knight entry/blocked scenarios` | tsc + vitest + CDP | [x] |
| 41 | `feat(engine,ui): bot opponent (easy/medium/hard/extreme) + local 2-player mode + turn indicator` | tsc + vitest + CDP | [x] |
| 42 | `feat(ui,engine): last-move start/end tiles, last-plane highlight, black view flip, play-as White/Black/Random, Top/Bottom backward-capture lock` | tsc + vitest + CDP | [x] |
| 43 | `fix(engine): Knights may only enter Top/Bottom on middle rows until the edge unlock (blocks Ng8->Te1 King grab) + regression test` | tsc + vitest | [x] |
| 44 | `fix(engine): Top/Bottom entries before unlock must land on the same-colour side (blocks Black King Ne8->Te1 White-side capture) + regression tests` | tsc + vitest | [x] |
| 45 | `fix(engine,ui): same-colour-side exit from Top/Bottom (blocks Black King Be8->Ne1) + stalemate/no-moves draw detection + self-play test` | tsc + vitest + build | [x] |
| 46 | `feat(engine): win pipeline (king capture → kingdom WON + cooldown, 4-of-6, 3-3 tie-breaks, stalemate) + 20 tests` | tsc + vitest | [x] |
| 47 | `docs: canonical rules + kingdoms-rules-conformance skill + workflow roles` | docs | [x] |
| 48 | `feat(ui): game-over overlay, kingdom-ownership marks, cooldown dimming, move-log side prefix` | tsc + vitest + CDP | [x] |
| 49 | `refactor(engine): config-driven Top/Bottom entry rules (thresholds + toggles, defaults preserved) + 13 tests` | tsc + vitest | [x] |
| 50 | `feat(engine): standard setup in engine + seeded bot RNG + self-play conformance harness (npm run selfplay)` | tsc + vitest + selfplay | [x] |
| 51 | `feat(ui): 4-kingdom win scenario + test-mode overlay suppression` | tsc + vitest + CDP | [x] |
| 52 | `feat(engine): isLegalMove validateMove for untrusted/network moves + describeMove notation (+tests)` | tsc + vitest | [x] |
| 53 | `feat(ui): Rules & settings screen (persisted, applies live) + turn-numbered notation move log` | tsc + vitest + CDP | [x] |
| 54 | `feat(ui,engine): Undo button (bot: rewinds human+bot plies; hot-seat: one ply) + pieceType on move records` | tsc + vitest + CDP | [x] |
| 55 | `feat(ui): won-kingdom colour wash, centre cooldown countdown meter, 8 corner-view buttons` | tsc + vitest + CDP | [x] |
| 56 | `fix(engine,ui): Black plays unflipped; both colours may enter either Top/Bottom on their own rows; notation shows the moved piece letter` | tsc + vitest + CDP | [x] |
| 57 | `feat(engine,ui): Draw (2-player) and Resign (always) actions + result overlay reason` | tsc + vitest + CDP | [x] |
| 58 | `feat(ui): Top/Bottom entry-portal indicators (Black/White side, locked middle edges until unlock)` | tsc + vitest + CDP | [x] |
| 59 | `fix(ui): flipped Black view with upright glyphs/labels; corner-view buttons track the cube's projected edges; rotate buttons off the log panel` | tsc + vitest + CDP | [x] |
| 60 | `feat(ui): double the green plane-shifter size; place the multi-plane buttons in the cube-corner gaps` | tsc + vitest + CDP | [x] |
| 61 | `fix(ui): hardcoded corner-view matrices; per-face glyph roll keeps pieces upright in every view` | tsc + vitest + CDP | [x] |
| 62 | `fix(ui): green edge arrows — visible by default outside the board, single-tap switches to the kingdom across the edge` | tsc + vitest + CDP | [x] |
| 63 | `feat(ui): keyboard hotkeys for the 8 multi-kingdom views (a/s/z/x + Shift variants)` | tsc + vitest + CDP | [x] |
| 64 | `fix(ui): corner buttons fire on press, de-overlapped + active highlight; plane buttons mark currently-visible kingdoms` | tsc + vitest + CDP | [x] |
| 65 | `feat(ui): Options menu — rebindable keys (press-to-bind), indicator sizes, plane-button order (desktop only)` | tsc + vitest + CDP | [x] |
| 66 | `feat(ui): Options preview mode — transparent overlay, docked panel, cube fully playable behind it` | tsc + vitest + CDP | [x] |
| 67 | `feat(ui): free-draggable corner buttons, full-name labels, and cube-fixed vs free placement option` | tsc + vitest + CDP | [x] |
| 68 | `feat(ui): Arrange mode — every HUD button (except green arrows) drag-moveable with persisted offsets + reset` | tsc + vitest + CDP | [x] |
| 69 | `feat(ui): original SVG piece art (replaces system-font Unicode glyphs)` | tsc + vitest + CDP | [x] |
| 70 | `feat(ui): knight redrawn as a traced rearing-horse silhouette (user reference)` | tsc + vitest + CDP | [x] |
| 71 | `feat(ui): in-app How to play screen with illustrated + animated rule demos` | tsc + vitest + CDP | [x] |
| 72 | `feat(ui): save/resume (Continue game), mobile/touch pass + pinch-zoom, resign/draw confirmation` | tsc + vitest + CDP (desktop + 390×844) | [x] |
| 73 | `feat(app): Capacitor iOS/Android shell — config, native projects, icons/splash, Preferences storage, status bar` | tsc + vitest + cap sync + CDP (web) | [x] |
| 74 | `feat(app): AdMob integration (UMP consent + ATT, interstitial every 2nd game, privacy options) with Google test ids` | tsc + vitest + cap sync + CDP (web) | [x] |
| 75 | `chore(app): Android/iOS build toolchain setup (JDK 21, Android SDK 36, Gradle APK verified) + CI workflows` | Gradle assembleDebug + cap sync | [x] |
| 76 | `docs(store): store listings, privacy policy (hostable HTML), store screenshots + render script` | CDP render + sips sizes | [x] |
| 77 | `ci: Android APK + iOS simulator builds green on GitHub Actions (fixed triggers + sdkmanager setup)` | Actions runs 2276685 | [x] |
| 78 | `fix(app): Android edge-to-edge insets (targetSdk 36) + real-device install via wireless adb` | adb install + screencap | [x] |
| 79 | `feat(ui): two-finger twist rotates the board on the viewing Z axis (with pinch zoom)` | tsc + vitest + CDP touch test + iOS/Android rebuild | [x] |
| 80 | `fix(ui): 3D view respects the Black flip (home view rotated 180° for Black)` | tsc + CDP + iOS/Android rebuild | [x] |
| 81 | `feat(ui): mobile corner-view strip — the 8 three-kingdom views back on phones` | tsc + vitest + CDP (390×844) + iOS/Android rebuild | [x] |
| 82 | `fix(ui): corner views back at the cube corners on mobile + two-finger gesture no longer triggers green arrows` | tsc + CDP (390×844 multi-touch) + iOS/Android rebuild | [x] |
| 83 | `fix(ui): view-change cooldown + single layout loop + flipped-aware corner views (rapid 3D-view button glitching)` | tsc + vitest + CDP hammer test + iOS/Android rebuild | [x] |
| 84 | `feat(ui): double-tap an empty square to lock/focus its kingdom (zoom 1.45×, second double-tap unlocks)` | tsc + vitest + CDP double-tap test + iOS/Android rebuild | [x] |
| 85 | `feat(ui): touch-control toggles + orientation lock, and a playable 2D flat-net board view` | tsc + vitest + CDP (390×844: 2D pan/zoom/move/double-tap) + iOS/Android rebuild | [x] |
| 86 | `feat(ui): dedicated flat-net renderer — Black flip, per-belt Top/Bottom copies with correct rotations, looping slider, gentler pinch` | tsc + vitest + CDP (clone taps, Black layout, pinch clamp) + iOS/Android rebuild | [x] |
| 87 | `fix(ui): flat net — exclusive one-finger pan vs two-finger zoom, full-size Top/Bottom boards` | tsc + vitest + CDP (pan/zoom separation, sizes) + iOS/Android rebuild | [x] |
| 88 | `fix(ui): flat net — anchored pinch zoom (no drift), entry/lock portal indicators restored on Top/Bottom copies` | tsc + vitest + CDP (anchor, portals, loop) + iOS/Android rebuild | [x] |
| 89 | `fix(ui): flat net — zoom-aware loop wrap and focus (West→North panning broke after pinch)` | tsc + CDP (zoomed pan sequence) + iOS/Android rebuild | [x] |
| 90 | `fix(ui): flat net — pan threshold so taps are not cancelled (2D movement restored)` | tsc + CDP (jittery tap → select+move; pan) + iOS/Android rebuild | [x] |
| 91 | `fix(ui): info overlays are pointer-events:none so unlock badges can't eat board taps in 2D` | tsc + device CDP check + iOS/Android rebuild | [x] |
| 92 | `fix(ui): 2D flat-net stabilization — sync square feedback, pure layout math + unit tests, unified zoom/wrap, smooth-focus fix, hidden-sync pause` | tsc + vitest + CDP matrix + iOS/Android rebuild | [x] |
| 93 | `fix(ui): green edge arrows respond to taps on web again (pointer-capture retargeting)` | tsc + vitest + CDP desktop click matrix + iOS/Android rebuild | [x] |
| 94 | `feat(ui): optional Black flip — Rules & settings toggle for 2D and 3D` | tsc + vitest + CDP toggle matrix + iOS/Android rebuild | [x] |
| 95 | `feat(mp): M0+M2 — shared rating module (15 tests), shared protocol types, server workspace (Fastify+Socket.IO, engine reuse) + server CI` | tsc (app+engine+shared+server) + vitest + server smoke | [x] |
| 96 | `feat(mp): matchmaking queue logic (±75, +50/8s, cap ±400, mutual-band match) + 11 tests` | tsc + vitest | [x] |

---

## 6. Version diff / what changed

| Version | Change | Why |
|---|---|---|
| v0.1 | Scaffold: strict TS + Vite + Vitest, npm (no pnpm available in env) | reproducible, testable base |
| v0.2 | Docs + 5 agent skills | context-light handoff for DeepSeek batches |
| v0.3 | Pure cube engine (6 faces, 24 edge transitions, snap rotation) + 32 tests | test the geometry before any UI |
| v0.4 | CSS 3D cube: 6× 8×8 boards, drag-rotate, snap/focus, zoom, keyboard, auto-rotate | the hard-gate deliverable |
| v0.5 | User QA sign-off on visible rotatable cube | unlocks gameplay |
| v0.6 | Z-axis roll, nudge/turn control pads (↑↓←→ + Z), unclamped pitch | finer cube control per user QA feedback |
| v0.7 | Rotate arrows moved to the four sides of the board (D-pad) + 15°/90° step toggle + mobile responsive layout | buttons should match the board sides, not a line |
| v0.8 | Step toggle removed; rotation buttons on the four diagonal corners; tap = 15° nudge, drag = 90° whole-face | drag the button to do a whole-face turn; buttons on the diagonals |
| v0.9 | Up/down/left/right arrows at the four sides; board-Z rotate buttons on the top diagonals | layout per user diagram: rotate on top diagonals, arrows on sides |
| v0.10 | Orientation is a 3x3 matrix; every rotation premultiplies a fixed screen axis (fixes inverted controls). Arrow buttons are drag sliders (tap = 15°). Shift + mouse-move rotates. | rotating the cube inverted the controls; arrows should scrub like sliders; Shift+mouse rotate |
| v0.11 | Shift + mouse / Shift + drag now rolls on the Z axis (front face fixed, top face rotates) instead of X/Y orbit | user: shift+rotation is z rotate |
| v0.12 | Double-click an arrow/rotate button = 90° whole-face turn (single tap still 15°, drag still a slider) | user: double-click rotates 90° |
| v0.13 | Green translucent edge indicators on the dominant (most-visible) face; triple-tap an edge snaps that board flat with the tapped edge at the bottom (a1 edge = bottom) | user: triple-tap an edge to view the board from that side |
| v0.14 | Edge gesture is double-tap (not triple), snaps with a fast 150ms animation; indicators moved OUTSIDE the board edges so they no longer cover the edge squares | user: double-tap + fast animation + outward indicators |
| v0.15 | Edge indicator size doubled (12px -> 24px) | user: make indicators twice as big |
| v0.16 | Per-tile coordinates rendered on all six boards (North a1..h8; ea1/wa1/sa1/ta1/ba1 for the other faces) | user: add each tile's symbol |
| v0.17 | Gameplay foundation: GameState/Piece/Kingdom/Move types, config-driven rules (N/S/E/W cross-face, Top/Bottom isolated), board/turn/serialize/state helpers + 12 tests | start game-logic step |
| v0.18 | Conversation log (15 exchanges) + updated rule-guideline notes | user: log all conversations |
| v0.19 | Notation cleanup: only rank numbers 8..1 on the outer left/right columns; per-tile letter/number labels removed | user: remove clutter, keep numbers on the outer sides |
| v0.20 | Border notation: file letters a-h along the top and bottom edges, rank numbers 8..1 centred on the left/right edges | user: letters top/bottom, numbers centred on the sides |
| v0.21 | Gameplay core: belt-restricted cross-face stepping (N/S/E/W only, Top/Bottom blocked), Lock Rule, applyMove state transition, cooldown manager, 3-3 tie-breaker resolver + 18 new tests (62 total) | continue the plan |
| v0.22 | Belt move generation: the four side kingdoms model a cylinder (north→east→south→west); rook/queen slide across, bishop keeps colour, knight L wraps, king steps wrap, pawns advance + wrap captures; promotion to queen; Top/Bottom ignored. 13 movement tests (75 total) | user: pieces move between N/S/E/W only |
| v0.23 | Interactive layer: pieces rendered on the cube, select a piece to highlight legal moves, click to move, move log panel, demo position (White on North, Black on East), board lifted above the HUD | user: show next moves + move log |
| v0.24 | Castling: King/Rook `hasMoved` tracking, empty-path + not-in-check/pass-through-attack checks, Rook moves with King. Applied on the belt per board. 7 tests | user: castling does not work |
| v0.25 | En passant: `enPassantTarget` state, generation + capture, cleared after one reply. 3 tests (85 total) | keep en passant as standard |
| v0.26 | 3D piece billboard: pieces are direct children of each face with `preserve-3d`; each face's inverse camera matrix is applied to its pieces so they lie flat when the face is front-on and rotate up/sideways as it tilts (CSS transition for the slow motion) | user: flat 2D when plane flat, rotate up/sideways when plane moves |
| v0.27 | Pieces anchored by the bottom at the tile centre and lifted 8px off the board (`translateZ`) so they stand above the kingdom instead of clipping inside the cube; pieces fade out on faces turned away to stop edge sprites | user: pieces stationed above, bottom glued to tile centre, not inside the cube |
| v0.28 | Pieces lie flat on their kingdom (bottom edge parallel to the board), centred on the tile so a top-down view is centred; they rotate in 3D with the board and lift a little as it tilts, with a 0.5s eased transition for the slide. Billboard/pitch removed | user: bottom always parallel to kingdom, slide on angle change, centre from above |
| v0.29 | Starting position: a full 16-piece army on every belt kingdom, alternating around the ring (White North+South, Black East+West), each King's `homeKingdomId` = its face. 64 pieces total, Top/Bottom empty | user: populate NSWE planes with all chess pieces |
| v0.30 | Corrected starting position: every N/S/E/W kingdom holds a complete standard chess set (White ranks 1-2, Black ranks 7-8) = 32 pieces per face, 128 total. 64 White / 64 Black, Top/Bottom empty | user: populate each kingdom with black AND white pieces |
| v0.31 | Top/Bottom fairness: belt layout switched so White's back rank is on the Top edge and Black's on the Bottom edge, giving each colour one Top/Bottom entry side. New `canEnterTopBottom` rule (White→Top, Black→Bottom; Knights either face but only rows 3-5 until 20 plies, then outer rows 0-1/6-7 too) with 5 tests (90 total). Movegen wiring for Top/Bottom crossing is next | user: switch top/bottom layout, entry rule for pieces and knights |
| v0.32 | All six kingdoms populated: every face (N/S/E/W/Top/Bottom) now holds a full standard chess set — 32 pieces per face, 192 total (96 White / 96 Black) | user: add the top pieces |
| v0.33 | Reverted the rank swap: it put White's pawns (which advance up) behind White's own back rank, so all pawns were blocked. Standard layout restored (White ranks 1-2, Black ranks 7-8) on all 6 faces; entry mapping updated to White→Bottom, Black→Top. Verified pawns move again | user: pieces can't move, something broke |
| v0.34 | Top/Bottom are now playable: `generateTopBottomMoves` gives pieces on Top/Bottom their normal 8x8 move sets (rook/bishop/queen/king slides, knight jumps, pawn advance/double-step/promotion), with cardinal moves stepping off an edge onto the adjacent belt face. 1 old test updated + 3 new movement tests (93 total). Belt→Top/Bottom entry is still pending | user: top and bottom cannot move |
| v0.35 | Turn counter on the Top and Bottom kingdoms: a `♞ n/20` badge (centred, above pieces) tracks plies against the 20-ply knight edge-entry unlock; at 20 it turns green and reads `edge open`. Updates after every move | user: turn counter on top/bottom so it's clear when knights can enter the edges |
| v0.36 | Knight edge-entry unlock changed to two tiers: 14 moves made in that same Top/Bottom kingdom **or** 80 total plies, whichever comes first. `KNIGHT_EDGE_UNLOCK_BOARD_MOVES`/`KNIGHT_EDGE_UNLOCK_TOTAL_PLIES`; badge now shows `♞ board/14 · total/80` per face and turns `edge open` when either triggers. Tests updated | user: 14 moves on the board, 80 in total unlock |
| v0.37 | Clarified the knight entry: the regular same-side entry into Top/Bottom is unrestricted (any row from the start). The 14/80 row limit applies only when a Knight crosses from the OPPOSITE side (middle rows 4-6 first, edges after unlock). Badge tooltip explains both. 1 new test (94 total) | user: regular same-side entry, knight can enter freely |
| v0.38 | In-app test harness: start menu with **Play the game** / **Test the rules**, 7 scripted scenarios each with a plain-language description (rook belt slide, bishop colour, knight seam jump, en passant, castling, promotion, Top playability). Each scenario loads its own position, snaps/keeps a suitable view, auto-plays one move every 1.5s and has a **Stop** button; progress + completion are shown. `?menu=0`/`?face=` skip the menu for QA | user: in-game test scenarios, 1.5s auto-move, stop button, menu + descriptions |
| v0.39 | Belt → Top/Bottom entry is now generated (King/Rook/Queen slide through their own starting edge; wrong-side entry is refused). Promotion now opens a **chooser bar** (Queen/Rook/Bishop/Knight) instead of auto-queening. Pieces get a stable per-piece tilt/scale/offset for a less mechanical look. 3 new movement tests (97) + 3 new scenarios: Enter Top, Enter Bottom, Win-by-King-capture (with a toast) = 10 scenarios | user: test entry to top/bottom, promotion bar, randomize pieces, win scenarios |
| v0.40 | Knight (horse) entry into Top/Bottom: `knightCubeJumps` composes the L-jump over cube edges; belt Knights now generate entry jumps (own side free, opposite side gated by 14/80). Selecting a Knight marks the forbidden Top/Bottom entry squares with a red dashed ring (legal jumps stay green) so 'can / can't go' is visible. 3 new tests (100) + 2 scenarios (Knight jumps into Top; Knight blocked from Top) = 12 scenarios | user: add horses rules to enter from the side, selecting to see where you can and can't go |
| v0.41 | Game modes: start menu now offers **2 Players (local)** hot-seat and **Play vs Bot** with Easy / Medium / Hard / Extremely Hard. Bot engine (`src/engine/ai/bot.ts`) = random / best-capture / material+hanging / 2-ply opponent-reply search, bounded candidate set for speed. Turn badge shows whose move it is and “Bot thinking…”. Multiplayer marked coming-soon (disabled). 3 bot tests (103) | user: bot with difficulties + 2 player same computer |
| v0.42 | Last-move visibility: start tile amber / end tile blue, and the HUD plane button + face of where the move landed are highlighted. Playing as Black flips snapped boards 180° so the plane switcher shows your side. Bot games let you **Play as White / Black / Random**. New rule: pieces on Top/Bottom may not capture backwards out onto the belt until both colours have a piece on Top/Bottom. 2 tests (105) | user: last move highlight, last plane highlight, black view flip, backward-capture rule, colour choice |
| v0.43 | Fixed an impossible-feeling move (black Ng8 jumping onto the Top face's rank 1 to grab the White King on turn 2): Knights may now only enter Top/Bottom on the middle ranks (3-5) until the 14-board-move / 80-ply edge unlock, on both sides. Regression test for the exact Ng8->Te1 move (106 tests). Knight-entry scenario now runs after the unlock | user: Nd2->Nd4 / Ng8->Te1 x should be impossible |
| v0.44 | Fixed the same class of breach for non-Knights (Black King Ne8 stepping across to the Top face's White-side e1 and capturing the White King). Before the Top/Bottom unlock a piece may only enter on its OWN starting side of that face (Black ranks 7-8 = rows 0-1, White ranks 1-2 = rows 6-7); the opponent side opens only after 14 moves in that kingdom or 80 total plies. 2 regression tests (109) | user: other side can't automatically capture, a play/unlock is needed |
| v0.45 | Closed the mirror breach: a piece EXITING Top/Bottom onto the belt must also land on its own starting side until the source kingdom unlocks (blocks Black King Be8->Ne1 grabbing the North rank-1 King). Added `hasLegalMoves` + UI 'No legal moves — game over (draw)' detection (bot/self-play can reach a no-move position), and a deterministic 80-ply bot-vs-bot self-play test. 3 regression tests (112) | user: same rules on the bottom, play against yourself, check errors after the game |
| v0.46 | Replan: rule-conformance audit + agent team (win-engine, config-eng, selfplay-eng, skills-maintainer). New `kingdoms-rules-conformance` skill + canonical `docs/rules.md`; WORKFLOW roles + phases refreshed | user: replan, agents & skills |
| v0.47 | Win pipeline: King capture wins its kingdom point + CapturedKingRecord + 5-cycle cooldown (guest Pawn/King exception); first to 4 of 6 wins; 3-3 tie-break DRAW / SUDDEN_DEATH_FIRST_KING / SUDDEN_DEATH_ALL_KINGS with 0-Kings immediate loss; stalemate = draw; `GAME_STATE_VERSION` 2 + `tieBreakActive`. 132 tests | rule conformance |
| v0.48 | Config-driven entry rules: `knightEdgeUnlockBoardMoves`, `knightEdgeUnlockTotalPlies`, `sameSideEntryUntilUnlock`, `backwardCaptureLock` (defaults preserve 14/80 + same-side + lock behaviour) + 13 override tests (150 tests) | rules config |
| v0.49 | Self-play conformance: setup moved into the engine (`createStandardSetup`, 192 pieces/12 Kings), seeded bot RNG, `npm run selfplay` harness checking per-ply invariants + entry/exit + cooldown + win consistency. Reports: easy 60 plies/1 cap, medium 50/27 (1 kingdom each), hard 40/0, extreme 40/7 — **0 violations each**, deterministic. UI: game-over overlay (winner/draw + kingdom score + rematch), kingdom-ownership marks, cooldown dimming, 4-kingdom win test scenario. 152 tests | user: play against yourself & check all rules |
| v0.50 | Recommendations implemented: `validateMove`/`isLegalMove` (rejects missing piece, wrong owner/piece-id, illegal target, missing castling/en-passant flags, missing/invalid promotion, game-over); `describeMove` notation (`0-0`, `×`, `e.p.`, `=Q`) + turn-numbered log; persisted **Rules & settings** screen (lock rule, 3-3 tie-break, cooldown cycles/apply, knight unlock thresholds, same-side entry, backward lock) applying live to the game and the unlock badge. 168 tests, selfplay 4/4 clean | user: implement the recommendations |
| v0.51 | Undo button in the move-log panel: in bot games the most recent snapshot where the human is to move is restored (so one click rewinds the bot's reply and the human's move), in hot-seat it rewinds one ply; restores pieces, last-move tiles, unlock counters, kingdom owners, log and turn badge, cancels a pending bot timer and is disabled when nothing can be undone. Move history records now carry `pieceType` so the log can be rebuilt. Verified: bot game 2 plies → undo → 0 plies, pawn back, White to move. 169 tests | user: add undo button to bot play |
| v0.52 | Won kingdoms now get a translucent **colour wash in the winning side's colour** over the whole face (white / dark tint + owner tag + glow). A **cooldown countdown meter** sits in the middle of a won kingdom showing the remaining turn cycles and a progress bar until its pieces are active again (and replaces the knight-unlock badge there). **8 corner-view buttons** (left column = 4 top corners, right = 4 bottom corners, labelled with the 3 visible kingdoms e.g. `N·E·T`) snap the cube to multi-kingdom views. Verified in-browser: won North shows white wash + `Pieces on cooldown 5 of 5`; all 8 corner views switch the front face. 169 tests, selfplay 4/4 clean | user: won opacity layer, cooldown meter in middle, 8 buttons for multiple kingdoms |
| v0.53 | Fixes from play-testing the move list: (1) **playing Black no longer flips the board 180°** (pieces were rendered upside-down — the view now keeps the normal orientation; verified the snapped face matrix has no 180° rotation); (2) **both colours may enter either Top or Bottom**, restricted only by the own-starting-rows rule until the unlock — previously non-Knights were locked to a single face, so a black Queen could never enter Bottom (regression test: black Queen Ne1→Be1 allowed on Black's rows); (3) move notation now appends the moved piece letter, e.g. `Be8→Be7 = K`, `Nd2→Nd4 = P`, promotions `Na7→Na8 = Q`, castling `0-0 = K`. 171 tests, selfplay 4/4 clean | user: black pieces backwards; black queen can't enter bottom; add piece to notation |
| v0.54 | Game-ending actions in the move-log panel: **½ Draw** (only when two players share the device — the bot would never agree) and **⚑ Resign** (always; the human resigns in bot games, the player to move in hot-seat). Engine gains `agreeDraw`/`resign` (finished games are never overwritten) and the game-over overlay now says `Agreed draw · Kingdoms 0–0` / `Resignation · Kingdoms 0–0`. Verified live: 2P shows both buttons and Draw ends in a draw; vs Bot the Draw button is hidden and Resign awards the bot the win. 175 tests, selfplay 4/4 clean | user: add draw/resign for 2 players, resign only against bot |
| v0.55 | Entry **portal indicators** on both Top and Bottom kingdoms: a coloured rim on the edge squares where pieces cross in. Row 0 edge = **B** (Black's own rows, violet), row 7 edge = **W** (White's, white), and the left/right edges are split B (2 segments) / locked-hatched middle (4) / W (2); the middle segments turn gold once that kingdom's 14-move/80-ply unlock fires. Edge tooltips name the belt kingdom each edge connects to (Top: south row-0, north row-7, west/east sides; Bottom: north row-0, south row-7). Verified: 2 portal layers, correct segment classes before/after unlocking, tags B@center / W@center / B@start + W@end, no console errors | user: portal indicators on top/bottom showing where black/white can enter |
| v0.56 | Playing **Black now flips the board to your side properly**: the snapped view is rotated 180° (Black's pieces at the bottom) while every glyph, coordinate label, face label, unlock badge and portal tag is counter-rotated so it reads upright — the earlier flip turned the whole board upside down, and the later “no flip” left your pieces on the far side. Also the **8 corner-view buttons now track the cube**: each button is placed just outside the cube's projected left/right edge, goes to the side its corner projects on, spreads down that edge, follows drag/zoom/snap animations and swaps sides as the cube turns (verified: home x≈214/1041 → north-snap x≈302/978 → east-snap swaps). The Z-rotate buttons were moved off the move-log panel (they covered the turn badge). 175 tests, selfplay 4/4 clean | user: black pieces must face my direction; edge buttons should sit near their edges and move with the cube |
| v0.57 | The green **plane shifters are twice as big** (24px → 48px strips around the board edges, larger radius). The 8 **multi-plane view buttons now sit in the gaps between the shifters** — i.e. at the cube corners: each button is anchored to its corner's projected position, pushed just past the 48px strips, clamped to stay on-screen and above the plane-switcher row, and follows the cube as it rotates/zooms/snaps. Verified at 1800×1057: W·N·T top-left gap, S·W·T top gap, E·S·T top-right gap, N/E/B bottom gap above the plane row, and the two internal junction buttons in the Y-junction gaps | user: double the green shifters; put the multi-plane buttons in the gaps between shifters at the cube edges |
| v0.58 | Two fixes from play-testing the corner buttons. (1) **Corner views are now hardcoded matrices**: each of the 8 buttons stores a fixed rotation built by mapping that corner's three face normals onto the home view's three directions (top face up, the two belt faces below), with a determinant check that swaps the belt pair instead of mirroring. Every button now deterministically shows exactly its labelled kingdoms — top buttons give `Front: N/E/S/W · Top: Top`, bottom buttons `Front: E/S/W/N · Top: Bottom` (the bottom face as the up face). (2) **Pieces are no longer upside down in any view**: instead of a full billboard, each face gets a 180° in-plane glyph roll whenever its local "up" projects downward on screen (computed from cube×face rotation each orientation change, also applied to the coordinate labels), so glyphs stay flat on the kingdom and read upright — verified in the N·E·B corner view (all belt faces roll 180°) and the flipped Black view (north roll 180°). Removed the old flip-only glyph rule. 175 tests, selfplay 4/4 clean | user: buttons sometimes wrong, fix hardcoded view matrices, pieces upside down in corner views |
| v0.59 | Green edge arrows fixed: they are now **visible by default outside the board** (40px bands sitting 18px clear of the board on the front/dominant face, with ▲▼◀▶ chevrons) and a **single tap switches to the kingdom across that edge** — `north.top→Top`, `north.right→East`, `north.bottom→Bottom`, `north.left→West`, mapped through the engine's `stepCardinal` transitions instead of the old triple-tap face-roll. Only the front face shows arrows, so seam edges no longer present two conflicting arrows. The up/down D-pad buttons were nudged clear of the arrow bands (they were swallowing the top/bottom arrow taps). Verified by clicking all four arrows: every one lands on the correct adjacent kingdom, no console errors | user: edge buttons not always corresponding; arrows outside the board by default |
| v0.60 | Keyboard shortcuts for the 8 multi-kingdom ("edge") views. The 2×2 grid **a / s / z / x** follows the four Top-face corners as seen from above (NW, NE, SW, SE) and **Shift+a / Shift+s / Shift+z / Shift+x** selects the matching corners of the Bottom face; the button tooltips now show their key. `z`/`x` no longer roll the cube (roll stays on Shift+drag and the ⟲/⟳ buttons), and the handler ignores keystrokes while typing in the settings inputs. Verified against the real buttons: all 8 hotkeys produce exactly the same view as clicking the matching button, no console errors. Hint line lists the shortcuts | user: add hotkeys for the edges (top a s / z x, bottom shift+...) |
| v0.61 | Multi-plane buttons made reliable: they now fire on **pointerdown** (a button still settling under the cursor can't swallow the tap), are larger, get pushed apart when two corners project on top of each other, and the active view's button stays highlighted (cleared on drag/snap/3D). Plane buttons now show **which kingdoms you currently see**: a green dot + green border on every face whose normal points at the viewer (home = North/East/Top; each corner view = its 3 faces). Verified: all 8 buttons respond, active index matches, and visible-plane dots match the view's faces (e.g. W·N·B view → North/West/Bottom dotted). 175 tests, selfplay 4/4 clean | user: buttons not responding; show what planes I currently see on the plane buttons |
| v0.62 | **Options menu** (desktop only; `(pointer: fine)` + width ≥ 820 — phones get a simplified UI later). Start-menu "🎛 Options & keys" + an in-game ⚙ gear (HUD top-right). Sections: **Key bindings** for all 15 actions (8 corner views, 6 plane snaps, home) — click *Set*, press a key, conflicts are swapped with the other action; **Indicator sizes** sliders for the green edge arrows (60–160%) and corner-view buttons (70–150%) applied live via CSS vars (`--arrow-scale`, `--corner-scale`); **Plane button order** with ↑/↓. Save & apply persists to `localStorage.kingdoms.preferences.v1`; Back discards, Reset restores defaults. Cube hotkeys are ignored while a menu/overlay is open. Verified: rebinding corner E·S·T to Q then pressing Q snaps to that view after save; plane row reordered North/South → South/North; arrow size 1.2 applied (strip 48px); preferences persisted; gear opens Options; no console errors | user: options menu, rebind keys, indicator sizes, rearrange non-cube buttons; phones later |
| v0.63 | Options **preview mode**: a "Preview — play with the cube" toggle turns the menu backdrop fully transparent (no dim, no blur) and docks the options panel to the left, so you tune key bindings, arrow/button sizes and plane order while looking at the cube at **full opacity** (corner buttons forced to opacity 1). The cube stays live behind it — drag rotates it (`is-preview` lets pointer events through, and hotkeys are re-enabled) and plane/corner buttons work, so you can "play with the cube" and see every change immediately. Unchecking restores the normal overlay; Back/Save/Start clears preview. Verified: menu background rgba(0,0,0,0) + backdrop none, panel docked (16px, 420px), drag changed Front North→West, plane button click snapped to East, no console errors | user: add a preview with no opacity and an option to play with the cube |
| v0.64 | Corner-view buttons are now configurable in Options → **Corner view buttons**: (1) **Labels** — short `N·E·T` or **full names** (`North + East + Top`); (2) **Placement** — **Fixed to the cube** (track the projected corners, press to open) or **Free — drag to arrange** (buttons stay where you put them, drag any button to move it, tap activates the view, positions saved automatically as viewport fractions); (3) **Reset positions** restores the two-column default. Free positions persist across reloads and window resizes. Verified: full labels shown, free layout moved buttons to the default columns, dragging button 0 from (234,317)→(354,377) persisted `x:0.1967,y:0.3568`, tap on a free button opened its view, reload kept the position, no console errors | user: drag & rearrange view buttons; full names; rearrangeable or fixed to cube |
| v0.65 | **Arrange mode** (Options → Button layout): tick “Arrange buttons”, and every HUD button — plane row, 3D view, auto-rotate, all six D-pad buttons, the ⚙ gear, Undo/Draw/Resign — becomes draggable (dashed green outline); drag any of them to a new spot, positions persist in `localStorage.kingdoms.ui-offsets.v1` and reapply on load; the **green edge arrows stay fixed to the cube** and cannot be moved. Engaging arrange auto-enables the transparent preview so you drag over the live board; clicks are suppressed while arranging so you never trigger a move/view by accident. “Reset button positions” restores the default layout. Verified: dragged North by (100,−40) → persisted and reapplied after reload; status unchanged during arrange clicks; reset cleared offsets; no console errors | user: every button except the green indicators is rearrangable |
| v0.66 | **Original piece art**: board pieces are no longer OS-font Unicode glyphs (♚♛♜♝♞♟ on the system font stack, different on every platform). They are now hand-drawn **SVG silhouettes** in `src/ui/game/pieceIcons.ts` — one 100×100 viewBox per piece, `fill="currentColor"` so White (#f6f9ff) and Black (#0a101c) share icons, drop-shadow separation on both square colours. Zero third-party art/fonts → fully owned and commercially safe. Bootstrap typography continues to use the system font stack (no webfonts). README gained an "Art & fonts" note. Verified visually on the north (black) and south (white) faces; fixed an initial missing `fill="currentColor"` that painted White pieces black | user: where did the fonts come from? create your own |
| v0.67 | The knight art is now a **rearing-horse silhouette traced from the owner's reference photo**: a small Node tracer (`.tmp/horse/trace.mjs`, not committed) decodes the BMP, thresholds the dark horse, takes the largest connected component, extracts marching-squares contours (outer + holes), splits/ simplifies each loop with RDP and normalises it into the 100×100 piece viewBox (`fill-rule="evenodd"`, ~2.4 KB path). Fitted width-first and seated on the piece baseline so it reads as a rearing horse on every square. README notes the silhouette is traced from a reference — redraw before commercial release if that photo isn't owned/licensed. 175 tests, selfplay 4/4 clean | user: “fontify this horse, I don't like what you did” |
| v0.68 | **In-app “How to play” screen** (📖 on the start menu, also from the Options footer). Ten illustrated sections with live CSS demos: the six kingdoms (cube-net picture), basic movement (piece cards + animated belt-wrap demo), a chess-vs-Kingdoms comparison table, entering Top/Bottom (portal board with black/white entry bands, locked middle rows, animated pawn), knight entry exception (gold middle-row band + animated knight), King capture → kingdom WON card (pulsing), post-win cooldown (draining pips), 4-of-6 win + 3–3 tie-break modes, controls (undo/draw/resign/settings) and strategy tips; “Open Rules & settings” button wires into the settings screen; animations respect `prefers-reduced-motion`; responsive down to phone widths. Verified: 10 sections, 10 mini boards, 4 running animations, portal tints 16/16/32, settings opens from the screen | user: rules section with pictures/video demos, differences from chess, Top/Bottom entry |
| v0.69 | **Phase 5.4 close-out**. (1) **Save/resume**: every move/undo/mode change persists the game (`localStorage.kingdoms.save.v1`, engine serialization v2) with the bot opponent; reload shows **▶ Continue game** and restores the exact position; saves clear on game over, and rule-test scenarios never overwrite them. (2) **Mobile/touch pass**: phone viewport 390×844 — cube enlarged to `78vmin`, desktop-only corner-view buttons hidden, compact move log, plane row wraps, safe-area insets via `viewport-fit=cover`, and **two-finger pinch-to-zoom**; touch taps select pieces and drag rotates. (3) **Resign/Draw confirmation** (press once → “Confirm ⚑ resign / Confirm ½ draw” for 4 s → press again). Verified: save round-trip restores 2 moves + bot mode; pinch changes the cube transform; confirmation needs two clicks; no console errors. 175 tests, selfplay 4/4 clean | user: finish Phase 5 polish |
| v0.70 | Phase 5 marked **complete** (5.1 win pipeline, 5.2 config rules + self-play, 5.3 docs/skills, 5.4 app-readiness polish). Next: **Phase 6 app packaging** (Capacitor + ads/store) and **Phase 7 multiplayer** (server + validation) — planned, not started | planner |
| v0.71 | **Phase 6.1 + 6.2 — Capacitor app shell**. Installed `@capacitor/core`, `cli`, `ios`, `android` (8.6.3); `capacitor.config.ts` (`com.arikrab.kingdoms`, app name Kingdoms, `webDir: dist`, https scheme on Android, full-screen iOS); generated the native `ios/` (Swift Package Manager — no CocoaPods required) and `android/` projects; npm scripts `app:build`/`cap:sync`/`cap:ios`/`cap:android`; `.gitignore` for native build artifacts. **Native storage**: save/resume moved to `@capacitor/preferences` (durable in apps, localStorage fallback in browsers, legacy saves migrated — verified on web: `CapacitorStorage.kingdoms.save.v1`, resume restores the game). **Status bar** dark style on native. **Icon + splash**: original cube/crown art in `resources/` rendered to 1024/2732 PNGs, generated 87 Android + 10 iOS assets via `@capacitor/assets`. `cap sync` updates both platforms (Preferences/StatusBar registered in Package.swift + Gradle). Requires Xcode/Android Studio for 6.4/6.5 (not installed on this machine). 175 tests, selfplay 4/4 clean | user: start Phase 6 with Capacitor |
| v0.72 | **Phase 6.3 — AdMob** (`@capacitor-community/admob` 8.5.1). Native-only ads: Google UMP consent (GDPR/EEA) → iOS ATT prompt → SDK init → **interstitial after every 2nd finished game** (frequency-capped, never the first game), plus a **Privacy options** entry in Rules & settings to change consent. Native config: AdMob **test app ids** in `AndroidManifest.xml` + `Info.plist`, `NSUserTrackingUsageDescription`, `SKAdNetworkItems` (Google's base id), `GADApplicationIdentifier`. Test interstitial units in `src/ui/native/ads.ts` (`TESTING = true`); the browser build stays fully ad-free (verified: no console errors, game-over path fires the hook, no ad UI on web). `cap sync` registers the plugin on iOS (SPM) + Android (Gradle). Remaining for release: production AdMob ids, full SKAdNetwork list, hosted privacy policy | user: AdMob for Android + iOS |
| v0.73 | **Native build toolchain**. Installed Homebrew **openjdk@21** (keg-only) + **android-commandlinetools**, then SDK packages `platform-tools`, `platforms;android-36`, `build-tools;36.0.0` (licences accepted) and wrote `android/local.properties`. **Android debug APK builds successfully**: `./gradlew assembleDebug` (Gradle 8.14.3, 188 tasks, 1m42s) → `android/app/build/outputs/apk/debug/app-debug.apk` (19 MB, `com.arikrab.kingdoms`, minSdk 24/targetSdk 36, AdMob `AD_ID` + ad-services permissions, web assets bundled). **Xcode 26.3** is present (`DEVELOPER_DIR` works) but its licence is not accepted — `sudo xcodebuild -license accept` needs the user's password. Added **GitHub Actions workflows**: `android.yml` (debug APK) and `ios.yml` (unsigned simulator `.app` on a macOS runner) so both platforms can build in the cloud. README documents the local toolchain + both build commands | user: download all dependencies needed for Android/iOS apps |
| v0.74 | **Store kit drafted.** `docs/store/listing.md`: App Store (name/subtitle 30-char, 4000-char description, 100-char keywords, categories, 4+ rating, promo text, App Privacy answers, Apple review notes) + Google Play (80-char short description, full description, category, content rating, ads/IAP, Data-safety draft) + pre-submission checklist (production AdMob IDs, full SKAdNetwork list, hosted policy, signing, version bumps). **Privacy policy** written for the ad-supported reality (on-device saves only, AdMob data categories, ATT, UMP/GDPR legal bases, children, rights, retention, Google links) as `docs/store/privacy-policy.md` and a self-contained dark-themed `docs/privacy-policy.html` ready for GitHub Pages (placeholders for developer name/email/effective date). **Screenshots**: 9 store-sized PNGs rendered from the live build via `docs/store/render-screenshots.mjs` (iPhone 6.9" 1290×2796, iPad 12.9" 2048×2732, Play phone 1080×1920 — menu, game, rules each), Play feature graphic 1024×500 + 512 icon. README/WORKFLOW updated; 175 tests green | user: prepare store listing + privacy policy |
| v0.75 | **Cloud builds verified.** GitHub Actions now builds both platforms on every push: **Android APK — success** and **iOS simulator app — success** (run 2276685; earlier iOS run also green). Fixed the workflow triggers (path filters didn't include the workflow files) and replaced the failing `android-actions/setup-android` step with the runner's preinstalled SDK + `sdkmanager` installing platform-tools/platform 36/build-tools 36. Artifacts: `kingdoms-android-debug` (APK) and `kingdoms-ios-simulator` (unsigned .app zip) in the Actions tab. Local iOS builds still need the one-time `sudo xcodebuild -license accept` (this sandbox blocks sudo). | user: accept Xcode licence |
| v0.76 | **Native QA on real devices.** iOS: accepted Xcode licence (via osascript admin, sandbox blocked sudo), installed the missing iOS 26.3.1 platform (8.39 GB), built for the simulator and launched on an iPhone 17 Pro — start menu renders. Android: paired the phone over **wireless debugging** (`adb pair` + mDNS discovery, Samsung SM-S938B / Android 17), installed the debug APK and launched it. Fixed Android 15+ **edge-to-edge** overlap (targetSdk 36 draws under system bars): added `@capawesome/capacitor-android-edge-to-edge-support` 8.0.8 with dark status/navigation bar colors — content now correctly inset; verified via device screenshot. Remaining: performance/pinch checks on both devices, real iPhone. | user: run iOS simulator + Android phone |
| v0.77 | **Two-finger twist = Z rotation.** Extended the pinch gesture in `CubeControls`: with two pointers, the change in the angle between the touches rolls the board around the viewing Z axis (incremental `screenRotate('Z', …)`, ±180° wrap-safe, small 0.15° dead zone), while distance change still zooms. Verified with CDP touch emulation (transform changes on twist, scale changes on pinch). Rebuilt the Android APK (installed on the SM-S938B) and the iOS simulator app (installed/launched on the iPhone 17 Pro). Hint text still mentions Shift+drag for desktop. | user: add two-finger Z rotation |
| v0.78 | **Black perspective fix.** `setFlip(true)` only affected snapped faces — the 3D/home view stayed pinned to White-at-the-bottom, so a Black player saw the White perspective until they tapped a face (matching the reported “only white bottom / black top, no other options”). Added `homeOrientation()` (home matrix × `rotZ(180)` when flipped), used by `showHome()` and applied immediately in `setFlip()` when no face is snapped; status now reads e.g. “Front: North · Top: Bottom” in the Black view and the green visible-kingdom dots stay on the correctly facing buttons. Verified in CDP (flipped transform + status) and rebuilt/installed on the Android phone and iOS simulator. | user: green dot issue when playing |
| v0.79 | **Corner views back on mobile.** The 8 three-kingdom (corner) views were hidden on phones during the mobile pass; now they render as a compact, horizontally scrollable HUD strip (“CORNER VIEWS — TAP TO SEE 3 KINGDOMS”, chips `N·E·T … W·N·B`) placed under the plane buttons / Auto-rotate and above the safe area. Floating corner buttons remain on desktop; `layoutCornerButtons()` skips positioning in compact mode. Fixed flex centering overflow (`justify-content: safe center` + 8px padding) so the first chip is reachable. Verified at 390×844 (8 chips, tap activates the 3-kingdom view, active chip highlighted); rebuilt/installed on the Android phone and iOS simulator. | user: no multiple-view buttons on mobile |
| v0.80 | **Gesture + corner-button placement fixes.** (1) The 8 corner-view buttons were moved from the HUD strip back to the **cube corners on phones** (floating chips around the projected cube corners near the green edge arrows; mobile margins 24/96/232, smaller chips, de-overlap tuned; desktop unchanged). (2) Two-finger gestures no longer trigger **green edge arrows**: the strip's `pointerdown` no longer stops propagation (so the scene tracks both fingers and pinch/twist engages even when a finger lands on an arrow) and edge-nav/corner taps are ignored for 500 ms after a multi-touch gesture — so a twist that starts on a green indicator no longer jumps kingdoms. Verified at 390×844 with touch emulation: 2-finger start-on-arrow does not navigate; single taps on arrows and corner chips still work. Rebuilt/installed on Android + iOS simulator. | user: two-finger hitting green indicator bug + corner buttons placement |
| v0.81 | **Rapid 3D-view glitching fixed.** Reproduced by hammering the 8 corner chips 30× at mobile size: no NaN/crash, but each tap retargeted the 300 ms transform mid-flight and the chips moved under the finger, so views jumped unpredictably. Fixes: (1) **340 ms view-change cooldown** — plane buttons, 3D view, corner chips, edge arrows and keyboard view actions are ignored while the previous view animates; (2) **single layout-follow RAF loop** (new one cancels the old, no stacked loops); (3) **corner views now respect the Black flip** (rotated 180° when playing as Black, matching snapped faces). After hammering, the view settles on one valid corner view with the correct active chip, correct piece rolls and no console errors. Rebuilt/installed on Android + iOS. | user: glitching when hammering 3D view buttons |
| v0.82 | **Double-tap an empty square = lock/focus its kingdom.** `GameController.onTap` detects a second tap on the same empty square within 380 ms (no piece, not a move target) and calls a new `onEmptyDoubleTap` hook (wired in `main.ts` to `CubeControls.focusSquare`). Focus snaps that kingdom upright (flip-aware), sets a 1.45× zoom and marks it as locked; double-tapping the same locked kingdom zooms back out to the 3D view. A short green pulse on the tapped square confirms the gesture, and the desktop hint mentions it. Single taps and piece selection are unchanged. Verified via CDP: single tap → scale 1.0; double tap → 1.45; double tap again → 1.0. Rebuilt/installed on Android + iOS. | user: double/triple tap empty square to lock board |
| v0.83 | **Touch controls, orientation and 2D mode.** (1) Phones now **hide the green edge arrows and the tilt d-pad by default** (desktop keeps them); both are re-enableable in **Rules & settings** (new “Board edge arrows” / “Tilt buttons” rows, persisted in preferences via body-level visibility classes). (2) **Orientation** setting (Auto / Portrait / Landscape) in Rules & settings, applied through `@capacitor/screen-orientation` 8.0.2, plus a compact landscape-phone CSS layout. (3) **2D board view** button (toggle row, persisted): unfolds all six boards into a playable net — belt in cube order North → East → South → West, Top above North, Bottom below South rotated 180°, scene pans by dragging, pinch/scroll zoom, the plane buttons + double-tap an empty square centre that board, HUD trimmed (corner views/move list/auto-rotate hidden), and tapping pieces/moving works through the same GameController (verified: selected pawn → move applied, moveHistory 0→1). Native rebuilds include the new plugin. | user: remove arrows/tilt on phone, options, rotation mode, 2D mode |
| v0.84 | **2D flat net rebuilt as a dedicated renderer** (`src/ui/flat/flatNet.ts`). (1) **Black flip**: when playing Black the belt order reverses (West→South→East→North), every board rotates 180° (black pieces at the bottom) and the Top/Bottom attachments swap sides with +180 rotations. (2) **Per-belt Top & Bottom copies**: every belt kingdom gets its own Top copy above and Bottom copy below, rotated per the engine's cardinal transitions (north 0°, east ±90°, south 180°, west ∓90°), so each belt board shows the attachments in the orientation correct for that board. (3) **Slider**: the belt repeats 3 cycles and scrolls seamlessly (scrollLeft wraps by one cycle), so West's right side runs into North again with continuous left/right panning. (4) **Taps stay playable**: the flat boards are live clones of the real faces (MutationObserver keeps them in sync with moves/selection/highlights), and each cloned square keeps its face/row/col so taps route straight back into the game (verified: clone tap selects the real piece, move applied). (5) **Gentler pinch**: damped curve (`ratio^0.5`) with a 1.45× cap instead of slamming to 2×. HUD trims (corner views, d-pad arrows by default on touch, move list) still apply. Rebuilt/installed on Android + iOS. | user: black flip, all-belt top/bottom, pinch too close, continuous slider |
| v0.85 | **Flat-net gesture + sizing fixes.** (1) Pinch no longer pans: the flat scroller is `touch-action: none` and touch gestures are split in JS — **one finger pans**, **two fingers only zoom** (damped `ratio^0.5`, 0.4–1.45 range). Verified: pinch left scroll position unchanged while zoom went 1→1.45; one-finger drag moved scrollLeft 2133→2283. (2) **Top/Bottom boards are now the same size as the belt boards** (340px each); the grid zones grew to 480px so ±90° rotated attachments fit without overlap. Rebuilt/installed on Android + iOS. | user: pinch moved boards, make top/bottom same size |
| v0.86 | **Flat-net pinch + entry indicators.** (1) **Pinch no longer moves the boards**: the zoom keeps the pinch midpoint anchored (scroll compensated by the zoom factor) and native scrolling is frozen while two fingers are down (`overflow:hidden` + iOS `gesturestart` blocking); verified the content point under the pinch centre stayed at 2328.0→2327.9 px while zoom went 1→1.29. (2) **Entry/lock indicators restored** on every flat Top/Bottom copy: the portal rim (violet = Black entry rows, white = White entry rows, hatched = locked middle rows) and the unlock countdown badge (`♞ 0/14 · 0/80`) are now visible again (they had been hidden with the cube-only overlays). Verified 24 portal layers + 24 badges visible in the net. Also confirmed: 3D West right-edge arrow targets North, the flat belt pans North→East→South→West→North, and a rook on West (3,7) highlights legal targets on North (3,0…3,5). Rebuilt/installed on Android + iOS. | user: pinch moves boards, entry indicators, west→north |
| v0.87 | **West→North panning bug (after pinch) fixed.** Root cause: the seamless-loop wrap and `focusFace` used **unzoomed** widths/pixel offsets, but a pinch scales the scroller's coordinate system — after zooming, the wrap jumped by the wrong amount (e.g. scrollLeft 4181→2180 instead of ~2101), which made panning from West land on the wrong board. The wrap now uses `cycleWidth × zoom` (re-checked after zoom-anchoring) and `focusFace` scales offsets/board width. Verified: after pinching to 1.4×, focusing West then panning right runs **West → North → East** in order (previously East→West→North jumps). Rebuilt/installed on Android + iOS. | user: can't pan West→North in 2D |
| v0.88 | **2D movement restored.** The custom one-finger pan (added for the slider) called `preventDefault()` on *any* `touchmove` — on a real finger tap the tiny jitter touchmove therefore cancelled the synthesized click, so 2D boards stopped responding to taps. Fix: panning only starts after the finger has moved **7 px** (origin tracked, `panMoved` flag); below the threshold nothing is prevented, so the tap/click fires normally. Verified with a jittery tap (2 px move): piece selected (1 selected, 2 legal targets), second jittery tap applied the move (`moveHistory` 0→1, pawn on north 4,0), and a real 150 px drag still pans the strip. Rebuilt/installed on Android + iOS. | user: 2D movement does not work |
| v0.89 | **2D taps on the real device debugged.** Attached to the phone's WebView via `adb forward` + DevTools and verified the full tap pipeline: a real `adb input tap` fires pointerdown/touchstart/touchend/click on the flat board, selects a piece (1 selected, 2 legal targets) and a second tap applies the move (pawn top 6,0 → top 4,0). Found one blocker: `.kingdom-unlock` (and `.kingdom-cooldown`) info badges had no `pointer-events: none`, so the unlock countdown badge sitting in the middle of every Top/Bottom copy could swallow taps. Added `pointer-events: none` for badges/portal layers/face labels (also inside flat copies); verified on the device that the element under the badge centre is now the `board-square`. Rebuilt/installed on Android + iOS. | user: 2D movement does not work |
| v0.90 | **2D flat-net stabilization phase.** (1) **Square-level feedback now syncs to the flat copies**: `syncFace` no longer skips on a cheap `childElementCount + className` stamp, so selection, legal-move dots and last-move highlights reach every flat board (verified 3× per cycle). (2) **Extracted pure layout math** to `src/ui/flat/flatNetModel.ts` (belt order, per-face Top/Bottom attachment rotations, damped pinch curve, `loopWrap`, `anchorScroll`) with 12 node unit tests (187 total). (3) **Unified the zoom/scroll model**: a single `applyZoom` re-anchors and re-wraps on pinch and ctrl+wheel; `cycleWidth` is measured board-to-board (padding-independent) and reset with zoom on flip; the scroll handler only writes on change, which fixes smooth `focusFace` being cancelled (West was not centring after zoom). (4) **Perf**: clone syncing pauses while the flat net is hidden and re-syncs on entry. (5) **Tap window** relaxed to 1 s so deliberate slow taps register. CDP matrix verified: clone selection/move/last-move, zoomed West→North→East pan, focus at 1.4×, double-tap centring, ctrl+wheel, forced wrap; rebuilt/installed on Android + iOS. 2D mode marked stable. | user: plan the 2D debug phase |
| v0.91 | **Green edge arrows fixed on the regular web app.** Regression introduced when the arrow strips stopped calling `stopPropagation` on `pointerdown` (needed so two-finger gestures could start on an arrow): the scene then captured the pointer, which retargets the derived `click` to the scene — so the strip's click listener never fired. The tap is now resolved centrally in the scene's `pointerup` (`edgeTargetFrom()` reads the `.edge-indicator`/face/edge from the pointerdown target and `snapTo`s the adjacent kingdom), with the old click listener kept as a guarded fallback. Verified on desktop: right→East, left→West, top→Top, bottom→Bottom from the dominant face, and a normal square tap still selects (1 selected, 2 targets). Also fixes arrow taps on touch when arrows are re-enabled. Rebuilt/installed on Android + iOS. | user: green indicators don't work on web |
| v0.92 | **Black flip is now optional.** New persisted preference `flipAsBlack` (default on) with a **Rules & settings** checkbox “Flip board when playing Black”: when off, the 2D flat net keeps the White belt order (North→East→South→West, boards unrotated) and the 3D cube stays upright (Top up, White at the bottom) even as Black; when on, the previous behaviour remains (whole cube rolled 180°, black pieces at the bottom, 2D belt reversed). `setFlip()` now applies the preference, and turning it off mid-game unflips immediately. Verified: default Black view flipped (black y=636 vs white y=209); toggle off → upright (black y=251 vs white y=672, status “Front: North · Top: Top”), 2D belt `north:0,east:0,south:0,west:0`; toggle back on → flipped again. Rebuilt/installed on Android + iOS. | user: make the black flip optional (2D and 3D) |
| v0.93 | **Multiplayer phase started — M0 + M2.** (1) **M2 rating**: `src/shared/rating.ts` implements the agreed Elo (start 800, base ±7, first 75 free, +1 per extra 50, cap 5 levels → max ±12, favourite wins/loses less, zero-sum) with **15 exhaustive unit tests** (187→202 total). (2) **M0 shared structure**: `src/shared/protocol.ts` (Socket.IO event names, move/queue/match/state/clock/game-over/presence payload types, time controls 5+0/10+0/15+10) shared by client & server; shared code is enforced DOM-free via `tsconfig.engine.json`. (3) **Server workspace**: `server/` package (`@kingdoms/server`, Fastify 5 + Socket.IO 4 + tsx) with `/health` returning engine/protocol versions and a Socket.IO handshake; verified live (health JSON + handshake sid). (4) Root `typecheck` now covers the server; new `.github/workflows/server.yml` (npm ci root+server, typecheck, tests, selfplay). Root gate: typecheck 4 projects, 202 tests, build, selfplay 4/4 green. | user: plan multiplayer, go with hosting option A |
| v0.94 | **Matchmaking logic (M3 slice).** `src/shared/matchmaking.ts`: pure `bandFor()` (±75 start, +50 every 8 s, cap ±400) and `findMatch()` (longest-waiting first, closest-rated opponent, pair must fit **both** players' current bands — mutual consent). 11 unit tests (213 total): band boundaries/cap, immediate close match, no match for wide gaps, match after both wait, closest-opponent choice, oldest-first ordering, empty/single queue. Typecheck green across app/engine/shared/server. | planner |

**Design decisions (changelog):**
- **2D boards on a CSS 3D cube, not WebGL/Three.js** — portability (Capacitor/
  Tauri), no GPU/dependency burden, 2D piece art reuses standard chess assets.
- **User QA gate before gameplay** — validate the core visual interaction before
  building rules on top of it; reduces rework risk.
- **Pure engine (zero DOM)** — testability under `node`, portability, and
  JSON-serializable state for context-light session resets.
- **Direction rotation is non-identity across 90° edges** — derived from
  right-handed face orientations to preserve straight-line continuity (see
  `docs/topology.md`); the transition table, not per-piece code, owns this.
- **King capture / `homeKingdomId` / 3-3 sudden death documented as GUIDELINES,
  deferred** — per user direction, the cube engine/UI comes first; rules are
  finalized in Phase 5.
- **Diagonal edge transitions + corner blocking deferred to Phase 5** — they are
  piece-movement rules, not cube structure; the current milestone only needs the
  24 cardinal edges + snap rotation for the rotatable cube.
- **Engine math convention (+y up) vs CSS (+y down)** — the engine stays in a
  right-handed math space for clean, tested geometry; the UI converts with a
  single y-flip (`rx_css = -rx_engine`, `rz_css = -rz_engine`) in
  `viewRotationToCss`, so the rendered cube's adjacency matches the topology
  (top visually on top). Verified by screenshot before/after.
- **Z roll is a UI-only view rotation** — the engine topology is unchanged; the
  Z roll is applied as the outermost CSS transform so a focused board spins in
  its own plane, and pitch is intentionally unclamped so vertical rotation can
  continue past ±90° (per user QA feedback).
