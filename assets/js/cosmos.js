/* Hero backdrop: a sunrise seen from orbit. A quiet starfield and the curve
   of a navy planet. It opens at night with only a faint line on the rim; the
   first light runs along the atmosphere from the point behind the portrait,
   then the sun breaks over the edge right behind him: a small hard core, a
   flare that stretches along the horizon and a glow that backlights the
   portrait. After that it settles and barely breathes. It has a night and a
   day palette, picked from the page theme. It runs only while the hero is on
   screen and the tab is visible, draws the settled frame under reduced
   motion, and never follows the cursor. */
(() => {
    'use strict';
    const canvas = document.getElementById('cosmos');
    const anchor = document.getElementById('hero-me');
    if (!canvas || !anchor) return;
    const ctx = canvas.getContext('2d');
    /* the atmosphere is drawn on its own layer so it can fade along the curve */
    const layer = document.createElement('canvas');
    const lctx = layer.getContext('2d');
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
    const planet = { x: 0, y: 0, r: 1, sun: 0, me: 0, top: 0 };
    /* rgb triplets: glow is the atmosphere, hot the brightest light, sky the
       colour the sky takes above the horizon once the sun is up */
    const PALETTES = {
        dark: { star: '#e6ebff', starA: 1, glow: '110,140,255', hot: '240,244,255', sky: '64,96,220', sunA: '244,247,255', sunB: '196,210,255', sunC: '120,148,255', near: '34,56,140', mid: '#0a1130', far: '#05070f', haze: 0.55, add: true },
        light: { star: '#1e3a8a', starA: 0.55, glow: '72,104,214', hot: '255,255,255', sky: '72,104,214', sunA: '255,255,255', sunB: '236,241,255', sunC: '120,146,232', near: '64,96,200', mid: '#15245c', far: '#0c1533', haze: 0.32, add: false },
        /* on phones the text sits on the planet, so by day it is a pale disc with a navy rim */
        lightSoft: { star: '#1e3a8a', starA: 0.55, glow: '72,104,214', hot: '30,58,138', sky: '72,104,214', sunA: '255,255,255', sunB: '236,241,255', sunC: '120,146,232', near: '196,208,236', mid: '#e3e8f3', far: '#eceff6', haze: 0.22, add: false },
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
        canvas.width = layer.width = Math.round(W * dpr);
        canvas.height = layer.height = Math.round(H * dpr);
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
        planet.me = me.height;
        planet.top = me.top - box.top;
    };

    const clamp = (v) => Math.min(1, Math.max(0, v));
    const ease = (v) => 1 - (1 - clamp(v)) ** 3;
    /* the timeline, in seconds: first light, then the sun breaks once the
       portrait has risen (about 1.8 s in), then it settles */
    const LIGHT = [0.3, 1.9];
    const BREAK = 0.9;
    const RISE = [0.9, 4.2];

    const draw = (time) => {
        const P = Q === PALETTES.light && W <= 960 ? PALETTES.lightSoft : Q;
        const t = reduced ? 99 : (time - t0) / 1000;
        const first = ease((t - LIGHT[0]) / (LIGHT[1] - LIGHT[0]));
        const up = ease((t - BREAK) / 1.8);
        const c = clamp((t - RISE[0]) / (RISE[1] - RISE[0]));
        /* slow off the horizon, slow into place */
        const climb = reduced ? 1 : c * c * c * (c * (c * 6 - 15) + 10);
        /* a short burst as the sun clears the edge, gone after about a second */
        const burst = reduced ? 0 : clamp((t - BREAK) / 0.18) * (1 - ease((t - BREAK - 0.18) / 1.1));
        const breathe = reduced ? 1 : 1 + 0.05 * Math.sin(t * 0.7) * up;
        const lit = (0.22 + 0.78 * first) * breathe;
        const wide = W > 960;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);

        const sx = planet.x + Math.cos(planet.sun) * planet.r;
        const sy = planet.y + Math.sin(planet.sun) * planet.r;

        /* Stars, quieter around the sun as it comes up */
        const calm = W * (0.3 + 0.12 * up);
        for (const s of stars) {
            const fade = Math.min(1, Math.hypot(s.x * W - sx, s.y * H - sy) / calm);
            ctx.globalAlpha = P.starA * s.a * fade * (1 - 0.35 * up * (1 - Math.min(1, (sy - s.y * H) / (H * 0.8)))) * (s.tw && !reduced ? 0.55 + 0.45 * Math.sin(t * 0.9 + s.p) : 1);
            ctx.fillStyle = P.star;
            ctx.fillRect(s.x * W, s.y * H, s.s, s.s);
        }
        ctx.globalAlpha = 1;

        /* Sky above the rim: the haze around the sun point, and once the sun is
           up a low band of daylight along the horizon */
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, W, H);
        ctx.arc(planet.x, planet.y, planet.r, 0, Math.PI * 2, true);
        ctx.clip('evenodd');
        const haze = ctx.createRadialGradient(sx, sy, 0, sx, sy, W * (0.5 + 0.15 * up));
        haze.addColorStop(0, `rgba(${P.glow},${P.haze * lit})`);
        haze.addColorStop(0.18, `rgba(${P.glow},${0.4 * P.haze * lit})`);
        haze.addColorStop(0.55, `rgba(${P.glow},${0.09 * P.haze * lit})`);
        haze.addColorStop(1, `rgba(${P.glow},0)`);
        ctx.fillStyle = haze;
        ctx.fillRect(0, 0, W, H);
        if (up > 0) {
            const band = ctx.createRadialGradient(planet.x, planet.y, planet.r, planet.x, planet.y, planet.r + H * (wide ? 0.42 : 0.3));
            band.addColorStop(0, `rgba(${P.sky},${0.6 * up * P.haze})`);
            band.addColorStop(0.3, `rgba(${P.sky},${0.22 * up * P.haze})`);
            band.addColorStop(1, `rgba(${P.sky},0)`);
            ctx.fillStyle = band;
            ctx.fillRect(0, 0, W, H);
        }
        /* the glow that backlights the portrait */
        const hy = planet.top + planet.me * 0.42;
        const aura = ctx.createRadialGradient(sx, hy, 0, sx, hy, planet.me * 0.75);
        aura.addColorStop(0, `rgba(${P.glow},${0.3 * up * P.haze})`);
        aura.addColorStop(0.6, `rgba(${P.glow},${0.1 * up * P.haze})`);
        aura.addColorStop(1, `rgba(${P.glow},0)`);
        ctx.fillStyle = aura;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();

        /* The sun climbs out from behind the rim and settles behind his head,
           so he stands in front of it. The planet is drawn next and cuts it
           like a horizon while it rises. */
        {
            const R = planet.me * (wide ? 0.34 : 0.38);
            const headY = planet.top + planet.me * 0.36;
            const uy = sy + R * 1.1 + (headY - sy - R * 1.1) * climb;
            const outer = ctx.createRadialGradient(sx, uy, R * 0.9, sx, uy, R * 2.6);
            outer.addColorStop(0, `rgba(${P.glow},${0.32 * climb})`);
            outer.addColorStop(0.4, `rgba(${P.glow},${0.1 * climb})`);
            outer.addColorStop(1, `rgba(${P.glow},0)`);
            ctx.fillStyle = outer;
            ctx.fillRect(sx - R * 2.6, uy - R * 2.6, R * 5.2, R * 5.2);
            const disc = ctx.createRadialGradient(sx, uy - R * 0.25, 0, sx, uy, R);
            disc.addColorStop(0, `rgba(${P.sunA},0.98)`);
            disc.addColorStop(0.75, `rgba(${P.sunB},0.92)`);
            disc.addColorStop(0.96, `rgba(${P.sunC},0.85)`);
            disc.addColorStop(1, `rgba(${P.sunC},0)`);
            ctx.globalAlpha = clamp(climb * 3);
            ctx.fillStyle = disc;
            ctx.beginPath();
            ctx.arc(sx, uy, R, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
        }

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

        /* The atmosphere: a thin bright line on the rim with a soft layer
           above it. It lights up from the sun point outwards. */
        const thick = (wide ? 22 : 16) * (0.5 + 0.5 * first + 0.3 * burst) + (wide ? 46 : 30) * up;
        lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        lctx.globalCompositeOperation = 'source-over';
        lctx.clearRect(0, 0, W, H);
        const ring = lctx.createRadialGradient(planet.x, planet.y, planet.r - 1.5, planet.x, planet.y, planet.r + thick);
        const k = 1.5 / (thick + 1.5);
        ring.addColorStop(0, `rgba(${P.hot},0)`);
        ring.addColorStop(k, `rgba(${P.hot},0.95)`);
        ring.addColorStop(k + 0.04, `rgba(${P.glow},${0.55 + 0.25 * up})`);
        ring.addColorStop(0.3, `rgba(${P.glow},${0.18 + 0.22 * up})`);
        ring.addColorStop(0.65, `rgba(${P.sky},${0.06 + 0.1 * up})`);
        ring.addColorStop(1, `rgba(${P.glow},0)`);
        lctx.fillStyle = ring;
        lctx.fillRect(0, 0, W, H);
        lctx.globalCompositeOperation = 'destination-in';
        const reach = W * (0.08 + 0.72 * first + 0.5 * up);
        const mask = lctx.createRadialGradient(sx, sy, 0, sx, sy, reach);
        mask.addColorStop(0, `rgba(0,0,0,${0.35 + 0.65 * first})`);
        mask.addColorStop(0.3, `rgba(0,0,0,${0.5 * first})`);
        mask.addColorStop(1, 'rgba(0,0,0,0)');
        lctx.fillStyle = mask;
        lctx.fillRect(0, 0, W, H);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = breathe > 1 ? 1 : breathe;
        ctx.drawImage(layer, 0, 0);
        ctx.globalAlpha = 1;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        /* The sun itself, on the edge behind him: a hard core, a flare that
           stretches along the horizon, and a burst as it clears the edge */
        if (P.add) ctx.globalCompositeOperation = 'lighter';
        const glowR = (wide ? 110 : 80) * (0.55 + 0.45 * first + 0.6 * burst);
        const core = ctx.createRadialGradient(sx, sy, 0, sx, sy, glowR);
        core.addColorStop(0, `rgba(${P.hot},${Math.min(1, (0.85 + 0.15 * up) * lit)})`);
        core.addColorStop(0.08, `rgba(${P.hot},${0.6 * lit})`);
        core.addColorStop(0.35, `rgba(${P.glow},${0.3 * lit})`);
        core.addColorStop(1, `rgba(${P.glow},0)`);
        ctx.fillStyle = core;
        ctx.fillRect(sx - glowR, sy - glowR, glowR * 2, glowR * 2);
        const flare = (0.55 * up + 0.6 * burst);
        if (flare > 0.01) {
            const len = W * (0.28 + 0.3 * up + 0.2 * burst);
            const streak = ctx.createRadialGradient(0, 0, 0, 0, 0, 10);
            streak.addColorStop(0, `rgba(${P.hot},${Math.min(1, 0.95 * flare)})`);
            streak.addColorStop(0.12, `rgba(${P.hot},${0.5 * flare})`);
            streak.addColorStop(0.4, `rgba(${P.glow},${0.25 * flare})`);
            streak.addColorStop(1, `rgba(${P.glow},0)`);
            ctx.save();
            ctx.translate(sx, sy);
            ctx.rotate(planet.sun + Math.PI / 2);
            ctx.scale(len / 10, (wide ? 5 : 4) / 10);
            ctx.fillStyle = streak;
            ctx.beginPath();
            ctx.arc(0, 0, 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
        ctx.globalCompositeOperation = 'source-over';
    };

    /* once the sun has settled only the slow breathing is left, so every
       other frame is enough */
    let odd = false;
    const loop = (time) => {
        odd = !odd;
        if (odd || time - t0 < 5000) draw(time);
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
