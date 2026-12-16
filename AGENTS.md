# Repository Guide

## Project Shape

- This is a static GitHub Pages site with no package manifest, build step, or automated test suite. The runtime entrypoint is `index.html`; all behavior and styling live in `assets/js/main.js` and `assets/css/styles.css`.
- Production is hosted at `https://manuamest.github.io/Portfolio/`. Keep asset URLs relative (`assets/...`), not root-relative (`/assets/...`), or deployment under the `/Portfolio/` subpath will break.
- Treat executable files as authoritative. `README.md` is currently stale: fonts and icons are self-hosted, and the background is CSS-only rather than Google Fonts plus particles.js.

## Local Commands

```bash
# Serve from the repository root; prefer HTTP over file:// for media/preload checks.
python3 -m http.server 4173 --bind 127.0.0.1

# Focused verification (html-validate is downloaded by npx; it is not a repo dependency).
node --check assets/js/main.js
npx --yes html-validate index.html
git diff --check

# Optional performance regression check while the local server is running.
npx --yes lighthouse http://127.0.0.1:4173/ --quiet \
  --chrome-flags="--headless --no-sandbox" \
  --only-categories=performance,accessibility,best-practices,seo \
  --output=json --output-path=/tmp/portfolio-lighthouse.json
```

## Non-Obvious Constraints

- The site is dark-only by design (no theme switcher). Fonts (Space Grotesk, Inter, JetBrains Mono) are self-hosted latin subsets in `assets/fonts/`; icons are an inline SVG sprite at the top of `index.html` (`<use href="#i-...">`), so there is no icon font.
- `index.html` adds `js` to `<html>` and, once per session, `booting` for the short boot overlay (skipped under reduced motion). Reveal, counters, title decoding and bar growth only hide content behind `.js`, so the page stays readable without JavaScript.
- The cursor tracker (`#fx` canvas plus `#reticle`) runs only on fine pointers without reduced motion and stops its rAF loop when idle. Keep it that way: it is the only per-frame work on the page.
- Do not replace `assets/img/echolook-demo.mp4` with an animated GIF/WebP or autoplay it. The poster plus click-to-play MP4 and `preload="none"` avoid severe main-thread blocking measured in Lighthouse.
- Do not reintroduce particles.js or other per-frame background libraries. The grid background is CSS-only after the library caused repeated long tasks under CPU throttling.
- The experience counter (`#xp`) start date is hard-coded as July 1, 2024 in `main.js`; keep the visible HTML fallback valid because crawlers may not run JavaScript.
- Professional-impact cases are intentionally anonymized. Keep the validation improvement approximate (`~8h`, `~1h`, `~87%`) and do not add proprietary architecture details without explicit approval.
- There is no CV file in the repository. Do not add a Download CV link until a real asset or verified external URL is available.

## Visual Verification

- Check at least 1440px desktop and 390px mobile. The mobile breakpoint is 960px.
- Verify keyboard focus, Escape-to-close for the mobile menu, project accordions, reduced-motion behavior, the EchoLook poster/video, and all external project links.
