/* Page chrome: intro, menu, reveals, counters, accordions, video and copy.
   The three live systems live in pitch.js, pallet.js and agents.js. */
{
    const root = document.documentElement;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* Intro: the four career forms flash by, once per session. */
    if (root.classList.contains('evolving')) {
        try { sessionStorage.setItem('evolved', '1'); } catch { /* ignore */ }
        const forms = ['AI Junior Developer', 'AI & Computer Vision Developer', 'GenAI & Computer Vision Engineer', 'GenAI Developer'];
        const label = document.getElementById('intro-form');
        forms.forEach((name, i) => setTimeout(() => {
            if (!label) return;
            label.textContent = name;
            label.classList.toggle('last', i === forms.length - 1);
        }, i * 300));
        setTimeout(() => root.classList.add('evolved'), 1450);
        setTimeout(() => root.classList.remove('evolving', 'evolved'), 2200);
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
            const stacked = getComputedStyle(name).whiteSpace !== 'nowrap';
            const width = widthAt100(name, stacked ? name.querySelector('span').textContent : name.textContent, -0.055);
            const cap = innerHeight * (stacked ? 0.15 : 0.3);
            if (width) name.style.fontSize = `${Math.min(cap, (100 * name.parentElement.clientWidth) / width * 0.99)}px`;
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
    document.querySelectorAll('.reveal, .bars, .title').forEach((el) => revealObserver.observe(el));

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
