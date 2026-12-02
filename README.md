# Kingdoms — Cube Chess

Multi-platform Cube Chess. Six 8×8 "Kingdom" boards mapped to the faces of a cube.

## Stack

- **Engine**: pure TypeScript (strict, zero DOM/CSS) + Vitest.
- **View**: Vite + TypeScript + CSS 3D transforms (`perspective`, `preserve-3d`,
  `translateZ`, `rotateX`, `rotateY`). No WebGL/Three.js.
- **Portability**: `base: './'` keeps the build self-contained for later
  Capacitor (Android/iOS) and Tauri (desktop) wrapping without engine changes.

## Commands

```bash
npm install
npm run dev          # dev server (default http://localhost:5173)
npm run typecheck    # strict TS across app + DOM-free engine configs
npm test             # Vitest (node env for engine)
npm run build        # typecheck + production build
```

## Hard Gate

No gameplay work starts until a **visible, rotatable CSS 3D cube** with 6 empty
8×8 boards renders and passes **User QA** (see `WORKFLOW.md`).

## Native apps (Capacitor)

The web build is wrapped for **iOS/Android** with Capacitor — the game UI and
engine are unchanged; the native shell adds the app bundle, icons/splash,
native storage and (next) ads.

- Config: `capacitor.config.ts` (`com.arikrab.kingdoms`, `webDir: dist`).
- Native projects: `ios/` (Swift Package Manager, no CocoaPods needed) and
  `android/` — already generated, icons/splash generated, plugins synced.
- Build the web app and copy it into both shells:

```bash
npm run app:build      # vite build + cap sync
npm run cap:ios        # sync + open Xcode   (install Xcode first)
npm run cap:android    # sync + open Android Studio
```

- **Save/resume** uses Capacitor Preferences on device (localStorage fallback
  in the browser).
- **Icons/splash**: edit `resources/icon.html` / `resources/splash.html`, run
  `resources/render.sh`, then `npx @capacitor/assets generate --ios --android`.
### Local toolchain (this Mac)
- **Java 21**: `brew install openjdk@21` (keg-only) — use
  `JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home`.
- **Android SDK**: `brew install --cask android-commandlinetools`, then
  `sdkmanager --sdk_root=/opt/homebrew/share/android-commandlinetools "platform-tools" "platforms;android-36" "build-tools;36.0.0"`
  and accept licences. `android/local.properties` holds `sdk.dir=...` (local only).
- **Android debug build** (verified):
  ```bash
  cd android
  JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home ./gradlew assembleDebug
  # → android/app/build/outputs/apk/debug/app-debug.apk  (~19 MB)
  ```
- **iOS** (verified): Xcode 26.3 licence accepted + iOS 26.3 simulator runtime
  installed (`xcodebuild -downloadPlatform iOS`). Build + run in the simulator:
  ```bash
  cd ios/App
  xcodebuild -project App.xcodeproj -scheme App -configuration Debug \
    -destination 'generic/platform=iOS Simulator' -derivedDataPath build \
    CODE_SIGNING_ALLOWED=NO build
  xcrun simctl boot "iPhone 17 Pro"        # or any booted device
  open -a Simulator
  xcrun simctl install booted build/Build/Products/Debug-iphonesimulator/App.app
  xcrun simctl launch booted com.arikrab.kingdoms
  xcrun simctl io booted screenshot shot.png   # optional
  ```
- **Cloud builds**: `.github/workflows/android.yml` (debug APK) and
  `ios.yml` (unsigned simulator app) build on GitHub Actions — no local
  toolchain required.
- Store submission requires **Xcode** (iOS; Apple Developer $99/yr) and the
  **Google Play** account ($25 one-time), plus signing.
- Not wired yet: AdMob ads + ATT/GDPR consent, store metadata/screenshots.

### Ads (AdMob)

Ads are wired for the **native apps only** — the browser build stays ad-free.

- Flow: UMP consent form (GDPR/EEA) → iOS ATT prompt → SDK init → an
  **interstitial after every 2nd finished game**. A **Privacy options** entry in
  `Rules & settings` lets players change consent later.
- Code: `src/ui/native/ads.ts`; plugin `@capacitor-community/admob`.
- Currently on **Google test IDs** (safe for development):
  - Android app id in `android/app/src/main/AndroidManifest.xml`
  - iOS app id + ATT copy + `SKAdNetworkItems` in `ios/App/App/Info.plist`
  - test interstitial units in `src/ui/native/ads.ts` (`TESTING = true`).

Release checklist:
1. Create the app in the AdMob console; set your **app ids** in the two native
   files above.
2. Replace `AD_UNIT_IDS` in `src/ui/native/ads.ts` with your platform
   interstitial units and set `TESTING = false`.
3. Add Google's full `SKAdNetworkItems` list (AdMob iOS quick-start) to
   `Info.plist`.
4. Write + host a privacy policy, fill the Play/App Store data-safety forms.
   The ATT purpose string is already in `Info.plist` — review the wording.

## Store assets

App Store / Google Play metadata drafts, a privacy policy ready to host on
GitHub Pages, and store-sized screenshots live in [`docs/store/`](docs/store/README.md)
(the privacy policy is served from [`docs/privacy-policy.html`](docs/privacy-policy.html)).

## Art & fonts

- **Piece art is original**: hand-drawn SVG silhouettes in
  `src/ui/game/pieceIcons.ts` (6 pieces, one `100×100` viewBox, `currentColor`
  so White/Black share the same icon). No third-party artwork, icon packs or
  font files are used, so the pieces are fully owned and safe for commercial
  distribution. The **knight** is a silhouette traced from the project owner's
  reference photo (rearing horse) rather than drawn from scratch — if that
  reference is not owned/licensed, redraw the same pose before a commercial
  release to avoid it being a derivative work.
- **UI text uses the system font stack** (`system-ui, -apple-system, …`) — no
  embedded webfonts to license. Swap in an OFL brand font later if desired.

## License

**Proprietary — All Rights Reserved.** The game, its source, art and name are
not open source; see [`LICENSE`](LICENSE). The repo is meant for viewing /
portfolio evaluation, with showcase access on request.

- **Monetisation (ads, selling the app) is reserved to the copyright holder.**
  Do not use MIT/Apache/GPL for the app if you intend to sell it — permissive
  licences let anyone clone and monetise it.
- If you later want the source publicly visible as a portfolio, switch to a
  **source-available** licence such as *PolyForm Noncommercial 1.0.0* or
  *FSL-1.1* (both keep commercial rights with you).

## Layout

- `src/engine/` — pure engine (cube topology + rotation now; gameplay later).
- `src/ui/` — CSS 3D cube and 2D board presentation.
- `.agents/skills/` — reusable agent skills.
- `WORKFLOW.md` — task breakdown, QA gates, commit checkpoints, change log.
