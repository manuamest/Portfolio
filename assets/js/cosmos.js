/* A two-plane orrery. The portrait sits between the printed planet and the
   near edge of the orbit. Only the small satellite moves after the entrance. */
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

    function printSky() {
        const ctx = background;
        ctx.clearRect(0, 0, width, height);
        let seed = 26;
        const random = () => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 4294967296;
        };
        ctx.save();
        ctx.fillStyle = paper;
        for (let i = 0; i < width * height / 4200; i++) {
            ctx.globalAlpha = .2 + random() * .38;
            const size = .5 + random() * 1.2;
            ctx.fillRect(random() * width, random() * height, size, size);
        }
        ctx.globalAlpha = 1;
        ctx.translate(axis, horizon - radius * .53);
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
        const day = getComputedStyle(document.documentElement).colorScheme === 'light';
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
        printSky();
        drawNear(performance.now());
    }

    function tick(time) {
        if (time - last >= 1000 / 24) {
            drawNear(time);
            last = time;
        }
        frame = requestAnimationFrame(tick);
    }
    function sync() {
        cancelAnimationFrame(frame);
        if (motion.matches) drawNear(0);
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
