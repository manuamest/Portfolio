/* Hero: a football match filmed by an automatic camera.
   A small agent simulation plays the match; the virtual camera follows the
   ball with a predictive lead and a damped spring, and everything is drawn
   with a hand-written perspective projection on a 2D canvas. */
{
    const canvas = document.getElementById('pitch');
    const hero = document.getElementById('home');
    if (canvas && hero) {
        const ctx = canvas.getContext('2d');
        const radar = document.getElementById('radar');
        const rctx = radar ? radar.getContext('2d') : null;
        const out = {
            pan: document.getElementById('t-pan'),
            zoom: document.getElementById('t-zoom'),
            ball: document.getElementById('t-ball'),
        };
        const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

        const INK = '#05070d';
        const APRON = '#0b1238';
        const GRASS = ['#2647f2', '#2140de'];
        const VOLT = '#d8ff3a';
        const PAPER = '#f1efe7';
        const KEEPER = '#ff8a5c';
        const HL = 52.5;
        const HW = 34;
        const FRICTION = 7;
        const GRAVITY = 20;

        const rand = (a, b) => a + Math.random() * (b - a);
        const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

        /* ---------- Camera ---------- */
        let W = 0;
        let H = 0;
        let dpr = 1;
        let F = 1;
        let PX = 0.5;
        let PY = 0.4;
        let baseFov = 0.6;
        const cam = { x: 0, y: -72, z: 27, tx: 0, ty: 0, vx: 0, vy: 0, fov: 0.6, vf: 0 };
        const b = { fx: 0, fy: 1, fz: 0, rx: 1, ry: 0, ux: 0, uy: 0, uz: 1 };

        const aim = () => {
            let fx = cam.tx - cam.x;
            let fy = cam.ty - cam.y;
            let fz = -cam.z;
            const fl = Math.hypot(fx, fy, fz);
            fx /= fl; fy /= fl; fz /= fl;
            let rx = fy;
            let ry = -fx;
            const rl = Math.hypot(rx, ry);
            rx /= rl; ry /= rl;
            b.fx = fx; b.fy = fy; b.fz = fz;
            b.rx = rx; b.ry = ry;
            b.ux = ry * fz; b.uy = -rx * fz; b.uz = rx * fy - ry * fx;
            /* Frame by height on wide screens so short laptops still see both touchlines. */
            const span = W > H * 1.05 ? clamp(H * 1.45, W * 0.66, W * 1.05) : H * 1.15;
            F = (span / 2) / Math.tan(cam.fov / 2);
        };

        const project = (x, y, z = 0) => {
            const dx = x - cam.x;
            const dy = y - cam.y;
            const dz = z - cam.z;
            const zc = Math.max(0.5, dx * b.fx + dy * b.fy + dz * b.fz);
            const s = F / zc;
            return [W * PX + (dx * b.rx + dy * b.ry) * s, H * PY - (dx * b.ux + dy * b.uy + dz * b.uz) * s, s];
        };

        const unproject = (sx, sy, force = false) => {
            const a = (sx - W * PX) / F;
            const c = (H * PY - sy) / F;
            const dx = b.fx + b.rx * a + b.ux * c;
            const dy = b.fy + b.ry * a + b.uy * c;
            let dz = b.fz + b.uz * c;
            if (dz > -0.02) {
                if (!force) return null;
                dz = -0.02;
            }
            const t = -cam.z / dz;
            return [cam.x + dx * t, cam.y + dy * t];
        };

        /* ---------- Match simulation ---------- */
        const homes = [[-49, 0], [-36, -21], [-38, -7], [-38, 7], [-36, 21], [-19, -15], [-23, 0], [-19, 15], [-3, -23], [1, 0], [-3, 23]];
        const players = [];
        for (let team = 0; team < 2; team += 1) {
            homes.forEach(([hx, hy], i) => {
                const sgn = team ? -1 : 1;
                players.push({
                    team, sgn, gk: i === 0, hx: hx * sgn, hy: hy * sgn,
                    x: hx * sgn * 0.8, y: hy * sgn, vx: 0, vy: 0, fx: sgn, fy: 0,
                    phase: rand(0, 6), t: 1, held: 0,
                });
            });
        }
        const ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: null, kicker: null, cool: 0, recv: null, idle: 0 };
        const trail = [];
        let marker = null;
        let time = 0;

        const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);

        const take = (p) => {
            ball.owner = p;
            ball.recv = null;
            ball.z = 0;
            ball.vz = 0;
            p.t = rand(0.7, 2.1);
            p.held = 0;
        };

        const kick = (from, tx, ty, kind) => {
            const dx = tx - ball.x;
            const dy = ty - ball.y;
            const d = Math.hypot(dx, dy) || 1;
            ball.owner = null;
            ball.kicker = from;
            ball.cool = 0.35;
            ball.idle = 0;
            if (kind === 'shot') {
                const v = rand(25, 30);
                ball.vx = (dx / d) * v;
                ball.vy = (dy / d) * v;
                ball.vz = rand(1.5, 6);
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
        };

        const pass = (o) => {
            let best = null;
            let bestScore = -1e9;
            players.forEach((c) => {
                if (c === o || c.team !== o.team || c.gk) return;
                const d = dist(c, o);
                if (d < 7 || d > 36) return;
                let open = 99;
                players.forEach((q) => { if (q.team !== o.team) open = Math.min(open, dist(q, c)); });
                const score = (c.x - o.x) * o.sgn * 0.05 + Math.min(open, 10) * 0.12 + Math.random() * 0.9 - (d > 28 ? 0.4 : 0);
                if (score > bestScore) { bestScore = score; best = c; }
            });
            if (best) {
                ball.recv = best;
                kick(o, clamp(best.x + best.vx * 0.5, -HL + 2, HL - 2), clamp(best.y + best.vy * 0.5, -HW + 2, HW - 2));
            } else {
                ball.recv = null;
                kick(o, clamp(o.x + 26 * o.sgn, -HL + 4, HL - 4), rand(-20, 20));
            }
        };

        const restStop = () => {
            const sp = Math.hypot(ball.vx, ball.vy);
            if (sp < 0.01) return [ball.x, ball.y];
            let air = 0;
            if (ball.z > 0 || ball.vz > 0) air = (ball.vz + Math.sqrt(ball.vz * ball.vz + 2 * GRAVITY * ball.z)) / GRAVITY;
            const d = sp * air + ((sp * (air ? 0.8 : 1)) ** 2) / (2 * FRICTION) * (air ? 0.5 : 0.92);
            return [clamp(ball.x + (ball.vx / sp) * d, -HL, HL), clamp(ball.y + (ball.vy / sp) * d, -HW, HW)];
        };

        const step = (dt) => {
            time += dt;
            if (ball.cool > 0) ball.cool -= dt;

            /* Who runs for the ball. */
            const near = [null, null];
            const nd = [1e9, 1e9];
            const stop = restStop();
            players.forEach((p) => {
                if (p.gk) return;
                const d = Math.hypot(p.x - stop[0], p.y - stop[1]);
                if (d < nd[p.team]) { nd[p.team] = d; near[p.team] = p; }
            });

            const o = ball.owner;
            players.forEach((p) => {
                if (p === o) return;
                const has = o && o.team === p.team;
                let tx;
                let ty;
                let max = 5.4;
                if (p.gk) {
                    tx = -49.5 * p.sgn;
                    ty = clamp(ball.y * 0.2, -3.4, 3.4);
                    if (!o && Math.abs(ball.x - tx) < 12 && Math.abs(ball.y) < 16) { tx = stop[0]; ty = stop[1]; max = 6.5; }
                } else if (!o && p === ball.recv) {
                    tx = stop[0]; ty = stop[1]; max = 7.8;
                } else if (!o && p === near[p.team] && !(ball.recv && ball.recv.team === p.team)) {
                    tx = stop[0]; ty = stop[1]; max = 7.4;
                } else if (o && !has && p === near[p.team]) {
                    tx = o.x + o.vx * 0.3; ty = o.y + o.vy * 0.3; max = 6.9;
                } else {
                    tx = clamp(p.hx * 0.72 + ball.x * 0.62 + (has ? 7 : -5) * p.sgn, -50, 50);
                    ty = clamp(p.hy * 0.9 + ball.y * 0.28, -32, 32);
                }
                const dx = tx - p.x;
                const dy = ty - p.y;
                const d = Math.hypot(dx, dy);
                const want = d > 0.5 ? Math.min(max, d * 2.2) : 0;
                p.ax = d > 0 ? (dx / d) * want : 0;
                p.ay = d > 0 ? (dy / d) * want : 0;
            });

            /* The player on the ball: dribble, pass or shoot. */
            if (o) {
                o.t -= dt;
                o.held += dt;
                const gx = HL * o.sgn;
                let opp = null;
                let dOpp = 1e9;
                players.forEach((q) => {
                    if (q.team === o.team) return;
                    const d = dist(q, o);
                    if (d < dOpp) { dOpp = d; opp = q; }
                });
                const toGoal = Math.hypot(gx - o.x, o.y);
                o.ax = 0; o.ay = 0;
                if (o.gk) {
                    if (o.t <= 0.9) pass(o);
                } else if (toGoal < 21 && Math.abs(o.y) < 15 && o.held > 0.35) {
                    ball.recv = null;
                    kick(o, gx + o.sgn, rand(-3.4, 3.4), 'shot');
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
                if (ball.owner === o && opp && dOpp < 1.25 && Math.random() < dt * 1.7) {
                    ball.kicker = o;
                    ball.cool = 0.5;
                    take(opp);
                }
            }

            /* Move everyone. */
            players.forEach((p) => {
                const k = Math.min(1, dt * 5);
                p.vx += (p.ax - p.vx) * k;
                p.vy += (p.ay - p.vy) * k;
                p.x = clamp(p.x + p.vx * dt, -HL - 1, HL + 1);
                p.y = clamp(p.y + p.vy * dt, -HW - 1, HW + 1);
                const sp = Math.hypot(p.vx, p.vy);
                p.phase += sp * dt * 2.3;
                if (sp > 0.4) {
                    const f = Math.min(1, dt * 8);
                    p.fx += (p.vx / sp - p.fx) * f;
                    p.fy += (p.vy / sp - p.fy) * f;
                }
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
                    }
                }
            }

            /* Ball. */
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
            } else {
                ball.x += ball.vx * dt;
                ball.y += ball.vy * dt;
                ball.z += ball.vz * dt;
                if (ball.z > 0) ball.vz -= GRAVITY * dt;
                if (ball.z <= 0) {
                    ball.z = 0;
                    if (ball.vz < -3) {
                        ball.vz = -ball.vz * 0.42;
                        ball.vx *= 0.8;
                        ball.vy *= 0.8;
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
                const sp = Math.hypot(ball.vx, ball.vy);
                ball.idle = sp < 0.6 ? ball.idle + dt : 0;

                if (ball.z < 1.6) {
                    for (const p of players) {
                        if (p === ball.kicker && ball.cool > 0) continue;
                        if (dist(p, ball) > (p.gk ? 1.8 : 1.3)) continue;
                        if (p.gk && sp > 15) {
                            if (Math.random() < 0.62) { take(p); p.t = 1.8; } else {
                                ball.vx *= -0.35;
                                ball.vy += rand(-7, 7);
                                ball.kicker = p;
                                ball.cool = 0.6;
                            }
                            break;
                        }
                        if (sp < 17 || p === ball.recv) { take(p); break; }
                    }
                }

                if (!ball.owner) {
                    const goalLine = Math.abs(ball.x) > HL;
                    if (goalLine || Math.abs(ball.y) > HW + 0.4 || ball.idle > 3.5) {
                        const side = ball.x > 0 ? 1 : -1;
                        if (goalLine) {
                            const keeper = players.find((p) => p.gk && p.sgn === -side);
                            keeper.x = (HL - 4) * side;
                            keeper.y = clamp(ball.y, -6, 6);
                            ball.kicker = null;
                            take(keeper);
                            keeper.t = 2.1;
                        } else {
                            ball.x = clamp(ball.x, -HL + 1, HL - 1);
                            ball.y = clamp(ball.y, -HW + 1, HW - 1);
                            ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0;
                            ball.kicker = null;
                            ball.recv = null;
                            ball.idle = 0;
                        }
                    }
                }
            }

            trail.push([ball.x, ball.y, ball.z]);
            if (trail.length > 22) trail.shift();

            /* Camera: look ahead of the ball, damped spring on pan and zoom. */
            const sp = Math.hypot(ball.vx, ball.vy);
            const gx = clamp(ball.x + ball.vx * 0.55, -41, 41);
            const gy = clamp(ball.y * 0.5 + ball.vy * 0.2 - 3, -15, 5);
            const w = 2.6;
            cam.vx += (w * w * (gx - cam.tx) - 2 * w * cam.vx) * dt;
            cam.vy += (w * w * (gy - cam.ty) - 2 * w * cam.vy) * dt;
            cam.tx += cam.vx * dt;
            cam.ty += cam.vy * dt;
            const gf = baseFov * (0.88 + 0.26 * clamp(sp / 26, 0, 1));
            const wf = 1.4;
            cam.vf += (wf * wf * (gf - cam.fov) - 2 * wf * cam.vf) * dt;
            cam.fov += cam.vf * dt;
            if (marker) { marker.t += dt; if (marker.t > 0.9) marker = null; }
        };

        /* ---------- Drawing ---------- */
        const poly = (pts, fill) => {
            ctx.beginPath();
            pts.forEach(([x, y, z], i) => {
                const p = project(x, y, z || 0);
                if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]);
            });
            ctx.closePath();
            ctx.fillStyle = fill;
            ctx.fill();
        };
        const path = (pts, close) => {
            ctx.beginPath();
            pts.forEach(([x, y, z], i) => {
                const p = project(x, y, z || 0);
                if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]);
            });
            if (close) ctx.closePath();
            ctx.stroke();
        };
        const arc = (cx, cy, r, a0, a1) => {
            const pts = [];
            for (let i = 0; i <= 64; i += 1) {
                const a = a0 + ((a1 - a0) * i) / 64;
                pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
            }
            return pts;
        };

        const crowd = [];
        for (let i = 0; i < 420; i += 1) {
            const t = Math.random();
            crowd.push([rand(-78, 78), 40 + t * 24, 1.8 + t * 17, rand(0.15, 0.6), rand(0, 6), Math.random() < 0.08]);
        }

        const board = document.createElement('canvas');
        let boardW = 0;
        const paintBoard = () => {
            const text = 'MANU AMESTOY   ✦   COMPUTER VISION   ✦   GENAI   ✦   3× HACKATHON WINNER   ✦   PYTORCH   ✦   OPENCV   ✦   LLM AGENTS   ✦   ';
            const bc = board.getContext('2d');
            const font = '800 44px Archivo, system-ui, sans-serif';
            bc.font = font;
            boardW = Math.ceil(bc.measureText(text).width);
            board.width = boardW * 2;
            board.height = 64;
            bc.fillStyle = '#070b1c';
            bc.fillRect(0, 0, board.width, 64);
            bc.font = font;
            bc.fillStyle = VOLT;
            bc.textBaseline = 'middle';
            bc.fillText(text, 0, 34);
            bc.fillText(text, boardW, 34);
        };
        paintBoard();
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(paintBoard);

        const drawBoards = () => {
            const YB = 38.5;
            const seg = 6;
            const sw = Math.round((seg * 64) / 1.3);
            const scroll = (time * 46) % boardW;
            for (let i = 0; i < 22; i += 1) {
                const x0 = -66 + i * seg;
                const tl = project(x0, YB, 1.3);
                const tr = project(x0 + seg, YB, 1.3);
                const bl = project(x0, YB, 0);
                if (tr[0] < -40 || tl[0] > W + 40) continue;
                const sx = (i * sw + scroll) % boardW;
                ctx.setTransform(
                    (dpr * (tr[0] - tl[0] + 0.6)) / sw, (dpr * (tr[1] - tl[1])) / sw,
                    (dpr * (bl[0] - tl[0])) / 64, (dpr * (bl[1] - tl[1])) / 64,
                    dpr * tl[0], dpr * tl[1],
                );
                ctx.drawImage(board, sx, 0, sw, 64, 0, 0, sw, 64);
            }
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };

        const drawPlayer = (p) => {
            const foot = project(p.x, p.y, 0);
            const s = foot[2];
            if (foot[0] < -60 || foot[0] > W + 60 || foot[1] < -80 || foot[1] > H + 80) return;
            const sp = Math.hypot(p.vx, p.vy);
            const run = Math.min(1, sp / 4.5);
            const sw = Math.sin(p.phase) * run;
            const fl = Math.hypot(p.fx, p.fy) || 1;
            const dx = p.fx / fl;
            const dy = p.fy / fl;
            const lean = 0.18 * run;
            const hip = project(p.x, p.y, 0.92 - Math.abs(sw) * 0.04);
            const fa = project(p.x + dx * 0.5 * sw, p.y + dy * 0.5 * sw, Math.max(0, -sw) * 0.22);
            const fb = project(p.x - dx * 0.5 * sw, p.y - dy * 0.5 * sw, Math.max(0, sw) * 0.22);
            const sh = project(p.x + dx * lean, p.y + dy * lean, 1.5);
            const hd = project(p.x + dx * lean * 1.25, p.y + dy * lean * 1.25, 1.78);
            const kit = p.gk ? KEEPER : (p.team ? PAPER : VOLT);

            ctx.fillStyle = 'rgba(2, 4, 20, 0.42)';
            ctx.beginPath();
            ctx.ellipse(foot[0] + s * 0.25, foot[1] + s * 0.04, s * 0.62, s * 0.2, 0, 0, Math.PI * 2);
            ctx.fill();

            if (p === ball.owner) {
                ctx.strokeStyle = VOLT;
                ctx.lineWidth = Math.max(1.5, s * 0.07);
                ctx.beginPath();
                ctx.ellipse(foot[0], foot[1], s * 0.95, s * 0.34, 0, 0, Math.PI * 2);
                ctx.stroke();
            }

            ctx.lineCap = 'round';
            ctx.strokeStyle = p.team ? '#10184a' : '#0a0e22';
            ctx.lineWidth = Math.max(1.5, s * 0.17);
            ctx.beginPath();
            ctx.moveTo(hip[0], hip[1]); ctx.lineTo(fa[0], fa[1]);
            ctx.moveTo(hip[0], hip[1]); ctx.lineTo(fb[0], fb[1]);
            ctx.stroke();

            ctx.strokeStyle = kit;
            ctx.lineWidth = Math.max(2.5, s * 0.42);
            ctx.beginPath();
            ctx.moveTo(hip[0], hip[1] - s * 0.1);
            ctx.lineTo(sh[0], sh[1]);
            ctx.stroke();

            ctx.fillStyle = kit;
            ctx.beginPath();
            ctx.arc(hd[0], hd[1] - s * 0.04, Math.max(1.6, s * 0.17), 0, Math.PI * 2);
            ctx.fill();
        };

        const drawBall = () => {
            const g = project(ball.x, ball.y, 0);
            const p = project(ball.x, ball.y, ball.z + 0.12);
            const r = Math.max(2.6, p[2] * 0.15);
            ctx.fillStyle = 'rgba(2, 4, 20, 0.45)';
            ctx.beginPath();
            ctx.ellipse(g[0] + r * 0.4, g[1], r * 1.2, r * 0.45, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
            ctx.fill();
        };

        const lines = [
            [[-HL, -HW], [HL, -HW], [HL, HW], [-HL, HW]],
            [[-HL, -20.16], [-HL + 16.5, -20.16], [-HL + 16.5, 20.16], [-HL, 20.16]],
            [[HL, -20.16], [HL - 16.5, -20.16], [HL - 16.5, 20.16], [HL, 20.16]],
            [[-HL, -9.16], [-HL + 5.5, -9.16], [-HL + 5.5, 9.16], [-HL, 9.16]],
            [[HL, -9.16], [HL - 5.5, -9.16], [HL - 5.5, 9.16], [HL, 9.16]],
        ];
        const curves = [
            arc(0, 0, 9.15, 0, Math.PI * 2),
            arc(-HL + 11, 0, 9.15, -0.93, 0.93),
            arc(HL - 11, 0, 9.15, Math.PI - 0.93, Math.PI + 0.93),
        ];

        const draw = () => {
            aim();
            ctx.fillStyle = INK;
            ctx.fillRect(0, 0, W, H);

            /* Stands and crowd lights. */
            const top = project(cam.tx, 64, 20);
            const base = project(cam.tx, 39, 1.3);
            const grad = ctx.createLinearGradient(0, top[1], 0, base[1]);
            grad.addColorStop(0, INK);
            grad.addColorStop(1, '#0d1540');
            poly([[-90, 39, 1.3], [90, 39, 1.3], [90, 64, 20], [-90, 64, 20]], grad);
            crowd.forEach(([x, y, z, a, ph, hot]) => {
                const p = project(x, y, z);
                if (p[0] < 0 || p[0] > W) return;
                ctx.globalAlpha = a * (0.6 + 0.4 * Math.sin(time * 1.7 + ph));
                ctx.fillStyle = hot ? VOLT : PAPER;
                const r = Math.max(1, p[2] * 0.09);
                ctx.fillRect(p[0], p[1], r, r);
            });
            ctx.globalAlpha = 1;

            /* Ground, stripes, perimeter boards. */
            poly([[-80, -64], [80, -64], [80, 38.5], [-80, 38.5]], APRON);
            const band = (HL * 2) / 12;
            for (let i = 0; i < 12; i += 1) {
                const x0 = -HL + i * band;
                poly([[x0, -HW], [x0 + band + 0.05, -HW], [x0 + band + 0.05, HW], [x0, HW]], GRASS[i % 2]);
            }
            drawBoards();

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
            ctx.lineWidth = clamp(F / 900, 1.2, 3);
            ctx.lineJoin = 'round';
            lines.forEach((l) => path(l, true));
            path([[0, -HW], [0, HW]]);
            curves.forEach((c) => path(c));
            [[-HL, 1], [HL, -1]].forEach(([gx]) => {
                ctx.lineWidth = clamp(F / 700, 1.5, 4);
                path([[gx, -3.66, 0], [gx, -3.66, 2.44], [gx, 3.66, 2.44], [gx, 3.66, 0]]);
                ctx.lineWidth = 1;
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
                const back = gx + Math.sign(gx) * 2;
                path([[gx, -3.66, 2.44], [back, -3.66, 0], [back, 3.66, 0], [gx, 3.66, 2.44]]);
                path([[back, -3.66, 0], [gx, -3.66, 0]]);
                path([[back, 3.66, 0], [gx, 3.66, 0]]);
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
            });

            /* Where the ball is predicted to stop, and the click marker. */
            if (!ball.owner && Math.hypot(ball.vx, ball.vy) > 4) {
                const stop = restStop();
                ctx.fillStyle = VOLT;
                for (let i = 1; i <= 7; i += 1) {
                    const k = i / 7;
                    const p = project(ball.x + (stop[0] - ball.x) * k, ball.y + (stop[1] - ball.y) * k, 0);
                    ctx.globalAlpha = 0.75 - k * 0.5;
                    ctx.beginPath();
                    ctx.arc(p[0], p[1], Math.max(1.5, p[2] * 0.11), 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.globalAlpha = 1;
            }
            if (marker) {
                const p = project(marker.x, marker.y, 0);
                const k = marker.t / 0.9;
                ctx.strokeStyle = VOLT;
                ctx.globalAlpha = 1 - k;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.ellipse(p[0], p[1], p[2] * (0.6 + k * 2.4), p[2] * (0.22 + k * 0.85), 0, 0, Math.PI * 2);
                ctx.stroke();
                ctx.globalAlpha = 1;
            }

            /* Ball trail. */
            ctx.lineCap = 'round';
            for (let i = 1; i < trail.length; i += 1) {
                const a = project(trail[i - 1][0], trail[i - 1][1], trail[i - 1][2] + 0.12);
                const c = project(trail[i][0], trail[i][1], trail[i][2] + 0.12);
                ctx.strokeStyle = `rgba(255, 255, 255, ${(i / trail.length) * 0.5})`;
                ctx.lineWidth = Math.max(1, c[2] * 0.12 * (i / trail.length));
                ctx.beginPath();
                ctx.moveTo(a[0], a[1]);
                ctx.lineTo(c[0], c[1]);
                ctx.stroke();
            }

            /* Players and ball, far to near. */
            const order = players.slice().sort((p, q) => q.y - p.y);
            let ballDrawn = false;
            order.forEach((p) => {
                if (!ballDrawn && ball.y > p.y) { drawBall(); ballDrawn = true; }
                drawPlayer(p);
            });
            if (!ballDrawn) drawBall();

            drawRadar();
        };

        const drawRadar = () => {
            if (!rctx) return;
            const rw = radar.width;
            const rh = radar.height;
            const k = Math.min(rw / 118, rh / 78);
            const X = (x) => rw / 2 + x * k;
            const Y = (y) => rh / 2 - y * k;
            rctx.clearRect(0, 0, rw, rh);
            rctx.lineWidth = 2;
            rctx.strokeStyle = 'rgba(241, 239, 231, 0.45)';
            rctx.strokeRect(X(-HL), Y(HW), HL * 2 * k, HW * 2 * k);
            rctx.beginPath();
            rctx.moveTo(X(0), Y(HW)); rctx.lineTo(X(0), Y(-HW));
            rctx.moveTo(X(9.15), Y(0)); rctx.arc(X(0), Y(0), 9.15 * k, 0, Math.PI * 2);
            rctx.stroke();
            rctx.strokeRect(X(-HL), Y(20.16), 16.5 * k, 40.32 * k);
            rctx.strokeRect(X(HL - 16.5), Y(20.16), 16.5 * k, 40.32 * k);

            const corners = [[0, 0], [W, 0], [W, H], [0, H]].map(([sx, sy]) => unproject(sx, sy, true));
            rctx.save();
            rctx.beginPath();
            rctx.rect(X(-HL - 5), Y(HW + 4), (HL * 2 + 10) * k, (HW * 2 + 8) * k);
            rctx.clip();
            rctx.beginPath();
            corners.forEach(([x, y], i) => (i ? rctx.lineTo(X(x), Y(y)) : rctx.moveTo(X(x), Y(y))));
            rctx.closePath();
            rctx.fillStyle = 'rgba(216, 255, 58, 0.16)';
            rctx.fill();
            rctx.strokeStyle = VOLT;
            rctx.stroke();
            rctx.restore();

            players.forEach((p) => {
                rctx.fillStyle = p.gk ? KEEPER : (p.team ? PAPER : VOLT);
                rctx.beginPath();
                rctx.arc(X(p.x), Y(p.y), 4.5, 0, Math.PI * 2);
                rctx.fill();
            });
            rctx.fillStyle = '#fff';
            rctx.strokeStyle = INK;
            rctx.beginPath();
            rctx.arc(X(ball.x), Y(ball.y), 5.5, 0, Math.PI * 2);
            rctx.fill();
            rctx.stroke();
        };

        /* ---------- Loop ---------- */
        const resize = () => {
            const r = canvas.getBoundingClientRect();
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            W = r.width;
            H = r.height;
            canvas.width = Math.round(W * dpr);
            canvas.height = Math.round(H * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            const wide = W > H * 1.05;
            PX = 0.5;
            PY = wide ? 0.4 : 0.36;
            baseFov = wide ? 0.78 : 0.98;
            if (!running) draw();
        };

        let running = false;
        let visible = true;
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
            if (tick % 8 === 0 && out.pan) {
                const pan = (Math.atan2(cam.tx - cam.x, cam.ty - cam.y) * 180) / Math.PI;
                out.pan.textContent = `${pan >= 0 ? '+' : '−'}${Math.abs(pan).toFixed(1)}°`;
                out.zoom.textContent = `×${(baseFov / cam.fov).toFixed(2)}`;
                out.ball.textContent = `${Math.round(Math.hypot(ball.vx, ball.vy) * 3.6)} km/h`;
            }
            requestAnimationFrame(frame);
        };
        const setRunning = () => {
            const should = visible && !document.hidden && !reduced;
            if (should && !running) {
                running = true;
                last = performance.now();
                requestAnimationFrame(frame);
            } else if (!should) {
                running = false;
            }
        };

        cam.fov = baseFov;
        take(players[9]);
        for (let i = 0; i < 420; i += 1) step(1 / 60);
        resize();
        cam.fov = baseFov;
        addEventListener('resize', resize);
        const heroObserver = new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            setRunning();
        }, { threshold: 0.05 });
        heroObserver.observe(hero);
        document.addEventListener('visibilitychange', setRunning);
        if (reduced) draw();

        canvas.addEventListener('click', (e) => {
            const r = canvas.getBoundingClientRect();
            const hit = unproject(e.clientX - r.left, e.clientY - r.top);
            if (!hit) return;
            const tx = clamp(hit[0], -HL + 1, HL - 1);
            const ty = clamp(hit[1], -HW + 1, HW - 1);
            ball.recv = null;
            kick(null, tx, ty);
            marker = { x: tx, y: ty, t: 0 };
            if (reduced) { for (let i = 0; i < 90; i += 1) step(1 / 60); draw(); }
        });
    }
}
