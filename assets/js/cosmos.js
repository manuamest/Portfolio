/* Hero backdrop: a sunrise seen from orbit. It opens at night: stars, the
   dark curve of a navy planet and the portrait in shadow. Then the sun climbs
   over the rim behind the portrait, the light runs along the curve, the sky
   pales from the horizon up, the stars go out and the portrait is lit. It has
   a night palette and a day palette, picked from the page theme, and once
   the sun is up it barely breathes. It runs only while the hero is on screen and the tab is
   visible, draws one still frame under reduced motion, and never follows
   the cursor. */
(() => {
    'use strict';
    const canvas = document.getElementById('cosmos');
    const anchor = document.getElementById('hero-me');
    if (!canvas || !anchor) return;
    const ctx = canvas.getContext('2d');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

    let seed = 26;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const stars = Array.from({ length: 260 }, () => ({
        x: rnd(), y: rnd(), s: rnd() < 0.06 ? 1.7 : 0.6 + rnd() * 0.8, a: 0.15 + rnd() * 0.5, p: rnd() * 6.28, tw: rnd() < 0.15,
    }));

    let W = 0;
    let H = 0;
    let dpr = 1;
    let raf = 0;
    let visible = true;
    let t0 = performance.now();
    const planet = { x: 0, y: 0, r: 1, sun: 0, size: 100 };
    const face = anchor.querySelector('img');
    const DAWN = 4.2;
    /* rgb triplets: glow is the atmosphere, hot the brightest light */
    const PALETTES = {
        dark: { star: '#e6ebff', starA: 1, glow: '110,140,255', hot: '235,241,255', near: '34,56,140', mid: '#0a1130', far: '#05070f', haze: 0.55, add: true },
        light: { star: '#1e3a8a', starA: 0.55, glow: '72,104,214', hot: '255,255,255', near: '64,96,200', mid: '#15245c', far: '#0c1533', haze: 0.32, add: false },
        /* on phones the text sits on the planet, so by day it is a pale disc with a navy rim */
        lightSoft: { star: '#1e3a8a', starA: 0.55, glow: '72,104,214', hot: '30,58,138', near: '196,208,236', mid: '#e3e8f3', far: '#eceff6', haze: 0.22, add: false },
    };
    const theme = () => {
        const t = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
        return PALETTES[t] || PALETTES.dark;
    };
    let Q = theme();

    const place = () => {
        const box = canvas.getBoundingClientRect();
        const me = anchor.getBoundingClientRect();
        dpr = Math.min(1.5, devicePixelRatio || 1);
        W = Math.max(1, box.width);
        H = Math.max(1, box.height);
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        const wide = W > 960;
        const sunX = me.left - box.left + me.width * 0.5;
        let horizon = me.top - box.top + me.height * (wide ? 0.84 : 0.66);
        /* keep the rim below the buttons on wide but short screens */
        const cta = wide && document.querySelector('.hero-cta')?.getBoundingClientRect();
        planet.r = Math.max(W, H) * (wide ? 1.5 : 2.4);
        planet.x = wide ? sunX - W * 0.12 : sunX;
        /* place the centre so the rim passes through the sun point */
        const dx = sunX - planet.x;
        planet.y = horizon + Math.sqrt(planet.r * planet.r - dx * dx);
        if (cta) {
            const cx = cta.right - box.left;
            const rimY = planet.y - Math.sqrt(Math.max(0, planet.r * planet.r - (cx - planet.x) ** 2));
            const clear = cta.bottom - box.top + 24 - rimY;
            if (clear > 0) { horizon += clear; planet.y += clear; }
        }
        planet.sun = Math.atan2(horizon - planet.y, dx);
        planet.size = me.height;
    };

    const draw = (time) => {
        const P = Q === PALETTES.light && W <= 960 ? PALETTES.lightSoft : Q;
        const t = reduced ? 99 : (time - t0) / 1000;
        const k = reduced ? 1 : Math.min(1, Math.max(0, t - 0.25) / DAWN);
        const rise = 1 - (1 - k) ** 3;
        const dawn = k * k * (3 - 2 * k);
        const breathe = reduced ? 1 : 1 + 0.05 * Math.sin(t * 0.7) * dawn;
        const lit = (0.12 + 0.88 * rise) * breathe;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);

        const sx = planet.x + Math.cos(planet.sun) * planet.r;
        const sy = planet.y + Math.sin(planet.sun) * planet.r;
        /* the portrait comes out of the shadow as the light reaches it */
        if (face) face.style.filter = dawn >= 1 ? '' : `brightness(${(0.38 + 0.62 * dawn).toFixed(3)}) saturate(${(0.5 + 0.5 * dawn).toFixed(3)})`;

        /* the sky pales from the horizon up, with a breath of warmth low down */
        const sky = ctx.createLinearGradient(0, 0, 0, sy);
        sky.addColorStop(0, `rgba(${P.glow},0)`);
        sky.addColorStop(0.5, `rgba(${P.glow},${0.16 * dawn})`);
        sky.addColorStop(1, `rgba(${P.glow},${0.48 * dawn})`);
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, sy);
        const warm = ctx.createRadialGradient(sx, sy, 0, sx, sy, W * 0.5);
        warm.addColorStop(0, `rgba(255,232,214,${0.3 * dawn})`);
        warm.addColorStop(1, 'rgba(255,232,214,0)');
        ctx.fillStyle = warm;
        ctx.fillRect(0, 0, W, H);

        for (const s of stars) {
            const fade = Math.min(1, Math.hypot(s.x * W - sx, s.y * H - sy) / (W * 0.35));
            /* stars go out from the horizon up as the day comes */
            const day = 1 - 0.85 * dawn * Math.min(1, Math.max(0, 1 - (sy - s.y * H) / (H * 0.9)) + 0.25);
            ctx.globalAlpha = P.starA * s.a * fade * Math.max(0, day) * (s.tw && !reduced ? 0.55 + 0.45 * Math.sin(t * 0.9 + s.p) : 1);
            ctx.fillStyle = P.star;
            ctx.fillRect(s.x * W, s.y * H, s.s, s.s);
        }
        ctx.globalAlpha = 1;

        /* The sun climbs from behind the rim to just behind the portrait's head.
           The planet is drawn after it, so the rim cuts it like a horizon. */
        {
            const wide = W > 960;
            const climb = planet.size * (wide ? 0.52 : 0.46);
            /* it rises beside the head, where it can be seen: left of it on wide
               screens, past his shoulder on phones */
            const ux = sx + planet.size * (wide ? -0.5 : 0.4);
            const uy = sy + planet.size * 0.12 - climb * rise;
            const ur = planet.size * 0.13;
            const halo = ctx.createRadialGradient(ux, uy, ur * 0.6, ux, uy, ur * 5.5);
            halo.addColorStop(0, `rgba(${P.add ? P.hot : P.glow},${0.5 * rise})`);
            halo.addColorStop(0.3, `rgba(${P.glow},${0.28 * rise})`);
            halo.addColorStop(1, `rgba(${P.glow},0)`);
            ctx.fillStyle = halo;
            ctx.fillRect(ux - ur * 5.5, uy - ur * 5.5, ur * 11, ur * 11);
            const disc = ctx.createRadialGradient(ux, uy, 0, ux, uy, ur);
            disc.addColorStop(0, `rgba(255,255,255,${0.95 * rise})`);
            disc.addColorStop(0.75, `rgba(255,255,255,${0.9 * rise})`);
            disc.addColorStop(1, `rgba(255,255,255,0)`);
            ctx.fillStyle = disc;
            ctx.beginPath();
            ctx.arc(ux, uy, ur, 0, Math.PI * 2);
            ctx.fill();
        }

        /* Haze above the rim: only outside the planet */
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, W, H);
        ctx.arc(planet.x, planet.y, planet.r, 0, Math.PI * 2, true);
        ctx.clip('evenodd');
        const haze = ctx.createRadialGradient(sx, sy, 0, sx, sy, W * 0.62);
        haze.addColorStop(0, `rgba(${P.glow},${P.haze * lit})`);
        haze.addColorStop(0.18, `rgba(${P.glow},${0.4 * P.haze * lit})`);
        haze.addColorStop(0.55, `rgba(${P.glow},${0.09 * P.haze * lit})`);
        haze.addColorStop(1, `rgba(${P.glow},0)`);
        ctx.fillStyle = haze;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();

        /* The planet's night side, a touch lighter near the rim */
        ctx.save();
        ctx.beginPath();
        ctx.arc(planet.x, planet.y, planet.r, 0, Math.PI * 2);
        ctx.clip();
        const body = ctx.createRadialGradient(sx, sy, 0, sx, sy, planet.r * 0.5);
        body.addColorStop(0, `rgba(${P.near},${0.9 * lit})`);
        body.addColorStop(0.12, P.mid);
        body.addColorStop(1, P.far);
        ctx.fillStyle = body;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();

        /* The rim light: brightest behind the portrait, fading along the curve */
        const span = 0.12 + 0.78 * dawn;
        for (const [width, alpha] of [[14, 0.08], [6, 0.22], [2.2, 0.9]]) {
            const rim = ctx.createRadialGradient(sx, sy, 0, sx, sy, W * 0.55);
            rim.addColorStop(0, `rgba(${P.hot},${alpha * lit})`);
            rim.addColorStop(0.25, `rgba(${P.glow},${alpha * 0.8 * lit})`);
            rim.addColorStop(1, `rgba(${P.glow},0)`);
            ctx.strokeStyle = rim;
            ctx.lineWidth = width;
            ctx.beginPath();
            ctx.arc(planet.x, planet.y, planet.r, planet.sun - span, planet.sun + span);
            ctx.stroke();
        }

        /* The point where the light breaks over the edge */
        if (P.add) ctx.globalCompositeOperation = 'lighter';
        const core = ctx.createRadialGradient(sx, sy, 0, sx, sy, 90);
        core.addColorStop(0, `rgba(${P.hot},${0.8 * lit})`);
        core.addColorStop(0.3, `rgba(${P.glow},${0.35 * lit})`);
        core.addColorStop(1, `rgba(${P.glow},0)`);
        ctx.fillStyle = core;
        ctx.fillRect(sx - 90, sy - 90, 180, 180);
        /* a flat flare along the horizon as the sun clears it */
        ctx.save();
        ctx.translate(sx, sy);
        ctx.scale(6, 1);
        const flare = ctx.createRadialGradient(0, 0, 0, 0, 0, 60);
        flare.addColorStop(0, `rgba(${P.hot},${0.55 * rise})`);
        flare.addColorStop(1, `rgba(${P.glow},0)`);
        ctx.fillStyle = flare;
        ctx.fillRect(-60, -60, 120, 120);
        ctx.restore();
        ctx.globalCompositeOperation = 'source-over';
    };

    const loop = (time) => {
        draw(time);
        raf = requestAnimationFrame(loop);
    };
    const sync = () => {
        cancelAnimationFrame(raf);
        raf = 0;
        if (reduced) { draw(0); return; }
        if (visible && !document.hidden) raf = requestAnimationFrame(loop);
    };

    place();
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(canvas);
    document.addEventListener('visibilitychange', sync);
    addEventListener('resize', () => { place(); if (reduced || !raf) draw(performance.now()); });
    document.addEventListener('themechange', () => { Q = theme(); if (reduced || !raf) draw(performance.now()); });
    addEventListener('load', () => { place(); if (reduced) draw(0); });
    if (reduced) draw(0);
})();
