/* StackSpect toy: a robotic arm stacks packages on a europallet.
   The planner tries every free spot and keeps the one that leaves the
   load's centre of gravity closest to the middle of the pallet. Switch it
   off and the arm takes the first free spot instead. */
{
    const canvas = document.getElementById('pallet');
    if (canvas) {
        const ctx = canvas.getContext('2d');
        const out = {
            load: document.getElementById('p-load'),
            cog: document.getElementById('p-cog'),
            count: document.getElementById('p-count'),
        };
        const modeBtn = document.getElementById('p-mode');
        const heavyBtn = document.getElementById('p-heavy');
        const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

        const NX = 6;
        const NY = 4;
        const MAXH = 4;
        const CELL = 20; /* cm */
        const VW = 560;
        const VH = 400;
        const OX = 338;
        const OY = 206;
        const A = 27;
        const B = 15.5;
        const U = 29;
        const TOL = 16; /* cm the centre of gravity may sit off the middle */
        const PAPER = '#f2f4f8';
        const ACCENT = '#8ea6ff';
        const INK = '#070b19';
        const SHAPES = [[2, 2], [2, 1], [1, 1], [3, 2], [2, 2], [2, 1], [3, 1]];

        const iso = (x, y, z = 0) => [OX + (x - y) * A, OY + (x + y) * B - z * U];
        const rand = (a, b) => a + Math.random() * (b - a);
        const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);
        const shade = (hex, k) => {
            const n = parseInt(hex.slice(1), 16);
            const f = (v) => Math.round(v * k);
            return `rgb(${f(n >> 16)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
        };
        const tone = (kg) => (kg >= 8 ? '#4468d6' : kg >= 4 ? '#acbfff' : PAPER);

        let planner = true;
        let heavyNext = false;
        let boxes = [];
        let heights = [];
        let cog = { x: NX / 2, y: NY / 2 };
        let cogShown = { x: NX / 2, y: NY / 2 };
        let carried = null;
        let ghost = null;
        let conveyor = 0;
        let queue = [];
        let seg = null;
        let wait = 0;
        const REST = [-1.2, 1.2, 4.6];
        const grip = REST.slice();

        const reset = () => {
            boxes = [];
            heights = Array.from({ length: NX }, () => Array(NY).fill(0));
            cog = { x: NX / 2, y: NY / 2 };
            cogShown = { ...cog };
            out.load.textContent = '–';
            carried = null;
            ghost = null;
            queue = [];
            seg = null;
            report();
        };

        const centre = (list) => {
            let m = 0;
            let sx = 0;
            let sy = 0;
            list.forEach((b) => { m += b.kg; sx += b.kg * (b.x + b.w / 2); sy += b.kg * (b.y + b.d / 2); });
            return m ? { x: sx / m, y: sy / m } : { x: NX / 2, y: NY / 2 };
        };
        const offset = (c) => Math.hypot(c.x - NX / 2, c.y - NY / 2) * CELL;

        const spots = (w, d) => {
            const list = [];
            const tries = w === d ? [[w, d]] : [[w, d], [d, w]];
            tries.forEach(([bw, bd]) => {
                for (let x = 0; x <= NX - bw; x += 1) {
                    for (let y = 0; y <= NY - bd; y += 1) {
                        const h = heights[x][y];
                        if (h >= MAXH) continue;
                        let flat = true;
                        for (let i = x; i < x + bw && flat; i += 1) {
                            for (let j = y; j < y + bd; j += 1) if (heights[i][j] !== h) { flat = false; break; }
                        }
                        if (flat) list.push({ x, y, z: h, w: bw, d: bd });
                    }
                }
            });
            return list;
        };

        const choose = (box) => {
            const list = spots(box.w, box.d);
            if (!list.length) return null;
            if (!planner) return list.sort((p, q) => (p.x * 10 + p.y) - (q.x * 10 + q.y))[0];
            let best = null;
            let bestScore = 1e9;
            list.forEach((s) => {
                const c = centre(boxes.concat([{ ...s, kg: box.kg }]));
                const score = offset(c) + s.z * 5 + s.z * box.kg * 0.6 + Math.random() * 0.4;
                if (score < bestScore) { bestScore = score; best = s; }
            });
            return best;
        };

        const report = () => {
            if (!out.cog) return;
            const off = offset(cog);
            out.cog.textContent = `${off.toFixed(1)} cm off`;
            out.cog.className = off > TOL ? 'bad' : 'good';
            out.count.textContent = String(boxes.length);
        };

        /* One package: slide in, weigh, plan, place. */
        const cycle = () => {
            let shape = null;
            for (let i = 0; i < 8 && !shape; i += 1) {
                const s = SHAPES[Math.floor(Math.random() * SHAPES.length)];
                if (spots(s[0], s[1]).length) shape = s;
            }
            if (!shape) { finish(); return; }
            const [w, d] = shape;
            const kg = heavyNext ? Math.round(rand(10, 12)) : Math.round(rand(1, 11));
            heavyNext = false;
            const box = { w, d, kg };
            const px = 0.9 - w;
            const py = 5.3;
            const pick = [px + w / 2, py + d / 2, 0.55 + 1];
            carried = { ...box, at: 'belt', x: px - 7, y: py, z: 0.55 };
            const top = Math.max(...heights.flat()) + 2.4;
            queue = [
                { belt: px, dur: 0.6 },
                { to: [pick[0], pick[1], pick[2] + 1.6], dur: 0.5 },
                { to: pick, dur: 0.25, done: () => { carried.at = 'grip'; out.load.textContent = `${kg} kg`; } },
                { hold: 0.35, done: () => {
                    const spot = choose(box);
                    if (!spot) { finish(); return; }
                    ghost = { ...spot, kg };
                    carried.w = spot.w;
                    carried.d = spot.d;
                    const drop = [spot.x + spot.w / 2, spot.y + spot.d / 2, spot.z + 1];
                    queue.push(
                        { to: [pick[0], pick[1], top], dur: 0.35 },
                        { to: [drop[0], drop[1], top], dur: 0.6 },
                        { to: drop, dur: 0.35, done: () => {
                            boxes.push({ ...spot, kg });
                            for (let i = spot.x; i < spot.x + spot.w; i += 1) for (let j = spot.y; j < spot.y + spot.d; j += 1) heights[i][j] += 1;
                            carried = null;
                            ghost = null;
                            cog = centre(boxes);
                            report();
                        } },
                        { to: [drop[0], drop[1], top], dur: 0.3, done: () => {
                            if (boxes.length >= (planner ? 20 : 11)) finish();
                        } },
                    );
                } },
            ];
        };

        const finish = () => {
            carried = null;
            ghost = null;
            queue = [{ to: REST, dur: 0.5 }, { hold: 2.6, done: reset }];
        };

        const update = (dt) => {
            conveyor += dt;
            cogShown.x += (cog.x - cogShown.x) * Math.min(1, dt * 6);
            cogShown.y += (cog.y - cogShown.y) * Math.min(1, dt * 6);
            if (!seg) {
                if (!queue.length) cycle();
                const next = queue.shift();
                seg = { ...next, t: 0, from: grip.slice(), beltFrom: carried ? carried.x : 0 };
            }
            const total = seg.dur || seg.hold || 0.01;
            seg.t += dt / total;
            const k = ease(Math.min(1, seg.t));
            if (seg.to) for (let i = 0; i < 3; i += 1) grip[i] = seg.from[i] + (seg.to[i] - seg.from[i]) * k;
            if (seg.belt !== undefined && carried) carried.x = seg.beltFrom + (seg.belt - seg.beltFrom) * k;
            if (seg.t >= 1) {
                const done = seg.done;
                seg = null;
                if (done) done();
            }
        };

        /* ---------- Drawing ---------- */
        const face = (pts, fill) => {
            ctx.beginPath();
            pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
            ctx.closePath();
            ctx.fillStyle = fill;
            ctx.fill();
            ctx.stroke();
        };
        const cuboid = (x, y, z, w, d, h, color, alpha = 1) => {
            ctx.globalAlpha = alpha;
            ctx.strokeStyle = 'rgba(7, 11, 25, 0.55)';
            ctx.lineWidth = 1;
            ctx.lineJoin = 'round';
            face([iso(x, y + d, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x, y + d, z + h)], shade(color, 0.78));
            face([iso(x + w, y, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x + w, y, z + h)], shade(color, 0.6));
            face([iso(x, y, z + h), iso(x + w, y, z + h), iso(x + w, y + d, z + h), iso(x, y + d, z + h)], color);
            ctx.globalAlpha = 1;
        };
        const tape = (b) => {
            const a = iso(b.x + b.w / 2, b.y, b.z + 1);
            const c = iso(b.x + b.w / 2, b.y + b.d, b.z + 1);
            const e = iso(b.x + b.w / 2, b.y + b.d, b.z + 0.55);
            ctx.strokeStyle = b.kg >= 8 ? PAPER : '#233f96';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(e[0], e[1]);
            ctx.stroke();
            // The weight travels with the parcel, even after it leaves the wrist.
            const [x, y] = iso(b.x + b.w * .5, b.y + b.d, b.z + .42);
            ctx.save();
            ctx.translate(x, y);
            ctx.transform(1, B / A, 0, 1, 0, 0);
            ctx.font = '500 10px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle = b.kg >= 8 ? PAPER : INK;
            ctx.fillText(b.w >= 2 ? b.kg + ' kg' : b.kg, 0, 5);
            ctx.restore();
        };
        const behind = (p, q) => p.x + p.w <= q.x || p.y + p.d <= q.y;
        const ordered = () => {
            const rest = boxes.slice().sort((p, q) => p.z - q.z);
            const result = [];
            while (rest.length) {
                const z = rest[0].z;
                let pick = 0;
                for (let i = 0; i < rest.length && rest[i].z === z; i += 1) {
                    let free = true;
                    for (let j = 0; j < rest.length && rest[j].z === z; j += 1) {
                        if (i !== j && behind(rest[j], rest[i]) && !behind(rest[i], rest[j])) { free = false; break; }
                    }
                    if (free) { pick = i; break; }
                }
                result.push(rest.splice(pick, 1)[0]);
            }
            return result;
        };

        const drawPallet = () => {
            const rail = '#6579a8';
            /* blocks, then deck boards */
            [[0, 0], [2.6, 0], [5.2, 0], [0, 3.3], [2.6, 3.3], [5.2, 3.3]].forEach(([x, y]) => cuboid(x, y, -0.62, 0.8, 0.7, 0.42, shade(rail, 0.8)));
            for (let i = 0; i < 5; i += 1) cuboid(0, i * 0.8 + (i ? 0.02 : 0), -0.2, NX, 0.72 + (i === 4 ? 0.08 : 0), 0.2, rail);
        };

        const drawBelt = () => {
            const y0 = 5.1;
            const y1 = 7.5;
            cuboid(-9, y0, 0, 9.9, y1 - y0, .55, '#243563');
            cuboid(-9, y0, .55, 9.9, .06, .08, ACCENT);
            cuboid(-9, y1, .55, 9.9, .06, .08, ACCENT);
            ctx.save();
            ctx.beginPath();
            [iso(-9, y0, 0.55), iso(0.9, y0, 0.55), iso(0.9, y1, 0.55), iso(-9, y1, 0.55)].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
            ctx.clip();
            ctx.strokeStyle = 'rgba(242, 244, 248, 0.16)';
            ctx.lineWidth = 2;
            const shift = (conveyor * 1.6) % 0.8;
            for (let x = -9 + shift; x < 0.9; x += 0.8) {
                const a = iso(x, y0, 0.55);
                const c = iso(x, y1, 0.55);
                ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke();
            }
            ctx.restore();
        };

        const drawArm = () => {
            const base = iso(-2.7, 2.3, 0);
            const shoulder = [base[0], base[1] - 64];
            const end = iso(grip[0], grip[1], grip[2]);
            const wrist = [end[0], end[1] - 22];
            /* pedestal */
            ctx.fillStyle = '#233f96';
            ctx.strokeStyle = 'rgba(7, 11, 25, 0.6)';
            ctx.beginPath();
            ctx.ellipse(base[0], base[1], 30, 14, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillRect(base[0] - 15, shoulder[1], 30, 64);
            ctx.beginPath();
            ctx.ellipse(base[0], base[1], 15, 7, 0, 0, Math.PI);
            ctx.fill();
            /* two-link inverse kinematics in screen space, elbow up */
            const L1 = 135;
            const L2 = 178;
            const dx = wrist[0] - shoulder[0];
            const dy = wrist[1] - shoulder[1];
            const d = Math.min(L1 + L2 - 1, Math.max(30, Math.hypot(dx, dy)));
            const a = Math.atan2(dy, dx);
            const inner = Math.acos(Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)));
            const elbow = [shoulder[0] + Math.cos(a - inner) * L1, shoulder[1] + Math.sin(a - inner) * L1];
            ctx.lineCap = 'round';
            ctx.strokeStyle = 'rgba(7, 11, 25, 0.55)';
            ctx.lineWidth = 28;
            ctx.beginPath(); ctx.moveTo(shoulder[0], shoulder[1]); ctx.lineTo(elbow[0], elbow[1]); ctx.lineTo(wrist[0], wrist[1]); ctx.stroke();
            ctx.strokeStyle = PAPER;
            ctx.lineWidth = 22;
            ctx.beginPath(); ctx.moveTo(shoulder[0], shoulder[1]); ctx.lineTo(elbow[0], elbow[1]); ctx.stroke();
            ctx.strokeStyle = ACCENT;
            ctx.lineWidth = 17;
            ctx.beginPath(); ctx.moveTo(elbow[0], elbow[1]); ctx.lineTo(wrist[0], wrist[1]); ctx.stroke();
            ctx.strokeStyle = '#233f96';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(...shoulder);
            ctx.lineTo(...elbow);
            ctx.lineTo(...wrist);
            ctx.stroke();
            [[shoulder, 15], [elbow, 13], [wrist, 9]].forEach(([p, r]) => {
                ctx.fillStyle = '#070b19';
                ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2); ctx.fill();
                ctx.strokeStyle = ACCENT;
                ctx.lineWidth = 3;
                ctx.stroke();
                ctx.fillStyle = PAPER;
                ctx.beginPath(); ctx.arc(p[0], p[1], r * .38, 0, Math.PI * 2); ctx.fill();
            });
            /* wrist and suction pad */
            ctx.strokeStyle = '#070b19';
            ctx.lineWidth = 6;
            ctx.beginPath(); ctx.moveTo(wrist[0], wrist[1]); ctx.lineTo(end[0], end[1] - 4); ctx.stroke();
            ctx.fillStyle = '#070b19';
            ctx.beginPath();
            ctx.ellipse(end[0], end[1] - 3, 14, 6, 0, 0, Math.PI * 2);
            ctx.fill();
        };

        const drawCog = () => {
            const top = Math.max(1, ...heights.flat()) + 1.1;
            const off = offset(cogShown);
            const ok = off <= TOL;
            const c = iso(NX / 2, NY / 2, top);
            const p = iso(cogShown.x, cogShown.y, top);
            const floor = iso(cogShown.x, cogShown.y, Math.max(...heights.flat()));
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = 'rgba(242, 244, 248, 0.6)';
            ctx.setLineDash([5, 5]);
            ctx.beginPath();
            ctx.ellipse(c[0], c[1], (TOL / CELL) * A * 1.42, (TOL / CELL) * B * 1.42, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(floor[0], floor[1]); ctx.stroke();
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(c[0] - 7, c[1]); ctx.lineTo(c[0] + 7, c[1]);
            ctx.moveTo(c[0], c[1] - 5); ctx.lineTo(c[0], c[1] + 5);
            ctx.stroke();
            ctx.fillStyle = ok ? PAPER : ACCENT;
            ctx.strokeStyle = '#070b19';
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(p[0], p[1], 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.strokeStyle = ok ? PAPER : ACCENT;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(p[0], p[1] - 10);
            ctx.lineTo(p[0], 66);
            ctx.lineTo(472, 40);
            ctx.stroke();
            ctx.fillStyle = '#0f1631';
            ctx.fillRect(342, 10, 203, 30);
            ctx.font = '500 15px "JetBrains Mono", monospace';
            ctx.fillStyle = ok ? PAPER : ACCENT;
            ctx.textAlign = 'center';
            ctx.fillText(ok ? 'Centre of gravity' : 'Balance drifting', 444, 30);
        };

        const draw = () => {
            const k = canvas.width / VW;
            ctx.setTransform(k, 0, 0, k, 0, 0);
            ctx.clearRect(0, 0, VW, VH);
            /* Each intersection is one cell of the planner's height map. */
            ctx.strokeStyle = 'rgba(142,166,255,.17)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let i = -16; i <= 16; i++) {
                ctx.moveTo(...iso(i, -16, -.75));
                ctx.lineTo(...iso(i, 16, -.75));
                ctx.moveTo(...iso(-16, i, -.75));
                ctx.lineTo(...iso(16, i, -.75));
            }
            ctx.stroke();
            /* floor shadow */
            ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
            ctx.beginPath();
            const f = iso(NX / 2, NY / 2, -0.7);
            ctx.ellipse(f[0], f[1] + 6, 170, 86, 0, 0, Math.PI * 2);
            ctx.fill();
            drawPallet();
            ordered().forEach((b) => { cuboid(b.x, b.y, b.z, b.w, b.d, 1, tone(b.kg)); tape(b); });
            if (ghost) {
                ctx.setLineDash([6, 5]);
                ctx.strokeStyle = PAPER;
                ctx.lineWidth = 2;
                ctx.beginPath();
                [iso(ghost.x, ghost.y, ghost.z + 1), iso(ghost.x + ghost.w, ghost.y, ghost.z + 1), iso(ghost.x + ghost.w, ghost.y + ghost.d, ghost.z + 1), iso(ghost.x, ghost.y + ghost.d, ghost.z + 1)]
                    .forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
                ctx.closePath();
                ctx.stroke();
                ctx.setLineDash([]);
            }
            drawBelt();
            if (carried && carried.at === 'belt') { cuboid(carried.x, carried.y, carried.z, carried.w, carried.d, 1, tone(carried.kg)); tape(carried); }
            if (carried && carried.at === 'grip') {
                const b = { ...carried, x: grip[0] - carried.w / 2, y: grip[1] - carried.d / 2, z: grip[2] - 1 };
                cuboid(b.x, b.y, b.z, b.w, b.d, 1, tone(b.kg));
                tape(b);
            }
            drawArm();
            if (boxes.length) drawCog();
        };

        /* ---------- Loop: only while the toy is on screen ---------- */
        let running = false;
        let visible = false;
        let last = 0;
        const frame = (now) => {
            if (!running) return;
            const dt = Math.min(0.05, (now - last) / 1000);
            last = now;
            update(dt);
            draw();
            requestAnimationFrame(frame);
        };
        const setRunning = () => {
            const should = visible && !document.hidden && !reduced;
            if (should && !running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
            else if (!should) running = false;
        };

        // Under reduced motion, show the result of a command in one frame.
        const settle = (count) => {
            for (let i = 0; i < 2400; i++) {
                update(1 / 30);
                if (boxes.length >= count && !carried) break;
            }
            cogShown = { ...cog };
            draw();
        };
        reset();
        if (reduced) settle(9);
        else draw();
        const toyObserver = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; setRunning(); }, { threshold: 0.1 });
        toyObserver.observe(canvas);
        document.addEventListener('visibilitychange', setRunning);

        modeBtn?.addEventListener('click', () => {
            planner = !planner;
            modeBtn.setAttribute('aria-pressed', String(planner));
            modeBtn.querySelector('span').textContent = planner ? 'Centre-of-gravity planner' : 'Planner off: first free spot';
            reset();
            if (reduced) settle(9);
        });
        heavyBtn?.addEventListener('click', () => {
            heavyNext = true;
            if (reduced) {
                if (boxes.length >= (planner ? 20 : 11)) reset();
                settle(boxes.length + 1);
            }
            heavyBtn.textContent = reduced ? 'Heavy box placed' : 'Heavy one coming';
            setTimeout(() => { heavyBtn.textContent = 'Send a heavy one'; }, 1600);
        });
    }
}
