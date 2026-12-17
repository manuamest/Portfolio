/* "The app that builds itself": a small game about the kind of system I work
   on at DEUS, played from zero. Users ask for features. You place the steps
   of a pipeline (spec, code, test, ship) and do them by hand, then replace
   yourself with bots, add a conductor for the inbox, a loom to run steps in
   parallel and, at last, a genesis core that invents features by itself.
   Point it at itself and it finishes its own pipeline, then copies of it
   spread in a spiral. From there it can build anything, but it cannot
   choose: ideas appear on the orbits around it, you pick which ones are
   worth building and review each app before it ships, and every app you
   launch keeps growing the system. It never ends. Every shipped feature
   becomes a block of the app on the right. The names are invented for the game, not the product's. A toy
   drawn on a 2D canvas; the loop only runs while the dialog is open. */
(() => {
    'use strict';
    const dialog = document.getElementById('game-deus');
    const canvas = document.getElementById('factory');
    if (!dialog || !canvas) return;
    const ctx = canvas.getContext('2d');
    const $ = (id) => document.getElementById(id);
    const box = canvas.parentElement;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    /* A short buzz on phones that have one, after the player has touched the page. */
    const buzz = (pattern) => { if (!reduced && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(pattern); };
    const ui = {
        credits: $('f-credits'), users: $('f-rate'), shipped: $('f-shipped'), self: $('f-self'),
        shop: $('f-shop'), act: $('f-act'), say: $('f-say'), banner: $('f-banner'), restart: $('f-restart'),
        stats: box.querySelector('.f-stats'), shopTitle: box.querySelector('.f-shop-title'), dock: box.querySelector('.f-dock'), aside: box.querySelector('.f-shop'),
    };

    const PAPER = '#f3eee6';
    const ACC = '#c8a470';
    const NODE = '#15120e';
    const NODE2 = '#2a2219';
    const MONO = 'Montserrat, system-ui, sans-serif';
    const STAGES = [
        { name: 'Spec', verb: 'Write the spec', bot: 'Spec writer', cost: 25,
            desc: 'A model that turns each request into a spec. Replaces you at Spec.', faster: 'Writes specs faster.' },
        { name: 'Code', verb: 'Write the code', bot: 'Ghostwriter', cost: 40,
            desc: 'Writes the code by itself. Now and then it writes a bug. Replaces you at Code.', faster: 'Faster, and writes fewer bugs.' },
        { name: 'Test', verb: 'Run the tests', bot: 'Test bot', cost: 35,
            desc: 'Tests every feature and sends bugs back to Code. Replaces you at Test.', faster: 'Faster, and lets fewer bugs slip through.' },
        { name: 'Ship', verb: 'Ship it', bot: 'Release train', cost: 30,
            desc: 'Deploys every feature that passes, day and night. Replaces you at Ship.', faster: 'Ships faster.' },
    ];
    const COLX = [2.7, 4.9, 7.1, 9.3];
    const ROWY = [0, -1.56, 1.56];
    const NH = 1.18;
    let NW, USERS, INBOX, COND, LOOM;
    const NAMES = ['Log-in', 'Profile', 'Search', 'Dark mode', 'Settings', 'Notifications', 'Export to CSV', 'Dashboard', 'Chat',
        'Payments', 'Onboarding', 'Comments', 'File upload', 'Calendar', 'Map view', 'Reports', 'Roles', 'Audit log', 'API keys',
        'Webhooks', 'Analytics', 'Favourites', 'Sharing', 'Offline mode', 'Translations', 'Invoices', 'Tags', 'Filters', 'Feed', 'Invites'];
    const KINDS = ['form', 'list', 'chart', 'media', 'bar', 'toggle'];
    const MAX = 200;
    /* Ideas for the apps the system can build once it builds itself */
    const IDEAS = ['Clinic bookings', 'Stadium tickets', 'Warehouse robots', 'Language tutor', 'Farm sensors', 'Fleet tracking',
        'Fraud alerts', 'Match analytics', 'Retail search', 'Energy grid', 'Lab notebook', 'City transit', 'Insurance claims',
        'Recipe planner', 'Music tagging', 'Hotel check-in', 'Court records', 'Satellite images', 'Ferry timetable', 'Museum guide',
        'Tax returns', 'Wildfire watch', 'School timetable', 'Parcel lockers', 'Blood bank', 'Ski passes', 'Port logistics', 'Dental x-rays'];
    const ORBIT_SLOTS = (o) => 6 + o * 3;
    const MILESTONES = [1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10];
    const GOLDEN = 2.39996;
    const SPARK = (() => {
        const c = document.createElement('canvas');
        c.width = c.height = 32;
        const g = c.getContext('2d');
        const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
        grad.addColorStop(0, 'rgba(250,244,232,1)');
        grad.addColorStop(0.2, 'rgba(190,150,95,.9)');
        grad.addColorStop(1, 'rgba(176,132,72,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 32, 32);
        return c;
    })();
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const fmt = (n) => {
        if (n < 1000) return String(Math.floor(n));
        const units = ['K', 'M', 'B', 'T'];
        let i = -1;
        while (n >= 1000 && i < units.length - 1) { n /= 1000; i++; }
        return `${n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : Math.floor(n)}${units[i]}`;
    };
    let S = null;
    let W = 1;
    let H = 1;
    let dpr = 1;
    let raf = 0;
    let last = 0;
    let time = 0;
    let uiClock = 0;
    let portrait = false;
    let hits = [];
    let region = { x0: 0, y0: 0, x1: 1, y1: 1 };
    const view = { x: 0, y: 0, w: 10, h: 4 };

    const fresh = () => ({
        credits: 0, earned: 0, freeEarned: 0, shipped: 0, clicks: 0, users: 0,
        nodes: STAGES.map(() => [null, null, null]), lvl: [1, 1, 1, 1], extra: 0,
        cond: false, loom: false, genesis: false, self: false,
        inbox: [], q: [[], [], [], []], flying: [], blocks: [], names: [...NAMES],
        arrive: 0, condClock: 0, nextId: 1, lostT: 0, escT: 0, shipT: 0,
        gen: [], packets: [], floaters: [], rings: [], sparks: [],
        act3: false, worlds: [], beams: [], ideas: [...IDEAS], launched: 0, ideaClock: 0, scout: 0, swift: 0, nest: false, open: false,
        milestone: 0, reviewSeen: false, aimed: 0, outer: 0,
        bloomAt: -1, finale: false, spin: 0, shake: 0, coreFlash: 0, autoClock: 0, toast: '', toastT: 0, said: '',
    });

    /* Routes run down a phone, across a monitor. Keep simulation and hit
       testing in the same world coordinates in both orientations. */
    const app = () => portrait
        ? { x: 4.2, y: 10.1, w: 8.3, h: 2.45 }
        : { x: 12.7, y: 0, w: 3.3, h: 4.7 };
    const bounds = () => portrait ? [-.3, -1.6, 8.7, 11.6] : [-3.45, -3, 14.65, 3.25];
    const centre = () => {
        const [left, top, right, bottom] = bounds();
        return [(left + right) / 2, (top + bottom) / 2];
    };
    const nodeAt = (stage, lane) => portrait
        ? [4.2 + ROWY[lane] * 1.86, 1.55 + stage * 1.8]
        : [COLX[stage], ROWY[lane]];
    const queueAt = (stage, index = 0) => {
        const [x, y] = nodeAt(stage, 0);
        const offset = Math.min(index, 3) * .1;
        return portrait ? [x + offset, y - .86] : [x - NW / 2 - .26, y - offset];
    };

    /* Features: requests that travel through the pipeline */
    const pickName = () => {
        if (!S.names.length) S.names = [...NAMES];
        return S.names.splice(Math.floor(Math.random() * S.names.length), 1)[0];
    };
    const makeFeature = (hot) => {
        const first = !S.shipped && !S.inbox.length && !hot;
        const name = hot ? `Fix ${hot.name}` : first ? 'Sign-up page' : S.genesis ? `${pickName()} ${['2.0', 'Pro', 'Live', 'Auto'][Math.floor(Math.random() * 4)]}` : pickName();
        const f = { id: S.nextId++, name, size: hot || first ? 1 : 1 + Math.floor(Math.random() * 3), bug: false, hot: hot || null,
            kind: KINDS[Math.floor(Math.random() * KINDS.length)], prog: 0, touched: false, x: USERS[0], y: USERS[1] };
        if (hot) { const p = blockPos(hot); f.x = p[0]; f.y = p[1]; }
        return f;
    };
    const capacity = () => (S.genesis ? 10 : 6);
    const arriveEvery = () => (S.genesis ? 0.4 : clamp(8 / (1 + S.users / 10), 0.75, 8));
    const PACE = [0.7, 0.55, 0.75, 1.1];
    const speed = (s) => PACE[s] * 1.7 ** (S.lvl[s] - 1);
    const bugChance = (n) => (n.auto ? [0.3, 0.14, 0.04][S.lvl[1] - 1] : 0.06);
    const catchChance = (n) => (n.auto ? [0.7, 0.9, 1][S.lvl[2] - 1] : 0.92);
    const autoCount = () => S.nodes.filter((c) => c[0]?.auto).length;

    const gain = (v, free) => {
        S.credits += v;
        S.earned += v;
        if (free) S.freeEarned += v;
    };
    const floater = (text, x, y, strong) => { if (S.floaters.length < 30) S.floaters.push({ text, x, y, life: 1.3, strong }); };

    const take = () => {
        if (!S.inbox.length || !S.nodes[0][0] || S.q[0].length >= 3) return false;
        S.q[0].push(S.inbox.shift());
        return true;
    };
    function finish(s, n) {
        const f = n.job;
        n.job = null;
        n.flash = 0.35;
        if (s === 1) f.bug = !f.hot && Math.random() < bugChance(n);
        if (s === 2 && f.bug && Math.random() < catchChance(n)) {
            f.bug = false;
            floater('bug caught · back to code', nodeAt(2, 0)[0], nodeAt(2, 0)[1] - .85);
            S.q[1].push(f);
            return;
        }
        if (s === 3) { ship(f); return; }
        S.q[s + 1].push(f);
    }
    function ship(f) {
        const v = Math.round(f.size * 10 * (1 + S.users / 100) * (S.genesis ? 2 : 1));
        gain(v, !f.touched);
        S.shipped++;
        S.shipT = 4;
        floater(`+${fmt(v)}`, nodeAt(3, 0)[0], nodeAt(3, 0)[1] - .85, true);
        if (f.hot) {
            f.hot.broken = false;
            f.hot.flash = 1;
            S.users += 2;
        } else {
            const b = { name: f.name, kind: f.kind, broken: f.bug, flash: 1 };
            S.blocks.push(b);
            S.users += f.size * 2 + 1;
            if (f.bug) {
                S.escT = 7;
                S.users = Math.max(0, S.users - 5);
                if (!S.self) buzz([40, 50, 40]);
                if (!S.self) banner('Bug in production', `${f.name} broke for your users. A fix goes to the top of the inbox.`, 2.4);
                S.inbox.unshift(makeFeature(b));
            }
            f.block = b;
        }
        S.flying.push(f);
        if (S.shipped === 1) { banner('First feature shipped', 'Your app exists, and three people already use it.', 2.6); buzz([18, 60, 28]); }
        if (S.blocks.length === 10 && !S.genesis) banner('MVP', `Ten features and ${S.users} users. Now it has to scale.`, 2.2);
    }
    const work = (n) => {
        if (!n || n.auto || !n.job) return false;
        const f = n.job;
        f.prog += 1 / (f.size + 1);
        f.touched = true;
        S.clicks++;
        n.flash = 0.12;
        if (f.prog >= 0.999) finish(S.nodes.findIndex((c) => c.includes(n)), n);
        return true;
    };

    /* What can be built now. Every purchase is a piece on the board. */
    const offers = () => {
        const o = [];
        const miss = S.nodes.findIndex((c) => !c[0]);
        if (miss >= 0 && (miss === 0 || S.q[miss].length || S.shipped)) {
            o.push({ id: `you${miss}`, name: `${STAGES[miss].name} step`, cost: 0, at: ['slot', miss, 0],
                desc: miss === 0 ? 'Write down what the user needs. Select Spec to install it on the board.' : `You do it by hand, like the steps before it. Click it to ${STAGES[miss].verb.toLowerCase()}.`,
                buy: () => place(miss, 0, false) });
        }
        if (S.shipped >= 1) {
            STAGES.forEach((st, s) => {
                const n = S.nodes[s][0];
                if (n && !n.auto) o.push({ id: `bot${s}`, name: st.bot, cost: st.cost, desc: st.desc, at: ['node', s, 0], buy: () => automate(n) });
            });
        }
        if (S.shipped >= 2 && !S.cond && S.nodes[0][0]) {
            o.push({ id: 'cond', name: 'Conductor', cost: 50, at: ['cond'], desc: 'Takes requests out of the inbox for you, so none get lost.',
                buy: () => { S.cond = true; ring(COND[0], COND[1]); } });
        }
        STAGES.forEach((st, s) => {
            if (S.nodes[s][0]?.auto && S.lvl[s] < 3) {
                o.push({ id: `lvl${s}`, name: `Faster model · ${st.bot}`, level: S.lvl[s], cost: Math.round(55 * 2.6 ** (S.lvl[s] - 1) * (1 + s * 0.12)),
                    desc: st.faster, at: ['node', s, 0], buy: () => { S.lvl[s]++; S.nodes[s].forEach((n, r) => n && ring(...nodeAt(s, r))); } });
            }
        });
        if (!S.loom && S.cond && autoCount() >= 3) {
            o.push({ id: 'loom', name: 'Loom', cost: 160, at: ['loom'], desc: 'Weaves the steps together so each one can run in parallel: opens more slots on every step.',
                buy: () => { S.loom = true; ring(LOOM[0], LOOM[1], true); } });
        }
        if (S.loom) {
            STAGES.forEach((st, s) => {
                const r = S.nodes[s].indexOf(null);
                if (S.nodes[s][0]?.auto && r > 0) {
                    o.push({ id: `par${s}`, name: `Another ${st.bot}`, cost: Math.round(90 * 1.55 ** S.extra), at: ['slot', s, r],
                        desc: `Works next to the first one, so ${st.name} can take two features at once.`, buy: () => { place(s, r, true); S.extra++; } });
                }
            });
        }
        if (S.loom && !S.genesis && autoCount() === 4) {
            o.push({ id: 'genesis', name: 'Genesis core', cost: 1200, big: true, at: ['users'],
                desc: 'Comes up with new features by itself instead of waiting for users to ask. Worth double.', buy: () => genesis() });
        }
        if (S.genesis && !S.self) {
            o.push({ id: 'self', name: 'Point it at itself', cost: 8000, big: true, at: ['users'],
                desc: 'It starts building its own pipeline: it buys, places and upgrades every piece.', buy: () => pointAtItself() });
        }
        /* After that the system builds itself; what is left to you is direction */
        if (S.act3) {
            {
                o.push({ id: 'scout', dir: true, name: 'Look further', level: S.scout + 1, cost: Math.round(60000 * 2.3 ** S.scout), at: ['dir'],
                    desc: 'One more idea on the orbits at a time, and a new orbit further out.', buy: () => { S.scout++; ring(...centre(), true); } });
            }
            if (S.swift < 5) {
                o.push({ id: 'swift', dir: true, name: 'Faster copies', level: S.swift + 1, cost: Math.round(90000 * 2.6 ** S.swift), at: ['dir'],
                    desc: 'Every copy of the pipeline ships a little faster, so apps get built sooner.', buy: () => { S.swift++; } });
            }
            if (!S.nest && S.launched >= 3) {
                o.push({ id: 'nest', dir: true, big: true, name: 'Let apps build apps', cost: 1500000, at: ['dir'],
                    desc: 'Every app you launched gets its own small fleet of pipelines that helps build the next ones.', buy: () => nest() });
            }
            if (S.nest && !S.open && S.launched >= 6) {
                o.push({ id: 'open', dir: true, big: true, name: 'Open it to other teams', cost: 15000000, at: ['dir'],
                    desc: 'Other teams point their own copies at their own ideas. Your system becomes one of many.', buy: () => openUp() });
            }
        }
        return o;
    };
    function place(s, r, auto) {
        S.nodes[s][r] = { auto, job: null, flash: 0.6 };
        ring(...nodeAt(s, r));
    }
    function automate(n) {
        n.auto = true;
        n.flash = 0.6;
        const s = S.nodes.findIndex((c) => c.includes(n));
        ring(...nodeAt(s, 0));
    }
    function genesis() {
        S.genesis = true;
        S.coreFlash = 1;
        S.shake = reduced ? 0 : 0.35;
        ring(USERS[0], USERS[1], true);
        banner('Genesis core online', 'It invents its own features now, worth double.', 2.4);
        buzz([20, 40, 60]);
    }
    function pointAtItself() {
        S.self = true;
        S.shake = reduced ? 0 : 0.3;
        ring(USERS[0], USERS[1], true);
        banner('Pointed at itself', 'Now it builds the rest of its own pipeline.', 2.4);
    }
    function nest() {
        S.nest = true;
        S.shake = reduced ? 0 : 0.35;
        banner('Apps that build apps', 'Every app you launched now runs its own fleet, and lends it to the next.', 2.8);
        buzz([20, 40, 20, 40, 60]);
    }
    function openUp() {
        S.open = true;
        S.shake = reduced ? 0 : 0.5;
        ring(...centre(), true);
        banner('One of many', 'Other teams point it at their own ideas. You still choose yours.', 3);
        buzz([30, 40, 30, 40, 120]);
    }
    const ring = (x, y, big) => S.rings.push({ x, y, t: 0, big });

    const buy = (id, auto) => {
        const it = offers().find((x) => x.id === id);
        if (!it || S.credits < it.cost) return false;
        S.credits -= it.cost;
        if (!auto) S.clicks++;
        it.buy();
        if (auto) {
            S.toast = `It built: ${it.name}`;
            S.toastT = 1.2;
            const [tx, ty] = target(it.at);
            S.sparks.push({ x0: USERS[0], y0: USERS[1], x1: tx, y1: ty, t: 0 });
        }
        syncUi(true);
        return true;
    };
    const target = (at) => {
        if (at[0] === 'slot' || at[0] === 'node') return nodeAt(at[1], at[2]);
        if (at[0] === 'cond') return COND;
        if (at[0] === 'loom') return LOOM;
        return USERS;
    };
    const nudge = (pred) => {
        for (const [id, b] of buttons) {
            if (!pred(id)) continue;
            b.classList.remove('nudge');
            void b.offsetWidth;
            b.classList.add('nudge');
            b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
    };
    /* Clicking a place on the board builds its cheapest piece, or points at it in the list */
    const tryBuild = (match) => {
        const list = offers().filter((it) => match(it.at)).sort((a, b) => a.cost - b.cost);
        if (!list.length) return false;
        const ok = list.find((it) => it.cost <= S.credits);
        if (ok) return buy(ok.id);
        const ids = list.map((it) => it.id);
        nudge((id) => ids.includes(id));
        const [x, y] = target(list[0].at);
        floater(`needs ${fmt(list[0].cost)} credits`, x, y - 0.8);
        return false;
    };

    /* Act three: the copies can build anything, the player picks what.
       Ideas sit on orbits around the spiral; an idea you pick becomes an app
       under construction, stops halfway for your review and then goes live. */
    const fleetRadius = () => { const { spread, hole } = spiral(); return spread * Math.sqrt(MAX + hole); };
    const orbitR = (o) => fleetRadius() + 3.2 + o * 3.4;
    const orbitsOpen = () => 1 + S.scout;
    const worldPos = (w) => {
        const [cx, cy] = centre();
        const a = w.a + S.spin * (1.4 / (w.o + 1));
        const r = orbitR(w.o);
        return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    };
    const ideaCap = () => 2 + Math.min(S.scout, 4);
    const needFor = () => Math.round(1600 * 1.32 ** S.launched);
    const addIdea = () => {
        const taken = new Set(S.worlds.map((w) => `${w.o}:${w.i}`));
        const free = [];
        for (let o = 0; o < orbitsOpen(); o++) for (let i = 0; i < ORBIT_SLOTS(o); i++) if (!taken.has(`${o}:${i}`)) free.push([o, i]);
        if (!free.length) return;
        const near = free.filter(([o]) => o === Math.min(...free.map((f) => f[0])));
        const pool = Math.random() < 0.7 ? near : free;
        const [o, i] = pool[Math.floor(Math.random() * pool.length)];
        if (!S.ideas.length) S.ideas = [...IDEAS];
        const name = S.ideas.splice(Math.floor(Math.random() * S.ideas.length), 1)[0];
        const n = ORBIT_SLOTS(o);
        S.worlds.push({ name, o, i, a: (i / n) * Math.PI * 2 + o * 0.5, need: needFor(), built: 0, users: 0, target: 0,
            state: 'idea', reviewed: false, flash: 1, born: time, look: (name.length * 7 + i) % 4, moons: 1 + (name.length % 3) });
    };
    const aim = (w) => {
        if (w.state !== 'idea') return false;
        w.state = 'build';
        w.need = needFor();
        w.flash = 1;
        S.aimed++;
        S.clicks++;
        ring(...worldPos(w));
        return true;
    };
    const approve = (w) => {
        if (w.state !== 'review') return false;
        w.state = 'build';
        w.reviewed = true;
        w.flash = 1;
        S.clicks++;
        ring(...worldPos(w));
        floater('approved', worldPos(w)[0], worldPos(w)[1] - 1.1);
        return true;
    };
    const launch = (w) => {
        w.state = 'live';
        w.flash = 1;
        w.target = Math.round(w.need * 14 * (S.open ? 3 : 1));
        S.launched++;
        S.shake = reduced ? 0 : 0.25;
        const [x, y] = worldPos(w);
        S.rings.push({ x, y, t: 0, big: true });
        if (S.launched <= 3) banner(`${w.name} is live`, S.launched === 1 ? 'Built by copies of the pipeline, chosen and reviewed by you.' : `${S.launched} apps launched from the same system.`, 2.4);
        else floater(`${w.name} is live`, x, y - 1.6, true);
        buzz([18, 50, 30]);
    };
    function startAct3() {
        S.act3 = true;
        addIdea();
        addIdea();
        banner('It builds anything. It cannot choose.', 'Ideas are appearing on the orbit. Pick what is worth building.', 3.4);
        buzz([20, 60, 20]);
    }
    const building = () => S.worlds.filter((w) => w.state === 'build');

    /* The bloom: copies of the finished pipeline spread on a sunflower spiral
       around the board, each wired to an older one, income streaming inwards. */
    const spiral = () => {
        const [a, b, c, d] = bounds();
        const r0 = Math.hypot(c - a, d - b) / 2 + 0.6;
        const spread = 0.95;
        return { r0, spread, hole: (r0 / spread) ** 2 };
    };
    function bloom() {
        S.bloomAt = time;
        S.spawnClock = 0.8;
        S.spawnEvery = 0.3;
        S.shake = reduced ? 0 : 0.5;
        ring(...centre(), true);
        banner('It copies itself', 'Every new pipeline wires itself to the ones before it.', 2.6);
        buzz([30, 40, 30, 40, 90]);
    }
    const spawn = () => {
        const { spread, hole } = spiral();
        const n = S.gen.length;
        const r = spread * Math.sqrt(n + hole);
        const a = n * GOLDEN;
        const g = { x: Math.cos(a) * r, y: Math.sin(a) * r, r, parent: -1, t: Math.random(), flash: 0 };
        let best = 3.6;
        for (let i = 0; i < n; i++) {
            const o = S.gen[i];
            if (o.r >= r - 0.2) continue;
            const dd = Math.hypot(o.x - g.x, o.y - g.y);
            if (dd < best) { best = dd; g.parent = i; }
        }
        S.gen.push(g);
        S.rings.push({ x: g.x, y: g.y, t: 0, gen: true });
        if (S.gen.length === 40 && !S.act3) startAct3();
    };

    let bannerT = 0;
    function banner(title, sub, hold) {
        if (!ui.banner) return;
        /* DEUS headline style: light words, the last one bold */
        const words = title.split(' ');
        const last = words.pop();
        ui.banner.innerHTML = `<b>${words.length ? `${words.join(' ')} ` : ''}<strong>${last}</strong></b><span>${sub}</span>`;
        ui.banner.classList.add('show');
        bannerT = hold;
    }

    /* The one manual thing worth doing next, for the button and the keyboard */
    const task = () => {
        if (S.act3) {
            const rev = S.worlds.find((w) => w.state === 'review');
            if (rev) return { label: `Review ${rev.name}`, run: () => approve(rev) };
            const idea = S.worlds.find((w) => w.state === 'idea');
            if (idea && building().length < 2) return { label: `Build ${idea.name}`, run: () => aim(idea) };
            return null;
        }
        for (let s = 3; s >= 0; s--) {
            const n = S.nodes[s][0];
            if (n && !n.auto && n.job) return { label: `${STAGES[s].verb}: ${n.job.name}`, run: () => work(n) };
        }
        if (!S.cond && S.inbox.length && S.nodes[0][0] && S.q[0].length < 3) return { label: 'Take the next request', run: () => { S.clicks++; take(); } };
        const miss = S.nodes.findIndex((c) => !c[0]);
        if (miss >= 0 && (miss === 0 || S.q[miss].length)) return { label: `Place the ${STAGES[miss].name} step`, run: () => buy(`you${miss}`) };
        return null;
    };

    const hint = () => {
        if (S.act3) {
            const rev = S.worlds.find((w) => w.state === 'review');
            if (rev) return `${rev.name} is half built and waiting for you. Review it so it can ship.`;
            if (!building().length && !S.launched) return 'Every copy is ready and none knows what to build. Click an idea on the orbit.';
            if (!building().length) return 'The copies are idle until you pick the next idea.';
            if (S.open) return 'Other teams build their own ideas with it. You keep choosing yours.';
            if (S.launched >= 1) return 'It builds itself. You decide what is worth building.';
            return 'The copies build what you picked. Beams show who works on what.';
        }
        if (S.toastT > 0) return S.toast;
        if (S.gen.length) return 'Each copy runs the whole pipeline and wires itself to an older one.';
        if (S.self) return 'Pointed at itself: it places, buys and upgrades its own pieces.';
        if (S.genesis) return 'It invents its own features now. Point it at itself to close the loop.';
        const miss = S.nodes.findIndex((c) => !c[0]);
        if (!S.shipped && miss === 0) return 'Your first request is a sign-up page. Start by placing the Spec step.';
        if (miss > 0 && S.q[miss].length) return `The ${STAGES[miss - 1].name.toLowerCase()} is done, but there is nowhere to ${STAGES[miss].verb.toLowerCase()}. Place the ${STAGES[miss].name} step.`;
        if (!S.shipped && S.inbox.length && !S.q[0].length && !S.nodes[0][0].job) return 'The request waits in the inbox. Take it.';
        if (!S.shipped) {
            const t = task();
            if (t) return `${t.label.split(':')[0]}: click the step, or the button.`;
        }
        if (S.shipT > 0 && S.shipped < 3) return 'Shipped! Every feature adds a block to your app and brings users, and users ask for more.';
        if (S.escT > 0) return 'A bug reached your users. A better test bot lets fewer of them through.';
        if (S.lostT > 0 && !S.cond) return 'Requests pile up and get lost while you work. A conductor takes them in for you.';
        if (!autoCount()) return 'You do every step by hand. Replace yourself with a bot, starting with the step you click most.';
        let worst = -1;
        S.q.forEach((q, s) => { if (s > 0 && q.length >= 3 && (worst < 0 || q.length > S.q[worst].length)) worst = s; });
        if (worst >= 0) {
            const st = STAGES[worst];
            return S.nodes[worst][0]?.auto
                ? `Work piles up in front of ${st.name}. ${S.loom ? `Add another ${st.bot}` : 'A loom would let it run in parallel'}, or give it a faster model.`
                : `Work piles up in front of ${st.name}, and that one is still you. Automate it.`;
        }
        const o = offers();
        if (o.some((it) => it.id === 'genesis')) return 'It all runs by itself, but the ideas still come from users. Build the genesis core.';
        if (o.some((it) => it.id === 'loom')) return 'Each step works on one feature at a time. A loom lets steps run in parallel.';
        if (autoCount() < 4) return 'Keep replacing yourself: the steps you still do by hand are the slowest.';
        return 'More features, more users, more requests. Find the slowest step and fix it.';
    };

    /* Shop list: rebuilt when the set of offers changes */
    const buttons = new Map();
    let shopKey = '';
    function syncUi(force) {
        if (!S) return;
        /* the workshop folds away while the spiral grows, and comes back
           once there are decisions to make again */
        const auto = S.bloomAt >= 0 && !S.act3;
        if (box.classList.contains('autonomous') !== auto) {
            box.classList.toggle('autonomous', auto);
            measure();
        }
        if (ui.credits) ui.credits.textContent = fmt(S.credits);
        if (ui.users) ui.users.textContent = fmt(S.users);
        if (ui.shipped) ui.shipped.textContent = fmt(S.shipped);
        if (ui.self) ui.self.textContent = String(S.earned ? Math.floor((100 * S.freeEarned) / S.earned) : 0);
        const list = offers();
        const key = list.map((it) => it.id).join();
        if (ui.shop && (force || key !== shopKey)) {
            shopKey = key;
            const keep = document.activeElement;
            ui.shop.textContent = '';
            buttons.clear();
            for (const it of list) {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = `f-item${it.big ? ' f-big' : ''}`;
                b.innerHTML = '<span class="f-name"><b></b><i></i></span><small></small><span class="f-cost"></span>';
                b.querySelector('b').textContent = it.name;
                b.querySelector('small').textContent = it.desc;
                b.addEventListener('click', () => buy(it.id));
                ui.shop.append(b);
                buttons.set(it.id, b);
            }
            if (!list.length) {
                const p = document.createElement('p');
                p.className = 'f-empty';
                p.textContent = S.self ? 'It is finishing its own pipeline. Your next decisions will appear here.' : 'Nothing to build yet. Ship a feature first.';
                ui.shop.append(p);
            }
            if (keep && !keep.isConnected && buttons.size) buttons.values().next().value.focus({ preventScroll: true });
        }
        for (const it of list) {
            const b = buttons.get(it.id);
            if (!b) continue;
            b.disabled = S.credits < it.cost;
            b.querySelector('i').textContent = it.level ? `lvl ${it.level + 1}` : '';
            b.querySelector('.f-cost').textContent = it.cost ? `${fmt(it.cost)} credits` : 'free';
            b.classList.toggle('ready', !b.disabled);
        }
        if (ui.shopTitle) ui.shopTitle.textContent = S.act3 ? 'Your decisions' : 'Build your pipeline';
        const t = task();
        if (ui.act) {
            /* While a step is busy there is nothing to press, but the button
               keeps its place (dimmed) so the dock and the board below it do
               not jump each time a step finishes. */
            ui.act.hidden = S.self && !S.act3;
            ui.act.setAttribute('aria-disabled', String(!t));
            if (t) ui.act.textContent = t.label;
        }
        const text = hint();
        if (ui.say && (force || text !== S.said)) { ui.say.textContent = text; S.said = text; }
    }

    /* Simulation */
    const blockPos = (b) => {
        const i = Math.max(0, S.blocks.indexOf(b));
        const L = blockLayout(S.blocks.length);
        const j = i - L.first;
        if (j < 0) return [app().x, app().y];
        const r = blockRect(j, L);
        return [r.x + r.w / 2, r.y + r.h / 2];
    };
    const update = (dt) => {
        time += dt;
        S.shake = Math.max(0, S.shake - dt);
        S.coreFlash = Math.max(0, S.coreFlash - dt * 2);
        S.toastT = Math.max(0, S.toastT - dt);
        S.lostT = Math.max(0, S.lostT - dt);
        S.escT = Math.max(0, S.escT - dt);
        S.shipT = Math.max(0, S.shipT - dt);

        /* Requests: the first one waits for you; after that users ask */
        if (!S.inbox.length && !S.shipped && !S.q.some((q) => q.length) && !S.nodes.some((c) => c.some((n) => n?.job)) && S.nextId === 1) S.inbox.push(makeFeature());
        if (S.shipped) {
            S.arrive -= dt;
            while (S.arrive <= 0) {
                S.arrive += arriveEvery();
                if (S.inbox.length >= capacity()) {
                    S.users = Math.max(0, S.users - 1);
                    S.lostT = 6;
                    floater('request lost', INBOX[0], INBOX[1] - 1.3);
                } else S.inbox.push(makeFeature());
            }
        }
        if (S.cond) {
            S.condClock -= dt;
            if (S.condClock <= 0) { S.condClock = 0.25; take(); }
        }
        S.nodes.forEach((col, s) => col.forEach((n) => {
            if (!n) return;
            n.flash = Math.max(0, n.flash - dt);
            if (!n.job && S.q[s].length) { n.job = S.q[s].shift(); n.job.prog = 0; }
            if (n.job && n.auto) {
                n.job.prog += (dt * speed(s)) / n.job.size;
                if (n.job.prog >= 1) finish(s, n);
            }
        }));

        /* Every feature glides to where it belongs */
        const ease = 1 - Math.exp(-dt * 9);
        const glide = (f, x, y) => { f.x += (x - f.x) * ease; f.y += (y - f.y) * ease; };
        S.inbox.forEach((f, i) => glide(f, INBOX[0], INBOX[1] - 0.66 - Math.min(i, 5) * 0.09));
        S.q.forEach((q, s) => q.forEach((f, i) => glide(f, ...queueAt(s, i))));
        S.nodes.forEach((col, s) => col.forEach((n, r) => { if (n?.job) glide(n.job, ...nodeAt(s, r)); }));
        for (const f of S.flying) {
            const [x, y] = f.block ? blockPos(f.block) : [app().x, app().y];
            glide(f, x, y);
            if (Math.hypot(f.x - x, f.y - y) < 0.12) f.done = true;
        }
        S.flying = S.flying.filter((f) => !f.done);
        for (const b of S.blocks) if (b.flash) b.flash = Math.max(0, b.flash - dt * 1.5);

        if (S.self) {
            S.autoClock -= dt;
            if (S.autoClock <= 0) {
                S.autoClock = 0.55;
                const list = offers().filter((it) => !it.big && !it.dir).sort((a, b) => a.cost - b.cost);
                if (list.length && list[0].cost <= S.credits) buy(list[0].id, true);
                if (!list.length && S.bloomAt < 0) bloom();
            }
        }
        for (const p of S.sparks) p.t += dt / 0.6;
        S.sparks = S.sparks.filter((p) => p.t < 1);

        if (S.bloomAt >= 0) {
            if (!reduced) S.spin += dt * 0.02;
            if (S.gen.length < MAX && time > S.bloomAt + 0.8) {
                S.spawnClock -= dt;
                while (S.spawnClock <= 0 && S.gen.length < MAX) {
                    spawn();
                    S.spawnEvery = Math.max(0.06, S.spawnEvery * 0.975);
                    S.spawnClock += S.spawnEvery;
                }
            }
            const sites = building();
            const cycle = 2.2 * 0.8 ** S.swift;
            S.gen.forEach((g, i) => {
                g.t += dt / cycle;
                if (g.t < 1) return;
                g.t -= 1;
                g.flash = 1;
                gain(40, true);
                S.shipped++;
                if (sites.length) {
                    /* the copy builds a piece of an app you chose */
                    const w = sites[i % sites.length];
                    w.built += 1;
                    if (S.beams.length < 90 && Math.random() < 0.5) S.beams.push({ g: i, w, t: 0 });
                } else if (S.packets.length < 500) S.packets.push({ at: i, t: 0 });
            });
            for (const p of S.packets) {
                p.t += dt / 0.15;
                if (p.t >= 1) {
                    const g = S.gen[p.at];
                    if (g.parent < 0) { p.done = true; S.coreFlash = Math.min(1, S.coreFlash + 0.2); } else { p.at = g.parent; p.t -= 1; }
                }
            }
            S.packets = S.packets.filter((p) => !p.done);
            for (const g of S.gen) if (g.flash) g.flash = Math.max(0, g.flash - dt * 3);
        }
        if (S.act3) {
            S.ideaClock -= dt;
            const ideas = S.worlds.filter((w) => w.state === 'idea').length;
            if (ideas < ideaCap() && S.ideaClock <= 0) { addIdea(); S.ideaClock = S.open ? 0.8 : 2.2; }
            const live = S.worlds.filter((w) => w.state === 'live');
            const lend = S.nest ? live.length * 6 * dt / (2.2 * 0.8 ** S.swift) : 0;
            const sites = building();
            for (const w of S.worlds) {
                w.flash = Math.max(0, w.flash - dt * 1.5);
                if (w.state === 'build') {
                    if (sites.length && lend) w.built += lend / sites.length;
                    if (!w.reviewed && w.built >= w.need / 2) {
                        w.state = 'review';
                        w.built = Math.floor(w.need / 2);
                        if (!S.reviewSeen) { S.reviewSeen = true; banner('It needs your review', 'It can build anything. Whether it should ship is your call: click the app.', 3.2); }
                    } else if (w.built >= w.need) launch(w);
                }
                if (w.state === 'live' && w.users < w.target) {
                    const add = Math.min(w.target - w.users, Math.max(1, w.target * 0.25 * dt));
                    w.users += add;
                    S.users += add;
                }
                if (w.state === 'live') gain(w.users * 0.06 * dt * (S.nest ? 2 : 1), true);
            }
            for (const b of S.beams) b.t += dt / 0.9;
            S.beams = S.beams.filter((b) => b.t < 1);
            const next = MILESTONES[S.milestone];
            if (next && S.users >= next) {
                S.milestone++;
                banner(`${fmt(next)} people`, 'use apps you chose to build. It keeps going: pick the next one.', 2.4);
            }
        }
        for (const f of S.floaters) { f.y -= dt * 0.7; f.life -= dt; }
        S.floaters = S.floaters.filter((f) => f.life > 0);
        for (const r of S.rings) r.t += dt;
        S.rings = S.rings.filter((r) => r.t < (r.big ? 1.6 : 0.7));
        if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) ui.banner?.classList.remove('show'); }

        /* Camera: the board and the app, then pull back as the copies spread */
        let [x0, y0, x1, y1] = bounds();
        if (S.bloomAt >= 0) {
            const [cx, cy] = centre();
            const age = clamp((time - S.bloomAt) / 1.4, 0, 1);
            let outer = S.gen.length ? S.gen[S.gen.length - 1].r + 1.2 : spiral().r0;
            if (S.act3) {
                const far = Math.max(-1, ...S.worlds.map((w) => w.o));
                outer = Math.max(outer, orbitR(Math.max(0, far)) + 1.9);
                if (S.open) outer += 4.5;
            }
            S.outer = outer;
            const R = Math.max((x1 - x0) / 2, (y1 - y0) / 2, outer * age);
            x0 = cx - R; x1 = cx + R; y0 = cy - R; y1 = cy + R;
        }
        const e2 = reduced ? 1 : 1 - Math.exp(-dt * 2.4);
        view.x += ((x0 + x1) / 2 - view.x) * e2;
        view.y += ((y0 + y1) / 2 - view.y) * e2;
        view.w += (x1 - x0 - view.w) * e2;
        view.h += (y1 - y0 - view.h) * e2;

        uiClock -= dt;
        if (uiClock <= 0) { uiClock = 0.12; syncUi(false); }
    };

    /* Drawing */
    const scale = () => Math.min((region.x1 - region.x0) / view.w, (region.y1 - region.y0) / view.h) * 0.96;
    const sx = (x) => (region.x0 + region.x1) / 2 + (x - view.x) * scale();
    const sy = (y) => (region.y0 + region.y1) / 2 + (y - view.y) * scale();
    const rr = (x, y, w, h, r) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    };
    const label = (str, x, y, px, color, weight = 800, font = 'Montserrat, system-ui, sans-serif', align = 'center') => {
        ctx.font = `${weight} ${px}px ${font}`;
        ctx.fillStyle = color;
        ctx.textAlign = align;
        ctx.textBaseline = 'middle';
        ctx.fillText(str, x, y);
    };
    const fit = (str, px, max, weight = 800, font = 'Montserrat, system-ui, sans-serif') => {
        ctx.font = `${weight} ${px}px ${font}`;
        if (ctx.measureText(str).width <= max) return str;
        let s = str;
        while (s.length > 2 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
        return `${s}…`;
    };
    const hit = (wx, wy, w, h, k, fn) => hits.push({ x0: sx(wx) - (w * k) / 2, y0: sy(wy) - (h * k) / 2, x1: sx(wx) + (w * k) / 2, y1: sy(wy) + (h * k) / 2, fn });
    const pulse = () => (reduced ? 1 : 0.55 + 0.45 * Math.sin(time * 5));
    /* The plotting grid is printed once per resize. */
    const grid = document.createElement('canvas');
    const plotGrid = () => {
        grid.width = canvas.width;
        grid.height = canvas.height;
        const c = grid.getContext('2d');
        c.scale(dpr, dpr);
        c.fillStyle = '#0e0c0a';
        c.fillRect(0, 0, W, H);
        const pitch = W < 700 ? 22 : 32;
        c.fillStyle = 'rgba(200,164,112,.32)';
        for (let x = 0; x <= W; x += pitch) {
            for (let y = 0; y <= H; y += pitch) {
                c.fillRect(x, y, 1.5, 1.5);
                if (x % (pitch * 4) === 0 && y % (pitch * 4) === 0) {
                    c.fillRect(x - 4, y, 10, 1);
                    c.fillRect(x, y - 4, 1, 10);
                }
            }
        }
    };

    function orbitDial(x, y, r, count, color) {
        ctx.save();
        ctx.translate(x, y);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
            ctx.rotate(2 * Math.PI / count);
            ctx.moveTo(0, r);
            ctx.lineTo(0, r + (i % 5 ? .046 : .1) * r);
        }
        ctx.stroke();
        ctx.restore();
    }

    /* A folded sheet, brackets, a test and an outbound arrow. */
    const symbols = [
        new Path2D('M4 2h10l6 6v14H4z M14 2v6h6 M8 12h8 M8 16h6'),
        new Path2D('M7 6l-5 6 5 6 M17 6l5 6-5 6 M14 2l-4 20'),
        new Path2D('M4 12l6 6 11-13 M20 13v8H2V3h13'),
        new Path2D('M3 9L22 2l-7 19-4-9z M11 12L22 2 M2 22l5-5 M1 17l3-3'),
    ];
    function glyph(stage, x, y, size, color) {
        ctx.save();
        ctx.translate(x - size / 2, y - size / 2);
        ctx.scale(size / 24, size / 24);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.1;
        ctx.stroke(symbols[stage]);
        ctx.restore();
    }

    function modulePath(x, y, w, h) {
        const notch = 0; /* DEUS draws square modules */
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + w, y);
        ctx.lineTo(x + w, y + h - notch);
        ctx.lineTo(x + w - notch, y + h);
        ctx.lineTo(x, y + h);
        ctx.closePath();
    }

    function guide(stage, k) {
        const [wx, wy] = nodeAt(stage, 0);
        const x = sx(wx);
        const y = sy(wy);
        const w = NW * k;
        const h = NH * k;
        modulePath(x - w / 2, y - h / 2, w, h);
        ctx.strokeStyle = 'rgba(200,164,112,.36)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
        glyph(stage, x, y - h * .15, h * .32, '#8d7755');
        label(STAGES[stage].name, x, y + h * .22, clamp(k * .24, 10, 17), '#bba98c', 600);
    }

    const wire = (ax, ay, bx, by, k, alpha, flow) => {
        const x1 = sx(ax);
        const y1 = sy(ay);
        const x2 = sx(bx);
        const y2 = sy(by);
        const mx = (x1 + x2) / 2;
        ctx.lineWidth = Math.max(1, 0.035 * k);
        ctx.strokeStyle = `rgba(200,164,112,${alpha})`;
        ctx.setLineDash(flow ? [0.14 * k, 0.12 * k] : []);
        ctx.lineDashOffset = reduced ? 0 : -time * k * 0.8;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        if (portrait) ctx.bezierCurveTo(x1, (y1 + y2) / 2, x2, (y1 + y2) / 2, x2, y2);
        else ctx.bezierCurveTo(mx, y1, mx, y2, x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);
    };
    const socket = (wx, wy, w, h, k, title, cost, fn) => {
        const x = sx(wx);
        const y = sy(wy);
        const afford = cost <= S.credits;
        const width = w * k;
        const height = h * k;
        const bg = afford ? '#c8a470' : NODE2;
        const color = afford ? NODE : '#d9cbb3';
        modulePath(x - width / 2, y - height / 2, width, height);
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.lineWidth = Math.max(1, .035 * k);
        ctx.strokeStyle = afford ? PAPER : '#6f5a3d';
        ctx.stroke();
        if (afford) {
            ctx.fillStyle = PAPER;
            ctx.fillRect(x - width / 2, y + height / 2 + 3, (width - height * .18) * (.5 + .5 * pulse()), 2);
        }
        const px = clamp(k * .24, 10, 17);
        label(fit(width < 48 ? title : '+ ' + title, px, width - 5), x, y - height * .135, px, color);
        if (height >= 26) label(cost ? fmt(cost) + ' cr' : 'free', x, y + height * .19, clamp(.18 * k, 9, 13), color, 500, MONO);
        hit(wx, wy, w, h, k, fn);
    };

    const drawNode = (s, r, n, k, badge) => {
        const [wx, wy] = nodeAt(s, r);
        const x = sx(wx);
        const y = sy(wy);
        const w = NW * k;
        const h = NH * k;
        const st = STAGES[s];
        const f = n.job;
        const waiting = !n.auto && f;
        const active = n.auto || waiting;
        const color = waiting ? NODE : PAPER;
        const edge = active ? ACC : '#9d8a6c';
        modulePath(x - w / 2, y - h / 2, w, h);
        ctx.fillStyle = waiting ? PAPER : n.auto ? '#8a6a3e' : NODE2;
        ctx.fill();
        ctx.strokeStyle = n.flash > 0 ? PAPER : edge;
        ctx.lineWidth = n.flash > 0 ? 2.5 : 1;
        ctx.stroke();
        hit(wx, wy, NW, NH, k, () => {
            if (work(n)) return;
            tryBuild((at) => at[0] === 'node' && at[1] === s);
        });
        if (S.bloomAt >= 0 || k < 18) {
            glyph(s, x, y, h * .62, color);
            return;
        }
        const px0 = clamp(.25 * k, 10, 18);
        const title = n.auto ? st.bot : st.name;
        const titleSize = Math.max(9, Math.min(px0, (w - 5) / (title.length * .54)));
        if (h >= 46) glyph(s, x, y - h * .28, h * .24, color);
        const yTitle = h >= 46 ? y + h * .02 : y - h * .13;
        label(fit(title, titleSize, w - 4), x, yTitle, titleSize, color);
        const sub = n.auto ? 'LV ' + S.lvl[s] : f ? 'TAP' : 'MANUAL';
        if (h >= 28) label(sub, x, yTitle + px0 * .99, clamp(k * .16, 8, 12), color, 500, MONO);
        if (f) {
            ctx.fillStyle = waiting ? '#8a6a3e' : ACC;
            ctx.fillRect(x - w / 2, y + h / 2 - 4, (w - h * .18) * clamp(f.prog, 0, 1), 4);
            if (!portrait && k > 32) label(fit(f.name, px0 * .65, w + 10, 500, MONO), x, y + h / 2 + px0 * .72, px0 * .65, PAPER, 500, MONO);
        }
        if (badge) {
            const bx = x + w / 2 - 2;
            const by = y - h / 2 + 2;
            const br = clamp(0.17 * k, 6, 11);
            ctx.beginPath();
            ctx.arc(bx, by, br * (0.92 + 0.08 * pulse()), 0, 6.2832);
            ctx.fillStyle = ACC;
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(bx - br * 0.42, by + br * 0.2);
            ctx.lineTo(bx, by - br * 0.25);
            ctx.lineTo(bx + br * 0.42, by + br * 0.2);
            ctx.lineWidth = Math.max(1.5, br * 0.26);
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.strokeStyle = NODE;
            ctx.stroke();
            ctx.lineCap = 'butt';
        }
    };

    /* App preview: every shipped feature is a block */
    const blockLayout = (count) => {
        const a = app();
        const top = a.y - a.h / 2 + 0.52;
        const innerH = a.h - 0.66;
        const innerW = a.w - 0.3;
        const cols = portrait ? (count <= 8 ? 4 : count <= 18 ? 6 : 8) : count <= 8 ? 2 : count <= 18 ? 3 : 4;
        const bh = portrait ? (count <= 8 ? 0.82 : 0.56) : Math.min(0.62, (innerW / cols) * 0.62);
        const rows = Math.max(1, Math.floor((innerH + 0.08) / (bh + 0.08)));
        return { a, top, innerW, cols, rows, bh, first: Math.max(0, count - rows * cols) };
    };
    const blockRect = (j, L) => {
        const gap = 0.08;
        const bw = (L.innerW - gap * (L.cols - 1)) / L.cols;
        const c = j % L.cols;
        const r = Math.floor(j / L.cols);
        return { x: L.a.x - L.innerW / 2 + c * (bw + gap), y: L.top + r * (L.bh + gap), w: bw, h: L.bh };
    };
    const drawApp = (k) => {
        const a = app();
        const x = sx(a.x - a.w / 2);
        const y = sy(a.y - a.h / 2);
        const w = a.w * k;
        const h = a.h * k;
        modulePath(x, y, w, h);
        ctx.fillStyle = '#120f0c';
        ctx.fill();
        ctx.lineWidth = Math.max(1, 0.04 * k);
        ctx.strokeStyle = 'rgba(243,238,230,.55)';
        ctx.stroke();
        const bar = .42 * k;
        ctx.fillStyle = '#8a6a3e';
        ctx.fillRect(x, y, w, bar);
        const px = clamp(k * .21, 8, 14);
        if (S.bloomAt < 0 && w > 77) label('APP     v0.' + S.blocks.length, x + .14 * k, y + bar / 2, px, PAPER, 500, MONO, 'left');
        if (!S.blocks.length) {
            const cx = x + w / 2;
            const cy = y + h / 2;
            const size = Math.min(w * .3, h * .22);
            for (let i = 2; i >= 0; i--) {
                const mid = cy + (i - 1) * size * .3;
                ctx.beginPath();
                ctx.moveTo(cx, mid - size * .43);
                ctx.lineTo(cx + size, mid);
                ctx.lineTo(cx, mid + size * .43);
                ctx.lineTo(cx - size, mid);
                ctx.closePath();
                ctx.fillStyle = i === 0 ? '#8a6a3e' : NODE2;
                ctx.fill();
                ctx.strokeStyle = ACC;
                ctx.lineWidth = 1;
                ctx.stroke();
            }
            if (w > 122) label('Awaiting first release', cx, cy + size * .92 + 6, clamp(.18 * k, 9, 15), '#d9cbb3', 500, MONO);
            return;
        }
        const L = blockLayout(S.blocks.length);
        for (let j = 0; j < S.blocks.length - L.first; j++) {
            const b = S.blocks[L.first + j];
            const R = blockRect(j, L);
            const bx = sx(R.x);
            const by = sy(R.y);
            const bw = R.w * k;
            const bh = R.h * k;
            modulePath(bx, by, bw, bh);
            ctx.fillStyle = b.flash ? `rgba(200,164,112,${0.25 + 0.5 * b.flash})` : '#8a6a3e';
            ctx.fill();
            if (b.broken) {
                ctx.setLineDash([3, 3]);
                ctx.strokeStyle = PAPER;
                ctx.lineWidth = 1.2;
                ctx.stroke();
                ctx.setLineDash([]);
                if (bh > 12) label('bug', bx + bw / 2, by + bh / 2, clamp(bh * 0.4, 7, 11), PAPER, 700, MONO);
                continue;
            }
            if (bw < 16 || bh < 10) continue;
            ctx.fillStyle = 'rgba(243,238,230,.55)';
            const p = Math.max(2, bh * 0.18);
            const iw = bw - p * 2;
            const ih = bh - p * 2;
            const ix = bx + p;
            const iy = by + p;
            if (b.kind === 'form') { ctx.fillRect(ix, iy, iw * 0.7, ih * 0.18); ctx.fillRect(ix, iy + ih * 0.38, iw * 0.7, ih * 0.18); ctx.fillStyle = ACC; ctx.fillRect(ix, iy + ih * 0.76, iw * 0.35, ih * 0.24); }
            else if (b.kind === 'list') { for (let i = 0; i < 3; i++) ctx.fillRect(ix, iy + i * ih * 0.38, iw * (0.9 - i * 0.15), ih * 0.18); }
            else if (b.kind === 'chart') { for (let i = 0; i < 4; i++) { const hh = ih * [0.45, 0.8, 0.6, 1][i]; ctx.fillRect(ix + i * iw * 0.26, iy + ih - hh, iw * 0.18, hh); } }
            else if (b.kind === 'media') { ctx.beginPath(); ctx.arc(ix + ih / 2, iy + ih / 2, ih / 2, 0, 6.2832); ctx.fill(); ctx.fillRect(ix + ih + p, iy + ih * 0.2, iw - ih - p, ih * 0.2); ctx.fillRect(ix + ih + p, iy + ih * 0.6, (iw - ih - p) * 0.6, ih * 0.2); }
            else if (b.kind === 'bar') { ctx.fillRect(ix, iy + ih * 0.3, iw, ih * 0.4); }
            else { rr(ix, iy + ih * 0.2, ih * 1.2, ih * 0.6, ih * 0.3); ctx.fill(); ctx.fillStyle = ACC; ctx.beginPath(); ctx.arc(ix + ih * 0.9, iy + ih / 2, ih * 0.22, 0, 6.2832); ctx.fill(); ctx.fillStyle = 'rgba(243,238,230,.55)'; ctx.fillRect(ix + ih * 1.5, iy + ih * 0.4, iw - ih * 1.5, ih * 0.2); }
        }
        if (L.first && S.bloomAt < 0) label(`+${L.first} more`, x + w - 0.15 * k, y + h - 0.16 * k, px * 0.75, 'rgba(243,238,230,.6)', 500, MONO, 'right');
    };

    /* Act three, drawn: orbits, ideas, apps as planets lit by the core,
       beams from the copies that build them, and other teams' systems. */
    const gpos = (g) => {
        const [cx, cy] = centre();
        const c = Math.cos(S.spin);
        const s = Math.sin(S.spin);
        return [cx + g.x * c - g.y * s, cy + g.x * s + g.y * c];
    };
    const drawGalaxy = (x, y, r, j) => {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 0.5);
        g.addColorStop(0, 'rgba(234,216,184,.55)');
        g.addColorStop(1, 'rgba(190,150,95,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
        ctx.fillStyle = 'rgba(230,210,176,.7)';
        const turn = (reduced ? 0 : time * 0.12) + j * 1.3;
        for (let i = 0; i < 46; i++) {
            const t = i / 46;
            const arm = i % 2 ? Math.PI : 0;
            const a = turn + arm + t * 4.2;
            const d = r * (0.12 + 0.88 * t);
            const size = Math.max(1, r * 0.045 * (1 - t * 0.6));
            ctx.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.62, size, size);
        }
    };
    const drawWorld = (w, k) => {
        const [wx, wy] = worldPos(w);
        const [cx, cy] = centre();
        const x = sx(wx);
        const y = sy(wy);
        const grow = 1 - (1 - clamp((time - w.born) / 0.7, 0, 1)) ** 3;
        const px = clamp(0.3 * k, 9, 14);
        if (w.state === 'idea') {
            const R = (0.72 + 0.05 * pulse()) * k * grow;
            ctx.beginPath();
            ctx.arc(x, y, R, 0, 6.2832);
            ctx.fillStyle = 'rgba(200,164,112,.08)';
            ctx.fill();
            ctx.setLineDash([Math.max(2, 0.1 * k), Math.max(2, 0.08 * k)]);
            ctx.lineWidth = Math.max(1, 0.05 * k);
            ctx.strokeStyle = `rgba(200,164,112,${0.55 + 0.4 * pulse()})`;
            ctx.stroke();
            ctx.setLineDash([]);
            tag(2, grow * (k > 9 ? 1 : 0.75), [
                [w.name, x, y - R - px * 0.9, px, PAPER, 700],
                k > 9 && ['idea · build it', x, y + R + px * 0.85, px * 0.78, ACC, 500, MONO],
            ]);
            hit(wx, wy, 2.6, 2.6, k, () => aim(w));
            return;
        }
        const live = w.state === 'live';
        const R = (live ? 0.95 : 0.8) * k * (1 + 0.25 * w.flash);
        /* light comes from the core */
        const dx = cx - wx;
        const dy = cy - wy;
        const dl = Math.hypot(dx, dy) || 1;
        const lx = dx / dl;
        const ly = dy / dl;
        if (live) {
            const halo = ctx.createRadialGradient(x, y, R * 0.6, x, y, R * 2.4);
            halo.addColorStop(0, `rgba(200,164,112,${0.32 + 0.3 * w.flash})`);
            halo.addColorStop(1, 'rgba(200,164,112,0)');
            ctx.fillStyle = halo;
            ctx.fillRect(x - R * 2.4, y - R * 2.4, R * 4.8, R * 4.8);
        }
        const tilt = -0.35;
        if (w.look === 0) {
            ctx.beginPath();
            ctx.ellipse(x, y, R * 1.75, R * 0.48, tilt, Math.PI, Math.PI * 2);
            ctx.lineWidth = Math.max(1, R * 0.16);
            ctx.strokeStyle = 'rgba(216,205,188,.5)';
            ctx.stroke();
        }
        const body = ctx.createRadialGradient(x + lx * R * 0.5, y + ly * R * 0.5, R * 0.1, x, y, R * 1.05);
        body.addColorStop(0, live ? '#fbf3e4' : '#dcc092');
        body.addColorStop(0.45, live ? '#a67c43' : '#5e4526');
        body.addColorStop(1, '#0e0c0a');
        ctx.beginPath();
        ctx.arc(x, y, R, 0, 6.2832);
        ctx.fillStyle = body;
        ctx.fill();
        if (w.look === 1 || w.look === 3) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(x, y, R, 0, 6.2832);
            ctx.clip();
            if (w.look === 1) {
                ctx.fillStyle = 'rgba(243,238,230,.14)';
                for (const b of [-0.45, -0.05, 0.38]) ctx.fillRect(x - R, y + b * R, R * 2, R * 0.16);
            } else {
                ctx.fillStyle = 'rgba(14,12,10,.35)';
                for (const [a, d, r] of [[0.6, 0.45, 0.18], [2.4, 0.5, 0.13], [4.1, 0.3, 0.1]]) {
                    ctx.beginPath();
                    ctx.arc(x + Math.cos(a) * d * R, y + Math.sin(a) * d * R, r * R, 0, 6.2832);
                    ctx.fill();
                }
            }
            ctx.restore();
        }
        if (w.look === 0) {
            ctx.beginPath();
            ctx.ellipse(x, y, R * 1.75, R * 0.48, tilt, 0, Math.PI);
            ctx.lineWidth = Math.max(1, R * 0.16);
            ctx.strokeStyle = 'rgba(240,233,220,.75)';
            ctx.stroke();
        }
        if (w.look === 2 || live) {
            const n = w.look === 2 ? w.moons : 1;
            for (let j = 0; j < n; j++) {
                const a = (reduced ? 0 : time * (0.9 - j * 0.2)) + j * 2.1;
                ctx.beginPath();
                ctx.arc(x + Math.cos(a) * R * 1.55, y + Math.sin(a) * R * 0.7, Math.max(1.5, R * 0.13), 0, 6.2832);
                ctx.fillStyle = 'rgba(240,233,220,.85)';
                ctx.fill();
            }
        }
        if (live && S.nest) {
            ctx.fillStyle = ACC;
            for (let j = 0; j < 8; j++) {
                const a = (reduced ? 0 : -time * 1.6) + (j / 8) * 6.2832;
                const sz = Math.max(1.5, R * 0.1);
                ctx.fillRect(x + Math.cos(a) * R * 2.05 - sz / 2, y + Math.sin(a) * R * 2.05 - sz / 2, sz, sz);
            }
        }
        if (!live) {
            ctx.lineWidth = Math.max(1.5, 0.08 * k);
            ctx.beginPath();
            ctx.arc(x, y, R + 0.22 * k, 0, 6.2832);
            ctx.strokeStyle = 'rgba(243,238,230,.12)';
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(x, y, R + 0.22 * k, -Math.PI / 2, -Math.PI / 2 + 6.2832 * clamp(w.built / w.need, 0, 1));
            ctx.strokeStyle = ACC;
            ctx.stroke();
        }
        if (w.state === 'review') {
            for (const m of [0.45, 0.85]) {
                ctx.beginPath();
                ctx.arc(x, y, R + (m + 0.25 * pulse()) * k, 0, 6.2832);
                ctx.lineWidth = Math.max(1, 0.05 * k);
                ctx.strokeStyle = `rgba(243,238,230,${0.9 - m * 0.6})`;
                ctx.stroke();
            }
            hit(wx, wy, 2.8, 2.8, k, () => approve(w));
        }
        const sub = live ? `${fmt(w.users)} users` : w.state === 'review' ? 'review it · click' : `${Math.floor((100 * w.built) / w.need)}% built`;
        tag(w.state === 'review' ? 0 : live ? 3 : 1, 1, [
            [w.name, x, y - R - 0.42 * k - px * 0.4, px, PAPER, 700],
            !(k < 9 && live) && [sub, x, y + R + 0.42 * k + px * 0.5, px * 0.78, w.state === 'review' ? PAPER : live ? 'rgba(243,238,230,.75)' : ACC, w.state === 'review' ? 700 : 500, MONO],
        ]);
    };
    /* labels are placed after every world is drawn: the most urgent first, and
       any label that would overlap one already placed is left out */
    let tags = [];
    const tag = (pri, alpha, lines) => tags.push({ pri, alpha, lines: lines.filter(Boolean) });
    const placeTags = () => {
        const boxes = [];
        tags.sort((a, b) => a.pri - b.pri);
        for (const t of tags) {
            const own = t.lines.map(([str, x, y, px, , weight = 800, font = 'Montserrat, system-ui, sans-serif']) => {
                ctx.font = `${weight} ${px}px ${font}`;
                const hw = ctx.measureText(str).width / 2 + 3;
                return [x - hw, y - px * 0.6, x + hw, y + px * 0.6];
            });
            if (t.pri > 0 && own.some((a) => boxes.some((b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]))) continue;
            boxes.push(...own);
            ctx.globalAlpha = t.alpha;
            for (const l of t.lines) label(...l);
            ctx.globalAlpha = 1;
        }
        tags = [];
    };
    const drawAct3 = (k) => {
        const [cx, cy] = centre();
        const ox = sx(cx);
        const oy = sy(cy);
        if (S.open) {
            const R = S.outer + 2;
            for (let j = 0; j < 6; j++) {
                const a = (j / 6) * 6.2832 + 0.4 + S.spin * 0.6;
                const gx = cx + Math.cos(a) * R;
                const gy = cy + Math.sin(a) * R;
                const gr = Math.max(30, 6.5 * k);
                drawGalaxy(sx(gx), sy(gy), gr, j);
                label(`team ${j + 2}`, sx(gx), sy(gy) + gr * 0.7, clamp(0.5 * k, 10, 13), 'rgba(243,238,230,.6)', 500, MONO);
            }
        }
        ctx.setLineDash([Math.max(2, 0.08 * k), Math.max(4, 0.24 * k)]);
        ctx.lineWidth = Math.max(1, 0.03 * k);
        for (let o = 0; o < orbitsOpen(); o++) {
            ctx.beginPath();
            ctx.arc(ox, oy, orbitR(o) * k, 0, 6.2832);
            ctx.strokeStyle = `rgba(200,164,112,${0.24 - o * 0.03})`;
            ctx.stroke();
        }
        ctx.setLineDash([]);
        for (const w of S.worlds) {
            if (w.state !== 'build' && w.state !== 'review') continue;
            const [wx, wy] = worldPos(w);
            const g = ctx.createLinearGradient(ox, oy, sx(wx), sy(wy));
            g.addColorStop(0, 'rgba(200,164,112,0)');
            g.addColorStop(1, `rgba(200,164,112,${w.state === 'build' ? 0.5 : 0.18})`);
            ctx.strokeStyle = g;
            ctx.lineWidth = Math.max(1, 0.12 * k);
            ctx.beginPath();
            ctx.moveTo(ox, oy);
            ctx.lineTo(sx(wx), sy(wy));
            ctx.stroke();
        }
        ctx.globalCompositeOperation = 'lighter';
        const ps = Math.max(7, 0.45 * k);
        for (const b of S.beams) {
            const g = S.gen[b.g];
            if (!g) continue;
            const [ax, ay] = gpos(g);
            const [bx, by] = worldPos(b.w);
            const e = b.t * b.t * (3 - 2 * b.t);
            ctx.drawImage(SPARK, sx(ax + (bx - ax) * e) - ps / 2, sy(ay + (by - ay) * e) - ps / 2, ps, ps);
        }
        ctx.globalCompositeOperation = 'source-over';
        for (const w of S.worlds) drawWorld(w, k);
        placeTags();
    };

    const draw = () => {
        const k = scale();
        hits = [];
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.drawImage(grid, 0, 0, W, H);
        const [cx, cy] = centre();
        if (S.bloomAt < 0) {
            orbitDial(sx(cx), sy(cy), k * (portrait ? 3.78 : 4.77), 144, 'rgba(200,164,112,.36)');
        } else {
            orbitDial(sx(cx), sy(cy), (spiral().r0 - .88) * k, 120, ACC);
        }
        if (S.shake > 0) ctx.translate((Math.random() - 0.5) * S.shake * 16, (Math.random() - 0.5) * S.shake * 16);
        const off = S.offers || offers();
        const has = (pred) => off.find(pred);

        /* The copies around the board */
        if (S.bloomAt >= 0) {
            const c = Math.cos(S.spin);
            const s = Math.sin(S.spin);
            const pos = (g) => [cx + g.x * c - g.y * s, cy + g.x * s + g.y * c];
            const { r0 } = spiral();
            const age = clamp(time - S.bloomAt, 0, 1);
            // Follow every 21st placement along the visible Fibonacci arms.
            ctx.beginPath();
            for (let j = 0; j < 21; j++) {
                for (let i = j; i < S.gen.length; i += 21) {
                    const [x, y] = pos(S.gen[i]);
                    if (i === j) ctx.moveTo(sx(x), sy(y));
                    else ctx.lineTo(sx(x), sy(y));
                }
            }
            ctx.strokeStyle = 'rgba(200,164,112,.24)';
            ctx.lineWidth = Math.max(1, k * .16);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(sx(cx), sy(cy), (r0 - 0.5) * k * age, 0, 6.2832);
            ctx.lineWidth = Math.max(1, 0.05 * k);
            ctx.strokeStyle = `rgba(200,164,112,${0.3 + 0.4 * S.coreFlash})`;
            ctx.stroke();
            ctx.lineWidth = Math.max(0.6, 0.03 * k);
            ctx.strokeStyle = 'rgba(200,164,112,.55)';
            ctx.beginPath();
            for (const g of S.gen) {
                const [gx, gy] = pos(g);
                if (g.parent >= 0) {
                    const [px, py] = pos(S.gen[g.parent]);
                    ctx.moveTo(sx(gx), sy(gy));
                    ctx.lineTo(sx(px), sy(py));
                } else {
                    const a = Math.atan2(gy - cy, gx - cx);
                    ctx.moveTo(sx(gx), sy(gy));
                    ctx.lineTo(sx(cx + Math.cos(a) * (r0 - 0.5)), sy(cy + Math.sin(a) * (r0 - 0.5)));
                }
            }
            ctx.stroke();
            /* each copy is a tiny four-step pipeline, lit as it ships */
            const cw = Math.max(8, 1.33 * k);
            const ch = Math.max(4, .53 * k);
            for (const g of S.gen) {
                const [gx, gy] = pos(g);
                ctx.save();
                ctx.translate(sx(gx), sy(gy));
                ctx.rotate(Math.atan2(gy - cy, gx - cx) + .72);
                modulePath(-cw / 2, -ch / 2, cw, ch);
                ctx.fillStyle = g.flash ? PAPER : '#8a6a3e';
                ctx.fill();
                ctx.strokeStyle = ACC;
                ctx.lineWidth = Math.max(.6, k * .045);
                ctx.stroke();
                const lit = Math.floor(clamp(g.t, 0, .999) * 4);
                for (let i = 0; i < 4; i++) {
                    ctx.fillStyle = g.flash ? '#8a6a3e' : i <= lit ? PAPER : NODE;
                    ctx.fillRect(cw * (-.405 + i * .21), -ch * .26, cw * .155, ch * .52);
                }
                ctx.restore();
            }
            ctx.globalCompositeOperation = 'lighter';
            const ps = Math.max(9, .88 * k);
            for (const p of S.packets) {
                const g = S.gen[p.at];
                const [ax, ay] = pos(g);
                let bx;
                let by;
                if (g.parent >= 0) [bx, by] = pos(S.gen[g.parent]);
                else { const a = Math.atan2(ay - cy, ax - cx); bx = cx + Math.cos(a) * (r0 - 0.5); by = cy + Math.sin(a) * (r0 - 0.5); }
                ctx.drawImage(SPARK, sx(ax + (bx - ax) * p.t) - ps / 2, sy(ay + (by - ay) * p.t) - ps / 2, ps, ps);
            }
            ctx.globalCompositeOperation = 'source-over';
        }

        if (S.act3) drawAct3(k);

        /* Loom band */
        if (S.loom) {
            const lx0 = sx(portrait ? .35 : COLX[0] - NW / 2 - .2);
            const lx1 = sx(portrait ? 8.05 : COLX[3] + NW / 2 + .2);
            const ly = sy(LOOM[1]);
            rr(lx0, ly - 0.16 * k, lx1 - lx0, 0.32 * k, 0.16 * k);
            ctx.fillStyle = 'rgba(200,164,112,.12)';
            ctx.fill();
            ctx.lineWidth = Math.max(1, 0.03 * k);
            ctx.strokeStyle = 'rgba(200,164,112,.6)';
            ctx.stroke();
            ctx.strokeStyle = 'rgba(200,164,112,.45)';
            ctx.beginPath();
            const step = 0.3 * k;
            const shift = reduced ? 0 : (time * k * 0.6) % step;
            for (let xx = lx0 + 0.2 * k - shift; xx < lx1 - 0.1 * k; xx += step) {
                if (xx < lx0 + 0.1 * k) continue;
                ctx.moveTo(xx, ly - 0.1 * k);
                ctx.lineTo(xx + step * 0.5, ly + 0.1 * k);
            }
            ctx.stroke();
            if (k > 24 && S.bloomAt < 0) label('Loom · steps run in parallel', sx(LOOM[0]), ly + 0.38 * k, clamp(0.17 * k, 8, 12), 'rgba(200,164,112,.9)', 500, MONO);
        } else {
            const o = has((it) => it.id === 'loom');
            if (o) socket(LOOM[0], LOOM[1], 2.6, 0.95, k, 'Loom', o.cost, () => tryBuild((at) => at[0] === 'loom'));
        }

        /* Live routes run through the same coordinates as the packages. */
        const a = app();
        wire(USERS[0] + .78, USERS[1], INBOX[0] - .7, INBOX[1], k, .6, S.shipped > 0);
        if (S.cond) wire(INBOX[0] + .7, INBOX[1], COND[0] - .32, COND[1], k, .8, true);
        const start = S.cond ? COND : INBOX;
        const edge = (stage, lane, end) => {
            const [x, y] = nodeAt(stage, lane);
            return portrait ? [x, y + end * NH / 2] : [x + end * NW / 2, y];
        };
        const slots = (s) => S.nodes[s].flatMap((node, lane) => (node || lane === 0) ? [lane] : []);
        STAGES.forEach((_, s) => {
            const built = !!S.nodes[s][0];
            for (const lane of slots(s)) {
                if (!s) {
                    const from = portrait ? [start[0], start[1] + .35] : [start[0] + (S.cond ? .32 : .7), start[1]];
                    wire(...from, ...edge(s, lane, -1), k, .6, built);
                } else {
                    for (const prev of slots(s - 1)) {
                        wire(...edge(s - 1, prev, 1), ...edge(s, lane, -1), k, built ? .68 : .24, built);
                    }
                }
                if (s === 3) {
                    const destination = portrait ? [a.x, a.y - a.h / 2] : [a.x - a.w / 2, a.y];
                    wire(...edge(s, lane, 1), ...destination, k, built ? .68 : .24, built);
                }
            }
            if (!built && !has((it) => it.id === 'you' + s)) guide(s, k);
        });

        /* Users, or the genesis core that replaced them */
        {
            const x = sx(USERS[0]);
            const y = sy(USERS[1]);
            const r = 0.78 * k;
            orbitDial(x, y, r * 1.12, 45, ACC);
            if (S.genesis) {
                const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.6);
                g.addColorStop(0, `rgba(200,164,112,${0.45 + 0.35 * S.coreFlash})`);
                g.addColorStop(1, 'rgba(200,164,112,0)');
                ctx.fillStyle = g;
                ctx.fillRect(x - r * 2.6, y - r * 2.6, r * 5.2, r * 5.2);
            }
            ctx.beginPath();
            ctx.arc(x, y, r, 0, 6.2832);
            ctx.fillStyle = S.genesis ? NODE2 : NODE;
            ctx.fill();
            ctx.lineWidth = Math.max(1, 0.05 * k);
            ctx.strokeStyle = S.genesis ? ACC : 'rgba(243,238,230,.7)';
            ctx.stroke();
            const px = clamp(.29 * k, 9, 18);
            if (S.bloomAt >= 0) {
                ctx.fillStyle = PAPER;
                ctx.beginPath();
                ctx.arc(x, y, r * .42, 0, Math.PI * 2);
                ctx.fill();
            } else if (S.genesis) {
                label('Genesis', x, y - px * 0.4, px * 0.9, PAPER);
                label('core', x, y + px * 0.55, px * 0.9, PAPER);
            } else {
                label(fmt(S.users), x, y - px * 0.25, px * 1.1, PAPER);
                label('users', x, y + px * 0.67, clamp(px * .71, 8, 14), 'rgba(243,238,230,.7)', 500, MONO);
            }
            const o = has((it) => it.at[0] === 'users');
            if (o) {
                const afford = o.cost <= S.credits;
                ctx.setLineDash([0.12 * k, 0.09 * k]);
                ctx.beginPath();
                ctx.arc(x, y, r + 0.22 * k, 0, 6.2832);
                ctx.lineWidth = Math.max(1, 0.04 * k);
                ctx.strokeStyle = afford ? `rgba(200,164,112,${0.5 + 0.5 * pulse()})` : 'rgba(243,238,230,.3)';
                ctx.stroke();
                ctx.setLineDash([]);
                if (!portrait) label(`${o.name} · ${fmt(o.cost)} cr`, x, y + r + .5 * k, clamp(.17 * k, 8, 12), afford ? ACC : 'rgba(243,238,230,.55)', 600, MONO);
            }
            hit(USERS[0], USERS[1], 1.8, 1.8, k, () => tryBuild((at) => at[0] === 'users'));
        }

        /* Inbox */
        {
            const x = sx(INBOX[0]);
            const y = sy(INBOX[1]);
            const w = 1.4 * k;
            const h = 0.9 * k;
            const can = !S.cond && S.inbox.length && S.nodes[0][0] && S.q[0].length < 3;
            modulePath(x - w / 2, y - h / 2, w, h);
            ctx.fillStyle = NODE;
            ctx.fill();
            ctx.lineWidth = Math.max(1, (can ? 0.07 : 0.04) * k);
            ctx.strokeStyle = can ? `rgba(200,164,112,${0.5 + 0.5 * pulse()})` : 'rgba(243,238,230,.6)';
            ctx.stroke();
            const px = clamp(.29 * k, 9, 18);
            if (S.bloomAt >= 0) {
                glyph(0, x, y, h * .69, ACC);
            } else {
                label('Inbox', x, y - px * .4, px, PAPER);
                const count = `${S.inbox.length}/${capacity()}`;
                label(can && w > 66 ? count + ' · take' : count, x, y + px * .55, Math.max(8, px * .72), can ? ACC : '#d9cbb3', 500, MONO);
            }
            hit(INBOX[0], INBOX[1], 1.4, 1.6, k, () => { if (can) { S.clicks++; take(); } });
        }

        /* Conductor */
        if (S.cond) {
            const x = sx(COND[0]);
            const y = sy(COND[1]);
            const r = 0.34 * k;
            ctx.beginPath();
            ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath();
            ctx.fillStyle = NODE2;
            ctx.fill();
            ctx.lineWidth = Math.max(1, 0.04 * k);
            ctx.strokeStyle = ACC;
            ctx.stroke();
            if (k > 24 && S.bloomAt < 0) label('Conductor', x, y + r + 0.22 * k, clamp(0.17 * k, 8, 12), ACC, 600, MONO);
        } else {
            const o = has((it) => it.id === 'cond');
            if (o) socket(COND[0], COND[1] - (portrait ? 0 : 1.25), portrait ? 2.5 : 1.7, 0.95, k, 'Conductor', o.cost, () => tryBuild((at) => at[0] === 'cond'));
        }

        /* Steps and their empty slots */
        STAGES.forEach((st, s) => {
            S.nodes[s].forEach((n, r) => {
                if (!n) return;
                const badge = off.some((it) => it.at[0] === 'node' && it.at[1] === s && r === 0 && it.cost <= S.credits);
                drawNode(s, r, n, k, badge);
            });
            for (const it of off) {
                if (it.at[0] !== 'slot' || it.at[1] !== s) continue;
                const [wx, wy] = nodeAt(s, it.at[2]);
                socket(wx, wy, NW, NH, k, it.at[2] && NW * k >= 112 ? st.bot : st.name, it.cost, () => tryBuild((at) => at[0] === 'slot' && at[1] === s));
            }
            if (S.q[s].length > 1 && k > 22 && S.bloomAt < 0) {
                const [qx, qy] = queueAt(s);
                const x = sx(portrait ? qx - .62 : qx);
                const y = sy(portrait ? qy : qy - .52);
                label(String(S.q[s].length), x, y, clamp(.18 * k, 8, 13), PAPER, 700, MONO);
            }
        });

        drawApp(k);

        /* Features in flight */
        const fw = 0.34 * k;
        const fh = 0.2 * k;
        const card = (f, alpha) => {
            ctx.globalAlpha = alpha;
            rr(sx(f.x) - fw / 2, sy(f.y) - fh / 2, fw, fh, Math.min(3, fh / 3));
            ctx.fillStyle = f.hot ? ACC : PAPER;
            ctx.fill();
            ctx.globalAlpha = 1;
        };
        S.inbox.slice(0, 6).forEach((f) => card(f, 0.95));
        S.q.forEach((q) => q.slice(0, 4).forEach((f) => card(f, 0.95)));
        S.flying.forEach((f) => card(f, 0.9));

        /* Self-building sparks */
        ctx.globalCompositeOperation = 'lighter';
        for (const p of S.sparks) {
            const e = 1 - (1 - p.t) ** 2;
            const x = p.x0 + (p.x1 - p.x0) * e;
            const y = p.y0 + (p.y1 - p.y0) * e - Math.sin(p.t * Math.PI) * 1.6;
            const ps = Math.max(14, 0.9 * k);
            ctx.drawImage(SPARK, sx(x) - ps / 2, sy(y) - ps / 2, ps, ps);
        }
        ctx.globalCompositeOperation = 'source-over';

        for (const r of S.rings) {
            const p = r.t / (r.big ? 1.6 : 0.7);
            ctx.lineWidth = Math.max(1, 0.05 * k);
            ctx.strokeStyle = `rgba(200,164,112,${(1 - p) * 0.8})`;
            ctx.beginPath();
            ctx.arc(sx(r.x), sy(r.y), r.big ? p * Math.max(W, H) * 0.6 : (0.5 + p * 1.4) * k, 0, 6.2832);
            ctx.stroke();
        }
        for (const f of S.floaters) {
            ctx.globalAlpha = clamp(f.life * 1.5, 0, 1);
            label(f.text, sx(f.x), sy(f.y), clamp((f.strong ? 0.3 : 0.2) * k, 9, f.strong ? 20 : 13), f.strong ? ACC : PAPER, f.strong ? 800 : 500, f.strong ? undefined : MONO);
        }
        ctx.globalAlpha = 1;
    };

    /* Loop and wiring */
    const frame = (t) => {
        const dt = Math.min(0.05, (t - last) / 1000 || 0);
        last = t;
        update(dt);
        S.offers = offers();
        draw();
        raf = requestAnimationFrame(frame);
    };
    const measure = () => {
        const c = canvas.getBoundingClientRect();
        dpr = Math.min(2, devicePixelRatio || 1);
        W = Math.max(1, c.width);
        H = Math.max(1, c.height);
        const width = Math.round(W * dpr);
        const height = Math.round(H * dpr);
        if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
            plotGrid();
        }
        /* a hidden panel measures as an empty box at 0,0: leave it out */
        const rectOf = (el) => { const r = el?.getBoundingClientRect(); return r && r.width && r.height ? r : null; };
        const st = rectOf(ui.stats);
        const dk = rectOf(ui.dock);
        const sh = rectOf(ui.aside);
        const side = sh && sh.width && sh.left - c.left > W * 0.5;
        region = {
            x0: 12,
            x1: side ? sh.left - c.left - 12 : W - 12,
            y0: st ? st.bottom - c.top + 10 : 12,
            y1: (dk ? dk.top : side ? c.bottom : sh?.top ?? c.bottom) - c.top - 10,
        };
        if (!side && sh && sh.width) region.y1 = Math.min(region.y1, sh.top - c.top - 10);
        portrait = (W <= 700 && H > W) || (region.x1 - region.x0) / Math.max(1, region.y1 - region.y0) < 1.15;
        if (portrait) {
            NW = 2.4;
            USERS = [1.3, -.35];
            INBOX = [4.2, -.35];
            COND = [7.1, -.35];
            LOOM = [4.2, 8.18];
        } else {
            NW = 1.62;
            USERS = [-2.2, 0];
            INBOX = [0, 0];
            COND = [1.12, 0];
            LOOM = [6, 2.65];
        }
        const [x0, y0, x1, y1] = bounds();
        if (S && S.bloomAt < 0) Object.assign(view, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 });
    };
    const run = () => {
        cancelAnimationFrame(raf);
        last = performance.now();
        raf = requestAnimationFrame(frame);
    };
    const reset = () => {
        S = fresh();
        time = 0;
        bannerT = 0;
        ui.banner?.classList.remove('show');
        syncUi(true);
        measure();
    };
    const start = () => { reset(); run(); };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };

    dialog.addEventListener('game:start', start);
    dialog.addEventListener('close', stop);
    document.addEventListener('visibilitychange', () => {
        if (!dialog.open) return;
        if (document.hidden) stop(); else run();
    });
    const geometryObserver = new ResizeObserver(() => {
        if (dialog.open) measure();
    });
    [box, ui.stats, ui.aside, ui.dock].forEach((el) => geometryObserver.observe(el));
    canvas.addEventListener('click', (e) => {
        if (!S) return;
        const c = canvas.getBoundingClientRect();
        const x = e.clientX - c.left;
        const y = e.clientY - c.top;
        for (let i = hits.length - 1; i >= 0; i--) {
            const h = hits[i];
            if (x >= h.x0 && x <= h.x1 && y >= h.y0 && y <= h.y1) { h.fn(); syncUi(false); return; }
        }
    });
    ui.act?.addEventListener('click', () => {
        if (!S) return;
        task()?.run();
        syncUi(false);
    });
    ui.restart?.addEventListener('click', reset);
    dialog.factoryDebug = {
        give: (n) => { S.credits += n; },
        offers: () => offers().map((it) => ({ id: it.id, cost: it.cost })),
        buy: (id) => buy(id),
        act: () => { const t = task(); if (t) t.run(); return t ? t.label : null; },
        ff(seconds) { for (let i = 0; i < seconds * 30; i++) update(1 / 30); },
        info: () => ({ credits: Math.floor(S.credits), users: S.users, shipped: S.shipped, clicks: S.clicks, inbox: S.inbox.length, queues: S.q.map((q) => q.length),
            nodes: S.nodes.map((c) => c.map((n) => (n ? (n.auto ? 'bot' : 'you') : '-')).join('')), lvl: [...S.lvl], cond: S.cond, loom: S.loom,
            genesis: S.genesis, self: S.self, blocks: S.blocks.length, broken: S.blocks.filter((b) => b.broken).length, gen: S.gen.length,
            act3: S.act3, ideas: S.worlds.filter((w) => w.state === 'idea').length, building: building().length,
            review: S.worlds.filter((w) => w.state === 'review').length, live: S.launched, scout: S.scout, swift: S.swift, nest: S.nest, open: S.open }),
        aimFirst: () => { const w = S.worlds.find((x) => x.state === 'idea'); return w ? aim(w) : false; },
        approveAll: () => S.worlds.filter((w) => w.state === 'review').forEach(approve),
    };
})();
