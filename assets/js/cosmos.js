/* Hero backdrop: a starfield and a slowly turning spiral galaxy that sits
   behind the portrait, with three small satellites in orbit, one per
   hackathon win. It runs only while the hero is on screen and the tab is
   visible, draws one static frame under reduced motion, and never follows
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
    const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;

    const ARMS = 3;
    const TILT = 0.44;
    const LEAN = -0.32;
    const WINS = ['HackSpain 26', 'HackUPC 25', 'HackUDC 25'];
    const stars = Array.from({ length: 240 }, () => ({ x: rnd(), y: rnd(), s: 0.6 + rnd() * 1.5, p: rnd() * 6.28, f: 0.6 + rnd() * 1.6 }));
    const dust = Array.from({ length: 2600 }, (_, i) => {
        const r = 0.05 + Math.pow(rnd(), 0.8) * 0.95;
        const spread = 0.1 + r * 0.17;
        return {
            r,
            a: (i % ARMS) * (6.2832 / ARMS) + r * 3.5 + gauss() * spread,
            s: rnd() < 0.06 ? 2.6 : 0.8 + rnd() * 1.3,
            c: r < 0.24 ? '#ffe2b0' : rnd() < 0.2 ? '#ff8a6b' : rnd() < 0.55 ? '#9db7ff' : '#f1efe7',
            o: 0.35 + rnd() * 0.6,
        };
    });

    const cloud = (rgb) => {
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const g = c.getContext('2d');
        const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        grad.addColorStop(0, `rgba(${rgb},.5)`);
        grad.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = grad;
        g.fillRect(0, 0, 64, 64);
        return c;
    };
    const COOL = cloud('70,105,255');
    const WARM = cloud('255,110,70');
    const clouds = Array.from({ length: 420 }, (_, i) => {
        const r = 0.08 + Math.pow(rnd(), 0.85) * 0.9;
        return { r, a: (i % ARMS) * (6.2832 / ARMS) + r * 3.5 + gauss() * 0.2, s: 0.05 + rnd() * 0.09, img: r < 0.3 || rnd() < 0.12 ? WARM : COOL, o: 0.12 + rnd() * 0.2 };
    });

    let W = 0;
    let H = 0;
    let dpr = 1;
    let cx = 0;
    let cy = 0;
    let R = 0;
    let orbit = 1;
    let safe = 0;
    let raf = 0;
    let visible = true;
    let t0 = performance.now();

    const place = () => {
        const box = canvas.getBoundingClientRect();
        const me = anchor.getBoundingClientRect();
        dpr = Math.min(1.5, devicePixelRatio || 1);
        W = Math.max(1, box.width);
        H = Math.max(1, box.height);
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        cx = me.left - box.left + me.width / 2;
        cy = me.top - box.top + me.height * 0.4;
        R = Math.max(me.width * 1.04, Math.min(W, H) * 0.5);
        orbit = (me.width * 0.78) / R;
        safe = me.left - box.left - 30;
    };

    const draw = (time) => {
        const t = reduced ? 0 : (time - t0) / 1000;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);

        for (const s of stars) {
            ctx.globalAlpha = reduced ? 0.6 : 0.3 + 0.4 * (0.5 + 0.5 * Math.sin(t * s.f + s.p));
            ctx.fillStyle = '#f1efe7';
            ctx.fillRect(s.x * W, s.y * H, s.s, s.s);
        }

        const haze = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 1.25);
        haze.addColorStop(0, 'rgba(38,71,242,.5)');
        haze.addColorStop(0.5, 'rgba(38,71,242,.16)');
        haze.addColorStop(1, 'rgba(38,71,242,0)');
        ctx.globalAlpha = 1;
        ctx.fillStyle = haze;
        ctx.fillRect(cx - R * 1.3, cy - R * 1.3, R * 2.6, R * 2.6);

        const cl = Math.cos(LEAN);
        const sl = Math.sin(LEAN);
        const at = (r, a) => {
            const x = Math.cos(a) * r * R;
            const y = Math.sin(a) * r * R * TILT;
            return [cx + x * cl - y * sl, cy + x * sl + y * cl];
        };
        const turn = t * 0.05;
        ctx.globalCompositeOperation = 'lighter';
        for (const c of clouds) {
            const [x, y] = at(c.r, c.a + turn);
            const size = c.s * R;
            ctx.globalAlpha = c.o * (1 - c.r * 0.5);
            ctx.drawImage(c.img, x - size / 2, y - size * TILT * 0.8, size, size * TILT * 1.6);
        }
        for (const d of dust) {
            const [x, y] = at(d.r, d.a + turn);
            ctx.globalAlpha = d.o * (1 - d.r * 0.42);
            ctx.fillStyle = d.c;
            ctx.fillRect(x, y, d.s, d.s);
        }
        const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.34);
        core.addColorStop(0, 'rgba(255,214,150,.75)');
        core.addColorStop(0.3, 'rgba(255,74,46,.32)');
        core.addColorStop(1, 'rgba(255,74,46,0)');
        ctx.globalAlpha = 1;
        ctx.fillStyle = core;
        ctx.fillRect(cx - R * 0.4, cy - R * 0.4, R * 0.8, R * 0.8);
        ctx.globalCompositeOperation = 'source-over';

        /* One satellite per win, on a shared orbit just outside the arms. */
        if (W >= 960) {
            ctx.strokeStyle = 'rgba(241,239,231,.18)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let i = 0; i <= 72; i++) {
                const [x, y] = at(orbit, (i / 72) * 6.2832);
                if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.stroke();
            ctx.font = '500 12px "JetBrains Mono", ui-monospace, monospace';
            ctx.textBaseline = 'middle';
            WINS.forEach((label, i) => {
                const [x, y] = at(orbit, i * 2.0944 + 0.5 + t * 0.09);
                ctx.fillStyle = '#ffc43d';
                ctx.beginPath();
                ctx.arc(x, y, 4.5, 0, 6.2832);
                ctx.fill();
                if (x < safe) return;
                /* Labels stay on the portrait's side so they never run under the copy. */
                ctx.globalAlpha = Math.min(0.9, (x - safe) / 40);
                ctx.textAlign = 'left';
                ctx.fillStyle = '#f1efe7';
                ctx.fillText(label, x + 12, y);
                ctx.globalAlpha = 1;
            });
        }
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
