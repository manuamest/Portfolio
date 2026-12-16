# Repository Guide

## Project Shape

- This is a static GitHub Pages site with no package manifest, build step, or automated test suite. The runtime entrypoint is `index.html`; styling lives in `assets/css/styles.css` and behavior in four deferred scripts: `assets/js/main.js` (page behavior) plus one file per live toy (`pitch.js`, `pallet.js`, `agents.js`).
- Production is hosted at `https://manuamest.github.io/Portfolio/`. Keep asset URLs relative (`assets/...`), not root-relative (`/assets/...`), or deployment under the `/Portfolio/` subpath will break.
- Treat executable files as authoritative. `README.md` is currently stale: fonts and icons are self-hosted, and there is no Google Fonts, Font Awesome or particles.js dependency.

## Local Commands

```bash
# Serve from the repository root; prefer HTTP over file:// for media/preload checks.
python3 -m http.server 4173 --bind 127.0.0.1

# Focused verification (html-validate is downloaded by npx; it is not a repo dependency).
for f in assets/js/*.js; do node --check "$f"; done
npx --yes html-validate index.html
git diff --check

# Optional performance regression check while the local server is running.
npx --yes lighthouse http://127.0.0.1:4173/ --quiet \
  --chrome-flags="--headless --no-sandbox" \
  --only-categories=performance,accessibility,best-practices,seo \
  --output=json --output-path=/tmp/portfolio-lighthouse.json
```

## Non-Obvious Constraints

- Fonts are self-hosted latin subsets in `assets/fonts/`: Archivo (one variable file, the width axis 62–125% is animated on titles and project rows, so keep the variable file), Instrument Serif italic (the `<em>` accents) and JetBrains Mono (labels). Icons and the journey emblems are an inline SVG sprite at the top of `index.html` (`<use href="#i-...">`, `#e-1` to `#e-4`), so there is no icon font.
- `index.html` adds `js` to `<html>` and, once per session, `evolving` for the short intro overlay (skipped under reduced motion). Reveal, counters and title widening only hide content behind `.js`, so the page stays readable without JavaScript.
- The page has three live toys, each a simplified illustration of real work, never the proprietary system:
  - `pitch.js`: the hero match with an automatic camera (agent-based players, hand-written perspective projection, spring camera with predictive lead, radar with the camera footprint). Clicking the pitch plays the ball there.
  - `pallet.js`: the StackSpect palletizer in the HackSpain card (isometric canvas, grid heightmap planner that minimises centre-of-gravity offset, with a switch to a naive first-free-spot mode).
  - `agents.js`: the agent queue in the Impact section (DOM only, checkpoints and crash recovery).
- Every toy must only run while it is on screen and the tab is visible (IntersectionObserver plus `visibilitychange`), and must render a static frame under `prefers-reduced-motion`. These are the only per-frame loops on the page; do not add background animation libraries (particles.js caused repeated long tasks under CPU throttling).
- No cursor-following effects and no detection boxes over the portrait: both were tried and rejected by the owner.
- `main.js` sizes the hero name and the giant surname in the contact section to the container width (`fitName`, measured on a hidden probe so the entrance animation does not skew it), and only enables the sticky stacked win cards (`.deck.stacking`) when every card fits the viewport (`fitDeck`). Re-check both after changing card content or type sizes.
- Do not replace `assets/img/echolook-demo.mp4` with an animated GIF/WebP or autoplay it. The poster plus click-to-play MP4 and `preload="none"` avoid severe main-thread blocking measured in Lighthouse. The poster is a frame of that video showing the product UI.
- The experience counter (`#xp`) start date is hard-coded as July 1, 2024 in `main.js`; keep the visible HTML fallback valid because crawlers may not run JavaScript.
- Professional-impact cases are intentionally anonymized. Keep the validation improvement approximate (`~8h`, `~1h`, `~87%`) and do not add proprietary architecture details without explicit approval.
- There is no CV file in the repository. Do not add a Download CV link until a real asset or verified external URL is available.

## Visual Verification

- Check at least 1440px desktop and 390px mobile, plus one short laptop viewport (about 1366x650) for the hero name and the stacked win cards. The mobile breakpoint is 960px; the win cards only stack from 1100px up, and the radar card hides below that.
- Verify keyboard focus, Escape-to-close for the mobile menu, project accordions, the three toys (click on the pitch, planner switch and heavy package, crash a worker), reduced-motion behavior, the EchoLook poster/video, and all external project links.
