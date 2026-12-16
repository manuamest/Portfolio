/* "The app that builds itself": an incremental game about the kind of system
   I work on at DEUS. You start by running every step of a feature by hand,
   earn credits for each one you ship and decide what to build next: a
   ghostwriter, a loom, a conductor, more agents, faster models, reusable
   blocks, checkpoints so crashed agents do not lose their work, and finally a
   genesis core that comes up with new pipelines by itself. From there the
   system grows on its own, pipeline after pipeline, until you point it at
   itself. The names are invented for the game, not the product's.
   A toy drawn on a 2D canvas, not the real product. The loop only runs while
   the dialog is open. */
(() => {
    'use strict';
    const dialog = document.getElementById('game-deus');
    const canvas = document.getElementById('factory');
    if (!dialog || !canvas) return;
    const ctx = canvas.getContext('2d');
    const $ = (id) => document.getElementById(id);
    const box = canvas.parentElement;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ui = {
        credits: $('f-credits'), rate: $('f-rate'), shipped: $('f-shipped'), self: $('f-self'),
        shop: $('f-shop'), act: $('f-act'), say: $('f-say'), banner: $('f-banner'), restart: $('f-restart'),
        stats: box.querySelector('.f-stats'), dock: box.querySelector('.f-dock'), aside: box.querySelector('.f-shop'),
    };

    const PAPER = '#f2f4f8';
    const ACC = '#8ea6ff';
    const STEPS = ['Spec', 'Code', 'Test', 'Ship'];
    const VERB = ['Write the spec', 'Write the code', 'Run the tests', 'Ship it'];
    const NX = [-3, -1, 1, 3];
    const GAP = 1.7;
    const MAX = 380;
    const SPREAD = 1.55;
    const HOLE = 48;
    const GOLDEN = 2.39996;
    const BUS = SPREAD * Math.sqrt(HOLE) - 1.6;
    const SPARK = (() => {
        const c = document.createElement('canvas');
        c.width = c.height = 32;
        const g = c.getContext('2d');
        const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
        grad.addColorStop(0, 'rgba(240,245,255,1)');
        grad.addColorStop(0.2, 'rgba(120,150,255,.9)');
        grad.addColorStop(1, 'rgba(80,110,255,0)');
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
    let seed = 11;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const dust = Array.from({ length: 220 }, () => [rnd(), rnd(), rnd() < 0.08 ? 1.6 : 0.9, 0.12 + rnd() * 0.3]);

    let S = null;
    let W = 1;
    let H = 1;
    let dpr = 1;
    let raf = 0;
    let last = 0;
    let time = 0;
    let uiClock = 0;
    let region = { x0: 0, y0: 0, x1: 1, y1: 1 };
    const view = { x: 0, y: 0, w: 10, h: 4 };

    const fresh = () => ({
        credits: 0, earned: 0, freeEarned: 0, shipped: 0, clicks: 0, crashes: 0,
        up: { code: false, flow: false, orch: false, lanes: 1, models: 0, reuse: 0, check: false, ucf: false, tpl: 0, self: false },
        lanes: [], gen: [], packets: [], floaters: [], rings: [],
        spawnClock: 0, spawnEvery: 0.36, rateAcc: 0, rateClock: 0, rate: 0,
        bloomAt: -1, finale: false, spin: 0, shake: 0, coreFlash: 0, autoClock: 0, toast: '', toastT: 0, said: '',
    });

    /* Economy */
    const stepTime = () => 0.55 / (1 + 0.35 * S.up.models);
    const value = () => 10 * (1 + 0.6 * S.up.reuse);
    const genPeriod = () => 2.4 / (1 + 0.3 * S.up.models);
    const genValue = () => 3 * value();
    const manual = (k) => !S.up.orch && (k === 0 || (!S.up.flow && (!S.up.code || k === 3)));
    const capped = (n) => (S.up.self ? Infinity : n);

    const ITEMS = [
        { id: 'code', name: 'Ghostwriter', desc: 'Writes the code and its tests. You only spec and ship.',
            cost: () => 20, show: () => true, owned: () => S.up.code, buy: () => { S.up.code = true; } },
        { id: 'flow', name: 'Loom', desc: 'Weaves the four steps into one thread: one click runs a whole feature.',
            cost: () => 40, show: () => S.up.code, owned: () => S.up.flow, buy: () => { S.up.flow = true; } },
        { id: 'orch', name: 'Conductor', desc: 'Starts the next feature on its own. Income without clicks.',
            cost: () => 80, show: () => S.up.flow, owned: () => S.up.orch, buy: () => { S.up.orch = true; } },
        { id: 'agent', name: 'Agent', desc: 'One more lane running features in parallel.', repeat: true,
            cost: () => 60 * 1.55 ** (S.up.lanes - 1), show: () => S.up.orch, level: () => S.up.lanes, max: () => 6, manualOnly: true,
            buy: () => { S.up.lanes++; S.lanes.push(makeLane()); } },
        { id: 'models', name: 'Faster models', desc: 'Every step runs 35% faster.', repeat: true,
            cost: () => 60 * 1.7 ** S.up.models, show: () => S.up.orch, level: () => S.up.models, max: () => capped(10),
            buy: () => { S.up.models++; } },
        { id: 'reuse', name: 'Reusable blocks', desc: 'Each feature is worth 60% more.', repeat: true,
            cost: () => 90 * 1.85 ** S.up.reuse, show: () => S.up.orch, level: () => S.up.reuse, max: () => capped(10),
            buy: () => { S.up.reuse++; } },
        { id: 'check', name: 'Checkpoints', desc: 'A crashed agent resumes from its last step instead of losing the work.',
            cost: () => 250, show: () => S.up.orch && S.up.lanes >= 2, owned: () => S.up.check,
            buy: () => { S.up.check = true; S.lanes.forEach((l) => { if (l.down) reboot(l, true); }); } },
        { id: 'ucf', name: 'Genesis core', desc: 'Comes up with new features and designs their pipelines by itself. This is where it starts to grow.', big: true,
            cost: () => 900, show: () => S.up.orch && S.up.lanes >= 2, owned: () => S.up.ucf, buy: () => bloom() },
        { id: 'tpl', name: 'Blueprints', desc: 'The core designs new pipelines 30% faster.', repeat: true,
            cost: () => 1500 * 2.1 ** S.up.tpl, show: () => S.up.ucf, level: () => S.up.tpl, max: () => capped(6),
            buy: () => { S.up.tpl++; S.spawnEvery *= 0.7; } },
        { id: 'self', name: 'Point it at itself', desc: 'The core starts buying its own upgrades.', big: true,
            cost: () => 25000, show: () => S.up.ucf, owned: () => S.up.self,
            buy: () => { S.up.self = true; S.up.check = true; S.spawnEvery *= 0.6; S.rings.push({ x: 0, y: 0, t: 0, big: true }); S.shake = reduced ? 0 : 0.3; } },
    ];

    /* Lanes: one agent each, running Spec, Code, Test and Ship */
    const makeLane = () => {
        const l = { job: null, down: false, crash: 0, flash: 0, note: '', noteT: 0 };
        newJob(l);
        return l;
    };
    function newJob(l) { l.job = { pos: 0, go: !manual(0), fast: false, touched: false }; }
    const wake = () => S.lanes.forEach((l) => {
        if (l.job && !l.job.go && !l.down && !manual(Math.floor(l.job.pos))) l.job.go = true;
    });

    const gain = (v, free) => {
        S.credits += v;
        S.earned += v;
        if (free) S.freeEarned += v;
        S.rateAcc += v;
    };

    function ship(l, i) {
        gain(value(), !l.job.touched);
        S.shipped++;
        l.flash = 0.4;
        if (S.floaters.length < 24) S.floaters.push({ x: NX[3], y: laneY(i) - 0.7, text: `+${fmt(value())}`, life: 1 });
        newJob(l);
    }
    function reach(l, i, k) {
        const j = l.job;
        j.fast = false;
        if (k >= 4) { ship(l, i); return; }
        if (manual(k)) { j.pos = k; j.go = false; }
    }
    const crash = (l) => {
        S.crashes++;
        if (S.up.check) { l.crash = 0.9; return; }
        l.down = true;
        l.job.pos = 0;
        l.job.go = false;
    };
    function reboot(l, auto) {
        l.down = false;
        l.note = auto ? 'resumed' : 'rebooted · work lost';
        l.noteT = 1.6;
        newJob(l);
        if (!auto) S.clicks++;
    }
    const help = (l, i) => {
        if (l.down) { reboot(l, false); return; }
        const j = l.job;
        if (!j || l.crash > 0) return;
        S.clicks++;
        j.touched = true;
        if (!j.go) { j.go = true; j.fast = true; return; }
        const before = Math.floor(j.pos);
        j.pos = Math.min(j.pos + 0.6, before + 1);
        if (Math.floor(j.pos) > before) reach(l, i, Math.floor(j.pos));
    };
    const laneY = (i) => (i - (S.lanes.length - 1) / 2) * GAP;

    /* The bloom: generated flows placed on a sunflower spiral, each one wired
       to the closest older flow, so income streams in along the branches. */
    function bloom() {
        S.up.ucf = true;
        S.bloomAt = time;
        S.spawnClock = 1.1;
        S.shake = reduced ? 0 : 0.5;
        S.rings.push({ x: 0, y: 0, t: 0, big: true });
        banner('Genesis core online', 'It designs its own pipelines now. Watch.', 2.6);
    }
    const spawn = () => {
        const n = S.gen.length;
        const r = SPREAD * Math.sqrt(n + HOLE);
        const a = n * GOLDEN;
        const g = { x: Math.cos(a) * r, y: Math.sin(a) * r, r, parent: -1, t: Math.random(), born: time };
        let best = 4.4;
        for (let i = 0; i < n; i++) {
            const o = S.gen[i];
            if (o.r >= r - 0.2) continue;
            const d = Math.hypot(o.x - g.x, o.y - g.y);
            if (d < best) { best = d; g.parent = i; }
        }
        S.gen.push(g);
        S.rings.push({ x: g.x, y: g.y, t: 0, gen: true });
        if (S.gen.length === MAX) finale();
    };
    const finale = () => {
        S.finale = true;
        banner('It no longer needs you.', `${fmt(S.shipped)} features shipped · ${S.clicks} clicks from you`, 7);
    };

    let bannerT = 0;
    function banner(title, sub, hold) {
        if (!ui.banner) return;
        ui.banner.innerHTML = `<b>${title}</b><span>${sub}</span>`;
        ui.banner.classList.add('show');
        bannerT = hold;
    }

    /* Shop */
    const buttons = new Map();
    const buildShop = () => {
        if (!ui.shop) return;
        ui.shop.textContent = '';
        buttons.clear();
        for (const it of ITEMS) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = `f-item${it.big ? ' f-big' : ''}`;
            b.innerHTML = `<span class="f-name"><b>${it.name}</b><i></i></span><small>${it.desc}</small><span class="f-cost"></span>`;
            b.addEventListener('click', () => buy(it));
            ui.shop.append(b);
            buttons.set(it, b);
        }
    };
    function buy(it) {
        const cost = it.cost();
        if (S.credits < cost) return;
        if (it.repeat ? it.level() >= it.max() : it.owned()) return;
        S.credits -= cost;
        S.clicks++;
        it.buy();
        wake();
        syncUi(true);
    }
    const autoBuy = () => {
        const pick = ITEMS.filter((it) => it.repeat && !it.manualOnly && it.show() && it.level() < it.max() && it.cost() <= S.credits)
            .sort((a, b) => a.cost() - b.cost())[0];
        if (!pick) return;
        S.credits -= pick.cost();
        pick.buy();
        wake();
        S.toast = `The factory bought: ${pick.name}`;
        S.toastT = 1.4;
    };

    const hint = () => {
        const u = S.up;
        if (S.finale) return 'That is the job: build the thing that builds the thing.';
        if (S.toastT > 0) return S.toast;
        if (u.self) return 'Pointed at itself: it designs its own pipelines and buys its own upgrades.';
        if (u.ucf) return S.gen.length < 30 ? 'Every new pipeline wires itself to the last ones. Income streams in along the branches.' : 'Blueprints make it design faster. Pointing it at itself closes the loop.';
        if (u.orch) {
            if (S.lanes.some((l) => l.down)) return 'An agent crashed and lost its work. Click it to reboot it, or buy checkpoints.';
            if (u.lanes < 2) return 'It runs on its own now. Spend on agents, speed or value. Agents sometimes crash.';
            return S.credits < 900 && !u.check && S.crashes ? 'Crashes cost you work. Checkpoints, or straight to the genesis core?' : 'Save for the genesis core. That is where it gets interesting.';
        }
        if (u.flow) return 'One click now runs the whole feature. A conductor would start them for you.';
        if (u.code) return 'Code and tests write themselves. You still spec and ship. Next: the loom.';
        return S.shipped ? 'Ten credits per feature. A ghostwriter costs 20: buy it in the panel.' : 'A feature request comes in. Run its four steps yourself: click the lit step, or the button.';
    };

    const target = () => {
        const down = S.lanes.findIndex((l) => l.down);
        if (down >= 0) return down;
        const waiting = S.lanes.findIndex((l) => l.job && !l.job.go);
        if (waiting >= 0) return waiting;
        let best = 0;
        S.lanes.forEach((l, i) => { if (l.job && l.crash <= 0 && l.job.pos < S.lanes[best].job.pos) best = i; });
        return best;
    };
    const actLabel = () => {
        const i = target();
        const l = S.lanes[i];
        if (l.down) return `Reboot agent ${i + 1}`;
        if (l.job && !l.job.go) return S.up.flow && l.job.pos === 0 ? 'Run it all' : VERB[Math.floor(l.job.pos)];
        return 'Lend a hand';
    };

    function syncUi(force) {
        if (ui.credits) ui.credits.textContent = fmt(S.credits);
        if (ui.rate) ui.rate.textContent = fmt(S.rate);
        if (ui.shipped) ui.shipped.textContent = fmt(S.shipped);
        if (ui.self) ui.self.textContent = String(S.earned ? Math.floor((100 * S.freeEarned) / S.earned) : 0);
        for (const [it, b] of buttons) {
            const shown = it.show() && (it.repeat || !it.owned());
            b.hidden = !shown;
            if (!shown) continue;
            const maxed = it.repeat && it.level() >= it.max();
            const cost = it.cost();
            b.disabled = maxed || S.credits < cost;
            b.querySelector('.f-cost').textContent = maxed ? 'max' : `${fmt(Math.ceil(cost))} credits`;
            b.querySelector('i').textContent = it.repeat ? `×${it.level()}` : '';
            b.classList.toggle('ready', !b.disabled);
        }
        if (ui.act) { ui.act.hidden = S.up.self; ui.act.textContent = actLabel(); }
        const text = hint();
        if (ui.say && (force || text !== S.said)) { ui.say.textContent = text; S.said = text; }
    }

    /* Simulation */
    const update = (dt) => {
        time += dt;
        S.shake = Math.max(0, S.shake - dt);
        S.coreFlash = Math.max(0, S.coreFlash - dt * 2);
        S.toastT = Math.max(0, S.toastT - dt);
        S.lanes.forEach((l, i) => {
            l.flash = Math.max(0, l.flash - dt);
            l.noteT = Math.max(0, l.noteT - dt);
            if (l.down && S.up.self) reboot(l, true);
            if (l.down) return;
            if (l.crash > 0) {
                l.crash -= dt;
                if (l.crash <= 0) { l.note = 'resumed from checkpoint'; l.noteT = 1.4; }
                return;
            }
            const j = l.job;
            if (!j.go) return;
            const before = Math.floor(j.pos);
            j.pos += dt / (j.fast ? 0.22 : stepTime());
            const now = Math.floor(j.pos);
            if (now > before) reach(l, i, now);
            if (S.up.orch && S.up.lanes >= 2 && !S.up.self && j.pos > 0.4 && Math.random() < dt * 0.05) crash(l);
        });

        if (S.up.ucf) {
            if (!reduced) S.spin += dt * 0.025;
            if (S.gen.length < MAX && time > S.bloomAt + 1.1) {
                S.spawnClock -= dt;
                while (S.spawnClock <= 0 && S.gen.length < MAX) {
                    spawn();
                    const floor = S.up.self ? 0.03 : 0.11 * 0.75 ** S.up.tpl;
                    S.spawnEvery = Math.max(floor, S.spawnEvery * 0.982);
                    S.spawnClock += S.spawnEvery;
                }
            }
            const period = genPeriod();
            S.gen.forEach((g, i) => {
                g.t += dt / period;
                if (g.t < 1) return;
                g.t -= 1;
                g.flash = 1;
                gain(genValue(), true);
                S.shipped++;
                if (S.packets.length < 700) S.packets.push({ at: i, t: 0 });
            });
        }
        for (const p of S.packets) {
            p.t += dt / 0.15;
            if (p.t >= 1) {
                const g = S.gen[p.at];
                if (g.parent < 0) { p.done = true; S.coreFlash = Math.min(1, S.coreFlash + 0.25); } else { p.at = g.parent; p.t -= 1; }
            }
        }
        S.packets = S.packets.filter((p) => !p.done);
        if (S.up.self) {
            S.autoClock -= dt;
            if (S.autoClock <= 0) { S.autoClock = 0.5; autoBuy(); }
        }
        for (const g of S.gen) if (g.flash) g.flash = Math.max(0, g.flash - dt * 3);
        for (const f of S.floaters) { f.y -= dt * 0.8; f.life -= dt; }
        S.floaters = S.floaters.filter((f) => f.life > 0);
        for (const r of S.rings) r.t += dt;
        S.rings = S.rings.filter((r) => r.t < (r.big ? 1.6 : 0.7));

        S.rateClock += dt;
        if (S.rateClock >= 0.5) {
            S.rate = S.rate * 0.4 + (S.rateAcc / S.rateClock) * 0.6;
            S.rateAcc = 0;
            S.rateClock = 0;
        }
        if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) ui.banner?.classList.remove('show'); }

        /* Camera: fit the pipeline, then pull back as the spiral grows. */
        const n = S.lanes.length;
        let x0 = S.up.ucf ? -9 : S.up.orch ? -6.9 : -4.1;
        let x1 = 5.2;
        let y0 = -(n * GAP) / 2 - 0.9;
        let y1 = (n * GAP) / 2 + 0.6;
        if (S.up.ucf) {
            const age = clamp((time - S.bloomAt) / 1.2, 0, 1);
            const outer = S.gen.length ? S.gen[S.gen.length - 1].r + 2.4 : 10;
            const R = Math.max(x1, -x0, y1, -y0, outer) * age + Math.max(x1 - x0, y1 - y0) * 0.5 * (1 - age);
            const cx = ((x0 + x1) / 2) * (1 - age);
            x0 = cx - R; x1 = cx + R; y0 = -R; y1 = R;
        }
        const ease = reduced ? 1 : 1 - Math.exp(-dt * 2.4);
        view.x += ((x0 + x1) / 2 - view.x) * ease;
        view.y += ((y0 + y1) / 2 - view.y) * ease;
        view.w += (x1 - x0 - view.w) * ease;
        view.h += (y1 - y0 - view.h) * ease;

        uiClock -= dt;
        if (uiClock <= 0) { uiClock = 0.12; syncUi(false); }
    };

    /* Drawing */
    const scale = () => Math.min((region.x1 - region.x0) / view.w, (region.y1 - region.y0) / view.h) * 0.94;
    const sx = (x) => (region.x0 + region.x1) / 2 + (x - view.x) * scale();
    const sy = (y) => (region.y0 + region.y1) / 2 + (y - view.y) * scale();
    const genPos = (g) => {
        const c = Math.cos(S.spin);
        const s = Math.sin(S.spin);
        return [g.x * c - g.y * s, g.x * s + g.y * c];
    };
    const rr = (x, y, w, h, r) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    };
    const label = (str, x, y, px, color, weight = 800, font = 'Archivo, system-ui, sans-serif', align = 'center') => {
        ctx.font = `${weight} ${px}px ${font}`;
        ctx.fillStyle = color;
        ctx.textAlign = align;
        ctx.textBaseline = 'middle';
        ctx.fillText(str, x, y);
    };
    const MONO = '"JetBrains Mono", ui-monospace, monospace';

    const drawBox = (wx, wy, w, h, lines, k) => {
        const x = sx(wx);
        const y = sy(wy);
        rr(x - (w * k) / 2, y - (h * k) / 2, w * k, h * k, 0.22 * k);
        ctx.fillStyle = '#0b1024';
        ctx.fill();
        ctx.lineWidth = Math.max(1, 0.04 * k);
        ctx.strokeStyle = 'rgba(242,244,248,.7)';
        ctx.stroke();
        const px = clamp(0.24 * k, 7, 18);
        if (k > 9) lines.forEach((t, i) => label(t, x, y + (i - (lines.length - 1) / 2) * px * 1.15, px, PAPER));
    };
    const wire = (ax, ay, bx, by, k, alpha) => {
        const x1 = sx(ax);
        const y1 = sy(ay);
        const x2 = sx(bx);
        const y2 = sy(by);
        const mx = (x1 + x2) / 2;
        ctx.lineWidth = Math.max(1, 0.035 * k);
        ctx.strokeStyle = `rgba(242,244,248,${alpha})`;
        ctx.setLineDash([0.14 * k, 0.12 * k]);
        ctx.lineDashOffset = reduced ? 0 : -time * k * 0.8;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.bezierCurveTo(mx, y1, mx, y2, x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);
    };

    const drawLane = (l, i, k) => {
        const y = laneY(i);
        const j = l.job;
        const at = j ? Math.floor(j.pos) : 0;
        const crashed = l.down || l.crash > 0;
        const nw = 1.5 * k;
        const nh = 0.92 * k;
        const lw = Math.max(1, 0.04 * k);
        if (k < 16) {
            for (let s = 0; s < 4; s++) {
                ctx.fillStyle = crashed ? ACC : s < at ? 'rgba(242,244,248,.75)' : s === at ? ACC : 'rgba(242,244,248,.22)';
                ctx.fillRect(sx(NX[s]) - nw / 2, sy(y) - Math.max(1, nh / 4), nw, Math.max(2, nh / 2));
            }
            return;
        }
        for (let s = 0; s < 3; s++) {
            ctx.strokeStyle = S.up.flow ? 'rgba(242,244,248,.55)' : 'rgba(242,244,248,.18)';
            ctx.lineWidth = lw;
            ctx.beginPath();
            ctx.moveTo(sx(NX[s]) + nw / 2, sy(y));
            ctx.lineTo(sx(NX[s + 1]) - nw / 2, sy(y));
            ctx.stroke();
            if (S.up.check) {
                const d = 0.1 * k;
                const mx = (sx(NX[s]) + sx(NX[s + 1])) / 2;
                ctx.fillStyle = j && j.pos >= s + 1 ? PAPER : '#0b1024';
                ctx.beginPath();
                ctx.moveTo(mx, sy(y) - d);
                ctx.lineTo(mx + d, sy(y));
                ctx.lineTo(mx, sy(y) + d);
                ctx.lineTo(mx - d, sy(y));
                ctx.closePath();
                ctx.fill();
                ctx.strokeStyle = PAPER;
                ctx.stroke();
            }
        }
        for (let s = 0; s < 4; s++) {
            const x = sx(NX[s]) - nw / 2;
            const top = sy(y) - nh / 2;
            const waiting = j && !j.go && at === s && !l.down;
            const active = j && j.go && at === s && !crashed;
            rr(x, top, nw, nh, 0.2 * k);
            ctx.fillStyle = j && at > s ? '#18203d' : '#0b1024';
            ctx.fill();
            if (active) {
                ctx.save();
                ctx.clip();
                ctx.fillStyle = ACC;
                ctx.fillRect(x, top, nw * (j.pos - at), nh);
                ctx.restore();
                rr(x, top, nw, nh, 0.2 * k);
            }
            ctx.lineWidth = lw;
            ctx.strokeStyle = crashed && at === s ? ACC : waiting ? ACC : active || (j && at > s) ? 'rgba(242,244,248,.85)' : 'rgba(242,244,248,.32)';
            ctx.stroke();
            if (waiting && !reduced) {
                const g = (0.08 + 0.06 * Math.sin(time * 6)) * k;
                rr(x - g, top - g, nw + 2 * g, nh + 2 * g, 0.2 * k + g);
                ctx.strokeStyle = 'rgba(110,140,255,.6)';
                ctx.stroke();
            }
            label(STEPS[s], sx(NX[s]), sy(y), clamp(0.3 * k, 8, 22), PAPER);
            const auto = !manual(s);
            if (!S.up.orch && k > 30) label(auto ? 'auto' : 'you', sx(NX[s]), sy(y) + nh / 2 + 0.26 * k, clamp(0.17 * k, 8, 13), auto ? 'rgba(242,244,248,.55)' : ACC, 500, MONO);
        }
        if (S.lanes.length > 1 && k > 22) label(`agent ${i + 1}`, sx(NX[3]) + nw / 2 + 0.22 * k, sy(y), clamp(0.16 * k, 8, 12), 'rgba(242,244,248,.5)', 500, MONO, 'left');
        if (l.down || l.crash > 0 || l.noteT > 0) {
            const msg = l.down ? 'agent down · click to reboot' : l.crash > 0 ? 'agent down · checkpoint saved' : l.note;
            ctx.globalAlpha = l.down || l.crash > 0 ? 1 : clamp(l.noteT, 0, 1);
            label(msg, sx(0), sy(y) - nh / 2 - 0.3 * k, clamp(0.17 * k, 8, 13), l.down ? ACC : PAPER, 500, MONO);
            ctx.globalAlpha = 1;
        }
    };

    const draw = () => {
        const k = scale();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#070b19';
        ctx.fillRect(0, 0, W, H);
        for (const d of dust) {
            ctx.globalAlpha = d[3];
            ctx.fillStyle = PAPER;
            ctx.fillRect(d[0] * W, d[1] * H, d[2], d[2]);
        }
        ctx.globalAlpha = 1;
        if (S.shake > 0) ctx.translate((Math.random() - 0.5) * S.shake * 16, (Math.random() - 0.5) * S.shake * 16);

        /* The spiral of generated flows */
        if (S.up.ucf) {
            const cx = sx(0);
            const cy = sy(0);
            const grow = clamp(S.gen.length / 120, 0, 1);
            const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(40, 13 * k));
            glow.addColorStop(0, `rgba(110,140,255,${0.18 + 0.22 * grow + 0.2 * S.coreFlash})`);
            glow.addColorStop(1, 'rgba(80,110,255,0)');
            ctx.fillStyle = glow;
            ctx.fillRect(cx - 13 * k, cy - 13 * k, 26 * k, 26 * k);

            const bus = clamp((time - S.bloomAt) / 0.9, 0, 1);
            ctx.lineWidth = Math.max(1, 0.07 * k);
            ctx.strokeStyle = `rgba(242,244,248,${0.35 + 0.4 * S.coreFlash})`;
            ctx.beginPath();
            ctx.arc(cx, cy, BUS * k, -Math.PI, -Math.PI + bus * 6.2832);
            ctx.stroke();
            ctx.lineWidth = Math.max(0.6, 0.05 * k);
            ctx.strokeStyle = 'rgba(242,244,248,.22)';
            ctx.beginPath();
            for (const g of S.gen) {
                const [gx, gy] = genPos(g);
                const [px, py] = g.parent < 0 ? [(gx * BUS) / g.r, (gy * BUS) / g.r] : genPos(S.gen[g.parent]);
                const age = clamp((time - g.born) / 0.4, 0, 1);
                ctx.moveTo(sx(px), sy(py));
                ctx.lineTo(sx(px + (gx - px) * age), sy(py + (gy - py) * age));
            }
            ctx.stroke();

            const rad = Math.max(1.4, 0.42 * k);
            for (const g of S.gen) {
                const age = clamp((time - g.born - 0.25) / 0.3, 0, 1);
                if (age <= 0) continue;
                const [gx, gy] = genPos(g);
                const x = sx(gx);
                const y = sy(gy);
                const r = rad * age;
                ctx.fillStyle = g.flash ? `rgba(110,140,255,${0.25 + 0.75 * g.flash})` : '#0b1024';
                ctx.beginPath();
                ctx.arc(x, y, r * (1 + 0.25 * (g.flash || 0)), 0, 6.2832);
                ctx.fill();
                ctx.lineWidth = Math.max(0.8, 0.05 * k);
                ctx.strokeStyle = 'rgba(242,244,248,.45)';
                ctx.stroke();
                if (r > 2.5) {
                    ctx.strokeStyle = ACC;
                    ctx.lineWidth = Math.max(1, 0.09 * k);
                    ctx.beginPath();
                    ctx.arc(x, y, r, -1.5708, -1.5708 + g.t * 6.2832);
                    ctx.stroke();
                }
            }
            ctx.globalCompositeOperation = 'lighter';
            const pr = Math.max(1.3, 0.13 * k);
            for (const p of S.packets) {
                const g = S.gen[p.at];
                const [ax, ay] = genPos(g);
                const [bx, by] = g.parent < 0 ? [(ax * BUS) / g.r, (ay * BUS) / g.r] : genPos(S.gen[g.parent]);
                const x = sx(ax + (bx - ax) * p.t);
                const y = sy(ay + (by - ay) * p.t);
                ctx.drawImage(SPARK, x - pr * 4, y - pr * 4, pr * 8, pr * 8);
            }
            ctx.globalCompositeOperation = 'source-over';
        }
        for (const r of S.rings) {
            const life = r.big ? 1.6 : 0.7;
            const p = r.t / life;
            const [rx, ry] = r.gen ? genPos(r) : [r.x, r.y];
            ctx.strokeStyle = `rgba(110,140,255,${(1 - p) * (r.big ? 0.9 : 0.7)})`;
            ctx.lineWidth = r.big ? 3 : 1.5;
            ctx.beginPath();
            ctx.arc(sx(rx), sy(ry), r.big ? p * Math.max(W, H) * 0.7 : (0.4 + p * 1.6) * k, 0, 6.2832);
            ctx.stroke();
        }

        /* The pipeline: conductor, genesis core and the agents' lanes */
        if (S.up.orch && k > 6) {
            S.lanes.forEach((_, i) => wire(-4.6, 0, -3.75, laneY(i), k, 0.5));
            if (S.up.ucf) wire(-6.75, 0, -6.3, 0, k, 0.6);
            drawBox(-5.45, 0, 1.7, 1, ['Con-', 'ductor'], k);
            if (S.up.ucf) drawBox(-7.75, 0, 2, 1.2, ['Genesis', 'core'], k);
        }
        S.lanes.forEach((l, i) => drawLane(l, i, k));
        for (const f of S.floaters) {
            if (k < 24) break;
            ctx.globalAlpha = clamp(f.life * 1.5, 0, 1);
            label(f.text, sx(f.x), sy(f.y), clamp(0.28 * k, 10, 20), ACC, 800);
        }
        ctx.globalAlpha = 1;
    };

    const frame = (t) => {
        const dt = Math.min(0.05, (t - last) / 1000 || 0);
        last = t;
        update(dt);
        draw();
        raf = requestAnimationFrame(frame);
    };
    const measure = () => {
        const c = canvas.getBoundingClientRect();
        dpr = Math.min(2, devicePixelRatio || 1);
        W = Math.max(1, c.width);
        H = Math.max(1, c.height);
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        const st = ui.stats?.getBoundingClientRect();
        const dk = ui.dock?.getBoundingClientRect();
        const sh = ui.aside?.getBoundingClientRect();
        const side = sh && sh.width && sh.left - c.left > W * 0.5;
        region = {
            x0: 12,
            x1: side ? sh.left - c.left - 12 : W - 12,
            y0: st ? st.bottom - c.top + 14 : 12,
            y1: (dk ? dk.top : side ? c.bottom : sh?.top ?? c.bottom) - c.top - 12,
        };
        if (!side && sh && sh.width) region.y1 = Math.min(region.y1, sh.top - c.top - 12);
    };
    const run = () => {
        cancelAnimationFrame(raf);
        last = performance.now();
        raf = requestAnimationFrame(frame);
    };
    const reset = () => {
        S = fresh();
        S.lanes.push(makeLane());
        time = 0;
        bannerT = 0;
        ui.banner?.classList.remove('show');
        Object.assign(view, { x: -0.4, y: -0.15, w: 9.3, h: 2.6 });
        buildShop();
        syncUi(true);
    };
    const start = () => { reset(); measure(); run(); };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };

    dialog.addEventListener('game:start', start);
    dialog.addEventListener('close', stop);
    document.addEventListener('visibilitychange', () => {
        if (!dialog.open) return;
        if (document.hidden) stop(); else run();
    });
    addEventListener('resize', () => { if (dialog.open) measure(); });
    canvas.addEventListener('click', (e) => {
        if (!S) return;
        const c = canvas.getBoundingClientRect();
        const k = scale();
        const y = e.clientY - c.top;
        const x = e.clientX - c.left;
        let hit = -1;
        S.lanes.forEach((_, i) => {
            if (Math.abs(y - sy(laneY(i))) < (GAP / 2) * k && x > sx(-4) && x < sx(4.4)) hit = i;
        });
        const i = hit >= 0 ? hit : target();
        help(S.lanes[i], i);
        syncUi(false);
    });
    ui.act?.addEventListener('click', () => {
        if (!S) return;
        const i = target();
        help(S.lanes[i], i);
        syncUi(false);
    });
    ui.restart?.addEventListener('click', reset);
    dialog.factoryDebug = {
        give: (n) => { S.credits += n; S.earned += n; },
        info: () => ({ credits: Math.floor(S.credits), lanes: S.lanes.length, gen: S.gen.length, up: { ...S.up }, shipped: S.shipped, clicks: S.clicks, finale: S.finale }),
    };
})();
