/* Hero backdrop: an orbital sunrise. A quiet starfield and the curve of a
   navy planet whose atmosphere catches the light just behind the portrait,
   as if the picture was taken from orbit. It has a night palette and a day
   palette, picked from the page theme. The light rises once on load and then
   barely breathes. It runs only while the hero is on screen and the tab is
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
    const planet = { x: 0, y: 0, r: 1, sun: 0 };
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
    };

    const draw = (time) => {
        const P = Q === PALETTES.light && W <= 960 ? PALETTES.lightSoft : Q;
        const t = reduced ? 99 : (time - t0) / 1000;
        const rise = reduced ? 1 : 1 - (1 - Math.min(1, t / 2.6)) ** 3;
        const breathe = reduced ? 1 : 1 + 0.05 * Math.sin(t * 0.7);
        const lit = rise * breathe;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);

        const sx = planet.x + Math.cos(planet.sun) * planet.r;
        const sy = planet.y + Math.sin(planet.sun) * planet.r;

        for (const s of stars) {
            const fade = Math.min(1, Math.hypot(s.x * W - sx, s.y * H - sy) / (W * 0.35));
            ctx.globalAlpha = P.starA * s.a * fade * (s.tw && !reduced ? 0.55 + 0.45 * Math.sin(t * 0.9 + s.p) : 1);
            ctx.fillStyle = P.star;
            ctx.fillRect(s.x * W, s.y * H, s.s, s.s);
        }
        ctx.globalAlpha = 1;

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
        const span = 0.9;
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
