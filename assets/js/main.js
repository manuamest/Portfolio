{
    const root = document.documentElement;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

    /* Boot sequence: runs once per session, skipped for reduced motion. */
    if (root.classList.contains('booting')) {
        try { sessionStorage.setItem('booted', '1'); } catch { /* ignore */ }
        setTimeout(() => root.classList.add('booted'), 1250);
        setTimeout(() => root.classList.remove('booting', 'booted'), 2100);
    }

    /* Year and experience counter (start date: July 1, 2024). */
    const year = document.getElementById('year');
    if (year) year.textContent = String(new Date().getFullYear());
    const xp = document.getElementById('xp');
    if (xp) {
        const start = new Date(2024, 6, 1);
        const now = new Date();
        const months = Math.max(0, (now.getFullYear() - start.getFullYear()) * 12 + now.getMonth() - start.getMonth());
        const y = Math.floor(months / 12);
        xp.textContent = y > 0 ? `${y}+ ${y === 1 ? 'year' : 'years'}` : `${months} months`;
    }

    /* Mobile menu. */
    const menu = document.querySelector('.menu');
    const nav = document.getElementById('nav');
    const setMenu = (open) => {
        nav?.classList.toggle('open', open);
        menu?.setAttribute('aria-expanded', String(open));
        menu?.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    };
    menu?.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
    nav?.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && nav?.classList.contains('open')) { setMenu(false); menu?.focus(); }
    });

    /* Scroll progress and active nav link. */
    const bar = document.getElementById('progress');
    let ticking = false;
    const onScroll = () => {
        const max = document.documentElement.scrollHeight - innerHeight;
        if (bar) bar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
        ticking = false;
    };
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
    onScroll();

    const links = [...document.querySelectorAll('#nav a')];
    const sectionObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) links.forEach((l) => l.classList.toggle('active', l.getAttribute('href') === `#${entry.target.id}`));
        });
    }, { rootMargin: '-40% 0px -55%' });
    document.querySelectorAll('main section[id]').forEach((s) => sectionObserver.observe(s));

    /* Count-up numbers. */
    const countUp = (el) => {
        const to = Number(el.dataset.to);
        const prefix = el.dataset.prefix || '';
        const t0 = performance.now();
        const step = (t) => {
            const p = Math.min(1, (t - t0) / 1400);
            el.textContent = prefix + Math.round(to * (1 - (1 - p) ** 3));
            if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    };

    /* Decode effect for section titles. */
    const glyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+=<>';
    const scramble = (el) => {
        const text = el.textContent;
        el.setAttribute('aria-label', text);
        let frame = 0;
        const total = 26;
        const tick = () => {
            el.textContent = [...text].map((ch, i) => {
                if (ch === ' ' || i < (frame / total) * text.length) return ch;
                return glyphs[Math.floor(Math.random() * glyphs.length)];
            }).join('');
            frame += 1;
            if (frame <= total) requestAnimationFrame(tick);
            else el.textContent = text;
        };
        tick();
    };

    /* Reveal on scroll. */
    const revealObserver = new IntersectionObserver((entries, obs) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const el = entry.target;
            el.classList.add('in');
            if (!reduced) {
                el.querySelectorAll('.count').forEach(countUp);
                if (el.matches('[data-scramble]')) scramble(el);
            }
            obs.unobserve(el);
        });
    }, { threshold: 0.15, rootMargin: '0px 0px -40px' });
    document.querySelectorAll('.reveal, .bars, .big-three, [data-scramble]').forEach((el) => revealObserver.observe(el));

    /* Rotating claim. */
    const rotator = document.getElementById('rotator');
    if (rotator && !reduced) {
        const words = ['sees', 'reasons', 'ships', 'wins'];
        let i = 0;
        const type = (word, n = 0) => {
            rotator.textContent = word.slice(0, n);
            if (n < word.length) setTimeout(() => type(word, n + 1), 70);
            else setTimeout(erase, 1900);
        };
        const erase = () => {
            const w = rotator.textContent;
            if (w.length) { rotator.textContent = w.slice(0, -1); setTimeout(erase, 40); }
            else { i = (i + 1) % words.length; type(words[i]); }
        };
        setTimeout(erase, 2400);
    }

    /* Live confidence scores on the detection boxes. */
    const confs = document.querySelectorAll('[data-conf]');
    if (!reduced) {
        setInterval(() => confs.forEach((c) => {
            const base = Number(c.dataset.conf);
            c.textContent = Math.min(0.99, base - Math.random() * 0.03).toFixed(2);
        }), 900);
    }

    /* Tilt for cards and the hero photo. */
    if (finePointer && !reduced) {
        const tilt = (el, target, amount) => {
            el.addEventListener('pointermove', (e) => {
                const r = el.getBoundingClientRect();
                const x = (e.clientX - r.left) / r.width - 0.5;
                const y = (e.clientY - r.top) / r.height - 0.5;
                target.style.setProperty('--ry', `${x * amount}deg`);
                target.style.setProperty('--rx', `${-y * amount}deg`);
            });
            el.addEventListener('pointerleave', () => {
                target.style.setProperty('--ry', '0deg');
                target.style.setProperty('--rx', '0deg');
            });
        };
        document.querySelectorAll('.tilt').forEach((el) => tilt(el, el, 8));
        const scan = document.getElementById('scan');
        if (scan) tilt(scan, scan.querySelector('.scan-frame'), 10);
    }

    /* Projects: accordion, hover preview, click-to-play video. */
    const plist = document.getElementById('plist');
    const peek = document.getElementById('peek');
    plist?.querySelectorAll('.proj-row').forEach((btn) => {
        btn.addEventListener('click', () => {
            peek?.classList.remove('show');
            const open = btn.getAttribute('aria-expanded') === 'true';
            btn.setAttribute('aria-expanded', String(!open));
            if (open) {
                const video = btn.parentElement.querySelector('video');
                if (video) { video.pause(); video.parentElement.classList.remove('playing'); }
            }
        });
    });
    plist?.querySelectorAll('.play').forEach((play) => {
        play.addEventListener('click', () => {
            const box = play.parentElement;
            const video = box.querySelector('video');
            video.play().then(() => box.classList.add('playing')).catch(() => {});
            video.addEventListener('click', () => {
                if (video.paused) video.play(); else video.pause();
            });
        });
    });
    if (finePointer && !reduced && peek && plist) {
        let px = 0;
        let py = 0;
        let tx = 0;
        let ty = 0;
        let running = false;
        const follow = () => {
            px += (tx - px) * 0.18;
            py += (ty - py) * 0.18;
            peek.style.transform = `translate(${px + 40}px, ${py - 100}px) rotate(${(tx - px) * 0.04}deg)`;
            if (peek.classList.contains('show') || Math.abs(tx - px) > 0.5) requestAnimationFrame(follow);
            else running = false;
        };
        plist.addEventListener('pointermove', (e) => {
            tx = e.clientX;
            ty = e.clientY;
            const row = e.target.closest('.proj');
            const expanded = row?.querySelector('.proj-row').getAttribute('aria-expanded') === 'true';
            if (row && !expanded && e.target.closest('.proj-row')) {
                if (!peek.src.endsWith(row.dataset.img)) peek.src = row.dataset.img;
                if (!peek.classList.contains('show')) { px = tx; py = ty; }
                peek.classList.add('show');
            } else {
                peek.classList.remove('show');
            }
            if (!running) { running = true; requestAnimationFrame(follow); }
        });
        plist.addEventListener('pointerleave', () => peek.classList.remove('show'));
    }

    /* Copy email. */
    const copy = document.getElementById('copy');
    copy?.addEventListener('click', async () => {
        const email = copy.dataset.email;
        try {
            await navigator.clipboard.writeText(email);
            copy.querySelector('em').textContent = 'Copied';
        } catch {
            copy.querySelector('em').textContent = email;
        }
        copy.classList.add('copied');
        setTimeout(() => copy.classList.remove('copied'), 1600);
    });

    /* Tracker: a detection box follows the cursor, locks onto links
       and draws the predicted trajectory, like a sports-tracking HUD. */
    const reticle = document.getElementById('reticle');
    const canvas = document.getElementById('fx');
    if (finePointer && !reduced && reticle && canvas) {
        const ctx = canvas.getContext('2d');
        const tag = reticle.querySelector('.reticle-tag');
        const dpr = Math.min(devicePixelRatio || 1, 2);
        const resize = () => {
            canvas.width = innerWidth * dpr;
            canvas.height = innerHeight * dpr;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };
        resize();
        addEventListener('resize', resize);

        const box = { x: innerWidth / 2, y: innerHeight / 2, w: 34, h: 34 };
        const goal = { ...box };
        const mouse = { x: box.x, y: box.y };
        const trail = [];
        let lock = null;
        let running = false;
        let idle = 0;
        let id = 7;

        const labelFor = (el) => {
            if (el.matches('.proj-row')) return 'project';
            if (el.matches('.btn, button')) return 'action';
            return 'link';
        };

        const frame = () => {
            if (lock && document.contains(lock)) {
                const r = lock.getBoundingClientRect();
                goal.x = r.left + r.width / 2;
                goal.y = r.top + r.height / 2;
                goal.w = r.width + 14;
                goal.h = r.height + 14;
            } else {
                goal.x = mouse.x;
                goal.y = mouse.y;
                goal.w = 34;
                goal.h = 34;
            }
            const k = 0.2;
            box.x += (goal.x - box.x) * k;
            box.y += (goal.y - box.y) * k;
            box.w += (goal.w - box.w) * k;
            box.h += (goal.h - box.h) * k;
            reticle.style.width = `${box.w}px`;
            reticle.style.height = `${box.h}px`;
            reticle.style.transform = `translate(${box.x - box.w / 2}px, ${box.y - box.h / 2}px)`;

            trail.push({ x: mouse.x, y: mouse.y });
            if (trail.length > 18) trail.shift();
            ctx.clearRect(0, 0, innerWidth, innerHeight);
            if (!lock && trail.length > 4) {
                ctx.lineWidth = 2;
                ctx.strokeStyle = 'rgba(143, 211, 255, 0.55)';
                ctx.beginPath();
                trail.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
                ctx.stroke();
                const a = trail[trail.length - 1];
                const b = trail[trail.length - 5];
                const vx = (a.x - b.x) / 4;
                const vy = (a.y - b.y) / 4;
                for (let i = 1; i <= 6; i += 1) {
                    ctx.fillStyle = `rgba(255, 79, 123, ${0.9 - i * 0.13})`;
                    ctx.beginPath();
                    ctx.arc(a.x + vx * i * 3, a.y + vy * i * 3, 3, 0, Math.PI * 2);
                    ctx.fill();
                }
            }

            const settled = Math.abs(goal.x - box.x) + Math.abs(goal.y - box.y) + Math.abs(goal.w - box.w) < 0.5;
            idle = settled && trail.every((p) => p.x === mouse.x && p.y === mouse.y) ? idle + 1 : 0;
            if (idle > 20) { running = false; ctx.clearRect(0, 0, innerWidth, innerHeight); return; }
            requestAnimationFrame(frame);
        };
        const wake = () => { if (!running) { running = true; idle = 0; requestAnimationFrame(frame); } };

        addEventListener('pointermove', (e) => {
            mouse.x = e.clientX;
            mouse.y = e.clientY;
            reticle.classList.add('on');
            const target = e.target.closest('a, button');
            if (target !== lock) {
                lock = target;
                reticle.classList.toggle('lock', Boolean(lock));
                id = lock ? id : (id % 97) + 1;
                tag.textContent = lock ? `${labelFor(lock)} · locked` : `target #${String(id).padStart(2, '0')} · 0.97`;
            }
            wake();
        }, { passive: true });
        addEventListener('scroll', wake, { passive: true });
        document.addEventListener('pointerleave', () => reticle.classList.remove('on'));
    }
}
