/* "The app that builds itself": a playable illustration of the kind of system
   I work on at DEUS. You start by doing every step of a use case by hand and
   install, one by one, the pieces that take the work off your hands: a code
   factory, a flow engine, a use-case factory, an orchestrator with parallel
   agents, checkpoints and, at the end, the system pointed at itself.
   It is a toy drawn on a 2D canvas, not the real product. The loop only runs
   while the dialog is open. */
(() => {
    'use strict';
    const dialog = document.getElementById('game-deus');
    const canvas = document.getElementById('factory');
    if (!dialog || !canvas) return;
    const ctx = canvas.getContext('2d');
    const $ = (id) => document.getElementById(id);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ui = {
        act: $('f-act'), install: $('f-install'), crash: $('f-crash'), restart: $('f-restart'), say: $('f-say'),
        shipped: $('f-shipped'), clicks: $('f-clicks'), self: $('f-self'), bar: $('f-bar'), mods: $('f-mods'), banner: $('f-banner'),
    };

    const PAPER = '#f1efe7';
    const BLUE = '#2647f2';
    const SKY = '#9db7ff';
    const FLAME = '#ff4a2e';
    const GOLD = '#ffc43d';
    const STEPS = ['Spec', 'Code', 'Test', 'Ship'];
    const VERBS = ['Write the spec', 'Write the code', 'Run the tests', 'Ship it'];
    const NAMES = ['invoice parser', 'support triage', 'contract summary', 'lead scoring', 'report writer', 'meeting notes', 'ticket router', 'price monitor', 'onboarding bot', 'data cleaner'];
    const NX = [-3, -1, 1, 3];
    const NW = 1.5;
    const NH = 0.92;
    const GAP = 2.6;
    const TOTAL = 36;
    const FIRST = 'A use case arrives. Nothing is automated yet: do every step yourself.';
    const AFTER_FIRST = 'Shipped, in four clicks. Nobody scales like that. Build a code factory.';
    /* What each module takes off your hands (self), how many use cases you watch
       before the next limit shows up (need), and the two lines that tell the story. */
    const MODS = [
        { cta: 'Install the code factory', self: 22, need: 1,
            on: 'The code factory writes the code and its tests. You only spec and ship.',
            next: 'Two clicks each. Wire the steps together so they run as one flow.' },
        { cta: 'Install the flow engine', self: 42, need: 1,
            on: 'The steps are now nodes in a flow. One click runs the whole thing.',
            next: 'Still one click per use case. Let the system find its own work.' },
        { cta: 'Install the use-case factory', self: 60, need: 2,
            on: 'The use-case factory turns requests into flows. Zero clicks.',
            next: 'One agent is a bottleneck. Orchestrate several in parallel.' },
        { cta: 'Install the orchestrator', self: 74, need: 4,
            on: 'Three agents run in parallel and the orchestrator hands out the work.',
            next: 'An agent died mid-run and its use case started from zero. Add checkpoints.' },
        { cta: 'Install checkpoints', self: 86, need: 3,
            on: 'Every step saves a checkpoint. Crash an agent and watch it resume.',
            next: 'It specs, codes, tests, ships and recovers. Last step: point it at itself.' },
        { cta: 'Point it at itself', self: 86, need: Infinity,
            on: 'The system is now building the system.', next: '' },
    ];

    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const smooth = (t) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
    let seed = 7;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const stars = Array.from({ length: 170 }, () => [rnd(), rnd(), 0.5 + rnd() * 1.4, rnd() * 6.28]);

    let W = 0;
    let H = 0;
    let dpr = 1;
    let raf = 0;
    let last = 0;
    let time = 0;
    let stage = 0;
    let shipped = 0;
    let clicks = 0;
    let since = 0;
    let pending = false;
    let self = 0;
    let lanes = [];
    let sparks = [];
    let beams = [];
    let built = 0;
    let buildClock = 0;
    let finale = false;
    let spin = 0;
    let nameIx = 0;
    let wantCrash = false;
    let crashShown = false;
    let shake = 0;
    let pulse = 0;
    let bannerTimer = 0;
    const view = { x: 0, y: 0, w: 10.4, h: 5 };

    const say = (text) => { if (ui.say) ui.say.textContent = text; };
    const makeLane = (x, y, rot, scale) => ({ x, y, rot, scale, born: time, job: null, crash: 0, flash: 0, rest: 0, note: '', noteT: 0 });
    const give = (l) => { l.job = { name: NAMES[nameIx++ % NAMES.length], pos: 0, go: stage >= 3 }; };

    const hud = () => {
        if (ui.shipped) ui.shipped.textContent = String(shipped);
        if (ui.clicks) ui.clicks.textContent = String(clicks);
        if (ui.self) ui.self.textContent = String(self);
        if (ui.bar) ui.bar.style.transform = `scaleX(${self / 100})`;
        if (ui.mods) {
            [...ui.mods.children].forEach((li, i) => {
                li.classList.toggle('on', i < stage);
                li.classList.toggle('next', i === stage && pending);
            });
        }
        const j = lanes[0] && lanes[0].job;
        let label = '';
        let off = false;
        if (stage === 0) { label = j ? VERBS[clamp(Math.floor(j.pos), 0, 3)] : VERBS[0]; off = !j || j.go; }
        else if (stage === 1) { off = !j || j.go; label = off ? 'Code factory working…' : Math.floor(j.pos) >= 3 ? 'Ship it' : 'Write the spec'; }
        else if (stage === 2) { off = !j || j.go; label = off ? 'Flow running…' : 'Run the flow'; }
        if (ui.act) { ui.act.hidden = !label; ui.act.textContent = label; ui.act.disabled = off; }
        if (ui.install) { ui.install.hidden = !pending; if (pending) ui.install.textContent = MODS[stage].cta; }
        if (ui.crash) ui.crash.hidden = stage < 5;
    };

    const reset = () => {
        stage = 0; shipped = 0; clicks = 0; since = 0; pending = false; self = 0;
        built = 0; buildClock = 0; finale = false; spin = 0; nameIx = 0; wantCrash = false; crashShown = false;
        shake = 0; pulse = 0; bannerTimer = 0; time = 0;
        sparks = []; beams = [];
        lanes = [makeLane(0, 0, 0, 1)];
        lanes[0].born = -1;
        give(lanes[0]);
        Object.assign(view, { x: 0, y: 0, w: 10.4, h: 5 });
        ui.banner?.classList.remove('show');
        say(FIRST);
        hud();
    };

    /* The player's two verbs: do the next step, and install the next module. */
    const act = () => {
        const j = lanes[0] && lanes[0].job;
        if (stage >= 3 || !j || j.go) return;
        clicks++;
        j.go = true;
        hud();
    };

    const unlock = () => {
        pending = true;
        say(stage === 0 ? AFTER_FIRST : MODS[stage - 1].next);
        hud();
    };

    const install = () => {
        if (!pending || stage >= MODS.length) return;
        const mod = MODS[stage];
        clicks++;
        pending = false;
        since = 0;
        stage++;
        self = Math.max(self, mod.self);
        pulse = 1;
        say(mod.on);
        if (stage === 3) lanes.forEach((l) => { if (l.job) l.job.go = true; });
        if (stage === 4) lanes.push(makeLane(0, -GAP, 0, 1), makeLane(0, GAP, 0, 1));
        if (stage === 6) buildClock = 0.9;
        hud();
    };

    const crashOne = (auto) => {
        const pool = lanes.filter((l) => l.job && l.job.go && l.crash <= 0 && l.job.pos > 0.9 && l.job.pos < 3.6 && time - l.born > 1);
        if (!pool.length) return false;
        const core = pool.filter((l) => l.scale === 1);
        const from = core.length && !finale ? core : pool;
        const l = from[Math.floor(Math.random() * from.length)];
        l.crash = 1.4;
        shake = reduced ? 0 : 0.35;
        if (!auto) say(`Agent down at “${STEPS[Math.floor(l.job.pos)]}”. It resumes from the last checkpoint, nothing is lost.`);
        return true;
    };

    const check = () => {
        if (pending || stage >= 6) return;
        const need = stage === 0 ? 1 : MODS[stage - 1].need;
        if (since < need) return;
        if (stage === 4 && !crashShown) { wantCrash = true; return; }
        unlock();
    };

    const ship = (l) => {
        shipped++;
        since++;
        l.flash = 0.5;
        if (!reduced && l.scale === 1 && sparks.length < 80) {
            for (let i = 0; i < 9; i++) sparks.push({ x: l.x + 3.75, y: l.y, vx: 1.5 + Math.random() * 3, vy: (Math.random() - 0.5) * 3, life: 0.7 });
        }
        l.job = null;
        if (stage < 3) give(l); else l.rest = 0.22;
        check();
        hud();
    };

    const addArmLane = (k) => {
        const arm = k % 3;
        const i = Math.floor(k / 3);
        const a = arm * 2.0944 + i * 0.4 + 0.5;
        const r = 8.5 + i * 1.75;
        const l = makeLane(Math.cos(a) * r, Math.sin(a) * r, a + Math.PI / 2, 0.5);
        give(l);
        l.job.pos = Math.random() * 2;
        lanes.push(l);
        beams.push({ x: l.x, y: l.y, life: 0.6 });
    };

    const end = () => {
        finale = true;
        self = 100;
        say('That is the job: build the thing that builds the thing.');
        if (ui.banner) {
            ui.banner.innerHTML = `<b>It no longer needs you.</b><span>${shipped} use cases shipped · ${clicks} clicks from you</span>`;
            ui.banner.classList.add('show');
            bannerTimer = 6;
        }
    };

    const update = (dt) => {
        time += dt;
        pulse = Math.max(0, pulse - dt * 1.2);
        shake = Math.max(0, shake - dt);
        const base = stage >= 6 ? 0.36 : stage >= 4 ? 0.5 : 0.56;
        for (const l of lanes) {
            l.flash = Math.max(0, l.flash - dt);
            l.noteT = Math.max(0, l.noteT - dt);
            if (l.crash > 0) {
                l.crash -= dt;
                if (l.crash <= 0 && l.job) {
                    if (stage >= 5) { l.job.pos = Math.floor(l.job.pos); l.note = 'resumed from checkpoint'; }
                    else { l.job.pos = 0; l.note = 'no checkpoint · starting over'; }
                    l.noteT = 2.2;
                }
                continue;
            }
            if (!l.job) {
                l.rest -= dt;
                if (l.rest <= 0 && stage >= 3) give(l);
                continue;
            }
            const j = l.job;
            if (!j.go) continue;
            const before = Math.floor(j.pos);
            const manual = stage === 0 || (stage === 1 && (before === 0 || before === 3));
            j.pos += dt / (manual ? 0.3 : base);
            const now = Math.floor(j.pos);
            if (now > before) {
                if (now >= 4) { ship(l); continue; }
                if (stage === 0 || (stage === 1 && now === 3)) { j.pos = now; j.go = false; hud(); }
            }
        }
        if (wantCrash && crashOne(true)) { wantCrash = false; crashShown = true; unlock(); }
        if (stage === 6 && built < TOTAL) {
            buildClock -= dt;
            if (buildClock <= 0) {
                buildClock = Math.max(0.15, 0.5 - built * 0.012);
                addArmLane(built++);
                self = 86 + Math.round((14 * built) / TOTAL);
                if (built === TOTAL) end();
                hud();
            }
        }
        if (finale && !reduced) spin += dt * 0.045;
        if (bannerTimer > 0) { bannerTimer -= dt; if (bannerTimer <= 0) ui.banner?.classList.remove('show'); }
        for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; }
        sparks = sparks.filter((s) => s.life > 0);
        for (const b of beams) b.life -= dt;
        beams = beams.filter((b) => b.life > 0);

        /* The camera pulls back every time the system grows. */
        let tx = 0;
        let ty = 0;
        let tw = 10.4;
        let th = 5;
        if (stage >= 3) { tx = -2.7; tw = 15.4; }
        if (stage >= 4) th = 8.4;
        if (stage >= 6) {
            const r = 8.5 + Math.floor(Math.max(0, built - 1) / 3) * 1.75 + 4.5;
            const k = smooth(built / 6);
            tx = -2.7 * (1 - k);
            tw = Math.max(15.4, 2 * r * k);
            th = Math.max(8.4, 2 * r * k);
        }
        const ease = reduced ? 1 : 1 - Math.exp(-dt * 2.6);
        view.x += (tx - view.x) * ease;
        view.y += (ty - view.y) * ease;
        view.w += (tw - view.w) * ease;
        view.h += (th - view.h) * ease;
    };

    /* Drawing */
    /* The HUD covers a band at the top and the dock a band at the bottom, so the
       world is fitted and centred in what is left between them. */
    const top = () => (W < 700 ? 112 : 62);
    const room = () => Math.max(120, H - top() - (W < 700 ? 150 : 158));
    const scale = () => Math.min(W / view.w, room() / view.h);
    const toScreen = (x, y) => {
        const c = Math.cos(spin);
        const s = Math.sin(spin);
        const k = scale();
        return [W / 2 + (x * c - y * s - view.x) * k, top() + room() / 2 + (x * s + y * c - view.y) * k];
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
    const text = (str, x, y, font, color, align = 'center') => {
        ctx.font = font;
        ctx.fillStyle = color;
        ctx.textAlign = align;
        ctx.textBaseline = 'middle';
        ctx.fillText(str, x, y);
    };
    const sans = (px, weight = 700) => `${weight} ${px}px Archivo, system-ui, sans-serif`;
    const mono = (px) => `500 ${px}px "JetBrains Mono", ui-monospace, monospace`;

    const drawSimple = (l, k) => {
        const pos = l.job ? l.job.pos : -1;
        const at = Math.floor(pos);
        const h = Math.max(2, 0.5 * k);
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = l.crash > 0 ? 'rgba(255,74,46,.22)' : 'rgba(38,71,242,.2)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.6 * k, 1.7 * k, 0, 0, 6.2832);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        for (let i = 0; i < 4; i++) {
            ctx.fillStyle = l.crash > 0 ? FLAME : i < at ? SKY : i === at ? GOLD : 'rgba(157,183,255,.3)';
            ctx.fillRect(NX[i] * k - 0.75 * k, -h / 2, 1.5 * k, h);
        }
    };

    const drawDetail = (l, k) => {
        const j = l.job;
        const pos = j ? j.pos : -1;
        const at = Math.floor(pos);
        const nw = NW * k;
        const nh = NH * k;
        const lw = Math.max(1.5, 0.045 * k);
        const down = l.crash > 0;

        for (let i = 0; i < 3; i++) {
            const x1 = NX[i] * k + nw / 2;
            const x2 = NX[i + 1] * k - nw / 2;
            ctx.lineWidth = lw;
            ctx.strokeStyle = stage >= 2 ? 'rgba(157,183,255,.85)' : 'rgba(241,239,231,.25)';
            ctx.setLineDash(stage >= 2 ? [] : [0.1 * k, 0.1 * k]);
            ctx.beginPath();
            ctx.moveTo(x1, 0);
            ctx.lineTo(x2, 0);
            ctx.stroke();
            ctx.setLineDash([]);
            if (stage >= 5) {
                const d = 0.13 * k;
                const mx = (x1 + x2) / 2;
                ctx.beginPath();
                ctx.moveTo(mx, -d);
                ctx.lineTo(mx + d, 0);
                ctx.lineTo(mx, d);
                ctx.lineTo(mx - d, 0);
                ctx.closePath();
                ctx.fillStyle = pos >= i + 1 ? GOLD : '#0d1330';
                ctx.fill();
                ctx.strokeStyle = GOLD;
                ctx.stroke();
            }
        }

        for (let i = 0; i < 4; i++) {
            const cx = NX[i] * k;
            const auto = stage >= 2 || (stage === 1 && (i === 1 || i === 2));
            const waiting = j && !j.go && at === i && !down;
            const active = j && j.go && at === i;
            const done = j && at > i;
            rr(cx - nw / 2, -nh / 2, nw, nh, 0.2 * k);
            ctx.fillStyle = done ? '#1a2a78' : '#0d1330';
            ctx.fill();
            if (active && !down) {
                ctx.save();
                ctx.clip();
                ctx.fillStyle = auto ? BLUE : FLAME;
                ctx.fillRect(cx - nw / 2, -nh / 2, nw * (pos - at), nh);
                ctx.restore();
                rr(cx - nw / 2, -nh / 2, nw, nh, 0.2 * k);
            }
            ctx.lineWidth = lw;
            ctx.strokeStyle = down && at === i ? FLAME : waiting ? FLAME : done || active ? SKY : auto ? 'rgba(157,183,255,.6)' : 'rgba(241,239,231,.42)';
            ctx.stroke();
            if (waiting) {
                const grow = (0.1 + 0.06 * Math.sin(time * 6)) * k;
                rr(cx - nw / 2 - grow, -nh / 2 - grow, nw + grow * 2, nh + grow * 2, 0.2 * k + grow);
                ctx.strokeStyle = 'rgba(255,74,46,.55)';
                ctx.stroke();
            }
            text(STEPS[i], cx, 0, sans(Math.max(9, 0.3 * k), 800), PAPER);
            if (stage < 4 && k > 34) text(auto ? 'auto' : 'you', cx, nh / 2 + 0.26 * k, mono(Math.max(9, 0.17 * k)), auto ? SKY : FLAME);
            if (down && at === i) {
                const d = 0.2 * k;
                ctx.strokeStyle = FLAME;
                ctx.lineWidth = lw * 2;
                ctx.beginPath();
                ctx.moveTo(cx - d, -nh / 2 - 0.55 * k - d);
                ctx.lineTo(cx + d, -nh / 2 - 0.55 * k + d);
                ctx.moveTo(cx + d, -nh / 2 - 0.55 * k - d);
                ctx.lineTo(cx - d, -nh / 2 - 0.55 * k + d);
                ctx.stroke();
            }
        }

        if (stage >= 4 && k > 40) text(`agent ${lanes.indexOf(l) + 1}`, NX[3] * k + nw / 2 + 0.2 * k, 0, mono(Math.max(9, 0.16 * k)), 'rgba(241,239,231,.6)', 'left');

        if (j && !down) {
            const f = pos - at;
            const px = (NX[0] + 2 * (at + smooth((f - 0.55) / 0.45))) * k;
            const py = -nh / 2 - 0.42 * k;
            const size = Math.max(9, 0.17 * k);
            ctx.font = mono(size);
            const tw = ctx.measureText(j.name).width + size * 1.4;
            rr(px - tw / 2, py - size * 0.95, tw, size * 1.9, size * 0.95);
            ctx.fillStyle = GOLD;
            ctx.fill();
            text(j.name, px, py + 0.5, mono(size), '#05070d');
        }
        if (l.noteT > 0 || down) {
            const msg = down ? 'agent down' : l.note;
            ctx.globalAlpha *= down ? 1 : clamp(l.noteT, 0, 1);
            text(msg, 0, nh / 2 + 0.5 * k, mono(Math.max(10, 0.18 * k)), down || stage < 5 ? FLAME : GOLD);
        }
    };

    const drawNode = (x, y, w, h, lines, k) => {
        const [px, py] = toScreen(x, y);
        rr(px - (w * k) / 2, py - (h * k) / 2, w * k, h * k, 0.22 * k);
        ctx.fillStyle = '#101a52';
        ctx.fill();
        ctx.lineWidth = Math.max(1.5, 0.045 * k);
        ctx.strokeStyle = SKY;
        ctx.stroke();
        const size = Math.max(9, 0.25 * k);
        lines.forEach((line, i) => text(line, px, py + (i - (lines.length - 1) / 2) * size * 1.15, sans(size, 800), PAPER));
    };

    const wire = (x1, y1, x2, y2, k) => {
        const [ax, ay] = toScreen(x1, y1);
        const [bx, by] = toScreen(x2, y2);
        const mx = (ax + bx) / 2;
        ctx.lineWidth = Math.max(1.5, 0.045 * k);
        ctx.strokeStyle = 'rgba(157,183,255,.85)';
        ctx.setLineDash([0.16 * k, 0.12 * k]);
        ctx.lineDashOffset = reduced ? 0 : -time * k * 0.9;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.bezierCurveTo(mx, ay, mx, by, bx, by);
        ctx.stroke();
        ctx.setLineDash([]);
    };

    const draw = () => {
        const k = scale();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const bg = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7);
        bg.addColorStop(0, '#0b1338');
        bg.addColorStop(1, '#03040a');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);
        for (const s of stars) {
            ctx.globalAlpha = reduced ? 0.6 : 0.35 + 0.35 * Math.sin(time * 1.3 + s[3]);
            ctx.fillStyle = PAPER;
            ctx.fillRect(s[0] * W, s[1] * H, s[2], s[2]);
        }
        ctx.globalAlpha = 1;
        if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 18, (Math.random() - 0.5) * shake * 18);

        if (pulse > 0) {
            const [cx, cy] = toScreen(0, 0);
            ctx.strokeStyle = `rgba(255,196,61,${pulse * 0.8})`;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(cx, cy, (1 - pulse) * Math.max(W, H) * 0.6, 0, 6.2832);
            ctx.stroke();
        }

        if (stage >= 6) {
            const grow = built / TOTAL;
            const [cx, cy] = toScreen(0, 0);
            const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 9 * k);
            glow.addColorStop(0, `rgba(255,196,61,${0.5 * grow})`);
            glow.addColorStop(0.35, `rgba(255,74,46,${0.24 * grow})`);
            glow.addColorStop(1, 'rgba(255,74,46,0)');
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = glow;
            ctx.fillRect(cx - 9 * k, cy - 9 * k, 18 * k, 18 * k);
            ctx.globalCompositeOperation = 'source-over';
            ctx.lineWidth = Math.max(1, 0.5 * k);
            for (let arm = 0; arm < 3; arm++) {
                ctx.strokeStyle = `rgba(38,71,242,${0.16 * grow})`;
                ctx.beginPath();
                for (let i = 0; i <= Math.floor(built / 3) + 0.5; i += 0.25) {
                    const a = arm * 2.0944 + i * 0.4 + 0.5;
                    const r = 8.5 + i * 1.75;
                    const [px, py] = toScreen(Math.cos(a) * r, Math.sin(a) * r);
                    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
                }
                ctx.stroke();
            }
            for (const b of beams) {
                const [bx, by] = toScreen(b.x, b.y);
                ctx.strokeStyle = `rgba(255,196,61,${b.life})`;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(cx, cy);
                ctx.lineTo(bx, by);
                ctx.stroke();
            }
        }

        if (stage >= 3 && k > 13) {
            ctx.globalAlpha = clamp((k - 13) / 12, 0, 1);
            if (stage >= 4) {
                wire(-7.25, 0, -6.65, 0, k);
                for (let i = 0; i < 3; i++) wire(-4.45, 0, -3.75, lanes[i].y, k);
                drawNode(-5.55, 0, 2.2, 1.3, ['Orchestrator'], k);
            } else {
                wire(-7.25, 0, -3.75, 0, k);
            }
            drawNode(-8.4, 0, 2.3, 1.3, ['Use-case', 'factory'], k);
            ctx.globalAlpha = 1;
        }

        for (const l of lanes) {
            const lk = k * l.scale;
            const [px, py] = toScreen(l.x, l.y);
            if (px < -200 || py < -200 || px > W + 200 || py > H + 200) continue;
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate(l.rot + spin);
            ctx.globalAlpha = clamp((time - l.born) / 0.6, 0, 1);
            if (lk > 22) drawDetail(l, lk); else drawSimple(l, lk);
            ctx.restore();
        }

        ctx.fillStyle = GOLD;
        for (const s of sparks) {
            const [px, py] = toScreen(s.x, s.y);
            ctx.globalAlpha = clamp(s.life * 2, 0, 1);
            ctx.fillRect(px - 2, py - 2, 4, 4);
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
    const resize = () => {
        const box = canvas.getBoundingClientRect();
        dpr = Math.min(2, devicePixelRatio || 1);
        W = Math.max(1, box.width);
        H = Math.max(1, box.height);
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
    };
    const run = () => {
        cancelAnimationFrame(raf);
        last = performance.now();
        raf = requestAnimationFrame(frame);
    };
    const start = () => { reset(); resize(); run(); };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };

    dialog.addEventListener('game:start', start);
    dialog.addEventListener('close', stop);
    document.addEventListener('visibilitychange', () => {
        if (!dialog.open) return;
        if (document.hidden) stop(); else run();
    });
    addEventListener('resize', () => { if (dialog.open) resize(); });
    canvas.addEventListener('click', act);
    ui.act?.addEventListener('click', act);
    ui.install?.addEventListener('click', install);
    ui.restart?.addEventListener('click', reset);
    ui.crash?.addEventListener('click', () => {
        if (stage < 5) return;
        clicks++;
        if (!crashOne(false)) say('No agent is mid-run right now. Try again in a second.');
        hud();
    });
})();
