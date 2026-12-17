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
    const flipTheme = () => {
        root.dataset.theme = currentTheme() === 'light' ? 'dark' : 'light';
        try { localStorage.setItem('theme', root.dataset.theme); } catch (e) { /* private mode */ }
        syncTheme();
    };
    /* The new theme spreads out from the switch like light over a horizon. */
    themeBtn?.addEventListener('click', () => {
        if (reduced || !document.startViewTransition) { flipTheme(); return; }
        const r = themeBtn.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
        document.startViewTransition(flipTheme).ready.then(() => {
            root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
                { duration: 760, easing: 'cubic-bezier(.65, 0, .25, 1)', pseudoElement: '::view-transition-new(root)' });
        }).catch(() => {});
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

    /* The two words flank the portrait on desktop and share one baseline on
       phones. Fit each word to its own column without changing cap height. */
    const name = document.querySelector('.name');
    const giant = document.querySelector('.giant');
    const fitName = () => {
        for (const word of name.querySelectorAll('span')) {
            const share = parseFloat(getComputedStyle(word).getPropertyValue('--share'));
            const room = name.clientWidth * share;
            if (word.offsetWidth) word.style.setProperty('--fit', room / word.offsetWidth);
        }
        const probe = document.createElement('span');
        probe.textContent = giant.textContent;
        probe.style.cssText = 'position:absolute;visibility:hidden;font-size:100px;letter-spacing:-.06em;transition:none';
        giant.append(probe);
        const width = probe.offsetWidth;
        probe.remove();
        if (width) giant.style.fontSize = `${100 * giant.clientWidth / width}px`;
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
    menu?.addEventListener('click', () => {
        const opening = !nav.classList.contains('open');
        setMenu(opening);
        if (opening) nav.querySelector('a').focus();
    });
    document.addEventListener('click', (e) => {
        if (nav.classList.contains('open') && !e.target.closest('#nav, .menu')) setMenu(false);
    });
    matchMedia('(max-width: 960px)').addEventListener('change', () => setMenu(false));
    nav?.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && nav?.classList.contains('open')) { setMenu(false); menu?.focus(); }
    });

    /* Active nav link, marked by an underline that slides between the links. */
    const links = [...document.querySelectorAll('#nav a')];
    const line = document.createElement('span');
    line.className = 'nav-line';
    line.setAttribute('aria-hidden', 'true');
    nav?.prepend(line);
    const moveLine = () => {
        const on = links.find((l) => l.classList.contains('active'));
        if (!on || innerWidth <= 960) { line.style.opacity = '0'; return; }
        line.style.width = `${on.offsetWidth}px`;
        line.style.transform = `translateX(${on.offsetLeft}px)`;
        line.style.opacity = '1';
    };
    addEventListener('resize', moveLine);
    document.fonts?.ready.then(moveLine);
    let currentSection = 'home';
    let atFooter = false;
    const markSection = () => {
        const id = atFooter ? 'contact' : currentSection;
        for (const link of links) {
            const active = link.hash === `#${id}`;
            link.classList.toggle('active', active);
            if (active) link.setAttribute('aria-current', 'location');
            else link.removeAttribute('aria-current');
        }
        moveLine();
    };
    const sectionObserver = new IntersectionObserver((entries) => {
        for (const entry of entries) {
            if (entry.isIntersecting) currentSection = entry.target.id;
        }
        markSection();
    }, { rootMargin: '-45% 0px -50%' });
    document.querySelectorAll('main section[id]').forEach((section) => sectionObserver.observe(section));
    // On tall displays the contact spread may never reach the viewport centre.
    new IntersectionObserver(([entry]) => {
        atFooter = entry.isIntersecting;
        markSection();
    }).observe(document.querySelector('.foot'));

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
    }, { threshold: 0.04, rootMargin: '0px 0px -40px' });
    if (giant) {
        giant.replaceChildren(...[...giant.textContent].map((ch, i) => {
            const span = document.createElement('span');
            span.textContent = ch;
            span.style.setProperty('--i', i);
            return span;
        }));
    }
    document.querySelectorAll('.reveal, .title, .giant').forEach((el) => revealObserver.observe(el));

    /* The portrait rises only once it has arrived, so it never pops in late. */
    const me = document.querySelector('.hero-me');
    const meImg = me?.querySelector('img');
    if (meImg) {
        const ready = () => me.classList.add('ok');
        if (meImg.complete) ready();
        else { meImg.addEventListener('load', ready, { once: true }); meImg.addEventListener('error', ready, { once: true }); }
    }

    /* Lazy images fade in once they have arrived instead of popping in. */
    document.querySelectorAll('img[loading="lazy"]').forEach((img) => {
        if (img.complete && img.naturalWidth) return;
        img.classList.add('fade');
        const done = () => img.classList.add('ok');
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
    });

    /* Hackathon photos develop like instant film the first time they are seen. */
    const filmObserver = new IntersectionObserver((entries, obs) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const img = entry.target.querySelector('img');
            const develop = () => entry.target.classList.add('dev');
            if (!img || (img.complete && img.naturalWidth)) develop();
            else img.addEventListener('load', develop, { once: true });
            obs.unobserve(entry.target);
        });
    }, { threshold: 0.4 });
    document.querySelectorAll('.print').forEach((el) => filmObserver.observe(el));

    /* On phones the browser bar takes the colour of the section under it. */
    const metas = [...document.querySelectorAll('meta[name="theme-color"]')];
    let underBar = null;
    const paintBar = () => {
        const bg = underBar && getComputedStyle(underBar).backgroundColor;
        if (bg && bg !== 'rgba(0, 0, 0, 0)') metas.forEach((m) => m.setAttribute('content', bg));
    };
    const barObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => { if (entry.isIntersecting) underBar = entry.target; });
        paintBar();
    }, { rootMargin: '0px 0px -96% 0px' });
    document.addEventListener('themechange', () => requestAnimationFrame(paintBar));
    document.querySelectorAll('main > section, .led, .foot').forEach((el) => barObserver.observe(el));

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
    document.fonts?.ready.then(fitDeck);

    /* Projects accordion. */
    /* Demo clips are only downloaded when their project is opened. */
    document.querySelectorAll('.proj-row').forEach((btn, index) => {
        const panel = btn.nextElementSibling;
        panel.id = `project-${index}`;
        panel.inert = true;
        btn.setAttribute('aria-controls', panel.id);
        btn.addEventListener('click', () => {
            const open = btn.getAttribute('aria-expanded') !== 'true';
            btn.setAttribute('aria-expanded', String(open));
            panel.inert = !open;
            panel.querySelectorAll('video.demo').forEach((video) => {
                if (!open) { video.pause(); return; }
                if (!video.getAttribute('src')) {
                    video.poster = video.dataset.poster;
                    video.src = video.dataset.src;
                    video.controls = true;
                }
                if (!reduced) video.play().catch(() => {});
            });
        });
    });

    /* Click-to-play video (never autoplays). */
    document.querySelectorAll('.video').forEach((box) => {
        const video = box.querySelector('video');
        const play = box.querySelector('.play');
        play?.addEventListener('click', () => {
            video.controls = true;
            video.play().then(() => {
                box.classList.add('playing');
                video.focus();
            }).catch(() => { video.controls = false; });
        });
    });

    /* Games: each one opens in a full-screen dialog and only runs while it is open.
       Each one grows out of its cover and folds back into it when closed. */
    const coverInset = (btn) => {
        const r = btn.getBoundingClientRect();
        const radius = parseFloat(getComputedStyle(btn).borderRadius) || 0;
        return `inset(${r.top}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px round ${radius}px)`;
    };
    const unfold = 'cubic-bezier(.7, 0, .2, 1)';
    document.querySelectorAll('[data-game]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const dialog = document.getElementById(btn.dataset.game);
            if (!dialog?.showModal || dialog.open) return;
            dialog.opener = btn;
            dialog.showModal();
            dialog.dispatchEvent(new CustomEvent('game:start'));
            if (reduced) return;
            dialog.animate({ clipPath: [coverInset(btn), 'inset(0px 0px 0px 0px round 0px)'] }, { duration: 680, easing: unfold });
            dialog.querySelectorAll('.arcade-bar, .arcade-bar ~ *').forEach((el, i) => el.animate(
                [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }],
                { duration: 520, delay: 280 + i * 70, easing: 'cubic-bezier(.2, .7, .2, 1)', fill: 'backwards' },
            ));
        });
    });
    const shut = (dialog) => {
        if (!dialog.open || dialog.classList.contains('closing')) return;
        const btn = dialog.opener;
        const r = btn?.getBoundingClientRect();
        if (reduced || !r || r.bottom < 0 || r.top > innerHeight) { dialog.close(); return; }
        dialog.classList.add('closing');
        dialog.animate({ clipPath: ['inset(0px 0px 0px 0px round 0px)', coverInset(btn)], opacity: [1, 1, 0] },
            { duration: 560, easing: unfold }).finished.then(() => {
            dialog.classList.remove('closing');
            dialog.close();
        });
    };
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
        dialog.querySelector('[data-close]')?.addEventListener('click', () => shut(dialog));
        dialog.addEventListener('cancel', (e) => { e.preventDefault(); shut(dialog); });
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
