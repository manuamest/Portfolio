/* Page chrome: name fitting, menu, reveals, counters, accordions, video, copy
   and the two game dialogs. The hero backdrop lives in cosmos.js, the games in
   factory.js and match.js, and the StackSpect toy in pallet.js. */
{
    const root = document.documentElement;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* Light or dark: follows the system until the visitor picks one, then
       remembers it. cosmos.js listens for themechange to redraw. */
    const themeBtn = document.getElementById('theme');
    const systemLight = matchMedia('(prefers-color-scheme: light)');
    const currentTheme = () => root.dataset.theme || (systemLight.matches ? 'light' : 'dark');
    const syncTheme = () => {
        const t = currentTheme();
        themeBtn?.setAttribute('aria-label', t === 'light' ? 'Switch to dark mode' : 'Switch to light mode');
        document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', t === 'light' ? '#f4f6fa' : '#070b19'));
        document.dispatchEvent(new CustomEvent('themechange', { detail: t }));
    };
    themeBtn?.addEventListener('click', () => {
        root.dataset.theme = currentTheme() === 'light' ? 'dark' : 'light';
        try { localStorage.setItem('theme', root.dataset.theme); } catch (e) { /* private mode */ }
        syncTheme();
    });
    systemLight.addEventListener('change', () => { if (!root.dataset.theme) syncTheme(); });
    syncTheme();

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

    /* Fit the name to the full width of the hero. A hidden copy is measured
       so the entrance animation never skews the result. */
    const name = document.querySelector('.name');
    const giant = document.querySelector('.giant');
    const widthAt100 = (el, text, tracking) => {
        const probe = document.createElement('span');
        probe.textContent = text;
        probe.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;animation:none;font:inherit;font-size:100px;font-stretch:125%;letter-spacing:${tracking}em;text-transform:inherit`;
        el.append(probe);
        const width = probe.getBoundingClientRect().width;
        probe.remove();
        return width;
    };
    const fitName = () => {
        if (name) {
            const longest = [...name.children].reduce((w, part) => Math.max(w, widthAt100(name, part.textContent, -0.055)), 0);
            const room = name.parentElement.clientWidth;
            const cap = innerWidth > 960 ? innerHeight * 0.21 : innerHeight * 0.13;
            if (longest) name.style.fontSize = `${Math.min(cap, (100 * room) / longest * 0.985)}px`;
        }
        if (giant) {
            const box = giant.parentElement;
            const pad = parseFloat(getComputedStyle(box).paddingLeft) * 2;
            const width = widthAt100(giant, giant.textContent, -0.06);
            if (width) giant.style.fontSize = `${(100 * (box.clientWidth - pad)) / width}px`;
        }
    };
    fitName();
    addEventListener('resize', fitName);
    document.fonts?.ready.then(fitName);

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

    /* Active nav link. */
    const links = [...document.querySelectorAll('#nav a')];
    const sectionObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) links.forEach((l) => l.classList.toggle('active', l.getAttribute('href') === `#${entry.target.id}`));
        });
    }, { rootMargin: '-45% 0px -50%' });
    document.querySelectorAll('main section[id]').forEach((s) => sectionObserver.observe(s));

    /* Count-up numbers. */
    const countUp = (el) => {
        const to = Number(el.dataset.to);
        const prefix = el.dataset.prefix || '';
        const t0 = performance.now();
        const step = (t) => {
            const p = Math.min(1, (t - t0) / 1500);
            el.textContent = prefix + Math.round(to * (1 - (1 - p) ** 3));
            if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    };

    /* Reveal on scroll. */
    const revealObserver = new IntersectionObserver((entries, obs) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('in');
            if (!reduced) entry.target.querySelectorAll('.count').forEach(countUp);
            obs.unobserve(entry.target);
        });
    }, { threshold: 0.15, rootMargin: '0px 0px -40px' });
    document.querySelectorAll('.reveal, .title').forEach((el) => revealObserver.observe(el));

    /* The win cards pile up like a deck, but only when each one fits on screen. */
    const deck = document.querySelector('.deck');
    const fitDeck = () => {
        if (!deck) return;
        deck.classList.remove('stacking');
        const fits = innerWidth >= 1100 && [...deck.children].every((card, i) => card.offsetHeight <= innerHeight - 84 - i * 20 - 12);
        deck.classList.toggle('stacking', fits);
    };
    fitDeck();
    addEventListener('resize', fitDeck);
    addEventListener('load', fitDeck);

    /* Projects accordion. */
    document.querySelectorAll('.proj-row').forEach((btn) => {
        btn.addEventListener('click', () => {
            btn.setAttribute('aria-expanded', String(btn.getAttribute('aria-expanded') !== 'true'));
        });
    });

    /* Click-to-play video (never autoplays). */
    document.querySelectorAll('.video').forEach((box) => {
        const video = box.querySelector('video');
        const play = box.querySelector('.play');
        play?.addEventListener('click', () => {
            video.play().then(() => box.classList.add('playing')).catch(() => {});
        });
        video?.addEventListener('click', () => {
            if (video.paused) return;
            video.pause();
            box.classList.remove('playing');
        });
    });

    /* Games: each one opens in a full-screen dialog and only runs while it is open. */
    document.querySelectorAll('[data-game]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const dialog = document.getElementById(btn.dataset.game);
            if (!dialog?.showModal || dialog.open) return;
            dialog.showModal();
            dialog.dispatchEvent(new CustomEvent('game:start'));
        });
    });
    /* Game covers: a short muted reel plays only while a mouse hovers the cover.
       Nothing is downloaded until then, and never on touch or with reduced motion. */
    const canReel = matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (canReel) {
        document.querySelectorAll('.poster').forEach((btn) => {
            const reel = btn.querySelector('.poster-reel');
            if (!reel) return;
            let want = false;
            reel.addEventListener('playing', () => { if (want) btn.classList.add('reel-on'); });
            btn.addEventListener('pointerenter', () => {
                want = true;
                if (!reel.src) { reel.src = reel.dataset.src; reel.load(); }
                reel.play().catch(() => {});
            });
            btn.addEventListener('pointerleave', () => {
                want = false;
                btn.classList.remove('reel-on');
                reel.pause();
            });
            btn.addEventListener('click', () => { want = false; btn.classList.remove('reel-on'); reel.pause(); });
        });
    }
    document.querySelectorAll('dialog.arcade').forEach((dialog) => {
        dialog.querySelector('[data-close]')?.addEventListener('click', () => dialog.close());
    });

    /* Top secret: the only answer is no. */
    const secretBtn = document.getElementById('secret-btn');
    const secretMsg = document.getElementById('secret-msg');
    const denials = ['Access denied. Clearance level too low.', 'Still no.', 'Nice persistence. The answer is the same.', 'Ask me in person. I will also say no.'];
    let tries = 0;
    secretBtn?.addEventListener('click', () => {
        const file = secretBtn.closest('.secret');
        secretMsg.textContent = denials[Math.min(tries++, denials.length - 1)];
        file.classList.remove('denied');
        void file.offsetWidth;
        file.classList.add('denied');
    });

    /* Copy email. */
    const copy = document.getElementById('copy');
    copy?.addEventListener('click', async () => {
        const email = copy.dataset.email;
        const tip = copy.querySelector('em');
        try {
            await navigator.clipboard.writeText(email);
            tip.textContent = 'Copied';
        } catch {
            tip.textContent = 'Select and copy the address';
        }
        copy.classList.add('copied');
        setTimeout(() => copy.classList.remove('copied'), 1800);
    });
}
