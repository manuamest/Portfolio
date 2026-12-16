/* Agent queue toy: jobs leave a queue, four workers run them in parallel and
   save a checkpoint every fifth of the way. A crashed worker resumes its job
   from the last checkpoint instead of starting again. */
{
    const box = document.getElementById('agents');
    if (box) {
        const jobsEl = document.getElementById('a-jobs');
        const queuedEl = document.getElementById('a-queued');
        const workersEl = document.getElementById('a-workers');
        const doneEl = document.getElementById('a-done');
        const recEl = document.getElementById('a-rec');
        const crashBtn = document.getElementById('a-crash');
        const moreBtn = document.getElementById('a-more');
        const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const STEPS = 5;

        let queued = 9;
        let done = 0;
        let recovered = 0;
        let nextId = 1;
        let idle = 0;

        const workers = [1, 2, 3, 4].map((n) => {
            const el = document.createElement('div');
            el.className = 'worker idle';
            const name = document.createElement('span');
            name.textContent = `Worker ${n}`;
            const track = document.createElement('div');
            track.className = 'track';
            const bar = document.createElement('i');
            track.append(bar);
            const note = document.createElement('em');
            note.textContent = 'idle';
            el.append(name, track, note);
            workersEl.append(el);
            return { el, bar, note, job: 0, p: 0, speed: 0, state: 'idle', t: 0 };
        });

        const paintQueue = () => {
            queuedEl.textContent = String(queued);
            const shown = Math.min(queued, 28);
            while (jobsEl.children.length > shown) jobsEl.lastChild.remove();
            while (jobsEl.children.length < shown) jobsEl.append(document.createElement('i'));
        };
        const paint = (w) => {
            w.bar.style.transform = `scaleX(${w.p})`;
            w.el.className = `worker ${w.state === 'running' ? '' : w.state}`;
        };
        const start = (w) => {
            if (!queued) { w.state = 'idle'; w.note.textContent = 'idle'; w.p = 0; paint(w); return; }
            queued -= 1;
            w.job = nextId;
            nextId += 1;
            w.p = 0;
            w.speed = 0.16 + Math.random() * 0.2;
            w.state = 'running';
            w.note.textContent = `job #${w.job} · step 1/${STEPS}`;
            paintQueue();
            paint(w);
        };
        const crash = (w) => {
            const saved = Math.floor(w.p * STEPS + 0.001);
            w.state = 'crashed';
            w.t = 1.1;
            w.saved = saved / STEPS;
            w.note.textContent = `crashed at step ${Math.min(STEPS, saved + 1)}`;
            paint(w);
        };

        const update = (dt) => {
            let busy = 0;
            workers.forEach((w) => {
                if (w.state === 'idle') { if (queued) start(w); return; }
                busy += 1;
                if (w.state === 'crashed') {
                    w.t -= dt;
                    if (w.t <= 0) {
                        w.p = w.saved;
                        w.state = 'resumed';
                        w.t = 1.2;
                        recovered += 1;
                        recEl.textContent = String(recovered);
                        w.note.textContent = `resumed from checkpoint ${Math.round(w.saved * STEPS)}`;
                        paint(w);
                    }
                    return;
                }
                if (w.state === 'resumed') { w.t -= dt; if (w.t <= 0) w.state = 'running'; }
                w.p = Math.min(1, w.p + w.speed * dt);
                if (w.state === 'running') w.note.textContent = `job #${w.job} · step ${Math.min(STEPS, Math.floor(w.p * STEPS) + 1)}/${STEPS}`;
                if (w.p >= 1) {
                    done += 1;
                    doneEl.textContent = String(done);
                    start(w);
                } else if (w.state === 'running' && w.p > 0.12 && Math.random() < dt * 0.035) {
                    crash(w);
                } else {
                    paint(w);
                }
            });
            if (!busy && !queued) { idle += dt; if (idle > 2.5) { queued = 8; idle = 0; paintQueue(); } } else idle = 0;
        };

        let running = false;
        let visible = false;
        let last = 0;
        const frame = (now) => {
            if (!running) return;
            update(Math.min(0.05, (now - last) / 1000));
            last = now;
            requestAnimationFrame(frame);
        };
        const setRunning = () => {
            const should = visible && !document.hidden && !reduced;
            if (should && !running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
            else if (!should) running = false;
        };

        paintQueue();
        if (reduced) {
            /* A still picture of the system mid-run. */
            [0.62, 0.35, 0.8, 0.2].forEach((p, i) => { start(workers[i]); workers[i].p = p; workers[i].note.textContent = `job #${workers[i].job} · step ${Math.floor(p * STEPS) + 1}/${STEPS}`; paint(workers[i]); });
        }
        const agentsObserver = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; setRunning(); }, { threshold: 0.1 });
        agentsObserver.observe(box);
        document.addEventListener('visibilitychange', setRunning);

        crashBtn?.addEventListener('click', () => {
            const live = workers.filter((w) => w.state === 'running' || w.state === 'resumed');
            if (!live.length) return;
            const w = live.sort((p, q) => q.p - p.p)[0];
            if (reduced) {
                w.p = Math.floor(w.p * STEPS) / STEPS;
                recovered += 1;
                recEl.textContent = String(recovered);
                w.note.textContent = `resumed from checkpoint ${Math.round(w.p * STEPS)}`;
                w.state = 'resumed';
                paint(w);
                return;
            }
            crash(w);
        });
        moreBtn?.addEventListener('click', () => { queued += 8; paintQueue(); });
    }
}
