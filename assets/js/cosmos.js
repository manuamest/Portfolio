/* Hero backdrop: an orbital sunrise. A quiet starfield and the curve of a
   dark planet whose rim catches the light just behind the portrait, as if
   the picture was taken from orbit. The light rises once on load and then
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
        const horizon = me.top - box.top + me.height * (wide ? 0.56 : 0.66);
        planet.r = Math.max(W, H) * (wide ? 1.5 : 2.4);
        planet.x = wide ? sunX - W * 0.12 : sunX;
        /* place the centre so the rim passes through the sun point */
        const dx = sunX - planet.x;
        planet.y = horizon + Math.sqrt(planet.r * planet.r - dx * dx);
        planet.sun = Math.atan2(horizon - planet.y, dx);
    };

    const draw = (time) => {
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
            ctx.globalAlpha = s.a * fade * (s.tw && !reduced ? 0.55 + 0.45 * Math.sin(t * 0.9 + s.p) : 1);
            ctx.fillStyle = '#f1efe7';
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
        haze.addColorStop(0, `rgba(255,120,80,${0.55 * lit})`);
        haze.addColorStop(0.18, `rgba(255,74,46,${0.22 * lit})`);
        haze.addColorStop(0.55, `rgba(255,74,46,${0.05 * lit})`);
        haze.addColorStop(1, 'rgba(255,74,46,0)');
        ctx.fillStyle = haze;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();

        /* The planet's night side, a touch warmer near the rim */
        ctx.save();
        ctx.beginPath();
        ctx.arc(planet.x, planet.y, planet.r, 0, Math.PI * 2);
        ctx.clip();
        const body = ctx.createRadialGradient(sx, sy, 0, sx, sy, planet.r * 0.5);
        body.addColorStop(0, `rgba(60,22,16,${0.9 * lit})`);
        body.addColorStop(0.12, 'rgba(14,9,10,1)');
        body.addColorStop(1, '#040509');
        ctx.fillStyle = body;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();

        /* The rim light: brightest behind the portrait, fading along the curve */
        const span = 0.9;
        for (const [width, alpha] of [[14, 0.08], [6, 0.22], [2.2, 0.9]]) {
            const rim = ctx.createRadialGradient(sx, sy, 0, sx, sy, W * 0.55);
            rim.addColorStop(0, `rgba(255,236,224,${alpha * lit})`);
            rim.addColorStop(0.25, `rgba(255,96,64,${alpha * 0.8 * lit})`);
            rim.addColorStop(1, 'rgba(255,74,46,0)');
            ctx.strokeStyle = rim;
            ctx.lineWidth = width;
            ctx.beginPath();
            ctx.arc(planet.x, planet.y, planet.r, planet.sun - span, planet.sun + span);
            ctx.stroke();
        }

        /* The point where the light breaks over the edge */
        ctx.globalCompositeOperation = 'lighter';
        const core = ctx.createRadialGradient(sx, sy, 0, sx, sy, 90);
        core.addColorStop(0, `rgba(255,240,230,${0.8 * lit})`);
        core.addColorStop(0.3, `rgba(255,110,80,${0.35 * lit})`);
        core.addColorStop(1, 'rgba(255,74,46,0)');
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
    addEventListener('load', () => { place(); if (reduced) draw(0); });
    if (reduced) draw(0);
})();
