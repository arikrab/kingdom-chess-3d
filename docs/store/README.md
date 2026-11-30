# Store assets — Kingdoms: Cube Chess

Everything needed to submit the app to the App Store and Google Play.

| File | What it is |
|---|---|
| `listing.md` | App Store + Google Play metadata drafts (titles, descriptions, keywords, categories, privacy answers, review notes, submission checklist) |
| `privacy-policy.md` | Privacy policy source (Markdown) |
| `../privacy-policy.html` | Styled, self-contained privacy policy for hosting (GitHub Pages) |
| `screenshots/` | Store-sized screenshots (iPhone 6.9", iPad 12.9", Play phone) |
| `feature-graphic.png` | Google Play feature graphic (1024×500) + `feature-graphic.html` source |
| `play-icon-512.png` | Google Play app icon (512×512) |
| `render-screenshots.mjs` | Re-renders the screenshots from the local dev server |

## Host the privacy policy (GitHub Pages)

1. Push this repo to GitHub (done: `arikrab/kingdom-chess-3d`).
2. Repo → **Settings → Pages** → Source: *Deploy from a branch* → Branch
   `main`, folder `/docs` → Save.
3. URL: `https://arikrab.github.io/kingdom-chess-3d/privacy-policy.html`
4. Fill the placeholders in `docs/privacy-policy.html` first:
   `{{DEVELOPER_NAME}}`, `{{CONTACT_EMAIL}}`, `{{EFFECTIVE_DATE}}`,
   `{{GITHUB_USER}}`. Keep `docs/store/privacy-policy.md` in sync.
5. Paste that URL into both store consoles and in `listing.md`.

## Re-render screenshots

```bash
npm run dev                                  # leave running
node docs/store/render-screenshots.mjs       # writes docs/store/screenshots/
```

Sizes: iPhone 6.9" 1290×2796, iPad 12.9" 2048×2732, Play phone 1080×1920.
Edit the `TARGETS` array in the script to add/remove devices.

## Notes

- **Legal:** the privacy policy is a careful draft, not legal advice — have it
  reviewed before publishing, and verify the ad-disclosure/data-safety answers
  against Google AdMob's current guidance for your region.
- **Ads:** the app currently uses Google **test** ad IDs. Replace them
  (and set `TESTING = false`) before submitting — see `listing.md`.
- **Screenshots** were captured from the live web build at each device's CSS
  size × DPR, so they match store pixel requirements without device frames.
