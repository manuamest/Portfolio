/* "The camera with no operator": a toy football match filmed by an automatic
   camera, as a playable illustration of real-time sports tracking work.
   Everything is simulated and drawn by hand on a 2D canvas: agent-based
   players, a perspective camera on damped springs, dead-ball restarts, goals
   with a slow-motion replay, and a click-to-track mode with live statistics.
   The loop only runs while the dialog is open. */
(() => {
    'use strict';
    const dialog = document.getElementById('game-cinfo');
    const canvas = document.getElementById('match');
    if (!dialog || !canvas) return;
    const ctx = canvas.getContext('2d');
    const $ = (id) => document.getElementById(id);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    /* A short buzz on phones that have one, after the player has touched the page. */
    const buzz = (pattern) => { if (!reduced && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(pattern); };

    const HL = 52.5;
    const HW = 34;
    const GOAL_W = 3.66;
    const GOAL_H = 2.44;
    const FRICTION = 7;
    const GRAVITY = 20;
    const CAM_HOME = [0, -80, 31];
    const TEAMS = [
        { name: 'Red', short: 'RED', c: '#e3262b', dark: '#9e1519' },
        { name: 'White', short: 'WHT', c: '#f4f3f1', dark: '#3a3837' },
    ];
    const NUMS = [1, 2, 4, 5, 3, 8, 6, 10, 7, 9, 11];
    const ROLES = ['Goalkeeper', 'Right back', 'Centre back', 'Centre back', 'Left back', 'Midfielder', 'Holding midfielder', 'Playmaker', 'Right winger', 'Striker', 'Left winger'];
    const HOMES = [[-49, 0], [-36, -21], [-38, -7], [-38, 7], [-36, 21], [-19, -15], [-23, 0], [-19, 15], [-3, -23], [1, 0], [-3, 23]];
    const SKINS = ['#f1c7a3', '#e0ac83', '#c68c5f', '#8d5a3b', '#f6d7bd'];
    const HAIRS = ['#1b1512', '#3a2a1c', '#6b4a2b', '#c9a25c', '#101010'];
    const GX = 14;
    const GY = 9;

    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const rand = (a, b) => a + Math.random() * (b - a);
    const lerp = (a, b, t) => a + (b - a) * t;
    const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);

    /* ---------- Camera ---------- */
    let W = 0;
    let H = 0;
    let dpr = 1;
    let F = 1;
    const cam = { x: 0, y: -80, z: 31, tx: 0, ty: 0, tz: 0, fov: 0.78, py: 0.46 };
    const camV = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, fov: 0, py: 0 };
    const camGoal = { x: 0, y: -80, z: 31, tx: 0, ty: 0, tz: 0, fov: 0.78, py: 0.46 };
    let camW = 2.6;
    const basis = { fx: 0, fy: 1, fz: 0, rx: 1, ry: 0, ux: 0, uy: 0, uz: 1 };
    const NEAR = 0.35;

    const lensSpan = () => W > H * 1.05 ? clamp(H * 1.45, W * .66, W * 1.05) : H * 1.15;
    const aim = () => {
        let fx = cam.tx - cam.x;
        let fy = cam.ty - cam.y;
        let fz = cam.tz - cam.z;
        const fl = Math.hypot(fx, fy, fz) || 1;
        fx /= fl; fy /= fl; fz /= fl;
        let rx = fy;
        let ry = -fx;
        const rl = Math.hypot(rx, ry) || 1;
        rx /= rl; ry /= rl;
        basis.fx = fx; basis.fy = fy; basis.fz = fz;
        basis.rx = rx; basis.ry = ry;
        basis.ux = ry * fz; basis.uy = -rx * fz; basis.uz = rx * fy - ry * fx;
        F = (lensSpan() / 2) / Math.tan(cam.fov / 2);
    };
    /* World point to camera space: [right, up, depth]. */
    const toCam = (x, y, z) => {
        const dx = x - cam.x;
        const dy = y - cam.y;
        const dz = z - cam.z;
        return [dx * basis.rx + dy * basis.ry, dx * basis.ux + dy * basis.uy + dz * basis.uz, dx * basis.fx + dy * basis.fy + dz * basis.fz];
    };
    const scr = (c) => [W / 2 + (c[0] * F) / c[2], H * cam.py - (c[1] * F) / c[2]];
    /* Project a world point; returns [sx, sy, pixels per metre] or null when behind the lens. */
    const project = (x, y, z = 0) => {
        const c = toCam(x, y, z);
        if (c[2] < NEAR) return null;
        return [W / 2 + (c[0] * F) / c[2], H * cam.py - (c[1] * F) / c[2], F / c[2], c[2]];
    };
    const unproject = (sx, sy) => {
        const a = (sx - W / 2) / F;
        const c = (H * cam.py - sy) / F;
        const dx = basis.fx + basis.rx * a + basis.ux * c;
        const dy = basis.fy + basis.ry * a + basis.uy * c;
        let dz = basis.fz + basis.uz * c;
        if (dz > -0.02) dz = -0.02;
        const t = -cam.z / dz;
        return [cam.x + dx * t, cam.y + dy * t];
    };
    const clipNear = (pts) => {
        const out = [];
        for (let i = 0; i < pts.length; i += 1) {
            const a = pts[i];
            const b = pts[(i + 1) % pts.length];
            const ain = a[2] >= NEAR;
            const bin = b[2] >= NEAR;
            if (ain) out.push(a);
            if (ain !== bin) {
                const t = (NEAR - a[2]) / (b[2] - a[2]);
                out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]);
            }
        }
        return out;
    };
    const poly = (pts, fill) => {
        const c = clipNear(pts.map((p) => toCam(p[0], p[1], p[2] || 0)));
        if (c.length < 3) return;
        ctx.beginPath();
        c.forEach((p, i) => {
            const s = scr(p);
            if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]);
        });
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
    };
    /* A world-space segment with a width in metres. */
    const seg = (a, b, width, style, minPx = 0.8) => {
        let ca = toCam(a[0], a[1], a[2] || 0);
        let cb = toCam(b[0], b[1], b[2] || 0);
        if (ca[2] < NEAR && cb[2] < NEAR) return;
        if (ca[2] < NEAR) { const t = (NEAR - ca[2]) / (cb[2] - ca[2]); ca = [ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, NEAR]; }
        if (cb[2] < NEAR) { const t = (NEAR - cb[2]) / (ca[2] - cb[2]); cb = [cb[0] + (ca[0] - cb[0]) * t, cb[1] + (ca[1] - cb[1]) * t, NEAR]; }
        const sa = scr(ca);
        const sb = scr(cb);
        ctx.strokeStyle = style;
        ctx.lineWidth = clamp((width * F) / ((ca[2] + cb[2]) / 2), minPx, 40);
        ctx.beginPath();
        ctx.moveTo(sa[0], sa[1]);
        ctx.lineTo(sb[0], sb[1]);
        ctx.stroke();
    };
    const path3 = (pts, width, style, closed = false) => {
        for (let i = 0; i < pts.length - (closed ? 0 : 1); i += 1) seg(pts[i], pts[(i + 1) % pts.length], width, style);
    };
    const arc3 = (cx, cy, r, a0, a1, n = 28) => {
        const pts = [];
        for (let i = 0; i <= n; i += 1) { const a = lerp(a0, a1, i / n); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0]); }
        return pts;
    };

    /* ---------- Match state ---------- */
    const players = [];
    for (let team = 0; team < 2; team += 1) {
        HOMES.forEach(([hx, hy], i) => {
            const sgn = team ? -1 : 1;
            players.push({
                id: team * 11 + i, team, sgn, idx: i, n: NUMS[i], role: ROLES[i], gk: i === 0,
                hx: hx * sgn, hy: hy * sgn, x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, fx: sgn, fy: 0,
                phase: rand(0, 6), t: 1, held: 0, state: 'run', st: 0, stun: 0, bump: 0,
                skin: SKINS[(team * 3 + i * 2) % SKINS.length], hair: HAIRS[(team + i * 3) % HAIRS.length],
                stats: null, heat: new Uint16Array(GX * GY), path: [],
            });
        });
    }
    const freshStats = () => ({ dist: 0, top: 0, touches: 0, passes: 0, passesOk: 0, shots: 0, goals: 0, tackles: 0, fouls: 0 });
    const ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: null, kicker: null, cool: 0, recv: null, idle: 0, last: null, passFrom: null, shot: false, shotAt: 0, spin: 0 };
    const ref = { x: 4, y: 9, vx: 0, vy: 0, fx: 1, fy: 0, phase: 0, card: 0, cardFor: null };
    const dog = { on: false, x: 0, y: 0, vx: 0, vy: 0, fx: 1, fy: 0, phase: 0, t: 0, next: 34, seen: false };
    const trail = [];
    const particles = [];
    const tape = [];
    let phase = 'idle';
    let dead = null;
    let goalInfo = null;
    let replay = null;
    let clock = 0;
    let time = 0;
    let score = [0, 0];
    let netShake = [0, 0];
    let crowdHype = 0;
    let crowdTeam = 0;
    let ledFlash = 0;
    let marker = null;
    let poi = 0;
    let tracked = null;
    let ident = null;
    let cvView = false;
    let me = null;
    let introT = 0;
    let fullT = 0;

    /* ---------- Interface ---------- */
    const ui = {
        s0: $('m-s0'), s1: $('m-s1'), clock: $('m-clock'), ticker: $('m-ticker'), banner: $('m-banner'), kick: $('m-kick'),
        panel: $('m-track'), badge: $('m-badge'), who: $('m-who'), status: $('m-status'), speed: $('m-speed'), top: $('m-top'),
        distance: $('m-dist'), touches: $('m-touches'), passes: $('m-passes'), shots: $('m-shots'), heat: $('m-heat'),
        release: $('m-release'), radar: $('m-radar'), cv: $('m-cv'), restart: $('m-restart'), sound: $('m-sound'), mode: $('m-mode'),
    };
    const rctx = ui.radar ? ui.radar.getContext('2d') : null;
    const hctx = ui.heat ? ui.heat.getContext('2d') : null;
    const label = (p) => `${TEAMS[p.team].name} ${p.n}`;
    const minute = () => Math.min(90, Math.floor(clock / 60));
    const say = (text) => { if (ui.ticker) ui.ticker.textContent = `${minute()}' · ${text}`; };
    let bannerTimer = 0;
    const banner = (title, sub = '', kind = '', hold = 2.4) => {
        if (!ui.banner) return;
        ui.banner.innerHTML = '';
        const b = document.createElement('b');
        b.textContent = title;
        ui.banner.append(b);
        if (sub) { const s = document.createElement('span'); s.textContent = sub; ui.banner.append(s); }
        ui.banner.className = `m-banner show ${kind}`;
        bannerTimer = hold;
    };
    const setMode = (text) => { if (ui.mode) ui.mode.textContent = text; };

    /* ---------- Sound (off until asked for) ---------- */
    const sfx = {
        ac: null, on: false, crowd: null,
        toggle() {
            this.on = !this.on;
            if (this.on && !this.ac) {
                try {
                    this.ac = new (window.AudioContext || window.webkitAudioContext)();
                    const len = this.ac.sampleRate * 2;
                    const buf = this.ac.createBuffer(1, len, this.ac.sampleRate);
                    const d = buf.getChannelData(0);
                    for (let i = 0; i < len; i += 1) d[i] = Math.random() * 2 - 1;
                    this.noise = buf;
                    const src = this.ac.createBufferSource();
                    src.buffer = buf; src.loop = true;
                    const bp = this.ac.createBiquadFilter();
                    bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = 0.5;
                    this.crowd = this.ac.createGain();
                    this.crowd.gain.value = 0.03;
                    src.connect(bp).connect(this.crowd).connect(this.ac.destination);
                    src.start();
                } catch { this.on = false; }
            }
            if (this.ac) { if (this.on) this.ac.resume(); else this.ac.suspend(); }
            return this.on;
        },
        tone(freq, dur, type = 'square', gain = 0.04, slide = 0) {
            if (!this.on || !this.ac) return;
            const o = this.ac.createOscillator();
            const g = this.ac.createGain();
            o.type = type; o.frequency.value = freq;
            if (slide) o.frequency.linearRampToValueAtTime(freq + slide, this.ac.currentTime + dur);
            g.gain.value = gain;
            g.gain.exponentialRampToValueAtTime(0.0001, this.ac.currentTime + dur);
            o.connect(g).connect(this.ac.destination);
            o.start(); o.stop(this.ac.currentTime + dur);
        },
        whistle(long = false) { this.tone(2350, long ? 0.7 : 0.28, 'square', 0.035, 120); },
        kick() { this.tone(120, 0.09, 'sine', 0.22, -60); },
        roar(level = 0.3, secs = 3.5) {
            if (!this.on || !this.crowd) return;
            const t = this.ac.currentTime;
            this.crowd.gain.cancelScheduledValues(t);
            this.crowd.gain.linearRampToValueAtTime(level, t + 0.25);
            this.crowd.gain.linearRampToValueAtTime(0.03, t + secs);
        },
        stop() { if (this.ac) this.ac.suspend(); },
    };

    /* ---------- Ball actions ---------- */
    const puff = (x, y, n = 5) => {
        for (let i = 0; i < n; i += 1) particles.push({ kind: 'puff', x, y, z: 0.1, vx: rand(-2, 2), vy: rand(-2, 2), vz: rand(1, 3), life: 0, max: rand(0.3, 0.6), c: '#bfe8c9' });
    };
    const take = (p) => {
        if (ball.passFrom && ball.passFrom !== p && ball.passFrom.team === p.team) ball.passFrom.stats.passesOk += 1;
        ball.passFrom = null;
        ball.owner = p;
        ball.recv = null;
        ball.z = 0;
        ball.vz = 0;
        ball.shot = false;
        ball.last = p;
        p.t = rand(0.7, 2.1);
        p.held = 0;
        p.stats.touches += 1;
    };
    const kick = (from, tx, ty, kind) => {
        const dx = tx - ball.x;
        const dy = ty - ball.y;
        const d = Math.hypot(dx, dy) || 1;
        ball.owner = null;
        ball.kicker = from;
        ball.cool = 0.35;
        ball.idle = 0;
        ball.shot = kind === 'shot';
        ball.shotAt = time;
        if (from) ball.last = from;
        if (kind === 'shot') {
            const v = rand(25, 30);
            ball.vx = (dx / d) * v;
            ball.vy = (dy / d) * v;
            ball.vz = rand(1.5, 10.2);
            ball.z = 0.05;
        } else if (d > 24) {
            const T = clamp(d / 19, 1, 1.75);
            ball.vx = (dx * 0.86) / T;
            ball.vy = (dy * 0.86) / T;
            ball.vz = (GRAVITY * T) / 2;
            ball.z = 0.05;
        } else {
            const v = Math.min(25, Math.sqrt(2 * FRICTION * d) * 1.08 + 1);
            ball.vx = (dx / d) * v;
            ball.vy = (dy / d) * v;
            ball.vz = 0;
        }
        puff(ball.x, ball.y, 3);
        sfx.kick();
    };
    const lob = (from, tx, ty, T) => {
        ball.owner = null;
        ball.kicker = from;
        ball.cool = 0.35;
        ball.idle = 0;
        ball.shot = false;
        ball.last = from;
        ball.vx = (tx - ball.x) / T;
        ball.vy = (ty - ball.y) / T;
        ball.vz = (GRAVITY * T) / 2 - ball.z / T;
        if (ball.z <= 0) ball.z = 0.05;
        sfx.kick();
    };
    const pickMate = (o, min, max) => {
        let best = null;
        let bestScore = -1e9;
        players.forEach((c) => {
            if (c === o || c.team !== o.team || c.gk || c.state !== 'run') return;
            const d = dist(c, o);
            if (d < min || d > max) return;
            let open = 99;
            players.forEach((q) => { if (q.team !== o.team) open = Math.min(open, dist(q, c)); });
            const s = (c.x - o.x) * o.sgn * 0.09 + Math.min(open, 10) * 0.12 + Math.random() * 0.9 - (d > 28 ? 0.4 : 0);
            if (s > bestScore) { bestScore = s; best = c; }
        });
        return best;
    };
    const pass = (o) => {
        const best = pickMate(o, 7, 36);
        o.stats.passes += 1;
        ball.passFrom = o;
        if (best) {
            kick(o, clamp(best.x + best.vx * 0.5, -HL + 2, HL - 2), clamp(best.y + best.vy * 0.5, -HW + 2, HW - 2));
            ball.recv = best;
        } else {
            kick(o, clamp(o.x + 26 * o.sgn, -HL + 4, HL - 4), rand(-20, 20));
            ball.recv = null;
        }
    };
    const shoot = (o) => {
        o.stats.shots += 1;
        ball.passFrom = null;
        kick(o, HL * o.sgn + o.sgn, rand(-4.6, 4.6), 'shot');
        ball.recv = null;
        say(`Shot · ${label(o)}`);
        sfx.roar(0.12, 1.6);
    };
    const restStop = () => {
        const sp = Math.hypot(ball.vx, ball.vy);
        if (sp < 0.01) return [ball.x, ball.y];
        let air = 0;
        if (ball.z > 0 || ball.vz > 0) air = (ball.vz + Math.sqrt(ball.vz * ball.vz + 2 * GRAVITY * ball.z)) / GRAVITY;
        const d = sp * air + ((sp * (air ? 0.8 : 1)) ** 2) / (2 * FRICTION) * (air ? 0.5 : 0.92);
        return [clamp(ball.x + (ball.vx / sp) * d, -HL, HL), clamp(ball.y + (ball.vy / sp) * d, -HW, HW)];
    };

    /* ---------- Movement shared by every phase ---------- */
    const steer = (p, tx, ty, max) => {
        const dx = tx - p.x;
        const dy = ty - p.y;
        const d = Math.hypot(dx, dy);
        const want = d > 0.4 ? Math.min(max, d * 2.2) : 0;
        p.ax = d > 0 ? (dx / d) * want : 0;
        p.ay = d > 0 ? (dy / d) * want : 0;
    };
    const integrate = (dt, wide) => {
        const mx = HL + (wide ? 3.5 : 1);
        const my = HW + (wide ? 3 : 1);
        players.forEach((p) => {
            if (p.bump > 0) p.bump -= dt;
            if (p.stun > 0) { p.stun -= dt; p.ax *= 0.15; p.ay *= 0.15; }
            const k = Math.min(1, dt * 5);
            p.vx += (p.ax - p.vx) * k;
            p.vy += (p.ay - p.vy) * k;
            p.x = clamp(p.x + p.vx * dt, -mx, mx);
            p.y = clamp(p.y + p.vy * dt, -my, my);
            const sp = Math.hypot(p.vx, p.vy);
            p.phase += sp * dt * 2.3;
            if (sp > 0.4) {
                const f = Math.min(1, dt * 8);
                p.fx += (p.vx / sp - p.fx) * f;
                p.fy += (p.vy / sp - p.fy) * f;
            }
            p.stats.dist += sp * dt;
            if (sp > p.stats.top) p.stats.top = sp;
        });
        for (let i = 0; i < players.length; i += 1) {
            for (let j = i + 1; j < players.length; j += 1) {
                const p = players[i];
                const q = players[j];
                const dx = q.x - p.x;
                const dy = q.y - p.y;
                const d = Math.hypot(dx, dy);
                if (d > 0.01 && d < 1.1) {
                    const push = (1.1 - d) / 2;
                    p.x -= (dx / d) * push; p.y -= (dy / d) * push;
                    q.x += (dx / d) * push; q.y += (dy / d) * push;
                    /* A proper collision: both stumble and the grass flies. */
                    const rel = Math.hypot(q.vx - p.vx, q.vy - p.vy);
                    if (phase === 'play' && p.team !== q.team && rel > 6.2 && p.bump <= 0 && q.bump <= 0 && p.state === 'run' && q.state === 'run' && Math.random() < 0.3) {
                        p.stun = 0.5; q.stun = 0.5; p.bump = 4; q.bump = 4;
                        const mxp = (p.x + q.x) / 2;
                        const myp = (p.y + q.y) / 2;
                        for (let n = 0; n < 6; n += 1) particles.push({ kind: 'star', x: mxp, y: myp, z: 1.1, vx: rand(-3, 3), vy: rand(-3, 3), vz: rand(1, 4), life: 0, max: 0.5, c: '#ffd34d' });
                        if (Math.random() < 0.5) say(`Shoulder to shoulder · ${label(p)} and ${label(q)}`);
                    }
                }
            }
        }
        /* Referee keeps up with play from a diagonal. */
        const rtx = phase === 'dead' && dead ? dead.x + 3 : clamp(ball.x - 7, -44, 44);
        const rty = phase === 'dead' && dead ? clamp(dead.y - Math.sign(dead.y || 1) * 4, -28, 28) : clamp(ball.y + 9, -27, 27);
        const rdx = rtx - ref.x;
        const rdy = rty - ref.y;
        const rd = Math.hypot(rdx, rdy);
        const rw = rd > 1.5 ? Math.min(5.8, rd * 1.6) : 0;
        ref.vx += ((rd ? (rdx / rd) * rw : 0) - ref.vx) * Math.min(1, dt * 4);
        ref.vy += ((rd ? (rdy / rd) * rw : 0) - ref.vy) * Math.min(1, dt * 4);
        ref.x += ref.vx * dt;
        ref.y += ref.vy * dt;
        const rs = Math.hypot(ref.vx, ref.vy);
        ref.phase += rs * dt * 2.3;
        if (rs > 0.4) { ref.fx = ref.vx / rs; ref.fy = ref.vy / rs; }
        if (ref.card > 0) ref.card -= dt;
    };
    const ballPhysics = (dt) => {
        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;
        ball.z += ball.vz * dt;
        ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 2;
        if (ball.z > 0) ball.vz -= GRAVITY * dt;
        if (ball.z <= 0) {
            ball.z = 0;
            if (ball.vz < -3) {
                ball.vz = -ball.vz * 0.42;
                ball.vx *= 0.8;
                ball.vy *= 0.8;
                puff(ball.x, ball.y, 2);
            } else {
                ball.vz = 0;
            }
            const sp = Math.hypot(ball.vx, ball.vy);
            if (sp > 0) {
                const ns = Math.max(0, sp - FRICTION * dt);
                ball.vx *= ns / sp;
                ball.vy *= ns / sp;
            }
        }
    };
    const stepParticles = (dt) => {
        for (let i = particles.length - 1; i >= 0; i -= 1) {
            const q = particles[i];
            q.life += dt;
            q.x += q.vx * dt;
            q.y += q.vy * dt;
            q.z += q.vz * dt;
            if (q.kind === 'conf') { q.vz -= 5 * dt; q.vx *= 0.99; q.vy *= 0.99; if (q.z < 0) { q.z = 0; q.vx = 0; q.vy = 0; q.vz = 0; } } else q.vz -= 9 * dt;
            if (q.life > q.max) particles.splice(i, 1);
        }
    };
    const STATES = ['run', 'down', 'celebrate', 'cheer', 'sad', 'throw', 'slide'];
    let recTick = 0;
    const record = () => {
        recTick += 1;
        if (recTick % 2) return;
        const f = new Float32Array(137);
        players.forEach((p, i) => {
            const k = i * 6;
            f[k] = p.x; f[k + 1] = p.y; f[k + 2] = p.fx; f[k + 3] = p.fy; f[k + 4] = p.phase; f[k + 5] = STATES.indexOf(p.state);
        });
        f[132] = ball.x; f[133] = ball.y; f[134] = ball.z; f[135] = ref.x; f[136] = ref.y;
        tape.push(f);
        if (tape.length > 300) tape.shift();
        if (goalInfo) goalInfo.rec += 1;
    };

    /* ---------- Restarts ---------- */
    const placeKickoff = (team) => {
        players.forEach((p) => {
            p.state = 'run'; p.st = 0; p.stun = 0; p.vx = 0; p.vy = 0; p.ax = 0; p.ay = 0;
            p.x = p.hx * 0.82;
            p.y = p.hy;
            if (p.x * p.sgn > -0.8) p.x = -0.8 * p.sgn;
            if (p.team !== team && Math.hypot(p.x, p.y) < 10.5) p.x = -10.5 * p.sgn;
            p.fx = p.sgn; p.fy = 0;
        });
        const k = players[team * 11 + 9];
        const m = players[team * 11 + 7];
        k.x = -0.75 * k.sgn; k.y = 0;
        m.x = -1.4 * m.sgn; m.y = 3.2;
        ref.x = 3; ref.y = 8; ref.vx = 0; ref.vy = 0;
    };
    const DEAD = {
        throw: ['Throw-in', 1.5], corner: ['Corner', 2.3], goalkick: ['Goal kick', 1.9], freekick: ['Free kick', 2.7], kickoff: ['Kick-off', 1.6],
    };
    const startDead = (kind, team, x, y) => {
        let taker = null;
        if (kind === 'goalkick') taker = players[team * 11];
        else if (kind === 'kickoff') taker = players[team * 11 + 9];
        else {
            let bd = 1e9;
            players.forEach((p) => {
                if (p.team !== team || p.gk || p.state === 'down') return;
                const d = Math.hypot(p.x - x, p.y - y);
                if (d < bd) { bd = d; taker = p; }
            });
        }
        phase = 'dead';
        dead = { kind, team, x, y, t: 0, taker, wait: DEAD[kind][1] };
        ball.owner = null; ball.recv = null; ball.kicker = null; ball.passFrom = null; ball.shot = false;
        ball.x = x; ball.y = y; ball.z = 0; ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.idle = 0;
        trail.length = 0;
        if (kind !== 'kickoff') say(`${DEAD[kind][0]} · ${TEAMS[team].name}`);
        if (kind === 'throw' || kind === 'corner' || kind === 'goalkick') sfx.whistle();
    };
    const restart = () => {
        const d = dead;
        const tk = d.taker;
        tk.state = 'run';
        phase = 'play';
        dead = null;
        ball.last = tk;
        tk.stats.touches += 1;
        if (d.kind === 'throw') {
            const mate = pickMate(tk, 4, 21);
            const tx = mate ? mate.x : tk.x + tk.sgn * 8;
            const ty = mate ? mate.y : tk.y - Math.sign(d.y) * 9;
            ball.x = tk.x; ball.y = tk.y - Math.sign(d.y) * 0.4; ball.z = 2;
            lob(tk, tx, ty, clamp(Math.hypot(tx - ball.x, ty - ball.y) / 13, 0.45, 1.2));
            ball.recv = mate;
            ball.passFrom = tk;
            tk.stats.passes += 1;
        } else if (d.kind === 'corner') {
            const side = Math.sign(d.x);
            lob(tk, side * (HL - rand(5, 11)), rand(-7, 7), 1.45);
            say(`Corner swung in · ${label(tk)}`);
        } else if (d.kind === 'goalkick') {
            kick(tk, d.x - Math.sign(d.x) * rand(38, 56), rand(-22, 22));
        } else if (d.kind === 'freekick') {
            if (Math.hypot(HL * tk.sgn - tk.x, tk.y) < 27) shoot(tk); else pass(tk);
        } else {
            const mate = players[d.team * 11 + 7];
            kick(tk, mate.x, mate.y);
            ball.recv = mate;
            sfx.whistle();
            say(`Kick-off · ${TEAMS[d.team].name}`);
        }
    };
    const stepDead = (dt) => {
        const d = dead;
        const tk = d.taker;
        d.t += dt;
        clock += dt * 20;
        players.forEach((p) => {
            if (p === tk) return;
            if (p.state === 'down') { p.st -= dt; p.ax = 0; p.ay = 0; if (p.st <= 0) p.state = 'run'; return; }
            if (d.kind === 'kickoff') { p.ax = 0; p.ay = 0; return; }
            const has = p.team === d.team;
            let tx;
            let ty;
            if (p.gk) {
                tx = -49.5 * p.sgn; ty = clamp(d.y * 0.1, -3, 3);
            } else {
                tx = clamp(p.hx * 0.72 + d.x * 0.62 + (has ? 7 : -5) * p.sgn, -50, 50);
                ty = clamp(p.hy * 0.9 + d.y * 0.28, -32, 32);
                if (d.kind === 'corner' && (has ? p.idx >= 5 : p.idx >= 1)) {
                    tx = Math.sign(d.x) * (HL - 5 - ((p.idx * 37 + p.team * 11) % 10));
                    ty = ((p.idx * 53 + p.team * 7) % 15) - 7;
                }
                if (!has) {
                    const dd = Math.hypot(tx - d.x, ty - d.y) || 1;
                    if (dd < 8.5) { tx = d.x + ((tx - d.x) / dd) * 8.5; ty = d.y + ((ty - d.y) / dd) * 8.5; }
                }
            }
            steer(p, tx, ty, 6.2);
        });
        let sx = d.x - tk.sgn * 0.7;
        let sy = d.y;
        if (d.kind === 'throw') { sx = d.x; sy = d.y + Math.sign(d.y) * 0.7; }
        if (d.kind === 'corner') { sx = d.x + Math.sign(d.x) * 0.5; sy = d.y + Math.sign(d.y) * 0.5; }
        steer(tk, sx, sy, 7.6);
        let near = Math.hypot(tk.x - sx, tk.y - sy) < 0.9;
        if (d.t > 4.5 && !near) { tk.x = sx; tk.y = sy; tk.vx = 0; tk.vy = 0; near = true; }
        if (near) {
            tk.ax = 0; tk.ay = 0;
            const fx = d.kind === 'throw' ? 0 : (d.kind === 'corner' ? -Math.sign(d.x) : tk.sgn);
            const fy = d.kind === 'throw' || d.kind === 'corner' ? -Math.sign(d.y) : 0;
            tk.fx += (fx - tk.fx) * 0.2; tk.fy += (fy - tk.fy) * 0.2;
            if (d.kind === 'throw') { tk.state = 'throw'; ball.x = tk.x; ball.y = tk.y; ball.z = 2.05; }
        }
        integrate(dt, true);
        if (near && d.t > d.wait) restart();
    };

    /* ---------- Fouls, goals and the replay ---------- */
    const foul = (by, victim) => {
        victim.state = 'down'; victim.st = 2.6; victim.vx *= 0.2; victim.vy *= 0.2;
        by.stun = 0.6;
        by.stats.fouls += 1;
        puff(victim.x, victim.y, 8);
        const card = Math.random() < 0.3;
        if (card) { ref.card = 3.2; ref.cardFor = by; }
        say(card ? `Yellow card · ${label(by)} brings down ${label(victim)}` : `Foul · ${label(by)} on ${label(victim)}`);
        buzz(25);
        sfx.whistle();
        sfx.roar(0.14, 1.8);
        startDead('freekick', victim.team, clamp(victim.x, -HL + 2, HL - 2), clamp(victim.y, -HW + 2, HW - 2));
        dead.taker = players.filter((p) => p.team === victim.team && !p.gk && p !== victim).sort((a, b) => dist(a, victim) - dist(b, victim))[0];
    };
    const confetti = (team) => {
        if (reduced) return;
        const cols = [TEAMS[team].c, '#ffffff', '#ffd34d', TEAMS[team].c];
        for (let i = 0; i < 170; i += 1) {
            particles.push({ kind: 'conf', x: rand(-HL, HL), y: rand(HW + 2, HW + 14), z: rand(8, 20), vx: rand(-3, 3), vy: rand(-9, -2), vz: rand(-1, 4), life: 0, max: rand(3, 5.5), c: cols[i % cols.length], r: rand(0, 6) });
        }
    };
    const scoreGoal = (side) => {
        const team = side > 0 ? 0 : 1;
        let scorer = ball.last && ball.last.team === team ? ball.last : null;
        if (!scorer) scorer = players.filter((p) => p.team === team && !p.gk).sort((a, b) => dist(a, ball) - dist(b, ball))[0];
        score[team] += 1;
        scorer.stats.goals += 1;
        phase = 'goal';
        goalInfo = { team, side, scorer, t: 0, rec: 0 };
        ball.vx = side * 3.5; ball.vy *= 0.25; ball.shot = false; ball.owner = null; ball.recv = null;
        netShake[side > 0 ? 1 : 0] = 1;
        crowdHype = 1;
        crowdTeam = team;
        ledFlash = 5;
        if (ui.s0) { ui.s0.textContent = score[0]; ui.s1.textContent = score[1]; }
        banner('Goal!', `${label(scorer)} · ${minute()}'`, team ? 'white' : 'red', 3.1);
        say(`GOAL · ${label(scorer)} · ${TEAMS[0].short} ${score[0]}–${score[1]} ${TEAMS[1].short}`);
        sfx.roar(0.38, 6);
        sfx.whistle(true);
        buzz([60, 50, 60, 50, 140]);
        confetti(team);
        players.forEach((p) => {
            if (p === scorer) { p.state = 'celebrate'; p.st = 0; } else if (p.team === team) p.state = p.gk ? 'cheer' : 'run';
            else if (p.gk) { p.state = 'down'; p.st = 2.2; } else p.state = 'sad';
        });
        setMode('Auto · goal detected, framing the scorer');
    };
    const afterGoal = () => {
        const conceded = 1 - goalInfo.team;
        goalInfo = null;
        replay = null;
        if (ui.banner) ui.banner.className = 'm-banner';
        placeKickoff(conceded);
        startDead('kickoff', conceded, 0, 0);
        Object.assign(cam, { x: CAM_HOME[0], y: CAM_HOME[1], z: CAM_HOME[2], tx: 0, ty: 0, tz: 0, py: 0.47 });
        Object.keys(camV).forEach((k) => { camV[k] = 0; });
        setMode(tracked ? `Tracking · ${tracked.name || label(tracked)}` : 'Auto · following the play');
    };
    const stepGoal = (dt) => {
        const g = goalInfo;
        g.t += dt;
        const s = g.scorer;
        const cx = g.side * (HL - 7);
        const cy = (s.y >= 0 ? 1 : -1) * (HW - 6);
        players.forEach((p) => {
            if (p === s) {
                if (p.state === 'celebrate') { steer(p, cx, cy, 7.4); if (Math.hypot(p.x - cx, p.y - cy) < 1.5 || g.t > 2) { p.state = 'slide'; } } else { p.ax = 0; p.ay = 0; }
            } else if (p.state === 'down') {
                p.st -= dt; p.ax = 0; p.ay = 0; if (p.st <= 0) p.state = 'sad';
            } else if (p.team === g.team) {
                if (p.gk) { p.ax = 0; p.ay = 0; } else if (dist(p, s) > 2.6) { p.state = 'run'; steer(p, s.x, s.y, 7.8); } else { p.state = 'cheer'; p.ax = 0; p.ay = 0; }
            } else {
                steer(p, p.hx * 0.8, p.hy, 2.1);
            }
        });
        integrate(dt, true);
        ballPhysics(dt);
        const back = g.side * (HL + 1.9);
        if (ball.x * g.side > HL + 1.9) { ball.x = back; ball.vx *= -0.2; }
        ball.y = clamp(ball.y, -GOAL_W + 0.2, GOAL_W - 0.2);
        record();
        if (g.t > 3.3) {
            if (reduced || tape.length < 90) { afterGoal(); return; }
            const frames = tape.slice();
            const at = frames.length - g.rec;
            replay = { frames, f: Math.max(0, at - 62), end: Math.min(frames.length - 2, at + 16), side: g.side };
            phase = 'replay';
            banner('Replay', 'Behind-the-goal camera · 0.5×', 'replay', 99);
            setMode('Replay · second camera');
        }
    };
    const stepReplay = (dt) => {
        const r = replay;
        r.f += dt * 30 * 0.5;
        if (r.f >= r.end) { afterGoal(); return; }
        const i = Math.floor(r.f);
        const t = r.f - i;
        const a = r.frames[i];
        const b = r.frames[i + 1];
        players.forEach((p, n) => {
            const k = n * 6;
            p.x = lerp(a[k], b[k], t); p.y = lerp(a[k + 1], b[k + 1], t);
            p.fx = a[k + 2]; p.fy = a[k + 3];
            p.phase = lerp(a[k + 4], b[k + 4], t);
            p.state = STATES[a[k + 5]] || 'run';
        });
        ball.x = lerp(a[132], b[132], t); ball.y = lerp(a[133], b[133], t); ball.z = lerp(a[134], b[134], t);
        ball.owner = null;
        ref.x = a[135]; ref.y = a[136];
        Object.assign(cam, { x: r.side * (HL + 15), y: 8.5, z: 5.6, tx: lerp(r.side * (HL - 13), ball.x, 0.5), ty: ball.y * 0.5 - 1, tz: 1, fov: 0.82, py: 0.5 });
    };

    /* ---------- Open play ---------- */
    let heatT = 0;
    const stepDog = (dt) => {
        if (!dog.on) {
            if (phase === 'play' && time > dog.next) {
                dog.on = true; dog.t = 0; dog.x = -HL - 5; dog.y = HW + 3; dog.vx = 0; dog.vy = 0;
                say('Pitch invader · the tracker says: dog, 98%');
                sfx.roar(0.2, 3);
            }
            return;
        }
        dog.t += dt;
        const leaving = dog.t > 12;
        const tx = leaving ? HL + 9 : ball.x;
        const ty = leaving ? HW + 4 : ball.y;
        const dx = tx - dog.x;
        const dy = ty - dog.y;
        const d = Math.hypot(dx, dy) || 1;
        const v = d > 1 ? 9.4 : 2;
        dog.vx += ((dx / d) * v - dog.vx) * Math.min(1, dt * 3);
        dog.vy += ((dy / d) * v - dog.vy) * Math.min(1, dt * 3);
        dog.x += dog.vx * dt;
        dog.y += dog.vy * dt;
        const sp = Math.hypot(dog.vx, dog.vy);
        dog.phase += sp * dt * 3.2;
        if (sp > 0.5) { dog.fx = dog.vx / sp; dog.fy = dog.vy / sp; }
        if (!leaving && phase === 'play' && !ball.owner && ball.z < 0.6 && Math.hypot(dog.x - ball.x, dog.y - ball.y) < 0.9 && ball.cool <= 0) {
            ball.vx = dog.fx * 9 + rand(-2, 2); ball.vy = dog.fy * 9 + rand(-2, 2); ball.cool = 0.8; ball.kicker = null;
            say('The dog has the ball. Nobody trained the model for this');
        }
        if (leaving && dog.x > HL + 7) {
            dog.on = false; dog.next = time + rand(80, 120);
            if (tracked === dog) release();
        }
    };
    const stepPlay = (dt) => {
        clock += dt * 20;
        if (ball.cool > 0) ball.cool -= dt;
        const near = [null, null];
        const nd = [1e9, 1e9];
        const stop = restStop();
        players.forEach((p) => {
            if (p.gk || p.state === 'down') return;
            const d = Math.hypot(p.x - stop[0], p.y - stop[1]);
            if (d < nd[p.team]) { nd[p.team] = d; near[p.team] = p; }
        });
        const o = ball.owner;
        players.forEach((p) => {
            if (p === o) { p.state = 'run'; return; }
            if (p.state === 'down') { p.st -= dt; p.ax = 0; p.ay = 0; if (p.st <= 0) p.state = 'run'; return; }
            p.state = 'run';
            const poss = o ? o.team : (ball.last ? ball.last.team : -1);
            const has = poss === p.team;
            let tx;
            let ty;
            let max = 5.4;
            if (p.gk) {
                tx = -49.5 * p.sgn;
                ty = clamp(ball.y * 0.2, -3.4, 3.4);
                if (ball.shot && !o && ball.vx * p.sgn < 0 && time - ball.shotAt > 0.18) {
                    const tt = (tx - ball.x) / ball.vx;
                    if (tt > 0 && tt < 1.6) { ty = clamp(ball.y + ball.vy * tt, -4.4, 4.4); max = 7.2; }
                } else if (!o && Math.abs(ball.x - tx) < 12 && Math.abs(ball.y) < 16) { tx = stop[0]; ty = stop[1]; max = 6.5; }
            } else if (!o && p === ball.recv) {
                tx = stop[0]; ty = stop[1]; max = 7.8;
            } else if (!o && p === near[p.team] && !(ball.recv && ball.recv.team === p.team)) {
                tx = stop[0]; ty = stop[1]; max = 7.4;
            } else if (o && !has && p === near[p.team]) {
                tx = o.x + o.vx * 0.3; ty = o.y + o.vy * 0.3; max = 6.3;
            } else {
                /* The side in possession pushes its forwards ahead of the ball. */
                const push = has ? (p.idx >= 8 ? 16 : p.idx >= 5 ? 9 : 4) : (p.idx >= 8 ? -2 : -6);
                tx = clamp(p.hx * 0.72 + ball.x * 0.66 + push * p.sgn, -50, 50);
                ty = clamp(p.hy * 0.9 + ball.y * 0.28, -32, 32);
            }
            const dx = tx - p.x;
            const dy = ty - p.y;
            const d = Math.hypot(dx, dy);
            const want = d > 0.5 ? Math.min(max, d * 2.2) : 0;
            p.ax = d > 0 ? (dx / d) * want : 0;
            p.ay = d > 0 ? (dy / d) * want : 0;
        });

        if (o) {
            o.t -= dt;
            o.held += dt;
            const gx = HL * o.sgn;
            let opp = null;
            let dOpp = 1e9;
            players.forEach((q) => {
                if (q.team === o.team || q.state === 'down') return;
                const d = dist(q, o);
                if (d < dOpp) { dOpp = d; opp = q; }
            });
            const toGoal = Math.hypot(gx - o.x, o.y);
            o.ax = 0; o.ay = 0;
            if (o.gk) {
                if (o.t <= 0.9) pass(o);
            } else if (toGoal < 25 && Math.abs(o.y) < 16 && o.held > 0.25) {
                shoot(o);
            } else if (o.t <= 0 || (dOpp < 2.3 && o.held > 0.5)) {
                pass(o);
            } else {
                let dx = gx - o.x;
                let dy = clamp(o.y * 0.45, -9, 9) - o.y;
                let d = Math.hypot(dx, dy) || 1;
                dx /= d; dy /= d;
                if (opp && dOpp < 6) {
                    dx += ((o.x - opp.x) / dOpp) * 0.7;
                    dy += ((o.y - opp.y) / dOpp) * 0.7;
                    d = Math.hypot(dx, dy) || 1;
                    dx /= d; dy /= d;
                }
                o.ax = dx * 5.7;
                o.ay = dy * 5.7;
            }
            if (ball.owner === o && opp && dOpp < 1.25 && Math.random() < dt * 0.95) {
                if (!opp.gk && !o.gk && Math.random() < 0.17) { foul(opp, o); return; }
                opp.stats.tackles += 1;
                puff(opp.x, opp.y, 3);
                if (Math.random() < 0.3) {
                    /* Not a clean win: the ball is hacked away towards the nearest touchline. */
                    ball.passFrom = null;
                    if (opp.x * opp.sgn < -HL + 20 && Math.random() < 0.55) kick(opp, -opp.sgn * (HL + 6), (o.y >= 0 ? 1 : -1) * rand(10, 26));
                    else kick(opp, clamp(o.x + rand(-14, 14), -HL + 1, HL - 1), (o.y >= 0 ? 1 : -1) * (HW + 6));
                    ball.recv = null;
                    say(`Cleared · ${label(opp)}`);
                } else {
                    ball.kicker = o;
                    ball.cool = 0.5;
                    take(opp);
                }
            }
        }

        integrate(dt, false);

        if (ball.owner) {
            const p = ball.owner;
            p.x = clamp(p.x, -HL + 0.8, HL - 0.8);
            p.y = clamp(p.y, -HW + 0.8, HW - 0.8);
            const fl = Math.hypot(p.fx, p.fy) || 1;
            ball.x = p.x + (p.fx / fl) * 0.75;
            ball.y = p.y + (p.fy / fl) * 0.75;
            ball.z = 0;
            ball.vx = p.vx;
            ball.vy = p.vy;
            ball.spin += Math.hypot(p.vx, p.vy) * dt * 2;
        } else {
            ballPhysics(dt);
            const sp = Math.hypot(ball.vx, ball.vy);
            ball.idle = sp < 0.6 ? ball.idle + dt : 0;
            if (ball.z < 1.9) {
                for (const p of players) {
                    if (p.state === 'down') continue;
                    if (p === ball.kicker && ball.cool > 0) continue;
                    if (dist(p, ball) > (p.gk ? 1.7 : 1.3)) continue;
                    if (p.gk && sp > 15) {
                        if (p.skip > time) continue;
                        const roll = Math.random();
                        if (roll < 0.3) {
                            take(p); p.t = 1.8; say(`Save · ${label(p)}`); sfx.roar(0.16, 1.6);
                        } else if (roll < 0.58) {
                            if (Math.random() < 0.6) { ball.vx *= 0.5; ball.vy = (ball.y >= p.y ? 1 : -1) * rand(9, 14); } else { ball.vx *= -0.35; ball.vy += rand(-7, 7); }
                            ball.kicker = p;
                            ball.cool = 0.6;
                            ball.last = p;
                            ball.shot = false;
                            say(`Parried · ${label(p)}`);
                            sfx.roar(0.16, 1.6);
                        } else {
                            /* Beaten: a full-stretch dive that gets nothing. */
                            p.skip = time + 1.2; p.state = 'down'; p.st = 1.3;
                            continue;
                        }
                        break;
                    }
                    /* A pass meant for someone is hard to cut out. */
                    const rc = ball.recv;
                    if (rc && rc !== p && rc.team !== p.team) {
                        if (p.skip > time) continue;
                        if (dist(rc, ball) < dist(p, ball) + 1.5 || Math.random() < 0.6) { p.skip = time + 0.8; continue; }
                    }
                    if (sp < 17 || p === ball.recv) { take(p); break; }
                }
            }
            if (!ball.owner) {
                if (Math.abs(ball.x) > HL) {
                    const side = ball.x > 0 ? 1 : -1;
                    if (Math.abs(ball.y) < GOAL_W && ball.z < GOAL_H) { scoreGoal(side); return; }
                    const defender = side > 0 ? 1 : 0;
                    const lastTeam = ball.last ? ball.last.team : 1 - defender;
                    if (lastTeam === defender) startDead('corner', 1 - defender, side * (HL - 0.4), (ball.y > 0 ? 1 : -1) * (HW - 0.4));
                    else startDead('goalkick', defender, side * (HL - 5.5), ball.y > 0 ? 4 : -4);
                    return;
                }
                if (Math.abs(ball.y) > HW + 0.25) {
                    startDead('throw', ball.last ? 1 - ball.last.team : 0, clamp(ball.x, -HL + 1, HL - 1), (ball.y > 0 ? 1 : -1) * HW);
                    return;
                }
                if (ball.idle > 3.5) {
                    const p = near[0] && near[1] ? (nd[0] < nd[1] ? near[0] : near[1]) : (near[0] || near[1]);
                    if (p) { ball.x = clamp(ball.x, -HL + 1, HL - 1); ball.y = clamp(ball.y, -HW + 1, HW - 1); ball.kicker = null; take(p); }
                }
            }
        }

        trail.push([ball.x, ball.y, ball.z]);
        if (trail.length > 22) trail.shift();
        heatT += dt;
        if (heatT > 0.25) {
            heatT = 0;
            players.forEach((p) => {
                const cx = clamp(Math.floor(((p.x + HL) / (2 * HL)) * GX), 0, GX - 1);
                const cy = clamp(Math.floor(((p.y + HW) / (2 * HW)) * GY), 0, GY - 1);
                p.heat[cy * GX + cx] += 1;
            });
            if (tracked) { tracked.path = tracked.path || []; tracked.path.push([tracked.x, tracked.y]); if (tracked.path.length > 22) tracked.path.shift(); }
        }
        record();
        if (clock >= 5400) {
            phase = 'full';
            fullT = 0;
            const res = score[0] === score[1] ? 'A draw' : `${TEAMS[score[0] > score[1] ? 0 : 1].name} win`;
            banner('Full time', `Red ${score[0]} – ${score[1]} White · ${res}`, 'full', 99);
            say('Full time. The camera never needed an operator');
            sfx.whistle(true);
            sfx.roar(0.3, 5);
            crowdHype = 1;
            crowdTeam = score[0] >= score[1] ? 0 : 1;
            if (score[0] !== score[1]) confetti(crowdTeam);
            if (ui.kick) { ui.kick.textContent = 'Play another match'; ui.kick.hidden = false; }
            setMode('Auto · wide shot');
        }
    };
    const stepFull = (dt) => {
        fullT += dt;
        players.forEach((p) => {
            const win = score[p.team] > score[1 - p.team];
            if (win && fullT > 1) { p.state = 'cheer'; p.ax = 0; p.ay = 0; } else { p.state = score[0] === score[1] ? 'run' : 'sad'; steer(p, p.hx * 0.3, p.hy * 0.4, 2.2); }
        });
        integrate(dt, true);
        ballPhysics(dt);
    };

    /* ---------- Camera direction ---------- */
    let fly = 0;
    const updateCamera = (dt) => {
        const base = W > H * 1.05 ? 0.78 : 0.98;
        const g = camGoal;
        camW = 2.6;
        if (phase === 'intro') {
            g.x = me.x - 3.1 * me.sgn; g.y = me.y; g.z = 1.74 + (reduced ? 0 : Math.sin(time * 1.5) * .015);
            g.tx = me.x + 10.5 * me.sgn;
            g.ty = reduced ? 0 : Math.sin(time * .5) * .55;
            g.tz = 0;
            // Keep the entire ball above the kick-off control on short screens.
            const focal = H < 460 ? .68 : .86;
            g.fov = 2 * Math.atan(lensSpan() / (2 * H * focal));
            g.py = H < 460 ? .37 : .43;
            camW = 9;
        } else {
            g.x = CAM_HOME[0]; g.y = CAM_HOME[1]; g.z = CAM_HOME[2]; g.tz = 0; g.py = 0.47;
            if (phase === 'goal') {
                const s = goalInfo.scorer;
                g.tx = s.x; g.ty = s.y; g.tz = 1; g.fov = base * 0.36; camW = 2.3;
            } else if (phase === 'full') {
                g.tx = 0; g.ty = -2; g.fov = base * 1.28; camW = 1.2;
            } else if (tracked) {
                g.tx = tracked.x + tracked.vx * 0.45; g.ty = tracked.y + tracked.vy * 0.45; g.tz = 0.9; g.fov = base * 0.42; camW = 3;
            } else {
                const sp = Math.hypot(ball.vx, ball.vy);
                g.tx = clamp(ball.x + ball.vx * 0.55, -44, 44);
                g.ty = clamp(ball.y * 0.6 + ball.vy * 0.2 - 2, -19, 12);
                g.fov = base * (0.84 + 0.26 * clamp(sp / 26, 0, 1));
            }
            if (fly > 0) { fly -= dt; camW = 1.5; }
        }
        Object.keys(camV).forEach((k) => {
            camV[k] += (camW * camW * (g[k] - cam[k]) - 2 * camW * camV[k]) * dt;
            cam[k] += camV[k] * dt;
        });
    };
    const snapCamera = () => {
        Object.keys(camV).forEach((k) => { cam[k] = camGoal[k]; camV[k] = 0; });
    };

    /* ---------- Tracking a player ---------- */
    function release() {
        tracked = null;
        ident = null;
        if (ui.panel) ui.panel.hidden = true;
        if (phase !== 'intro') setMode('Auto · following the play');
    }
    const lock = (p) => {
        tracked = p;
        p.path = [];
        ident = { t: 0, conf: rand(0.93, 0.99) };
        if (ui.panel) ui.panel.hidden = false;
        const isDog = p === dog;
        if (ui.badge) { ui.badge.textContent = isDog ? '?' : p.n; ui.badge.style.background = isDog ? '#ffffff' : TEAMS[p.team].c; ui.badge.style.color = isDog ? '#1d1c1b' : '#fff'; }
        if (ui.who) ui.who.textContent = isDog ? 'Unknown · not in the squad list' : `${label(p)} · ${p.role}`;
        setMode(`Tracking · ${isDog ? 'the dog' : label(p)}`);
        say(isDog ? 'Camera locked on the dog. Of course' : `Camera locked on ${label(p)}`);
    };
    const updatePanel = () => {
        if (!tracked || !ui.panel) return;
        const p = tracked;
        const t = ident ? ident.t : 9;
        const conf = ident ? ident.conf : 0.95;
        const isDog = p === dog;
        if (ui.status) ui.status.textContent = t < 0.45 ? 'Detecting…' : t < 0.95 ? (isDog ? 'Classifying…' : 'Reading shirt number…') : (isDog ? 'Class: dog · 98% · no number found' : `Identified · ${Math.round((conf + Math.sin(time * 3) * 0.008) * 100)}% match`);
        const sp = Math.hypot(p.vx, p.vy) * 3.6;
        if (ui.speed) ui.speed.textContent = `${sp.toFixed(1)} km/h`;
        if (isDog) {
            ui.top.textContent = '34.0 km/h'; ui.distance.textContent = `${Math.round(dog.t * 9)} m`; ui.touches.textContent = '–'; ui.passes.textContent = '–'; ui.shots.textContent = '–';
        } else {
            const s = p.stats;
            ui.top.textContent = `${(s.top * 3.6).toFixed(1)} km/h`;
            ui.distance.textContent = s.dist > 1000 ? `${(s.dist / 1000).toFixed(2)} km` : `${Math.round(s.dist)} m`;
            ui.touches.textContent = s.touches;
            ui.passes.textContent = `${s.passesOk}/${s.passes}`;
            ui.shots.textContent = s.goals ? `${s.shots} · ${s.goals} goal${s.goals > 1 ? 's' : ''}` : s.shots;
        }
        if (hctx) {
            const cw = ui.heat.width;
            const ch = ui.heat.height;
            hctx.clearRect(0, 0, cw, ch);
            hctx.fillStyle = '#2b2a29';
            hctx.fillRect(0, 0, cw, ch);
            if (!isDog) {
                let mx = 1;
                for (let i = 0; i < p.heat.length; i += 1) mx = Math.max(mx, p.heat[i]);
                for (let y = 0; y < GY; y += 1) {
                    for (let x = 0; x < GX; x += 1) {
                        const v = p.heat[y * GX + x] / mx;
                        if (v <= 0) continue;
                        hctx.fillStyle = `rgba(${Math.round(227 + v * 28)}, ${Math.round(38 + v * 190)}, ${Math.round(43 + v * 180)}, ${.26 + v * .74})`;
                        hctx.fillRect((x / GX) * cw, ch - ((y + 1) / GY) * ch, cw / GX + 0.5, ch / GY + 0.5);
                    }
                }
            }
            hctx.strokeStyle = 'rgba(255,255,255,.55)';
            hctx.lineWidth = 1;
            hctx.strokeRect(0.5, 0.5, cw - 1, ch - 1);
            hctx.beginPath(); hctx.moveTo(cw / 2, 0); hctx.lineTo(cw / 2, ch); hctx.stroke();
            hctx.beginPath(); hctx.arc(cw / 2, ch / 2, ch * 0.14, 0, 7); hctx.stroke();
        }
    };

    /* ---------- Start, kick-off and the main step ---------- */
    const begin = () => {
        score = [0, 0]; clock = 0; time = 0; fly = 0;
        tape.length = 0; particles.length = 0; trail.length = 0;
        goalInfo = null; replay = null; dead = null; marker = null; poi = 0;
        crowdHype = 0; ledFlash = 0; netShake = [0, 0];
        dog.on = false; dog.next = 34;
        release();
        players.forEach((p) => { p.stats = freshStats(); p.heat.fill(0); p.path = []; });
        placeKickoff(0);
        Object.assign(ball, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: null, kicker: null, cool: 0, recv: null, idle: 0, last: null, passFrom: null, shot: false });
        me = players[9];
        phase = 'intro';
        introT = 0;
        updateCamera(0);
        snapCamera();
        if (ui.s0) { ui.s0.textContent = '0'; ui.s1.textContent = '0'; }
        if (ui.clock) ui.clock.textContent = "0'";
        if (ui.ticker) ui.ticker.textContent = 'You’re Red 9. Kick off, then select a player to follow.';
        if (ui.kick) { ui.kick.textContent = 'Take the kick-off'; ui.kick.hidden = false; }
        if (ui.banner) ui.banner.className = 'm-banner';
        setMode('First person · Red 9');
    };
    const kickOff = () => {
        if (phase !== 'intro') return;
        const mate = players[7];
        if (ui.kick) ui.kick.hidden = true;
        phase = 'play';
        ball.last = me;
        me.stats.touches += 1;
        me.stats.passes += 1;
        ball.passFrom = me;
        kick(me, mate.x, mate.y);
        ball.recv = mate;
        fly = reduced ? 0 : 3.4;
        if (reduced) { phase = 'play'; updateCamera(0); snapCamera(); }
        poi = 5;
        banner('Automatic camera on', 'Select any player to track them', 'cam', 2.8);
        say('Kick-off. From here the camera decides where to look');
        sfx.whistle();
        sfx.roar(0.2, 3);
        setMode('Auto · following the play');
    };
    const step = (dt) => {
        time += dt;
        if (bannerTimer > 0 && bannerTimer < 90) { bannerTimer -= dt; if (bannerTimer <= 0 && ui.banner) ui.banner.className = 'm-banner'; }
        if (crowdHype > 0) crowdHype = Math.max(0, crowdHype - dt * 0.2);
        if (ledFlash > 0) ledFlash -= dt;
        netShake[0] *= 1 - Math.min(1, dt * 1.5);
        netShake[1] *= 1 - Math.min(1, dt * 1.5);
        if (poi > 0) poi -= dt;
        if (marker) { marker.t += dt; if (marker.t > 0.9) marker = null; }
        if (ident) ident.t += dt;
        if (phase === 'intro') { introT += dt; if (introT > 12) kickOff(); } else if (phase === 'play') stepPlay(dt);
        else if (phase === 'dead') stepDead(dt);
        else if (phase === 'goal') stepGoal(dt);
        else if (phase === 'replay') stepReplay(dt);
        else if (phase === 'full') stepFull(dt);
        if (phase !== 'replay') { stepDog(dt); updateCamera(dt); }
        stepParticles(dt);
        aim();
    };

    /* ---------- Scenery ---------- */
    const rad = Math.PI / 180;
    const dirOf = (az, el) => ({ x: Math.cos(az * rad) * Math.cos(el * rad), y: Math.sin(az * rad) * Math.cos(el * rad), z: Math.sin(el * rad) });
    const dirCam = (d) => [d.x * basis.rx + d.y * basis.ry, d.x * basis.ux + d.y * basis.uy + d.z * basis.uz, d.x * basis.fx + d.y * basis.fy + d.z * basis.fz];
    const stars = [];
    for (let i = 0; i < 340; i += 1) stars.push({ d: dirOf(rand(0, 360), rand(1, 75)), m: Math.random(), tw: rand(0, 6) });
    const PLANET = dirOf(-16, 23);
    const GALAXY = dirOf(171, 19);
    const galaxyDots = [];
    for (let i = 0; i < 150; i += 1) {
        const arm = i % 2;
        const t = Math.random() ** 0.7;
        const a = t * 5.2 + arm * Math.PI + rand(-0.25, 0.25);
        galaxyDots.push([Math.cos(a) * t, Math.sin(a) * t, Math.random()]);
    }
    const STANDS = [
        { a: [-64, 41, 1.2], b: [64, 41, 1.2], c: [64, 61, 14], d: [-64, 61, 14], n: 1830, team: -1 },
        { a: [62, 40, 1.2], b: [62, -40, 1.2], c: [79, -40, 12.5], d: [79, 40, 12.5], n: 1040, team: 1 },
        { a: [-62, -40, 1.2], b: [-62, 40, 1.2], c: [-79, 40, 12.5], d: [-79, -40, 12.5], n: 1040, team: 0 },
        { a: [64, -41, 1.2], b: [-64, -41, 1.2], c: [-64, -61, 14], d: [64, -61, 14], n: 1830, team: -1 },
    ];
    /* Steel roof trusses, a lit leading edge and banks of floodlights.
       Build the world coordinates once so both cameras see the same stadium. */
    const roofs = STANDS.map(({ c, d }) => {
        const bays = Math.round(Math.hypot(c[0] - d[0], c[1] - d[1]) / 6);
        return Array.from({ length: bays + 1 }, (_, i) => {
            const t = i / bays;
            const x = lerp(d[0], c[0], t);
            const y = lerp(d[1], c[1], t);
            const z = c[2] + 3 + 3.5 * Math.sin(t * Math.PI);
            return {
                back: [x, y, c[2]], beam: [x, y, z + 1.5],
                lip: [x * .88, y * .87, z], rail: [x * .88, y * .87, z - 1.45],
            };
        });
    });

    function canopy(index) {
        const roof = roofs[index];
        for (let i = 1; i < roof.length; i++) {
            const a = roof[i - 1];
            const b = roof[i];
            poly([a.beam, b.beam, b.lip, a.lip], i % 2 ? '#3a3837' : '#302e2d');
            seg(a.back, a.beam, .3, '#6b6561');
            seg(a.lip, b.lip, .22, '#e3262b');
            seg(a.rail, b.rail, .15, '#8a837e');
            seg(a.rail, b.lip, .13, '#7a7470');
            seg(a.lip, b.rail, .13, '#7a7470');
            if (i % 3 !== 2) continue;
            const light = project(...a.lip);
            if (!light) continue;
            const [x, y, k] = light;
            if (x < -k * 9 || x > W + k * 9 || y < -k * 9 || y > H + k * 9) continue;
            const haze = ctx.createRadialGradient(x, y, 0, x, y, k * 8);
            haze.addColorStop(0, 'rgba(255,250,240,.82)');
            haze.addColorStop(.21, 'rgba(255,255,255,.2)');
            haze.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = haze;
            ctx.fillRect(x - k * 8, y - k * 8, k * 16, k * 16);
            ctx.fillStyle = '#fff';
            for (let j = -3; j <= 3; j++) {
                ctx.fillRect(x + j * k * .65, y, k * .5, k * .39);
                ctx.fillRect(x + j * k * .65, y + k * .54, k * .5, k * .39);
            }
        }
    }

    /* A repeating grain, sampled in screen space like the cover's print. */
    const grain = (() => {
        const tile = document.createElement('canvas');
        tile.width = tile.height = 144;
        const c = tile.getContext('2d');
        for (let i = 0; i < 4300; i++) {
            c.fillStyle = i % 2 ? 'rgba(242,244,248,.07)' : 'rgba(29,28,27,.1)';
            c.fillRect(Math.floor(Math.random() * 144), Math.floor(Math.random() * 144), 1, 1);
        }
        return ctx.createPattern(tile, 'repeat');
    })();

    /* Fans sit in rows of seats, back rows first so the front ones overlap them. */
    const ROWS = 11;
    const SKIN = ['#f1c7a5', '#e3b08c', '#c98f68', '#a8714f', '#7a4e36'];
    const crowd = [];
    STANDS.forEach((s, si) => {
        const perRow = Math.round(s.n / ROWS);
        for (let row = ROWS - 1; row >= 0; row -= 1) {
            for (let i = 0; i < perRow; i += 1) {
                if (Math.random() < 0.1) continue;
                const u = (i + 0.5 + rand(-0.18, 0.18)) / perRow;
                const v = (row + 0.5) / ROWS;
                const p = [0, 1, 2].map((k) => lerp(lerp(s.a[k], s.b[k], u), lerp(s.d[k], s.c[k], u), v));
                const team = s.team < 0 ? (u < 0.5 ? 0 : 1) : s.team;
                const r = Math.random();
                crowd.push({ x: p[0], y: p[1], z: p[2] + 0.5, si, team, c: r < .41 ? TEAMS[team].c : r < .64 ? '#c3c9d4' : '#5a5551', skin: SKIN[Math.floor(Math.random() * SKIN.length)], ph: rand(0, 6) });
            }
        }
    });
    let strips = null;
    const makeStrip = (text, fg, bg) => {
        const c = document.createElement('canvas');
        let x = c.getContext('2d');
        const font = '900 30px "Source Sans 3", system-ui, sans-serif';
        x.font = font;
        const w = Math.ceil(x.measureText(text).width);
        c.width = w * 2;
        c.height = 44;
        x = c.getContext('2d');
        x.fillStyle = bg;
        x.fillRect(0, 0, c.width, 44);
        x.fillStyle = fg;
        x.font = font;
        x.textBaseline = 'middle';
        x.fillText(text, 0, 23);
        x.fillText(text, w, 23);
        return { c, period: w };
    };
    const buildStrips = () => {
        strips = {
            main: makeStrip('MANU AMESTOY     ///     COMPUTER VISION     ///     CINFO     ///     ', '#ffffff', '#e3262b'),
            goal: [makeStrip('GOAL    ///    GOAL    ///    GOAL    ///    ', '#ffffff', TEAMS[0].c), makeStrip('GOAL    ///    GOAL    ///    GOAL    ///    ', '#2b2a29', TEAMS[1].c)],
        };
    };
    const board = (st, x0, y0, x1, y1, off) => {
        const len = Math.hypot(x1 - x0, y1 - y0);
        const n = Math.ceil(len / 2.6);
        const ppm = st.period / 52;
        const sw = (len / n) * ppm;
        for (let i = 0; i < n; i += 1) {
            const t0 = i / n;
            const t1 = (i + 1) / n;
            const A = project(lerp(x0, x1, t0), lerp(y0, y1, t0), 1.2);
            const B = project(lerp(x0, x1, t1), lerp(y0, y1, t1), 1.2);
            const C = project(lerp(x0, x1, t0), lerp(y0, y1, t0), 0.05);
            if (!A || !B || !C) continue;
            if ((A[0] < -300 && B[0] < -300) || (A[0] > W + 300 && B[0] > W + 300)) continue;
            const sx = (((t0 * len * ppm + off) % st.period) + st.period) % st.period;
            ctx.setTransform((dpr * (B[0] - A[0])) / sw, (dpr * (B[1] - A[1])) / sw, (dpr * (C[0] - A[0])) / 44, (dpr * (C[1] - A[1])) / 44, dpr * A[0], dpr * A[1]);
            ctx.drawImage(st.c, sx, 0, sw, 44, 0, 0, sw + 0.7, 44);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawSky = () => {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#1a1918');
        g.addColorStop(.44, '#3d3a38');
        g.addColorStop(1, '#1a1918');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        stars.forEach((s) => {
            const c = dirCam(s.d);
            if (c[2] < 0.05) return;
            const x = W / 2 + (c[0] * F) / c[2];
            const y = H * cam.py - (c[1] * F) / c[2];
            if (x < 0 || x > W || y < 0 || y > H) return;
            const a = 0.35 + s.m * 0.65 * (0.7 + 0.3 * Math.sin(time * 2 + s.tw));
            ctx.fillStyle = s.m > 0.9 ? `rgba(255,214,150,${a})` : `rgba(255,255,255,${a})`;
            const r = s.m > 0.86 ? 2.2 : 1.3;
            ctx.fillRect(x, y, r, r);
        });
        /* A small spiral galaxy on one side of the sky. */
        let c = dirCam(GALAXY);
        if (c[2] > 0.1) {
            const x = W / 2 + (c[0] * F) / c[2];
            const y = H * cam.py - (c[1] * F) / c[2];
            const R = F * 0.2;
            if (x > -R && x < W + R && y > -R && y < H + R) {
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(-0.5);
                ctx.scale(1, 0.42);
                const gg = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
                gg.addColorStop(0, 'rgba(255,220,170,.9)');
                gg.addColorStop(0.12, 'rgba(255,120,80,.5)');
                gg.addColorStop(0.5, 'rgba(227,38,43,.2)');
                gg.addColorStop(1, 'rgba(227,38,43,0)');
                ctx.fillStyle = gg;
                ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.fill();
                ctx.rotate(time * 0.02);
                galaxyDots.forEach((d) => {
                    ctx.fillStyle = `rgba(${d[2] > 0.5 ? '255,255,255' : '255,200,160'},${0.35 + d[2] * 0.5})`;
                    ctx.fillRect(d[0] * R * 0.95, d[1] * R * 0.95, 1.6, 1.6 / 0.42);
                });
                ctx.restore();
            }
        }
        /* A ringed planet over the other end. */
        c = dirCam(PLANET);
        if (c[2] > 0.1) {
            const x = W / 2 + (c[0] * F) / c[2];
            const y = H * cam.py - (c[1] * F) / c[2];
            const R = F * .16;
            if (x > -3 * R && x < W + 3 * R && y > -3 * R && y < H + 3 * R) {
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(-0.38);
                ctx.strokeStyle = 'rgba(195,201,212,.6)';
                ctx.lineWidth = R * 0.2;
                ctx.beginPath(); ctx.ellipse(0, 0, R * 1.95, R * 0.46, 0, Math.PI, Math.PI * 2); ctx.stroke();
                const pg = ctx.createRadialGradient(-R * 0.4, -R * 0.45, R * 0.05, 0, 0, R);
                pg.addColorStop(0, '#ffd9cf');
                pg.addColorStop(0.45, '#c4302b');
                pg.addColorStop(1, '#3a0d0c');
                ctx.fillStyle = pg;
                ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.fill();
                ctx.save();
                ctx.clip();
                ctx.strokeStyle = 'rgba(40,8,8,.3)';
                ctx.lineWidth = R * 0.13;
                [-0.5, -0.12, 0.3, 0.66].forEach((k) => { ctx.beginPath(); ctx.ellipse(0, k * R, R * 1.2, R * 0.2, 0, 0, Math.PI); ctx.stroke(); });
                ctx.restore();
                ctx.strokeStyle = 'rgba(195,201,212,.85)';
                ctx.lineWidth = R * 0.2;
                ctx.beginPath(); ctx.ellipse(0, 0, R * 1.95, R * 0.46, 0, 0, Math.PI); ctx.stroke();
                ctx.strokeStyle = 'rgba(230,236,250,.5)';
                ctx.lineWidth = R * 0.03;
                ctx.beginPath(); ctx.ellipse(0, 0, R * 2.2, R * 0.52, 0, 0, Math.PI * 2); ctx.stroke();
                ctx.restore();
            }
        }
    };

    const LINE = 'rgba(255,255,255,.9)';
    const drawGround = () => {
        poly([[-140, -95, 0], [140, -95, 0], [140, 110, 0], [-140, 110, 0]], '#1a1918');
        poly([[-60, -40, 0], [60, -40, 0], [60, 40, 0], [-60, 40, 0]], '#0a403b');
        for (let i = 0; i < 14; i += 1) {
            const x0 = -HL + i * 7.5;
            poly([[x0, -HW, 0], [x0 + 7.5, -HW, 0], [x0 + 7.5, HW, 0], [x0, HW, 0]], i % 2 ? '#137653' : '#188861');
        }
        /* Cross-cut mowing: lighter squares every other band. */
        for (let j = 0; j < 4; j += 1) {
            const y0 = -HW + j * 17;
            poly([[-HL, y0, 0], [HL, y0, 0], [HL, y0 + 8.5, 0], [-HL, y0 + 8.5, 0]], 'rgba(255,255,255,.035)');
        }
        /* Light from the roof falls away along the touchlines. */
        const lighting = ctx.createRadialGradient(W / 2, H * .48, 0, W / 2, H * .48, Math.max(W, H) * .62);
        lighting.addColorStop(0, 'rgba(218,245,245,.14)');
        lighting.addColorStop(.5, 'rgba(29,28,27,0)');
        lighting.addColorStop(1, 'rgba(29,28,27,.34)');
        poly([[-60, -40, 0], [60, -40, 0], [60, 40, 0], [-60, 40, 0]], lighting);
        poly([[-60, -40, 0], [60, -40, 0], [60, 40, 0], [-60, 40, 0]], grain);
        const w = 0.13;
        path3([[-HL, -HW, 0], [HL, -HW, 0], [HL, HW, 0], [-HL, HW, 0]], w, LINE, true);
        seg([0, -HW, 0], [0, HW, 0], w, LINE);
        path3(arc3(0, 0, 9.15, 0, Math.PI * 2, 56), w, LINE);
        poly(arc3(0, 0, 0.28, 0, Math.PI * 2, 10), LINE);
        [-1, 1].forEach((s) => {
            path3([[s * HL, -20.16, 0], [s * (HL - 16.5), -20.16, 0], [s * (HL - 16.5), 20.16, 0], [s * HL, 20.16, 0]], w, LINE);
            path3([[s * HL, -9.16, 0], [s * (HL - 5.5), -9.16, 0], [s * (HL - 5.5), 9.16, 0], [s * HL, 9.16, 0]], w, LINE);
            poly(arc3(s * (HL - 11), 0, 0.26, 0, Math.PI * 2, 10), LINE);
            const a = s > 0 ? [2.214, 4.069] : [-0.927, 0.927];
            path3(arc3(s * (HL - 11), 0, 9.15, a[0], a[1], 20), w, LINE);
            [-1, 1].forEach((t) => {
                const a0 = Math.atan2(-t, -s);
                path3(arc3(s * HL, t * HW, 1, s * t > 0 ? a0 - Math.PI / 4 : a0 - Math.PI / 4, s * t > 0 ? a0 + Math.PI / 4 : a0 + Math.PI / 4, 6), w, LINE);
            });
        });
        /* Technical areas and dugouts on the far side. */
        [-1, 1].forEach((s) => {
            path3([[s * 5, HW + 1.2, 0], [s * 5, HW + 3.4, 0], [s * 17, HW + 3.4, 0], [s * 17, HW + 1.2, 0]], 0.1, 'rgba(255,255,255,.45)');
        });
    };
    const drawStands = () => {
        STANDS.forEach((s, si) => {
            if (si === 3 && cam.y < -36) return;
            if (phase === 'replay' && replay && ((si === 1 && replay.side > 0) || (si === 2 && replay.side < 0))) return;
            poly([[s.a[0], s.a[1], 0], [s.b[0], s.b[1], 0], s.b, s.a], '#1f1e1d');
            poly([s.a, s.b, s.c, s.d], '#292827');
            for (let r = 1; r < ROWS; r += 1) {
                const v = r / ROWS;
                seg([0, 1, 2].map((k) => lerp(s.a[k], s.d[k], v)), [0, 1, 2].map((k) => lerp(s.b[k], s.c[k], v)), 0.1, 'rgba(255,255,255,.1)', 0.5);
            }
            seg(s.d, s.c, .36, '#c3c9d4', 1);
            canopy(si);
        });
        const hype = crowdHype;
        /* one path per colour keeps thousands of fans cheap to draw */
        const bodies = new Map();
        const heads = new Map();
        const pathFor = (map, c) => { let path = map.get(c); if (!path) { path = new Path2D(); map.set(c, path); } return path; };
        const flashes = [];
        crowd.forEach((q) => {
            if (q.si === 3 && cam.y < -36) return;
            if (phase === 'replay' && replay && ((q.si === 1 && replay.side > 0) || (q.si === 2 && replay.side < 0))) return;
            let z = q.z;
            if (hype > 0.02 && q.team === crowdTeam) z += Math.abs(Math.sin(time * 9 + q.ph)) * 0.9 * hype;
            const p = project(q.x, q.y, z);
            if (!p || p[0] < -4 || p[0] > W + 4 || p[1] < -4 || p[1] > H + 4) return;
            const r = clamp(p[2] * 0.42, 1.2, 9);
            if (hype > 0.3 && Math.sin(time * 23 + q.ph * 40) > 0.992) { flashes.push([p[0] - r, p[1] - r, r * 2.4]); return; }
            const body = pathFor(bodies, q.c);
            if (r < 3.2) { body.rect(p[0] - r / 2, p[1] - r / 2, r, r * 1.25); return; }
            /* close enough to read as people: shoulders and a head */
            body.rect(p[0] - r * 0.6, p[1] - r * 0.1, r * 1.2, r * 1.1);
            const head = pathFor(heads, q.skin);
            if (r < 5.5) { head.rect(p[0] - r * 0.32, p[1] - r * 0.76, r * 0.64, r * 0.62); return; }
            head.moveTo(p[0] + r * 0.36, p[1] - r * 0.42);
            head.arc(p[0], p[1] - r * 0.42, r * 0.36, 0, Math.PI * 2);
        });
        bodies.forEach((path, c) => { ctx.fillStyle = c; ctx.fill(path); });
        heads.forEach((path, c) => { ctx.fillStyle = c; ctx.fill(path); });
        ctx.fillStyle = '#fff';
        flashes.forEach(([x, y, d]) => ctx.fillRect(x, y, d, d));
    };
    const drawBoards = () => {
        if (!strips) return;
        const st = ledFlash > 0 && goalInfo ? strips.goal[goalInfo.team] : strips.main;
        const off = time * 26;
        board(st, -HL - 6, HW + 4.6, HL + 6, HW + 4.6, off);
        if (cam.y >= -36) board(st, HL + 6, -HW - 4.6, -HL - 6, -HW - 4.6, off);
        if (!(phase === 'replay' && replay && replay.side > 0) && cam.x < HL + 4) board(st, HL + 4.6, 30, HL + 4.6, -30, off);
        if (!(phase === 'replay' && replay && replay.side < 0) && cam.x > -HL - 4) board(st, -HL - 4.6, -30, -HL - 4.6, 30, off);
    };
    const drawLights = () => {
        [[-70, 64], [70, 64], [-72, -52], [72, -52]].forEach(([x, y]) => {
            seg([x, y, 0], [x, y, 38], 0.7, '#3a3837', 1);
            const p = project(x, y, 39);
            if (!p) return;
            const r = clamp(p[2] * 9, 14, 260);
            if (p[0] < -r || p[0] > W + r || p[1] < -r || p[1] > H + r) return;
            const g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r);
            g.addColorStop(0, 'rgba(255,248,224,.95)');
            g.addColorStop(0.12, 'rgba(255,240,200,.5)');
            g.addColorStop(1, 'rgba(255,240,200,0)');
            ctx.fillStyle = g;
            ctx.fillRect(p[0] - r, p[1] - r, r * 2, r * 2);
        });
    };
    const drawGoal = (side) => {
        const gx = side * HL;
        const shake = netShake[side > 0 ? 1 : 0];
        const bx = gx + side * (2 + shake * 0.7 * Math.abs(Math.sin(time * 17)));
        const net = 'rgba(255,255,255,.3)';
        for (let i = 0; i <= 12; i += 1) {
            const y = -GOAL_W + (i / 12) * GOAL_W * 2;
            seg([bx, y, 0], [bx, y, GOAL_H * 0.92], 0.03, net, 0.6);
            seg([bx, y, GOAL_H * 0.92], [gx, y, GOAL_H], 0.03, net, 0.6);
        }
        for (let j = 1; j <= 4; j += 1) {
            const z = (j / 4) * GOAL_H * 0.92;
            seg([bx, -GOAL_W, z], [bx, GOAL_W, z], 0.03, net, 0.6);
            [-1, 1].forEach((t) => seg([gx, t * GOAL_W, z], [bx, t * GOAL_W, z], 0.03, net, 0.6));
        }
        [-1, 1].forEach((t) => {
            seg([gx, t * GOAL_W, 0], [gx, t * GOAL_W, GOAL_H], 0.13, '#ffffff', 1.6);
            seg([bx, t * GOAL_W, 0], [bx, t * GOAL_W, GOAL_H * 0.92], 0.06, 'rgba(255,255,255,.6)', 1);
        });
        seg([gx, -GOAL_W, GOAL_H], [gx, GOAL_W, GOAL_H], 0.13, '#ffffff', 1.6);
    };
    const drawFlag = (x, y) => {
        const a = project(x, y, 0);
        const b = project(x, y, 1.6);
        if (!a || !b) return;
        ctx.strokeStyle = '#f1efe7';
        ctx.lineWidth = Math.max(1, a[2] * 0.05);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        const h = a[1] - b[1];
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(b[0], b[1]);
        ctx.lineTo(b[0] + h * 0.42, b[1] + h * 0.14 + Math.sin(time * 5 + x) * h * 0.04);
        ctx.lineTo(b[0], b[1] + h * 0.3);
        ctx.fill();
    };

    /* ---------- People, ball and dog ---------- */
    const KEEPER = ['#2b2a29', '#ffd400'];
    const figure = (sx, sy, s, o) => {
        const st = o.state;
        const up = st === 'cheer' || st === 'slide' || st === 'throw';
        const lift = st === 'cheer' ? Math.abs(Math.sin(time * 8 + o.id)) * 0.42 * s : 0;
        /* Crossing shadows under the stadium lights. */
        ctx.fillStyle = 'rgba(29,28,27,.21)';
        for (const dir of [-1, 1]) {
            ctx.beginPath();
            ctx.ellipse(sx + dir * s * .36, sy + s * .13, s * .63, s * .105, dir * .25, 0, 7);
            ctx.fill();
        }
        ctx.fillStyle = 'rgba(0,0,0,.3)';
        ctx.beginPath(); ctx.ellipse(sx, sy, 0.44 * s, 0.14 * s, 0, 0, 7); ctx.fill();
        ctx.save();
        ctx.translate(sx, sy - lift);
        if (st === 'down') { ctx.translate(0, -0.14 * s); ctx.rotate((o.id % 2 ? 1 : -1) * 1.42); }
        else if (o.stun > 0) ctx.rotate(Math.sin(time * 34) * 0.16);
        else ctx.rotate(o.fr * Math.min(1, o.speed / 7) * 0.2);
        const move = st === 'down' || st === 'slide' ? 0 : Math.min(1, o.speed / 2.5);
        const a = Math.sin(o.phase) * move;
        const dirx = Math.abs(o.fr) > 0.25 ? Math.sign(o.fr) : 0.35;
        const hipY = st === 'slide' ? -0.42 * s : -0.86 * s;
        const shY = hipY - 0.56 * s;
        const headY = shY - 0.19 * s;
        ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(1.4, 0.15 * s);
        ctx.strokeStyle = o.socks;
        if (st === 'slide') {
            ctx.beginPath(); ctx.moveTo(-0.08 * s, hipY); ctx.lineTo(-0.34 * s, hipY + 0.02 * s); ctx.lineTo(-0.3 * s, 0); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0.08 * s, hipY); ctx.lineTo(0.36 * s, hipY + 0.04 * s); ctx.lineTo(0.3 * s, 0); ctx.stroke();
        } else {
            const fa = [a * 0.34 * s * dirx, -Math.max(0, Math.sin(o.phase + 1.2)) * 0.15 * s * move];
            const fb = [-a * 0.34 * s * dirx, -Math.max(0, Math.sin(o.phase + 1.2 + Math.PI)) * 0.15 * s * move];
            for (const [foot, side] of [[fa, -1], [fb, 1]]) {
                const x = foot[0] + side * .09 * s;
                const y = foot[1] - .04 * s;
                const knee = x * .58 + o.fr * .1 * s;
                const mid = hipY * .48 + y * .52;
                ctx.lineWidth = Math.max(1.45, .135 * s);
                ctx.strokeStyle = o.skin;
                ctx.beginPath();
                ctx.moveTo(side * .09 * s, hipY);
                ctx.lineTo(knee, mid);
                ctx.stroke();
                ctx.strokeStyle = o.socks;
                ctx.beginPath();
                ctx.moveTo(knee, mid);
                ctx.lineTo(x, y);
                ctx.stroke();
                ctx.fillStyle = '#2b2a29';
                ctx.fillRect(x - .095 * s, y - .045 * s, .2 * s, .1 * s);
            }
        }
        ctx.fillStyle = o.shorts;
        ctx.fillRect(-0.21 * s, hipY - 0.04 * s, 0.42 * s, 0.24 * s);
        ctx.fillStyle = o.shirt;
        const tw = 0.46 * s;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-tw / 2, shY, tw, 0.58 * s, 0.09 * s); else ctx.rect(-tw / 2, shY, tw, 0.58 * s);
        ctx.fill();
        ctx.fillStyle = 'rgba(29,28,27,.23)';
        ctx.fillRect(.12 * s, shY + .07 * s, .11 * s, .5 * s);
        ctx.fillStyle = '#f2f4f8';
        ctx.fillRect(-.18 * s, shY + .03 * s, .36 * s, .045 * s);
        ctx.fillRect(-.21 * s, shY + .52 * s, .42 * s, .03 * s);
        /* arms */
        ctx.lineWidth = Math.max(1.2, 0.11 * s);
        ctx.strokeStyle = o.shirt;
        let hl;
        let hr;
        if (st === 'celebrate') { hl = [-0.66 * s, shY + 0.02 * s]; hr = [0.66 * s, shY + 0.02 * s]; }
        else if (up) { hl = [-0.36 * s, shY - 0.46 * s]; hr = [0.36 * s, shY - 0.46 * s]; }
        else if (o.card) { hl = [-0.3 * s, shY + 0.5 * s]; hr = [0.3 * s, shY - 0.52 * s]; }
        else { hl = [-0.3 * s - a * 0.18 * s * dirx, shY + 0.5 * s]; hr = [0.3 * s + a * 0.18 * s * dirx, shY + 0.5 * s]; }
        ctx.beginPath(); ctx.moveTo(-0.21 * s, shY + 0.07 * s); ctx.lineTo(hl[0], hl[1]); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0.21 * s, shY + 0.07 * s); ctx.lineTo(hr[0], hr[1]); ctx.stroke();
        ctx.fillStyle = o.gk ? '#ffffff' : o.skin;
        const hand = Math.max(0.9, (o.gk ? 0.085 : 0.06) * s);
        for (const [x, y] of [hl, hr]) {
            ctx.beginPath();
            ctx.arc(x, y, hand, 0, 7);
            ctx.fill();
        }
        if (o.card) { ctx.fillStyle = '#ffd400'; ctx.fillRect(hr[0] - 0.07 * s, hr[1] - 0.3 * s, 0.16 * s, 0.24 * s); }
        /* head */
        const hx = (st === 'sad' ? 0.1 : 0.04) * s * o.fr;
        const hy = headY + (st === 'sad' ? 0.07 * s : 0);
        ctx.fillStyle = o.skin;
        ctx.beginPath(); ctx.arc(hx, hy, 0.15 * s, 0, 7); ctx.fill();
        ctx.fillStyle = o.hair;
        ctx.beginPath(); ctx.arc(hx, hy - 0.02 * s, 0.155 * s, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
        if (o.n && 0.34 * s >= 7.5) {
            ctx.fillStyle = '#ffffff';
            ctx.font = `900 ${Math.round(0.34 * s)}px "Source Sans 3", system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(o.n, 0, shY + 0.31 * s);
        }
        ctx.restore();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
    };
    const drawDog = (sx, sy, s) => {
        const fr = dog.fx * basis.rx + dog.fy * basis.ry;
        const dir = fr >= 0 ? 1 : -1;
        const a = Math.sin(dog.phase);
        ctx.fillStyle = 'rgba(0,0,0,.28)';
        ctx.beginPath(); ctx.ellipse(sx, sy, 0.5 * s, 0.12 * s, 0, 0, 7); ctx.fill();
        ctx.save();
        ctx.translate(sx, sy);
        ctx.scale(dir, 1);
        ctx.strokeStyle = '#8a5a2b';
        ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(1.2, 0.09 * s);
        [[-0.3, a], [-0.2, -a], [0.22, -a], [0.32, a]].forEach(([x, k]) => { ctx.beginPath(); ctx.moveTo(x * s, -0.36 * s); ctx.lineTo((x + k * 0.16) * s, 0); ctx.stroke(); });
        ctx.fillStyle = '#b9742f';
        ctx.beginPath(); ctx.ellipse(0, -0.44 * s, 0.42 * s, 0.17 * s, 0, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.arc(0.44 * s, -0.6 * s, 0.15 * s, 0, 7); ctx.fill();
        ctx.fillStyle = '#6b4320';
        ctx.beginPath(); ctx.ellipse(0.38 * s, -0.74 * s, 0.05 * s, 0.1 * s, -0.4, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.arc(0.58 * s, -0.58 * s, 0.035 * s, 0, 7); ctx.fill();
        ctx.strokeStyle = '#b9742f';
        ctx.beginPath(); ctx.moveTo(-0.4 * s, -0.5 * s); ctx.lineTo(-0.56 * s, (-0.72 + Math.sin(time * 18) * 0.06) * s); ctx.stroke();
        ctx.restore();
    };
    const bracket = (x, y, w, h, color, lw) => {
        const l = Math.min(w, h) * 0.3;
        ctx.strokeStyle = color;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(x, y + l); ctx.lineTo(x, y); ctx.lineTo(x + l, y);
        ctx.moveTo(x + w - l, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + l);
        ctx.moveTo(x + w, y + h - l); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w - l, y + h);
        ctx.moveTo(x + l, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h - l);
        ctx.stroke();
    };
    const tag = (x, y, text, bg, fg) => {
        ctx.font = '500 10px "Source Sans 3", system-ui, sans-serif';
        const tw = ctx.measureText(text).width + 8;
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(x - tw / 2, y - 15);
        ctx.lineTo(x + tw / 2, y - 15);
        ctx.lineTo(x + tw / 2, y - 4);
        ctx.lineTo(x + tw / 2 - 4, y);
        ctx.lineTo(x - tw / 2, y);
        ctx.fill();
        ctx.fillStyle = fg;
        ctx.fillText(text, x - tw / 2 + 4, y - 3.5);
    };

    const draw = () => {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawSky();
        drawGround();

        /* Painted on the grass: the trail of the tracked player, the point of interest, the click marker. */
        if (tracked && tracked.path && tracked.path.length > 1) {
            for (let i = 1; i < tracked.path.length; i += 1) {
                const a = tracked.path[i - 1];
                const b = tracked.path[i];
                seg([a[0], a[1], 0], [b[0], b[1], 0], 0.22, `rgba(255,255,255,${(i / tracked.path.length) * 0.7})`);
            }
        }
        if ((poi > 0 || cvView) && phase !== 'intro' && phase !== 'replay') {
            const a = cvView ? 0.8 : Math.min(1, poi);
            const r = 4.2 + Math.sin(time * 4) * 0.35;
            path3(arc3(cam.tx, cam.ty, r, 0, Math.PI * 2, 30), 0.16, `rgba(255,255,255,${a})`);
            const p = project(cam.tx, cam.ty, 0);
            if (p && !tracked) {
                ctx.globalAlpha = a;
                tag(p[0], p[1] - r * p[2] * .42 - 4, 'point of interest', '#ffffff', '#1d1c1b');
                ctx.globalAlpha = 1;
            }
        }
        if (marker) path3(arc3(marker.x, marker.y, 0.6 + marker.t * 3, 0, Math.PI * 2, 18), 0.14, `rgba(255,255,255,${1 - marker.t / 0.9})`);
        if (cvView && !ball.owner && phase === 'play') {
            const stop = restStop();
            for (let i = 1; i <= 7; i += 1) {
                const p = project(lerp(ball.x, stop[0], i / 7), lerp(ball.y, stop[1], i / 7), 0);
                if (p) { ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillRect(p[0] - 1.5, p[1] - 1.5, 3, 3); }
            }
        }

        drawStands();
        drawBoards();
        drawLights();

        /* Everything standing on the pitch, far to near. */
        const items = [];
        const depth = (x, y) => (x - cam.x) * basis.fx + (y - cam.y) * basis.fy;
        [-1, 1].forEach((s) => items.push({ d: depth(s * (HL + 1), 0), k: 'goal', s }));
        [[-HL, -HW], [HL, -HW], [-HL, HW], [HL, HW]].forEach(([x, y]) => items.push({ d: depth(x, y), k: 'flag', x, y }));
        players.forEach((p) => items.push({ d: depth(p.x, p.y), k: 'p', p }));
        if (phase !== 'intro') items.push({ d: depth(ref.x, ref.y), k: 'ref' });
        items.push({ d: depth(ball.x, ball.y) - 0.3, k: 'ball' });
        if (dog.on) items.push({ d: depth(dog.x, dog.y), k: 'dog' });
        items.sort((a, b) => b.d - a.d);
        const boxes = [];
        items.forEach((it) => {
            if (it.k === 'goal') drawGoal(it.s);
            else if (it.k === 'flag') drawFlag(it.x, it.y);
            else if (it.k === 'p') {
                const p = it.p;
                if (Math.hypot(p.x - cam.x, p.y - cam.y) < 3.2 && cam.z < 4) return;
                const q = project(p.x, p.y, 0);
                if (!q || q[0] < -80 || q[0] > W + 80) return;
                const s = q[2];
                figure(q[0], q[1], s, {
                    id: p.id, state: p.state, phase: p.phase, speed: Math.hypot(p.vx, p.vy), stun: p.stun,
                    fr: p.fx * basis.rx + p.fy * basis.ry, n: p.n, gk: p.gk, skin: p.skin, hair: p.hair,
                    shirt: p.gk ? KEEPER[p.team] : TEAMS[p.team].c, shorts: p.gk ? '#1d1c1b' : (p.team ? '#2b2a29' : '#ffffff'), socks: p.gk ? KEEPER[p.team] : TEAMS[p.team].dark,
                });
                if (ball.owner === p && phase === 'play') {
                    ctx.strokeStyle = 'rgba(255,255,255,.8)';
                    ctx.lineWidth = 1.5;
                    ctx.beginPath(); ctx.ellipse(q[0], q[1], 0.7 * s, 0.22 * s, 0, 0, 7); ctx.stroke();
                }
                boxes.push({ p, x: q[0], y: q[1], s });
            } else if (it.k === 'ref') {
                const q = project(ref.x, ref.y, 0);
                if (q) figure(q[0], q[1], q[2], { id: 99, state: 'run', phase: ref.phase, speed: Math.hypot(ref.vx, ref.vy), stun: 0, fr: ref.fx * basis.rx + ref.fy * basis.ry, n: '', gk: false, skin: '#e0ac83', hair: '#222', shirt: '#14161f', shorts: '#14161f', socks: '#ffffff', card: ref.card > 0 });
            } else if (it.k === 'dog') {
                const q = project(dog.x, dog.y, 0);
                if (q) { drawDog(q[0], q[1], q[2]); boxes.push({ p: dog, x: q[0], y: q[1], s: q[2] }); }
            } else {
                const g = project(ball.x, ball.y, 0);
                const q = project(ball.x, ball.y, ball.z + 0.11);
                if (!g || !q) return;
                for (let i = 1; i < trail.length && phase === 'play'; i += 1) {
                    const t = project(trail[i][0], trail[i][1], trail[i][2] + 0.11);
                    if (t && Math.hypot(ball.vx, ball.vy) > 9) { ctx.fillStyle = `rgba(255,255,255,${(i / trail.length) * 0.35})`; ctx.fillRect(t[0] - 1.2, t[1] - 1.2, 2.4, 2.4); }
                }
                const r = clamp(0.2 * q[2], 2.4, 0.11 * q[2] + 5);
                ctx.fillStyle = 'rgba(0,0,0,.32)';
                ctx.beginPath(); ctx.ellipse(g[0], g[1], r * 1.1, r * 0.42, 0, 0, 7); ctx.fill();
                ctx.fillStyle = '#ffffff';
                ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, 7); ctx.fill();
                if (r > 4.5) {
                    ctx.save();
                    ctx.translate(q[0], q[1]);
                    ctx.rotate(ball.spin);
                    ctx.clip();
                    ctx.fillStyle = '#2b2a29';
                    ctx.strokeStyle = '#5a5551';
                    ctx.lineWidth = Math.max(.6, r * .035);
                    for (let i = 0; i < 5; i++) {
                        ctx.rotate(2 * Math.PI / 5);
                        ctx.beginPath();
                        ctx.moveTo(0, 0);
                        ctx.lineTo(0, -r);
                        ctx.stroke();
                        ctx.beginPath();
                        ctx.arc(0, -r, r * .32, 0, 2 * Math.PI);
                        ctx.fill();
                    }
                    ctx.beginPath();
                    for (let i = 0; i < 5; i++) {
                        const angle = 2 * Math.PI * i / 5;
                        ctx.lineTo(Math.sin(angle) * r * .38, -Math.cos(angle) * r * .38);
                    }
                    ctx.fill();
                    ctx.restore();
                }
                if (cvView) { bracket(q[0] - r - 5, q[1] - r - 5, r * 2 + 10, r * 2 + 10, '#ffffff', 1.2); tag(q[0], q[1] - r - 7, `ball ${Math.round(Math.hypot(ball.vx, ball.vy) * 3.6)} km/h`, '#ffffff', '#1d1c1b'); }
            }
        });

        particles.forEach((q) => {
            const p = project(q.x, q.y, q.z);
            if (!p) return;
            const a = 1 - q.life / q.max;
            ctx.globalAlpha = q.kind === 'conf' ? Math.min(1, a * 3) : a;
            ctx.fillStyle = q.c;
            if (q.kind === 'conf') {
                const w = clamp(p[2] * 0.3, 2, 9);
                ctx.fillRect(p[0], p[1], w, w * (0.4 + 0.6 * Math.abs(Math.sin(time * 9 + q.r))));
            } else {
                const r = clamp(p[2] * (q.kind === 'star' ? 0.12 : 0.09), 1, 7);
                ctx.fillRect(p[0] - r / 2, p[1] - r / 2, r, r);
            }
        });
        ctx.globalAlpha = 1;

        /* What the tracker sees: number tags, detection boxes and the locked player. */
        boxes.forEach((b) => {
            const p = b.p;
            const isDog = p === dog;
            const w = Math.max(16, (isDog ? 1.3 : 0.95) * b.s);
            const h = Math.max(24, (isDog ? 1.0 : 2.02) * b.s);
            const top = b.y - h + 0.05 * b.s;
            if (p === tracked && ident) {
                const k = 1 + Math.max(0, 1 - ident.t / 0.5) * 1.4;
                bracket(b.x - (w * k) / 2 - 3, top - 3 - (h * (k - 1)) / 2, w * k + 6, h * k + 6, '#ffffff', 2.2);
                if (ident.t < 0.95) {
                    const sy = top + ((ident.t * 2.4) % 1) * h;
                    ctx.fillStyle = 'rgba(255,255,255,.8)';
                    ctx.fillRect(b.x - w / 2, sy, w, 1.5);
                    tag(b.x, top - 8, ident.t < 0.45 ? 'detecting…' : 'reading number…', '#ffffff', '#1d1c1b');
                } else {
                    tag(b.x, top - 8, isDog ? 'dog · 0.98' : `${TEAMS[p.team].short} ${p.n} · ${ident.conf.toFixed(2)}`, '#ffffff', '#1d1c1b');
                }
            } else if (isDog) {
                bracket(b.x - w / 2 - 3, top - 3, w + 6, h + 6, '#ffffff', 1.4);
                tag(b.x, top - 7, 'dog · 0.98', '#ffffff', '#1d1c1b');
            } else if (cvView) {
                bracket(b.x - w / 2 - 2, top - 2, w + 4, h + 4, TEAMS[p.team].c, 1.3);
                tag(b.x, top - 5, `${TEAMS[p.team].short} ${p.n}`, TEAMS[p.team].dark, '#ffffff');
            } else if (0.34 * b.s < 7.5 && phase !== 'intro') {
                ctx.font = '500 9px "Source Sans 3", system-ui, sans-serif';
                const tw = ctx.measureText(p.n).width + 5;
                ctx.fillStyle = TEAMS[p.team].dark;
                ctx.fillRect(b.x - tw / 2, top - 12, tw, 11);
                ctx.fillStyle = '#fff';
                ctx.fillText(p.n, b.x - tw / 2 + 2.5, top - 3.5);
            }
        });

        const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.75);
        v.addColorStop(0, 'rgba(2,3,10,0)');
        v.addColorStop(1, 'rgba(2,3,10,.55)');
        ctx.fillStyle = v;
        ctx.fillRect(0, 0, W, H);
    };
    const drawRadar = () => {
        if (!rctx) return;
        const cw = ui.radar.width;
        const ch = ui.radar.height;
        const m = 8;
        const kx = (cw - m * 2) / (HL * 2);
        const ky = (ch - m * 2) / (HW * 2);
        const X = (x) => m + (x + HL) * kx;
        const Y = (y) => ch - m - (y + HW) * ky;
        rctx.clearRect(0, 0, cw, ch);
        rctx.fillStyle = '#2b2a29';
        rctx.fillRect(m, m, cw - m * 2, ch - m * 2);
        rctx.strokeStyle = 'rgba(255,255,255,.5)';
        rctx.lineWidth = 1.5;
        rctx.strokeRect(m, m, cw - m * 2, ch - m * 2);
        rctx.beginPath(); rctx.moveTo(X(0), m); rctx.lineTo(X(0), ch - m); rctx.stroke();
        rctx.beginPath(); rctx.arc(X(0), Y(0), 9.15 * kx, 0, 7); rctx.stroke();
        [-1, 1].forEach((s) => rctx.strokeRect(Math.min(X(s * HL), X(s * (HL - 16.5))), Y(20.16), 16.5 * kx, 40.32 * ky));
        if (phase !== 'intro' && phase !== 'replay') {
            const c = [unproject(0, H * 0.08), unproject(W, H * 0.08), unproject(W, H), unproject(0, H)];
            rctx.fillStyle = 'rgba(255,255,255,.16)';
            rctx.strokeStyle = '#ffffff';
            rctx.beginPath();
            c.forEach((p, i) => { const x = clamp(X(p[0]), -20, cw + 20); const y = clamp(Y(p[1]), -20, ch + 20); if (i) rctx.lineTo(x, y); else rctx.moveTo(x, y); });
            rctx.closePath(); rctx.fill(); rctx.stroke();
        }
        players.forEach((p) => {
            rctx.fillStyle = TEAMS[p.team].c;
            rctx.beginPath();
            rctx.arc(X(p.x), Y(p.y), p === tracked ? 7 : 5, 0, 7);
            rctx.fill();
            rctx.lineWidth = 1;
            rctx.strokeStyle = '#f2f4f8';
            rctx.stroke();
            if (p === tracked) { rctx.strokeStyle = '#ffffff'; rctx.lineWidth = 2; rctx.beginPath(); rctx.arc(X(p.x), Y(p.y), 8, 0, 7); rctx.stroke(); }
        });
        if (dog.on) { rctx.fillStyle = '#ffffff'; rctx.fillRect(X(dog.x) - 3, Y(dog.y) - 3, 6, 6); }
        rctx.fillStyle = '#fff';
        rctx.beginPath(); rctx.arc(X(ball.x), Y(ball.y), 2.6, 0, 7); rctx.fill();
    };

    /* ---------- Loop, input and lifecycle ---------- */
    let running = false;
    let last = 0;
    let acc = 0;
    let tick = 0;
    const frame = (now) => {
        if (!running) return;
        acc += Math.min(0.1, (now - last) / 1000);
        last = now;
        while (acc >= 1 / 60) { step(1 / 60); acc -= 1 / 60; }
        draw();
        tick += 1;
        if (tick % 6 === 0) {
            updatePanel();
            drawRadar();
            if (ui.clock) ui.clock.textContent = `${minute()}'`;
        }
        requestAnimationFrame(frame);
    };
    const resize = () => {
        const r = canvas.getBoundingClientRect();
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        W = Math.max(1, r.width);
        H = Math.max(1, r.height);
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        aim();
    };
    const run = () => {
        if (running) return;
        running = true;
        last = performance.now();
        requestAnimationFrame(frame);
    };
    const start = () => {
        if (!strips) buildStrips();
        resize();
        begin();
        aim();
        draw();
        run();
    };
    const stop = () => {
        running = false;
        if (sfx.on) { sfx.toggle(); if (ui.sound) { ui.sound.setAttribute('aria-pressed', 'false'); ui.sound.textContent = 'Sound off'; } }
    };
    dialog.addEventListener('game:start', start);
    dialog.addEventListener('close', stop);
    document.addEventListener('visibilitychange', () => {
        if (!dialog.open) return;
        if (document.hidden) running = false; else run();
    });
    addEventListener('resize', () => { if (dialog.open) resize(); });

    canvas.addEventListener('click', (e) => {
        if (phase === 'intro') { kickOff(); return; }
        if (phase === 'replay' || phase === 'full') return;
        const r = canvas.getBoundingClientRect();
        const sx = e.clientX - r.left;
        const sy = e.clientY - r.top;
        let best = null;
        let bd = 1e9;
        const candidates = dog.on ? [...players, dog] : players;
        candidates.forEach((p) => {
            const q = project(p.x, p.y, p === dog ? 0.4 : 0.95);
            if (!q) return;
            const dx = Math.abs(sx - q[0]);
            const dy = Math.abs(sy - q[1]);
            if (dx < Math.max(16, 0.7 * q[2]) && dy < Math.max(22, 1.2 * q[2]) && dx + dy < bd) { bd = dx + dy; best = p; }
        });
        if (best) { lock(best); return; }
        if (phase === 'play') {
            const [tx, ty] = unproject(sx, sy);
            if (Math.abs(tx) < HL + 3 && Math.abs(ty) < HW + 3) {
                const o = ball.owner;
                ball.passFrom = null;
                kick(o, clamp(tx, -HL + 1, HL - 1), clamp(ty, -HW + 1, HW - 1));
                ball.recv = null;
                marker = { x: tx, y: ty, t: 0 };
                say('You played the ball. The camera is already ahead of it');
            }
        }
    });
    ui.kick?.addEventListener('click', () => { if (phase === 'intro') kickOff(); else if (phase === 'full') begin(); });
    ui.release?.addEventListener('click', release);
    ui.restart?.addEventListener('click', begin);
    ui.cv?.addEventListener('click', () => {
        cvView = !cvView;
        ui.cv.setAttribute('aria-pressed', String(cvView));
        say(cvView ? 'Tracker view on: every detection, the ball forecast and the point of interest' : 'Tracker view off');
    });
    ui.sound?.addEventListener('click', () => {
        const on = sfx.toggle();
        ui.sound.setAttribute('aria-pressed', String(on));
        ui.sound.textContent = on ? 'Sound on' : 'Sound off';
    });

    /* Small hook for checks: fast-forward the simulation without drawing. */
    dialog.matchDebug = {
        ff(seconds) { for (let i = 0; i < seconds * 60; i += 1) step(1 / 60); draw(); },
        info: () => ({ phase, score: [...score], minute: minute(), dog: dog.on, tracked: tracked ? (tracked === dog ? 'dog' : label(tracked)) : null, ball: [Math.round(ball.x), Math.round(ball.y)], owner: ball.owner ? label(ball.owner) : null, shots: players.reduce((n, p) => n + p.stats.shots, 0) }),
        kickOff,
        lock: (i) => lock(players[i]),
        releaseDog() { dog.next = time; },
    };
})();
