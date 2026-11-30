# Kingdoms — Cube Chess · Store listing drafts

> Fill every `{{PLACEHOLDER}}` before submitting. Character limits noted in
> brackets. Assets live in this folder (`screenshots/`, `feature-graphic.png`,
> `play-icon-512.png`).

---

## App Store (iOS)

| Field | Value |
|---|---|
| **Name** [30] | `Kingdoms — Cube Chess` (23) |
| **Subtitle** [30] | `Chess on a cube, 6 kingdoms` (28) |
| **Primary category** | Games → Board |
| **Secondary category** | Games → Strategy |
| **Age rating** | 4+ (no objectionable content; ads are general-audience) |
| **Price** | Free · contains ads · no in-app purchases (yet) |
| **Bundle id** | `com.arikrab.kingdoms` |
| **Support URL** | `{{SUPPORT_URL}}` |
| **Marketing URL** | `{{MARKETING_URL}}` (optional) |
| **Privacy policy URL** | `{{PRIVACY_POLICY_URL}}` (see `../privacy-policy.html`) |
| **Copyright** | `{{YEAR}} {{DEVELOPER_NAME}}` |

**Promotional text** [170]:

> Six 8×8 kingdoms on one cube. The belt wraps, Top and Bottom are real
> battlefields, and there is no checkmate — capture a kingdom's King to win its
> point. First to four kingdoms takes the cube.

**Description** [4000]:

```
Kingdoms is chess on a cube.

Six 8×8 kingdoms share one cube: four side faces form a wrapping belt, and the
Top and Bottom faces are full battlefields too. Every kingdom hosts both colours
and a King of each side — twelve Kings in total.

RULES IN 20 SECONDS
• No check, no checkmate. Capture an enemy King and its home kingdom is yours.
• Win 4 of the 6 kingdoms to win the match. 3–3 has a tie-break (draw or
  sudden death, your choice).
• The belt wraps: a rook leaving one edge appears on the next kingdom.
• Enter the Top and Bottom kingdoms on your own rows — pawns never enter, and
  knights may only use the middle rows until the kingdom unlocks.
• Won kingdoms cool down for five turn cycles — pieces freeze but can still be
  captured.
• Backward captures from the Top/Bottom faces are locked until both sides are
  established there.

FEATURES
• Fully 3D board you can drag, rotate and snap to any face.
• Play hot-seat with a friend, or against four bot difficulties — from a friendly
  easy bot to a searching "extreme" opponent.
• Undo, resign, agreed draws, and automatic save/resume.
• Eight corner views, per-face labels, adjustable HUD indicators.
• Built-in "How to play" with illustrated, animated rule demos.
• Optional Lock Rule, configurable cooldown and entry thresholds.

No account. No internet required to play. A calm, deep board game for people who
have played a lot of chess and want to see the board differently.
```

**Keywords** [100]:

```
chess,cube,3d,strategy,board,kingdoms,tactics,puzzle,wrap,faces,king,castle
```

(Count before submitting; trim if > 100.)

**What's New** [4000] — first release:

```
First release!
• Chess on a cube: 6 kingdoms, 12 Kings, belt wrap-around, Top/Bottom entry.
• Hot-seat and bot opponents (4 difficulties), undo, draw, resign.
• Illustrated How to play.
• Save/resume your game automatically.
```

**App Privacy answers (draft — verify against AdMob's current disclosure):**

| Question | Answer |
|---|---|
| Do you collect data? | Yes (via the ads SDK) |
| Data used to track you | Identifiers → Advertising ID (only with ATT permission) |
| Data not linked to you | Identifiers (device/advertising ID), Usage Data (ad interactions), Diagnostics |
| Purposes | Third-Party Advertising |
| Tracking | Yes (ads) — ATT prompt explains it |
| App itself | No accounts, no names/emails, no precise location, no contacts, no photos, no health data. Saves and settings stay on-device. |

**Review notes for Apple**

- No login, no account, no network required to play.
- Contains ads (Google AdMob): a UMP consent form appears in the EEA, then the
  iOS ATT prompt; ads are general-audience content.
- Replace the Google **test** ad IDs with production units before release
  (`src/ui/native/ads.ts`, `TESTING = false`, plus app IDs in
  `android/app/src/main/AndroidManifest.xml` and `ios/App/App/Info.plist`).
- iPad is supported (portrait + landscape); screenshots for 12.9" are in
  `screenshots/ipad-12.9-*.png`.

---

## Google Play (Android)

| Field | Value |
|---|---|
| **App name** [30] | `Kingdoms — Cube Chess` |
| **Short description** [80] | `Chess on a cube: 6 kingdoms, 12 kings, a wrap-around board.` (65) |
| **Full description** [4000] | Same as the App Store description above |
| **Category** | Games → Board |
| **Tags** | Strategy, Puzzle, Multiplayer? (local only), Board |
| **Content rating** | Everyone (ads filtered to general audience) |
| **Ads** | Contains ads |
| **In-app purchases** | None |
| **Email** | `{{CONTACT_EMAIL}}` |
| **Privacy policy URL** | `{{PRIVACY_POLICY_URL}}` |

**Data safety (draft)**

| Section | Answer |
|---|---|
| Does your app collect or share data? | Yes — through Google AdMob |
| Data types | **Device or other IDs** (advertising ID) — collected & shared for advertising; **App activity → Other actions** (ad interactions) if AdMob reports it |
| Location | No precise location; AdMob may derive **approximate location** from IP — declare if your AdMob disclosure says so |
| Personal info | None |
| Data encrypted in transit | Yes (Google SDK HTTPS) |
| Users can request deletion | Uninstall / clear app data; contact `{{CONTACT_EMAIL}}` |
| Ads | Yes |

**Assets for Play**

- App icon: `play-icon-512.png` (512×512)
- Feature graphic: `feature-graphic.png` (1024×500)
- Phone screenshots: `screenshots/play-phone-*.png` (1080×1920)
- (Optional) 7" / 10" tablet screenshots: reuse `ipad-*.png` at 2048×2732 or
  render tablet sizes from `play-phone` equivalents.

**Release notes** — same as iOS What's New.

---

## Screenshot map

| File | Size | Store slot |
|---|---|---|
| `screenshots/ios-6.9-1-menu.png` | 1290×2796 | App Store iPhone 6.9" #1 |
| `screenshots/ios-6.9-2-game.png` | 1290×2796 | App Store iPhone 6.9" #2 |
| `screenshots/ios-6.9-3-rules.png` | 1290×2796 | App Store iPhone 6.9" #3 |
| `screenshots/ipad-12.9-*.png` | 2048×2732 | App Store iPad 12.9" |
| `screenshots/play-phone-*.png` | 1080×1920 | Play phone screenshots |

Rendered from the live web build via headless Chrome at each device's CSS size
× DPR; re-render after UI changes.

---

## Before submission checklist

- [ ] Replace Google test ad IDs with production AdMob app + unit IDs
      (`src/ui/native/ads.ts` → `TESTING = false`; native plists/manifest).
- [ ] Add Google's full `SKAdNetworkItems` list to `ios/App/App/Info.plist`.
- [ ] Host the privacy policy (`docs/privacy-policy.html` → GitHub Pages) and
      paste the URL above.
- [ ] Signing: Apple Developer team + distribution cert; Google Play upload
      keystore (`android/keystore.jks`, keep out of git).
- [ ] Version numbers: `android/app/build.gradle` (`versionCode`/`versionName`)
      and Xcode (`MARKETING_VERSION`/`CURRENT_PROJECT_VERSION`).
- [ ] Test on a real iPhone + a low-end Android (frame rate, pinch-zoom, safe areas).
- [ ] Fill the Play Data safety + Apple App Privacy forms per the drafts above.
- [ ] Age/content ratings questionnaires.
