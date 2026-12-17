/* A two-plane orrery at sunrise. The portrait sits between the sun and the
   near edge of the orbit; both rise together on arrival, then only the small
   satellite moves. */
(() => {
    'use strict';
    const sky = document.getElementById('cosmos');
    const orbit = document.getElementById('orbit');
    const portrait = document.getElementById('hero-me');
    if (!sky || !orbit || !portrait) return;

    const background = sky.getContext('2d');
    const foreground = orbit.getContext('2d');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const phone = matchMedia('(max-width: 700px)');
    const circle = Math.PI * 2;
    let visible = false;
    let frame = 0;
    let axis, horizon, radius, width, height, accent, paper;
    let last = 0;

    function disc(ctx, x, y, r, color) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, circle);
        ctx.fill();
    }

    /* Dawn: the sun is the disc behind the portrait. It rises from below the
       horizon with the portrait, the sky lightens around it and the stars fade.
       Stars and the sun are printed once into their own layers, so each frame
       of the rise only moves pictures and paints a few gradients. */
    const stars = document.createElement('canvas');
    const sun = document.createElement('canvas');
    const RISE = 3400;
    let riseStart = 0;
    let rise = 0;
    let sunSize = 0;
    let day = false;
    const ease = (t) => 1 - (1 - t) ** 3;
    const dawn = (t) => t * t * (3 - 2 * t);

    function printLayers(dpr) {
        let seed = 26;
        const random = () => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 4294967296;
        };
        stars.width = Math.round(width * dpr);
        stars.height = Math.round(height * dpr);
        let ctx = stars.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = paper;
        for (let i = 0; i < width * height / 4200; i++) {
            ctx.globalAlpha = .2 + random() * .38;
            const size = .5 + random() * 1.2;
            ctx.fillRect(random() * width, random() * height, size, size);
        }
        sunSize = Math.ceil(radius * 1.09 + 12) * 2;
        sun.width = sun.height = Math.round(sunSize * dpr);
        ctx = sun.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.translate(sunSize / 2, sunSize / 2);
        const dial = radius * 1.09;
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1;
        ctx.globalAlpha = .55;
        ctx.beginPath();
        for (let i = 0; i < 180; i++) {
            ctx.rotate(circle / 180);
            ctx.moveTo(0, dial);
            ctx.lineTo(0, dial + (i % 5 === 0 ? 8 : 2));
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
        /* Dense blue ink, a lit limb and a coarse half-tone at the terminator. */
        const sea = ctx.createLinearGradient(-radius, -radius, radius * .6, radius);
        sea.addColorStop(0, day ? '#dce4ff' : '#9cb2ff');
        sea.addColorStop(.28, day ? '#b5c5fc' : '#4264c7');
        sea.addColorStop(.64, day ? '#8ea6ff' : '#233f96');
        sea.addColorStop(1, day ? '#233f96' : '#0f1631');
        disc(ctx, 0, 0, radius, sea);
        ctx.clip();
        ctx.fillStyle = '#070b19';
        ctx.globalAlpha = day ? .33 : .63;
        ctx.rotate(-.33);
        const pitch = Math.max(3, radius / 58);
        ctx.beginPath();
        for (let y = -radius; y < radius; y += pitch) {
            for (let x = -radius; x < radius; x += pitch) {
                const r = pitch * (.11 + .43 * (y / radius + 1) / 2 + random() * .045);
                ctx.moveTo(x + r, y);
                ctx.arc(x, y, r, 0, circle);
            }
        }
        ctx.fill();
    }

    /* How far below its resting place the sun and the portrait are. */
    const drop = () => (1 - ease(rise)) * portrait.offsetHeight * .5;

    function printSky() {
        const ctx = background;
        const light = dawn(rise);
        ctx.clearRect(0, 0, width, height);
        /* the sky lightens from the horizon up */
        const sky = ctx.createLinearGradient(0, 0, 0, height);
        if (day) {
            sky.addColorStop(0, 'rgba(255,255,255,0)');
            sky.addColorStop(1, `rgba(214,224,255,${.55 * light})`);
        } else {
            sky.addColorStop(0, 'rgba(7,11,25,0)');
            sky.addColorStop(.55, `rgba(35,63,150,${.32 * light})`);
            sky.addColorStop(1, `rgba(126,150,232,${.42 * light})`);
        }
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, width, height);
        ctx.globalAlpha = 1 - (day ? .5 : .78) * light;
        ctx.drawImage(stars, 0, 0, width, height);
        ctx.globalAlpha = 1;

        const sx = axis;
        const sy = horizon - radius * .53 + drop();
        /* first light along the horizon, a breath warmer at the centre */
        const band = ctx.createRadialGradient(sx, height, 0, sx, height, Math.max(width * .55, radius * 2.4));
        band.addColorStop(0, `rgba(255,236,220,${(day ? .5 : .28) * light})`);
        band.addColorStop(.25, `rgba(205,216,255,${(day ? .42 : .24) * light})`);
        band.addColorStop(1, 'rgba(205,216,255,0)');
        ctx.fillStyle = band;
        ctx.fillRect(0, 0, width, height);

        /* rays and a halo around the sun */
        ctx.save();
        ctx.translate(sx, sy);
        ctx.lineWidth = 1;
        for (let i = 0; i < 64; i++) {
            const a = (i / 64) * circle;
            const reach = radius * (1.22 + (.55 + .45 * Math.sin(i * 7.3)) * 1.35 * light);
            const ray = ctx.createLinearGradient(Math.cos(a) * radius * 1.12, Math.sin(a) * radius * 1.12, Math.cos(a) * reach, Math.sin(a) * reach);
            ray.addColorStop(0, day ? `rgba(35,63,150,${.3 * light})` : `rgba(226,232,255,${.36 * light})`);
            ray.addColorStop(1, 'rgba(226,232,255,0)');
            ctx.strokeStyle = ray;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * radius * 1.12, Math.sin(a) * radius * 1.12);
            ctx.lineTo(Math.cos(a) * reach, Math.sin(a) * reach);
            ctx.stroke();
        }
        const halo = ctx.createRadialGradient(0, 0, radius * .85, 0, 0, radius * 2.3);
        halo.addColorStop(0, day ? `rgba(142,166,255,${.38 * light})` : `rgba(226,232,255,${.34 * light})`);
        halo.addColorStop(1, 'rgba(226,232,255,0)');
        ctx.fillStyle = halo;
        ctx.fillRect(-radius * 2.3, -radius * 2.3, radius * 4.6, radius * 4.6);
        ctx.drawImage(sun, -sunSize / 2, -sunSize / 2, sunSize, sunSize);
        /* a bright limb, like the edge of the sun just over the horizon */
        ctx.save();
        ctx.shadowColor = day ? 'rgba(35,63,150,.5)' : 'rgba(226,232,255,.9)';
        ctx.shadowBlur = radius * .12 * light;
        ctx.strokeStyle = day ? `rgba(35,63,150,${.55 * light})` : `rgba(242,244,248,${.8 * light})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 1.012, 0, circle);
        ctx.stroke();
        ctx.restore();
        /* the face of the sun catches the light as it clears the horizon */
        ctx.globalCompositeOperation = 'screen';
        const glow = ctx.createRadialGradient(-radius * .25, -radius * .45, 0, 0, 0, radius);
        glow.addColorStop(0, `rgba(255,255,255,${.55 * light})`);
        glow.addColorStop(.6, `rgba(190,205,255,${.18 * light})`);
        glow.addColorStop(1, 'rgba(190,205,255,0)');
        disc(ctx, 0, 0, radius, glow);
        ctx.restore();

        /* Back of the orbit. */
        ctx.save();
        ctx.translate(axis, horizon);
        ctx.rotate(-.24);
        ctx.strokeStyle = paper;
        ctx.globalAlpha = .46;
        ctx.beginPath();
        ctx.ellipse(0, 0, radius * (phone.matches ? 1.31 : 1.27), radius * .39, 0, Math.PI, circle);
        ctx.stroke();
        ctx.restore();
    }

    function drawNear(time) {
        const ctx = foreground;
        ctx.clearRect(0, 0, width, height);
        ctx.save();
        ctx.translate(axis, horizon);
        ctx.rotate(-.24);
        const a = radius * (phone.matches ? 1.31 : 1.27);
        const b = radius * .39;
        ctx.lineWidth = 1.35;
        ctx.strokeStyle = accent;
        ctx.beginPath();
        ctx.ellipse(0, 0, a, b, 0, 0, Math.PI);
        ctx.stroke();
        ctx.globalAlpha = .45;
        ctx.lineWidth = .7;
        ctx.beginPath();
        ctx.ellipse(0, 0, a, b + 5, 0, .45, 2.85);
        ctx.stroke();
        ctx.globalAlpha = 1;
        const angle = 2.56 + (motion.matches ? 0 : .19 * Math.sin(time * .00035));
        const x = a * Math.cos(angle);
        const y = b * Math.sin(angle);
        const size = radius * .065;
        const silver = ctx.createRadialGradient(x + .35 * size, y - .55 * size, 0, x, y, size);
        silver.addColorStop(0, '#fff');
        silver.addColorStop(.45, '#c3c9d4');
        silver.addColorStop(.85, '#233f96');
        silver.addColorStop(1, '#0c1533');
        disc(ctx, x, y, size, silver);
        disc(ctx, a * .91, b * Math.sqrt(1 - .91 ** 2), 3.2, paper);
        ctx.restore();
    }

    function layout() {
        const style = getComputedStyle(document.documentElement);
        paper = style.getPropertyValue('--paper');
        accent = style.getPropertyValue('--acc-ink');
        width = sky.clientWidth;
        height = sky.clientHeight;
        const dpr = Math.min(2, devicePixelRatio || 1);
        for (const ctx of [background, foreground]) {
            ctx.canvas.width = Math.round(width * dpr);
            ctx.canvas.height = Math.round(height * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        axis = portrait.offsetLeft;
        const h = portrait.offsetHeight;
        horizon = portrait.offsetTop + h * .69;
        radius = h * (phone.matches ? .416 : .46);
        if (!radius) return;
        day = getComputedStyle(document.documentElement).colorScheme === 'light';
        printLayers(dpr);
        if (rise < 1 && !motion.matches) portrait.style.translate = `0 ${drop().toFixed(1)}px`;
        printSky();
        drawNear(performance.now());
    }

    function step(time) {
        if (rise >= 1 || !portrait.classList.contains('ok')) return;
        if (!riseStart) riseStart = time;
        rise = Math.min(1, (time - riseStart) / RISE);
        portrait.style.translate = `0 ${drop().toFixed(1)}px`;
        printSky();
    }
    function tick(time) {
        if (rise < 1) step(time);
        if (time - last >= 1000 / 24) {
            drawNear(time);
            last = time;
        }
        frame = requestAnimationFrame(tick);
    }
    function sync() {
        cancelAnimationFrame(frame);
        if (motion.matches) {
            rise = 1;
            portrait.style.translate = '';
            printSky();
            drawNear(0);
        }
        else if (visible && !document.hidden) frame = requestAnimationFrame(tick);
    }
    layout();
    const observer = new ResizeObserver(layout);
    observer.observe(sky);
    observer.observe(portrait);
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(sky);
    document.addEventListener('themechange', layout);
    document.addEventListener('visibilitychange', sync);
    motion.addEventListener('change', sync);
})();
