# Repository Guide

## Project Shape

- This is a static GitHub Pages site with no package manifest, build step, or automated test suite. The runtime entrypoint is `index.html`; styling lives in `assets/css/styles.css` and behavior in five deferred scripts: `assets/js/main.js` (page behavior), `cosmos.js` (hero backdrop), `factory.js` and `match.js` (the two games in Experience) and `pallet.js` (the StackSpect toy).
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

## Design Direction (decided with the owner)

- The first screen is about who he is: cut-out portrait (`assets/img/profile-cutout.webp`, from a selfie he supplied, background removed and faded out at the shoulders), name, one-line claim and proof chips. It must never present a team project as if it were his alone; work he was part of lives in Experience, worded as team work.
- Palette: his own colours, navy, white and steel (taken from a watch he chose). Dark theme: ink `#070b19`, paper `#f2f4f8`, accent `#8ea6ff`, navy fills `#233f96`. Light theme swaps ink and paper (`#f4f6fa` / `#0c1533`) with navy `#1e3a8a` as accent. No red, green or gold on the page (flame red, volt green and gold were tried and rejected). Team colours inside the CINFO match are game content and stay.
- Themes: tokens live in `styles.css` (`--ink`, `--paper`, their `-rgb` triplets, `--acc-ink` for accents on ink surfaces, `--acc-paper` on paper surfaces, `--navy` fills with `--on-navy` text). Dark is the default, light follows `prefers-color-scheme` until the visitor uses the nav toggle, which `main.js` stores in `localStorage` and the inline head script applies before paint. Game covers, the game dialogs, the StackSpect toy, the LED strip and the dossier always use the dark tokens. `cosmos.js` has a night and a day palette and redraws on the `themechange` event; on phones by day the planet is pale so the text over it stays readable.
- Space theme kept quiet: a starfield and an orbital sunrise, a navy planet with a lit atmosphere, behind the portrait (`cosmos.js`). A particle galaxy was tried and rejected as cheap-looking. Spirals and escalating scale show up in the DEUS game. The owner's favourite anime is an inspiration for that mood only; do not reproduce its characters, logo or art. The hero kicker is a deliberate wink at it and that is as far as it goes.
- No cursor-following effects and no detection boxes over the portrait: both were tried and rejected.
- The "top secret" dossier in Projects hints that he is making his own videogame. It must not gain any detail (name, genre, engine, dates) unless he provides it.

## Non-Obvious Constraints

- Fonts are self-hosted latin subsets in `assets/fonts/`: Archivo (one variable file, the width axis 62–125% is animated on titles and project rows, so keep the variable file), Instrument Serif italic (the `<em>` accents) and JetBrains Mono (labels). Icons are an inline SVG sprite at the top of `index.html` (`<use href="#i-...">`), so there is no icon font.
- `index.html` adds `js` to `<html>`. Reveal, counters and title widening only hide content behind `.js`, so the page stays readable without JavaScript.
- Experience has one playable game per company. Each opens in a full-screen `<dialog class="arcade">` from a `[data-game]` poster button; `main.js` calls `showModal()` and dispatches `game:start` on the dialog, and each game stops its loop on the dialog's `close` event. Both are simplified illustrations written for this page, never the proprietary systems:
  - `factory.js` (DEUS, "The app that builds itself"): an incremental game that starts from an empty board. Feature requests arrive in an inbox from users; the player places the four pipeline steps one by one (Spec, Code, Test, Ship) and does each step by hand, then replaces themselves step by step with bots (spec writer, ghostwriter, test bot, release train), a conductor that takes requests from the inbox, faster models, the loom (parallel slots per step) and extra bots. Code can introduce bugs that the test step catches; an escaped bug breaks a block of the app, costs users and comes back as a hotfix; a full inbox loses requests. Every shipped feature becomes a block in the app preview, and more users means more requests. The genesis core doubles the pace; "point it at itself" makes the system buy its own upgrades and then bloom: copies of the pipeline on a sunflower spiral feeding the centre, ending on "It no longer needs you." The names are invented on purpose: the owner asked not to use names close to the real product's, so never reintroduce terms like code factory, flow engine or use-case factory. A full run takes about three minutes at a few clicks per second. `dialog.factoryDebug` (`give(n)`, `offers()`, `buy(id)`, `act()`, `ff(seconds)`, `info()`) exists only for tests.
  - `match.js` (CINFO, "The camera with no operator"): a red v blue match with a first-person kick-off, an automatic spring camera, click-to-track with live stats and heatmap, a tracker view, dead-ball restarts, fouls, goals with a replay from a second camera, and a few easter eggs. `dialog.matchDebug` (`ff(seconds)`, `info()`, `lock(i)`, `kickOff()`, `releaseDog()`) exists only to drive it from tests.
- The game posters are cover art: a clean high-resolution frame of each game (`assets/img/game-deus.webp`, `game-cinfo.webp`, 1600x1000, HUD hidden) under a big title, a tag and a play button. Each also has a short muted reel (`game-deus.mp4`, `game-cinfo.mp4`, ~1 MB) that `main.js` loads and plays only while a fine pointer hovers the cover, never on touch or with reduced motion; the `src` is set from `data-src` on first hover. Both were recorded from the games themselves (CDP screencast, then ffmpeg); retake them if the games change visibly.
- `pallet.js` is the StackSpect palletizer in the HackSpain card (isometric canvas, grid heightmap planner that minimises centre-of-gravity offset, with a switch to a naive first-free-spot mode).
- Motion is part of the identity and is choreographed in CSS and `main.js`: a staggered opening (name lines surface, then lead, facts and buttons, the header drops in), scroll-driven parallax on the hero and a reading-progress line under the header (inside `@supports (animation-timeline: scroll())`), one nav pill that slides to the active link (`.nav-pill`, desktop only), a theme switch that spreads from the toggle through the View Transitions API, serif title words that arrive a beat late, and the contact surname split into letters that rise one by one (`fitName` measures the text, so the split does not change its size). The game dialogs grow out of their cover and fold back into it (`shut()` in `main.js` handles Close and Escape); tests must wait about 0.6 s after closing. Everything falls back to a still page under `prefers-reduced-motion`.
- `cosmos.js` and `pallet.js` only run while on screen and with the tab visible (IntersectionObserver plus `visibilitychange`); the games only run while their dialog is open. All of them render a static or minimal frame under `prefers-reduced-motion`. Do not add background animation libraries (particles.js caused repeated long tasks under CPU throttling).
- `main.js` sizes the hero name to its column and the giant surname in the contact section to the container width (`fitName`, measured on a hidden probe so the entrance animation does not skew it), and only enables the sticky stacked win cards (`.deck.stacking`) when every card fits the viewport (`fitDeck`). Re-check both after changing card content or type sizes.
- Images are sized per screen: the hero portrait, game covers and hackathon photos have smaller variants (`-480`, `-720`, `-640`, `-800`) in `srcset`, project-row thumbnails use `-thumb.webp`, and the nav avatar is `profile-72.webp`. The project demos (StackSpect, Localdeck, ShelfPickVA) are short MP4s with a poster whose `src` is only set when the project row is opened (`data-src`, `data-poster`); they were animated WebPs that weighed 2 MB and downloaded even while closed. Lazy images fade in on load, the hackathon photos develop like instant film when first seen, and the hero portrait waits for its file before rising. Regenerate the variants if an original changes.
- Small details on purpose: chapter marks (`.chapter`, number, drawn line, name) open each section; the phone menu is a sheet of big numbered links; on phones the browser bar takes the colour of the section under it (`theme-color`, updated in `main.js`); buttons scale on press; the games give a short vibration on key moments where the device supports it (never with reduced motion).
- Do not replace `assets/img/echolook-demo.mp4` with an animated GIF/WebP or autoplay it. The poster plus click-to-play MP4 and `preload="none"` avoid severe main-thread blocking measured in Lighthouse. The poster is a frame of that video showing the product UI.
- The experience counter (`#xp`) start date is hard-coded as July 1, 2024 in `main.js`; keep the visible HTML fallback valid because crawlers may not run JavaScript.
- Professional-impact figures are intentionally anonymized. Keep the validation improvement approximate (`~8h`, `~1h`, `~87%`) and do not add proprietary architecture details beyond what the owner has approved on the page.
- Photos of people come from the owner (hackathon photos) or from the projects' own repositories. Captions describe the scene and never name individuals.
- There is no CV file in the repository. Do not add a Download CV link until a real asset or verified external URL is available.

## Visual Verification

- Check both themes. Check at least 1440px desktop and 390px mobile, plus one short laptop viewport (about 1366x650) for the hero name and the stacked win cards. The mobile breakpoint is 960px; the win cards only stack from 1100px up, and the game HUDs switch to their compact layout below 700px.
- Verify keyboard focus, Escape-to-close for the mobile menu and for both game dialogs, project accordions, both games end to end (placing the four steps and shipping the first feature by hand, buying bots, the conductor and the loom, the self-build bloom and the finale in the DEUS game; kick-off, click a player, a goal with its replay and full time in the CINFO game), the palletizer (planner switch and heavy package), reduced-motion behavior, the EchoLook poster/video, and all external project links.
