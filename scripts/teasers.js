(() => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const papers = [...document.querySelectorAll('.paper')];
    const teasers = papers.map(p => p.querySelector('.teaser')).filter(Boolean);
    const scenes = new Map();   // teaser -> Scene
    const live = new Set();     // scenes currently playing

    /* ---------- scale scenes to the teaser box ---------- */

    const settled = new Map();  // teaser -> timer: a still scene repaints once its size has stopped changing
    const widths = new WeakMap();   // teaser -> its width, so a frame never has to ask the page for it
    const ro = new ResizeObserver(entries => entries.forEach(e => {
        const sc = e.target.querySelector('.sc');
        widths.set(e.target, e.contentRect.width);
        if (sc) sc.style.setProperty('--s', e.contentRect.width / 240);
        clearTimeout(settled.get(e.target));
        settled.set(e.target, setTimeout(() => {
            settled.delete(e.target);
            const s = scenes.get(e.target);
            if (s && !live.has(s)) s.repaint();
        }, 140));
    }));
    teasers.forEach(t => ro.observe(t));

    /* ---------- helpers ---------- */

    const ease = p => 1 - Math.pow(1 - p, 3);
    const smooth = p => p * p * (3 - 2 * p);
    const clamp = v => Math.max(0, Math.min(1, v));
    const seeded = a => () => {
        a |= 0; a = a + 0x6D2B79F5 | 0;
        let t = Math.imul(a ^ a >>> 15, 1 | a);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
    // canvases are sized to the pixels they occupy on screen
    const fit = (cv, w, h) => {
        const box = cv._box || (cv._box = cv.closest('.teaser'));
        const k = Math.min(4, Math.max(1, ((widths.get(box) || box.clientWidth) / 240) * (devicePixelRatio || 1)));
        const W = Math.round(w * k), H = Math.round(h * k);
        if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
        return k;
    };
    // theme colours for canvas scenes, re-read whenever the theme flips:
    // the neutrals plus the paper's own colours (--p1..--p8) and their light fills (--q1..--q8)
    let themeVer = 0;
    new MutationObserver(() => themeVer++).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    const pal = sc => {
        if (sc._pal && sc._pal.v === themeVer) return sc._pal;
        const cs = getComputedStyle(sc);
        const g = n => cs.getPropertyValue(n).trim();
        const P = { v: themeVer, k: g('--k'), k2: g('--k2'), k3: g('--k3'), ln: g('--ln'), bg: g('--bg'), mono: g('--mono'), sans: g('--sans'), p: [], q: [] };
        for (let i = 1; i <= 8; i++) { P.p[i] = g('--p' + i); P.q[i] = g('--q' + i); }
        sc._pal = P;
        return P;
    };
    const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
    const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`; };
    const dot = (ctx, x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); };
    const rrect = (ctx, x, y, w, h, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };

    /* ---------- hooks for scenes that need more than CSS ---------- */

    const hooks = {};

    // Scientist World: papers dissolve into regions of a planet; new papers keep landing on it
    hooks.planet = sc => {
        const cv = sc.querySelector('canvas');
        const ctx = cv.getContext('2d');
        const rnd = seeded(11);
        const CX = 120, CY = 63, R = 38, TILT = -0.42, ROLL = -0.32;
        const cT = Math.cos(TILT), sT = Math.sin(TILT), cR = Math.cos(ROLL), sR = Math.sin(ROLL);
        const project = (x, y, z) => {
            const y2 = y * cT - z * sT, z2 = y * sT + z * cT;
            return [CX + (x * cR - y2 * sR) * R, CY + (x * sR + y2 * cR) * R, z2];
        };
        const spin = (x, z, a) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];
        const NREG = 8;
        const seeds = [...Array(NREG)].map((_, i) => {
            const y = 1 - 2 * (i + .5) / NREG + (rnd() - .5) * 0.25, r = Math.sqrt(Math.max(0, 1 - y * y)), th = i * 2.399963 + rnd() * 0.6;
            return [Math.cos(th) * r, y, Math.sin(th) * r];
        });
        const order = seeds.map((s, i) => {
            const [x, z] = spin(s[0], s[2], 0.45);
            const [X, Y] = project(x, s[1], z);
            return [Math.atan2((Y - CY) * 2, X - CX), i];
        }).sort((a, b) => a[0] - b[0]);
        const sources = order.map(([a, reg], i) => {
            const b = i / NREG * Math.PI * 2 - Math.PI + Math.PI / NREG;
            return { reg, x: CX + Math.cos(b) * 92, y: CY + Math.sin(b) * 46, r: (rnd() - .5) * 0.5 };
        });
        const srcOf = [];
        sources.forEach(s => (srcOf[s.reg] = s));
        const pts = [];
        const NS = 720;
        for (let i = 0; i < NS; i++) {
            const y = 1 - 2 * (i + .5) / NS, r = Math.sqrt(1 - y * y), th = i * 2.399963;
            const x = Math.cos(th) * r, z = Math.sin(th) * r;
            const wob = 0.22 * Math.sin(3.1 * x + 2.2 * y) * Math.cos(2.7 * z - 1.3 * y);
            let best = 0, bd = 9;
            seeds.forEach((s, k) => {
                const d = Math.acos(Math.max(-1, Math.min(1, x * s[0] + y * s[1] + z * s[2]))) + wob * (k % 2 ? 1 : -1);
                if (d < bd) { bd = d; best = k; }
            });
            pts.push({ ring: 0, x, y, z, reg: best, tone: (best * 5) % 3, src: srcOf[best] });
        }
        [[1.46, 84], [1.62, 96]].forEach(([rr, n], o) => {
            for (let i = 0; i < n; i++) {
                const th = (i + o * 0.5) / n * Math.PI * 2;
                pts.push({ ring: 1, rr, th, o, src: sources[Math.floor(rnd() * NREG)], reg: -1 });
            }
        });
        pts.forEach(p => {
            p.ox = (rnd() - .5) * 11;
            p.oy = (rnd() - .5) * 15;
            p.dl = rnd() * 700;
        });
        const paper = (P, x, y, s, a, rot, bar) => {
            ctx.save();
            ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
            ctx.globalAlpha = a;
            ctx.fillStyle = P.bg; ctx.strokeStyle = P.k3; ctx.lineWidth = 0.6;
            rrect(ctx, -7, -9, 14, 18, 1.2);
            ctx.fill(); ctx.stroke();
            ctx.fillStyle = bar; ctx.fillRect(-4.5, -6, 8, 1.3);
            ctx.fillStyle = P.k3;
            for (let l = 0; l < 4; l++) ctx.fillRect(-4.5, -2.6 + l * 2.6, l === 3 ? 5 : 9, 0.8);
            ctx.restore();
        };
        const ROT = 0.00034, SPIN = 0.00018;
        const END = +sc.dataset.end, BRAKE = END - 2400;
        const motion = t => t < BRAKE ? t : BRAKE + (END - BRAKE) / 2 * (1 - Math.pow(1 - clamp((t - BRAKE) / (END - BRAKE)), 2));
        let prev = -1;
        const incoming = [...Array(5)].map((_, j) => {
            const t0 = 2700 + j * 1100, ta = t0 + 1300;
            let reg = 0, bz = -9;
            seeds.forEach((s, k) => {
                const [x, z] = spin(s[0], s[2], motion(ta) * ROT);
                const Z = project(x, s[1], z)[2];
                if (k !== prev && Z > bz) { bz = Z; reg = k; }
            });
            prev = reg;
            const [x, z] = spin(seeds[reg][0], seeds[reg][2], motion(ta) * ROT);
            const [X1, Y1] = project(x * 0.9, seeds[reg][1] * 0.9, z * 0.9);
            const a = j * 2.35 + 0.9;
            return { t0, reg, x: CX + Math.cos(a) * 104, y: CY + Math.sin(a) * 54, x1: X1, y1: Y1, rot: (rnd() - .5) * 0.6 };
        });
        const pulse = new Float32Array(NREG);
        // each region keeps the colour of the paper it came from; the rings run through the video's pink, violet and gold
        let ringFor = null;
        const regionColor = (P, reg) => P.p[1 + reg % 8];
        const ringColors = P => {
            const stops = [P.p[8], P.p[1], P.p[5], P.p[8]];
            pts.forEach(p => {
                if (!p.ring) return;
                const u = ((p.th / (Math.PI * 2)) % 1 + 1) % 1 * 3, i = Math.floor(u);
                p.col = mix(stops[i], stops[i + 1], u - i);
            });
            ringFor = P;
        };
        return {
            tick(t) {
                const P = pal(sc);
                if (ringFor !== P) ringColors(P);
                const k = fit(cv, 240, 160);
                ctx.setTransform(k, 0, 0, k, 0, 0);
                ctx.clearRect(0, 0, 240, 160);
                const show = clamp(t / 350), leave = clamp((t - 500) / 900);
                sources.forEach(p => {
                    const a = show * (1 - leave);
                    if (a > 0.01) paper(P, p.x, p.y, 1.1, a, p.r, regionColor(P, p.reg));
                });
                pulse.fill(0);
                for (const q of incoming) {
                    const v = (t - q.t0 - 1450) / 900;
                    if (v > 0 && v < 1) pulse[q.reg] = Math.sin(Math.PI * Math.sqrt(v));
                }
                const m = motion(t), rot = m * ROT, sp = m * SPIN;
                const draw = [];
                for (const p of pts) {
                    let X, Y, Z;
                    if (p.ring) {
                        const a = p.th + sp * (1 + 0.1 * p.o);
                        [X, Y, Z] = project(Math.cos(a) * p.rr, 0, Math.sin(a) * p.rr);
                        if (Z < 0 && Math.hypot(X - CX, Y - CY) < R * 0.98) continue;
                    } else {
                        const [x, z] = spin(p.x, p.z, rot);
                        [X, Y, Z] = project(x, p.y, z);
                    }
                    const e = ease(clamp((t - 300 - p.dl) / 1300));
                    if (e <= 0) continue;
                    const sx = p.src.x + p.ox, sy = p.src.y + p.oy;
                    draw.push([Z, sx + (X - sx) * e, sy + (Y - sy) * e, p, e]);
                }
                draw.sort((a, b) => a[0] - b[0]);
                for (const [Z, x, y, p, e] of draw) {
                    let a, s, c;
                    if (p.ring) { a = Z > 0 ? 0.85 : 0.35; s = 0.45; c = p.col; }
                    else if (Z < 0) { a = 0.16; s = 0.45; c = regionColor(P, p.reg); }
                    else {
                        const g = pulse[p.reg];
                        a = (0.4 + 0.6 * Z) * (p.tone === 1 ? 0.78 : 1); s = (0.52 + 0.42 * Z) * (1 + 0.5 * g);
                        c = regionColor(P, p.reg);
                        if (g > 0.04) a = Math.max(a, g);
                    }
                    ctx.globalAlpha = a * (0.4 + 0.6 * e);
                    ctx.fillStyle = c;
                    dot(ctx, x, y, s);
                }
                ctx.globalAlpha = 1;
                for (const q of incoming) {
                    const u = (t - q.t0) / 1500;
                    if (u < 0 || u > 1) continue;
                    const e = smooth(u);
                    paper(P, q.x + (q.x1 - q.x) * e, q.y + (q.y1 - q.y) * e, 1 - 0.8 * e,
                        Math.min(1, u * 5) * (1 - clamp((u - 0.8) / 0.2)), q.rot * (1 - e), regionColor(P, q.reg));
                }
            }
        };
    };

    // Strong Teacher Not Needed?: four teachers hand books to the same 1.7B student; the compatible one helps most,
    // the strongest one overwhelms it
    hooks.distill = sc => {
        const cv = sc.querySelector('canvas');
        const ctx = cv.getContext('2d');
        const CELLS = [
            { x: 0, y: 0, title: 'weak-to-small', lab: '0.7B', w: 28, h: 16, c: '#e8a9e2', n: 1, t0: 300 },
            { x: 120, y: 0, title: 'same-level', lab: '1.7B', w: 34, h: 20, c: '#aeb2eb', n: 2, t0: 1500 },
            { x: 0, y: 80, title: 'strong-to-weak', lab: '3.8B', w: 40, h: 23.5, c: '#78a7e6', n: 4, t0: 2700, best: 1 },
            { x: 120, y: 80, title: 'very-strong-to-weak', lab: '8.0B', w: 46, h: 28, c: '#a6f1ae', n: 8, t0: 4100, over: 1 }
        ];
        const COV = ['#7d8fd0', '#5f74c2', '#96a3da', '#6b7fca', '#8796d4', '#5f74c2', '#7d8fd0', '#96a3da'];
        const FL = 75, TL = 5, SX = 90, SW = 34, SH = 20, BW = 23, BH = 4.4;
        const IN = 300, LAUNCH = 320, GAP = 110, FLY = 520;
        const restY = i => FL - SH - BH / 2 - i * BH;
        // the last teacher's tower sways, then the upper books spill onto the floor
        const D = CELLS[3], TW = LAUNCH + 7 * GAP + FLY + 120, TF = TW + 640, FALL = 520;
        const HEAP = [
            [SX, restY(0), 0], [SX + 1.2, restY(1), 0.03], [SX + 3.4, restY(2) + 0.3, 0.08],
            [112.4, FL - 11.4, -1.22], [62.6, FL - BH / 2, 0.02], [64.5, FL - 8.4, 0.46],
            [SX - 2.6, restY(3) + 0.5, -0.12], [SX + 4.4, restY(4) + 1.3, 0.2]
        ];
        const book = (x, y, a, c, al) => {
            if (al <= 0.01) return;
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(a);
            ctx.globalAlpha = al;
            rrect(ctx, -BW / 2, -BH / 2, BW, BH, 0.8);
            ctx.fillStyle = c;
            ctx.fill();
            ctx.fillStyle = '#f6f3ea';
            ctx.fillRect(-BW / 2 + 2.3, -BH / 2 + 0.8, BW - 3.3, BH - 1.6);
            rrect(ctx, -BW / 2, -BH / 2, BW, BH, 0.8);
            ctx.lineWidth = 0.5;
            ctx.strokeStyle = '#1d2240';
            ctx.stroke();
            ctx.restore();
        };
        const box = (P, cx, w, h, fill, lab, al) => {
            ctx.globalAlpha = al;
            rrect(ctx, cx - w / 2, FL - h, w, h, 3);
            ctx.fillStyle = fill;
            ctx.fill();
            ctx.lineWidth = 1;
            ctx.strokeStyle = P.k;
            ctx.stroke();
            ctx.fillStyle = '#1b1b1f';
            ctx.font = `600 7px ${P.sans}`;
            ctx.textAlign = 'center';
            ctx.fillText(lab, cx, FL - h / 2 + 2.5);
        };
        const towerPose = (i, u) => {
            const x0 = SX, y0 = restY(i);
            if (u < TW) return [x0, y0, 0];
            const lean = i / 7;
            if (u < TF) {
                const v = (u - TW) / (TF - TW);
                const w = Math.sin(v * Math.PI * 4.5) * v;
                return [x0 + lean * 3.8 * w, y0 + Math.abs(w) * lean * 0.4, lean * 0.075 * w];
            }
            const [x1, y1, a1] = HEAP[i];
            const xs = x0 + lean * 3.8, as = lean * 0.075;
            const v = clamp((u - TF - (7 - i) * 60) / FALL);
            if (i < 3) {
                const e = smooth(v);
                return [xs + (x1 - xs) * e, y0 + (y1 - y0) * e, as + (a1 - as) * e];
            }
            const ex = 1 - (1 - v) * (1 - v), ey = v * v;
            return [xs + (x1 - xs) * ex, y0 + (y1 - y0) * ey, as + (a1 - as) * smooth(v)];
        };
        return {
            tick(t) {
                const P = pal(sc);
                const k = fit(cv, 240, 160);
                ctx.setTransform(k, 0, 0, k, 0, 0);
                ctx.clearRect(0, 0, 240, 160);
                for (const C of CELLS) {
                    const u = t - C.t0;
                    if (u <= 0) continue;
                    const a = ease(clamp(u / IN));
                    ctx.save();
                    ctx.translate(C.x, C.y + (1 - a) * 4);
                    ctx.globalAlpha = a * 0.8;
                    ctx.fillStyle = P.k3;
                    ctx.fillRect(8, FL, 104, 0.6);
                    ctx.globalAlpha = a;
                    ctx.fillStyle = P.k;
                    ctx.font = `400 7.8px ${P.sans}`;
                    ctx.textAlign = 'center';
                    ctx.fillText(C.title, 60, 12.5);
                    // the compatible teacher: a quiet green glow around the student and its books
                    if (C.best) {
                        const g = clamp((u - (LAUNCH + 3 * GAP + FLY + 80)) / 380);
                        if (g > 0) {
                            const top = restY(3) - BH / 2 - 3.2;
                            ctx.save();
                            ctx.globalAlpha = g;
                            ctx.shadowColor = 'rgba(56, 176, 92, .55)';
                            ctx.shadowBlur = 7 * k;
                            ctx.fillStyle = 'rgba(166, 241, 174, .34)';
                            rrect(ctx, SX - SW / 2 - 3.5, top, SW + 7, FL - top + 1.5, 4.5);
                            ctx.fill();
                            ctx.restore();
                            const cx = SX + SW / 2 + 3, cy = top + 0.5;
                            ctx.globalAlpha = g;
                            ctx.fillStyle = '#2eaa55';
                            dot(ctx, cx, cy, 3.8);
                            ctx.strokeStyle = '#fff';
                            ctx.lineWidth = 1;
                            ctx.lineCap = 'round';
                            ctx.lineJoin = 'round';
                            ctx.beginPath();
                            ctx.moveTo(cx - 1.75, cy + 0.1);
                            ctx.lineTo(cx - 0.5, cy + 1.35);
                            ctx.lineTo(cx + 1.85, cy - 1.2);
                            ctx.stroke();
                        }
                    }
                    const TX = TL + C.w / 2;
                    box(P, TX, C.w, C.h, C.c, C.lab, a);
                    box(P, SX, SW, SH, '#aeb2eb', '1.7B', a);
                    // bold arrow, as in the paper
                    const x0 = TL + C.w + 3.5, x1 = SX - SW / 2 - 3.5, ay = FL - 7.5;
                    ctx.globalAlpha = a;
                    ctx.strokeStyle = P.k;
                    ctx.fillStyle = P.k;
                    ctx.lineWidth = 1.7;
                    ctx.beginPath();
                    ctx.moveTo(x0, ay);
                    ctx.lineTo(x1 - 4, ay);
                    ctx.stroke();
                    ctx.beginPath();
                    ctx.moveTo(x1 - 4.6, ay - 3);
                    ctx.lineTo(x1, ay);
                    ctx.lineTo(x1 - 4.6, ay + 3);
                    ctx.closePath();
                    ctx.fill();
                    // books: thrown from the teacher, stacked on the student
                    for (let i = C.n - 1; i >= 0; i--) {
                        const tb = LAUNCH + i * GAP;
                        if (u < tb) continue;
                        const v = clamp((u - tb) / FLY);
                        if (v < 1) {
                            const bx0 = TX, by0 = FL - C.h - 3.5, bx1 = SX, by1 = restY(i);
                            const e = smooth(v);
                            const arc = (19 + i * 1.2) * 4 * v * (1 - v);
                            book(bx0 + (bx1 - bx0) * e, by0 + (by1 - by0) * e - arc, (1 - e) * -0.55, COV[i], Math.min(1, v * 5));
                        } else if (C.over) {
                            const [x, y, r] = towerPose(i, u);
                            book(x, y, r, COV[i], 1);
                        } else {
                            book(SX, restY(i), 0, COV[i], 1);
                        }
                    }
                    ctx.restore();
                }
                ctx.globalAlpha = 1;
            }
        };
    };

    // EvoWorld: a camera drives around a block. Each new view is first reprojected from the 3D memory,
    // then generated; what it sees is written back, so the memory grows into the city
    hooks.evo = sc => {
        const cv = sc.querySelector('canvas');
        const ctx = cv.getContext('2d');
        const TS = cv.dataset.t.split(',').map(Number);          // the camera reaches pose i
        const SL = cv.dataset.slots.split(';').map(s => s.split(',').map(Number));
        const END = +sc.dataset.end, BRAKE = END - 2000;
        const motion = t => t < BRAKE ? t : BRAKE + (END - BRAKE) / 2 * (1 - Math.pow(1 - clamp((t - BRAKE) / (END - BRAKE)), 2));
        const COL = ['#b08a5e', '#4f78a8', '#2f8fc9', '#6f7a86', '#c0603f', '#4f9a7c'];
        const BLD = [[-24, -11, 13, 9, 20], [-7, -13, 12, 10, 14], [9, -12, 13, 10, 24], [-20, 2, 12, 9, 12], [-4, 3, 11, 9, 18],
            [11, 2, 12, 9, 16], [-62, -22, 12, 14, 18], [-62, -2, 11, 13, 22], [-60, 18, 13, 10, 14], [-34, -46, 15, 9, 24],
            [-12, -48, 14, 10, 16], [8, -46, 15, 9, 22], [30, -42, 13, 9, 14], [49, -22, 12, 13, 20], [50, -2, 11, 12, 24],
            [46, 18, 13, 10, 16], [-36, 36, 14, 9, 14], [-12, 37, 13, 9, 20], [10, 36, 15, 9, 12], [32, 32, 12, 10, 18]];
        const RX = 40, RZ = 26, CAMY = 3, TH0 = Math.PI / 2;
        const pts = [];
        BLD.forEach(([x, z, w, d, h], bi) => {
            const c = COL[(bi * 5) % COL.length];
            const cs = [[x, z], [x + w, z], [x + w, z + d], [x, z + d]];
            const lv = [0];
            for (let y = 6; y < h - 2; y += 6) lv.push(y);
            lv.push(h);
            for (let i = 0; i < 4; i++) {
                const [ax, az] = cs[i], [bx, bz] = cs[(i + 1) % 4];
                const L = Math.hypot(bx - ax, bz - az);
                lv.forEach(y => {
                    const n = Math.max(2, Math.round(L / (y === 0 || y === h ? 1.5 : 2.4)));
                    for (let j = 0; j < n; j++) pts.push({ x: ax + (bx - ax) * j / n, y, z: az + (bz - az) * j / n, c });
                });
                const nv = Math.round(h / 1.5);
                for (let j = 1; j < nv; j++) pts.push({ x: ax, y: h * j / nv, z: az, c });
            }
        });
        const nB = pts.length;
        for (let gx = -60; gx <= 60; gx += 6) for (let gz = -48; gz <= 48; gz += 6) {
            if ((gx / 64) ** 2 + (gz / 52) ** 2 < 1) pts.push({ x: gx, y: 0, z: gz, c: null, g: 1 });
        }
        for (let i = 0; i < 72; i += 2) {
            const a = i / 72 * Math.PI * 2;
            pts.push({ x: Math.cos(a) * RX, y: 0, z: Math.sin(a) * RZ, c: null, g: 2 });
        }
        // the camera: rests at each pose while the frame is made, then drives a quarter of the loop
        const thAt = t => {
            let i = 0;
            while (i < 3 && t >= TS[i + 1]) i++;
            if (t < TS[0] + 700) return TH0;
            if (t >= TS[4]) return TH0 - 2 * Math.PI;
            const u = smooth(clamp((t - TS[i] - 700) / (TS[i + 1] - TS[i] - 700)));
            return TH0 - (i + u) * Math.PI / 2;
        };
        const camAt = t => {
            const th = thAt(t);
            const x = Math.cos(th) * RX, z = Math.sin(th) * RZ;
            const hx = Math.sin(th) * RX, hz = -Math.cos(th) * RZ, hl = Math.hypot(hx, hz);
            return { x, z, hx: hx / hl, hz: hz / hl };
        };
        const inView = (p, c, fov, range) => {
            const dx = p.x - c.x, dz = p.z - c.z;
            const f = dx * c.hx + dz * c.hz, l = dx * -c.hz + dz * c.hx;
            return f > 1 && Math.abs(l) < f * fov && f < range;
        };
        // the first moment each point enters the camera's view
        const seen = new Float64Array(pts.length).fill(Infinity);
        for (let t = TS[0] + 500; t <= TS[4]; t += 40) {
            const c = camAt(t);
            for (let i = 0; i < pts.length; i++) {
                if (seen[i] < Infinity) continue;
                if (inView(pts[i], c, 1.25, 60)) seen[i] = t + Math.hypot(pts[i].x - c.x, pts[i].z - c.z) * 5;
            }
        }
        const S = 1.32, CX = 120, CY = 60, EL = 0.47, cE = Math.cos(EL), sE = Math.sin(EL);
        const view = (x, y, z, a) => {
            const xr = x * Math.cos(a) - z * Math.sin(a), zr = x * Math.sin(a) + z * Math.cos(a);
            return [CX + xr * S, CY + (zr * sE - y * cE) * S, zr];
        };
        // the view a pose sees, rebuilt from what the memory holds: sparse points in the frame's slot
        const reproject = (P, i, al, t) => {
            const [sx, sy] = SL[i];
            const c = camAt(TS[i]);
            ctx.save();
            ctx.beginPath();
            ctx.rect(sx, sy, 40, 27);
            ctx.clip();
            for (let j = 0; j < pts.length; j++) {
                if (!(seen[j] < TS[i] - 200)) continue;
                const p = pts[j];
                const dx = p.x - c.x, dz = p.z - c.z;
                const f = dx * c.hx + dz * c.hz, l = dx * -c.hz + dz * c.hx;
                if (f < 1.5) continue;
                const X = sx + 20 + 17 * l / f, Y = sy + 14 - 17 * (p.y - CAMY) / f;
                if (X < sx || X > sx + 40 || Y < sy || Y > sy + 27) continue;
                ctx.globalAlpha = al * (p.c ? Math.max(0.5, 1 - f / 80) : 0.55);
                ctx.fillStyle = p.c ? mix(p.c, '#ffffff', 0.35) : '#c9c2dc';
                const r = p.c ? 0.55 : 0.32;
                ctx.fillRect(X - r, Y - r, 2 * r, 2 * r);
            }
            ctx.restore();
        };
        return {
            tick(t) {
                const P = pal(sc);
                const k = fit(cv, 240, 160);
                ctx.setTransform(k, 0, 0, k, 0, 0);
                ctx.clearRect(0, 0, 240, 160);
                const fade = clamp(t / 450);
                const a = -0.42 + motion(t) * 0.000045;
                const acc = P.p[1];
                // memory
                for (let i = 0; i < pts.length; i++) {
                    const p = pts[i];
                    const [X, Y, Z] = view(p.x, p.y, p.z, a);
                    const age = t - seen[i];
                    if (p.g) {
                        ctx.globalAlpha = (age >= 0 ? (p.g === 2 ? 0.75 : 0.5) : 0.16) * fade;
                        ctx.fillStyle = P.k3;
                        const r = p.g === 2 ? 0.45 : 0.35;
                        ctx.fillRect(X - r, Y - r, 2 * r, 2 * r);
                        continue;
                    }
                    if (age < 0) continue;
                    const fresh = clamp(1 - age / 450);
                    ctx.globalAlpha = (0.45 + 0.55 * clamp((Z + 60) / 120)) * (0.5 + 0.5 * clamp(age / 160));
                    ctx.fillStyle = fresh > 0 ? mix(p.c, acc, fresh) : p.c;
                    const r = 0.48 + 0.3 * fresh;
                    ctx.fillRect(X - r, Y - r, 2 * r, 2 * r);
                }
                // the path driven so far
                ctx.globalAlpha = fade;
                ctx.strokeStyle = acc;
                ctx.lineWidth = 0.6;
                ctx.setLineDash([1.3, 1.3]);
                ctx.beginPath();
                const th1 = thAt(t);
                for (let th = TH0, first = 1; th >= th1 - 1e-6; th -= 0.06, first = 0) {
                    const [X, Y] = view(Math.cos(th) * RX, 0, Math.sin(th) * RZ, a);
                    if (first) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
                }
                ctx.stroke();
                ctx.setLineDash([]);
                // the camera and what it looks at
                const c = camAt(t);
                const wedge = [[c.x, c.z]];
                for (let s = -1; s <= 1.001; s += 0.25) {
                    const ang = s * 0.9;
                    const dx = c.hx * Math.cos(ang) - c.hz * Math.sin(ang), dz = c.hz * Math.cos(ang) + c.hx * Math.sin(ang);
                    wedge.push([c.x + dx * 20, c.z + dz * 20]);
                }
                ctx.beginPath();
                wedge.forEach(([x, z], j) => {
                    const [X, Y] = view(x, 0, z, a);
                    if (j) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
                });
                ctx.closePath();
                ctx.globalAlpha = 0.13 * fade;
                ctx.fillStyle = acc;
                ctx.fill();
                ctx.globalAlpha = 0.55 * fade;
                ctx.lineWidth = 0.5;
                ctx.stroke();
                const [GX, GY] = view(c.x, 0, c.z, a), [CXs, CYs] = view(c.x, CAMY, c.z, a);
                ctx.globalAlpha = fade;
                ctx.lineWidth = 0.7;
                ctx.beginPath(); ctx.moveTo(GX, GY); ctx.lineTo(CXs, CYs); ctx.stroke();
                ctx.fillStyle = acc;
                dot(ctx, CXs, CYs, 1.9);
                ctx.fillStyle = P.bg;
                dot(ctx, CXs, CYs, 0.8);
                // each new view starts as a reprojection of the memory
                for (let i = 1; i < 5; i++) {
                    const u = t - TS[i];
                    if (u < 0 || u > 1400) continue;
                    reproject(P, i, clamp(u / 250), t);
                }
                ctx.globalAlpha = 1;
            }
        };
    };

    // generated images: noise is denoised into the picture
    hooks.denoise = sc => {
        const tiles = [...sc.querySelectorAll('canvas.dn')].map(cv => ({
            cv, ctx: cv.getContext('2d'), img: sc.querySelector(cv.dataset.img),
            w: +cv.dataset.w, h: +cv.dataset.h, t0: +cv.dataset.t0, dur: +cv.dataset.dur
        }));
        const rnd = seeded(5);
        const noise = [0, 1, 2].map(() => {
            const c = document.createElement('canvas');
            c.width = 120; c.height = 80;
            const g = c.getContext('2d'), d = g.createImageData(120, 80);
            for (let i = 0; i < d.data.length; i += 4) {
                d.data[i] = rnd() * 255; d.data[i + 1] = rnd() * 255; d.data[i + 2] = rnd() * 255; d.data[i + 3] = 255;
            }
            g.putImageData(d, 0, 0);
            return c;
        });
        let n = 0;
        return {
            tick(t) {
                n++;
                for (const T of tiles) {
                    const { cv, ctx, img, w, h } = T;
                    const k = fit(cv, w, h);
                    const p = clamp((t - T.t0) / T.dur);
                    const ready = img.complete && img.naturalWidth;
                    if (T.done && p >= 1 && T.k === k) continue;
                    T.done = p >= 1 && ready;
                    T.k = k;
                    const q = Math.pow(1 - p, 3);
                    ctx.setTransform(1, 0, 0, 1, 0, 0);
                    if (ready && q < 0.995) {
                        const s = Math.max(cv.width / img.naturalWidth, cv.height / img.naturalHeight);
                        const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
                        ctx.filter = q > 0.01 ? `blur(${(12 * k * q * q).toFixed(1)}px)` : 'none';
                        ctx.drawImage(img, (cv.width - dw) / 2, (cv.height - dh) / 2, dw, dh);
                        ctx.filter = 'none';
                    }
                    if (q > 0.01) {
                        ctx.globalAlpha = q > 0.995 ? 1 : Math.pow(q, 1.1);
                        ctx.imageSmoothingEnabled = false;
                        ctx.drawImage(noise[n % 3], 0, 0, cv.width, cv.height);
                        ctx.imageSmoothingEnabled = true;
                        ctx.globalAlpha = 1;
                    }
                }
            }
        };
    };

    // GenEx: the exploration video starts when the picture is entered
    hooks.genex = sc => {
        const v = sc.querySelector('video');
        const t0 = +v.dataset.start || 2000;
        let started = false, held = false, want = -1;
        // scrubbing: the video shows the frame for that moment instead of playing
        const show = () => {
            if (want < 0 || v.readyState < 1 || v.seeking) return;
            v.currentTime = Math.min(want, v.duration || 4.6);
            want = -1;
        };
        v.addEventListener('seeked', show);
        v.addEventListener('loadedmetadata', show);
        return {
            tick(t) {
                if (held || started || t < t0) return;
                started = true;
                if (!v.src) v.src = v.dataset.src;
                v.currentTime = 0;
                v.play().catch(() => {});
            },
            seek(t) {
                held = true;
                if (!v.paused) v.pause();
                // a host without range requests cannot seek: the video then keeps its last frame
                const s = v.seekable;
                if (t < t0 || (v.readyState >= 1 && !(s && s.length && s.end(s.length - 1) > 1))) return;
                started = true;
                if (!v.src) { v.src = v.dataset.src; v.preload = 'auto'; }
                want = Math.max(0, (t - t0) / 1000);
                show();
            },
            pause() { v.pause(); },
            resume() { if (started && !held && !v.ended) v.play().catch(() => {}); }
        };
    };

    /* ---------- scene timeline: plays once when scrolled into view, then holds its last frame ---------- */

    class Scene {
        constructor(el) {
            this.el = el;
            this.steps = (el.dataset.steps || '').split(',').filter(Boolean).map(Number);
            this.end = +el.dataset.end || 9000;
            this.types = [...el.querySelectorAll('.type')];
            this.types.forEach(n => { n.dataset.text = n.textContent; n.textContent = ''; });
            this.hooks = (el.dataset.hook || '').split(' ').filter(h => hooks[h]).map(h => hooks[h](el));
            this.t = 0;
            this.fired = 0;
            this.done = false;
            this.repaint();
        }
        each(fn, ...a) { this.hooks.forEach(h => h[fn] && h[fn](...a)); }
        fire(k) {
            this.el.classList.add('s' + k);
            this.el.querySelectorAll(`[data-k="${k}"]`).forEach(n => n.classList.add('in'));
            this.el.querySelectorAll(`[data-x="${k}"]`).forEach(n => n.classList.add('gone'));
        }
        unfire(k) {
            this.el.classList.remove('s' + k);
            this.el.querySelectorAll(`[data-k="${k}"]`).forEach(n => n.classList.remove('in'));
            this.el.querySelectorAll(`[data-x="${k}"]`).forEach(n => n.classList.remove('gone'));
        }
        // any moment of the story, in either direction: steps fire or are taken back, text retypes, canvases redraw
        seek(t) {
            t = Math.max(0, Math.min(this.end, t));
            let n = 0;
            while (n < this.steps.length && t >= this.steps[n]) n++;
            while (this.fired < n) this.fire(++this.fired);
            while (this.fired > n) this.unfire(this.fired--);
            this.t = t;
            this.type();
            this.each('seek', t);
            this.each('tick', t);
        }
        type() {
            this.types.forEach(n => {
                const k = +n.dataset.k;
                if (!k) return;
                const full = n.dataset.text;
                const c = k > this.fired ? 0 : Math.floor((this.t - this.steps[k - 1] - (+n.dataset.wait || 0)) / (+n.dataset.cms || 38));
                const v = full.slice(0, Math.max(0, Math.min(full.length, c)));
                if (n.textContent !== v) n.textContent = v;
            });
        }
        tick(dt) {
            if (this.done) return;
            this.t = Math.min(this.end, this.t + dt);
            while (this.fired < this.steps.length && this.t >= this.steps[this.fired]) this.fire(++this.fired);
            this.type();
            this.each('tick', this.t);
            if (this.t >= this.end) this.stop();
        }
        stop() {
            this.done = true;
            this.el.classList.add('done');
            live.delete(this);
        }
        repaint() { this.each('tick', this.t); }
        play() { this.each('resume'); }
        pause() { this.each('pause'); }
        // reduced motion: jump straight to the last frame
        finish() {
            this.el.classList.add('instant');
            while (this.fired < this.steps.length) this.fire(++this.fired);
            this.t = this.end;
            this.types.forEach(n => (n.textContent = n.dataset.text));
            this.each('tick', this.t);
            this.stop();
            void this.el.offsetWidth;
            this.el.classList.remove('instant');
        }
    }

    teasers.forEach(t => {
        const el = t.querySelector('.sc');
        if (el) scenes.set(t, new Scene(el));
    });

    // canvases that are not playing repaint their current frame when the theme flips
    new MutationObserver(() => scenes.forEach(s => live.has(s) || s.repaint()))
        .observe(document.body, { attributes: true, attributeFilter: ['class'] });

    if (calm || !('IntersectionObserver' in window)) {
        scenes.forEach(s => s.finish());
        return;
    }

    // a scene starts once half of it is on screen, and pauses while it is scrolled away
    const visible = new Set();
    const update = s => {
        const on = visible.has(s) && !s.el.closest('.paper.tldr-on');
        if (on && !s.done && !live.has(s)) { live.add(s); s.play(); }
        else if (!on && live.has(s)) { live.delete(s); s.pause(); }
        else if (on && s.done) s.play();
        else if (!on) s.pause();
    };
    const seen = new IntersectionObserver(entries => {
        entries.forEach(e => {
            const s = scenes.get(e.target);
            if (!s) return;
            if (e.isIntersecting && e.intersectionRatio >= 0.499) visible.add(s); else visible.delete(s);
            update(s);
        });
    }, { threshold: [0, 0.5] });
    teasers.forEach(t => seen.observe(t));
    addEventListener('tldr', e => { const s = scenes.get(e.detail.querySelector('.teaser')); if (s) update(s); });

    /* ---------- a finished scene answers the pointer: across it (or a sideways drag) runs its story back and forth ---------- */

    teasers.forEach(t => {
        const s = scenes.get(t);
        if (!s) return;
        t.classList.add('scrubbable');
        const bar = document.createElement('i');
        bar.className = 'scrub-bar';
        bar.setAttribute('aria-hidden', 'true');
        t.appendChild(bar);
        let active = false, glide = 0, f = 1, drag = null, dragged = 0;

        const at = x => { const r = t.getBoundingClientRect(); return clamp(((x - r.left) / r.width - .04) / .92); };
        const set = v => { f = v; s.seek(v * s.end); t.style.setProperty('--f', v.toFixed(4)); };
        const take = v => {
            if (!s.done) return;                          // the first showing plays undisturbed
            if (glide) { cancelAnimationFrame(glide); glide = 0; }
            if (!active) { active = true; s.el.classList.remove('done'); t.classList.add('scrubbing'); }
            set(v);
        };
        // let go: the story runs on to its last frame, then holds again
        const release = () => {
            if (!active || glide) return;
            const from = f, t0 = performance.now(), dur = 240 + 620 * (1 - from);
            const step = now => {
                const k = Math.min(1, (now - t0) / dur);
                set(from + (1 - from) * (1 - Math.pow(1 - k, 3)));
                if (k < 1) { glide = requestAnimationFrame(step); return; }
                glide = 0;
                active = false;
                t.classList.remove('scrubbing');
                // hold still again once every transition and finite animation has arrived
                const runs = s.el.getAnimations ? s.el.getAnimations({ subtree: true })
                    .filter(a => a.effect && a.effect.getComputedTiming().iterations !== Infinity) : [];
                Promise.all(runs.map(a => a.finished.catch(() => {}))).then(() => { if (!active) s.el.classList.add('done'); });
            };
            glide = requestAnimationFrame(step);
        };

        // mouse: hovering runs the story under the pointer (real movement only, not the page scrolling past)
        t.addEventListener('pointermove', e => {
            if (e.pointerType === 'mouse') {
                if (e.movementX || e.movementY) take(at(e.clientX));
                return;
            }
            if (!drag) return;
            const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
            if (!drag.on && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2) drag.on = true;
            if (drag.on) take(at(e.clientX));
        });
        t.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') release(); });
        // touch and pen: a sideways drag
        t.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') drag = { x: e.clientX, y: e.clientY, on: false }; });
        const up = () => { if (drag && drag.on) { dragged = performance.now(); release(); } drag = null; };
        t.addEventListener('pointerup', up);
        t.addEventListener('pointercancel', up);
        // a drag is not a tap on the link
        t.addEventListener('click', e => { if (performance.now() - dragged < 500) { e.preventDefault(); e.stopPropagation(); } }, true);
    });

    let last = performance.now();
    const frame = now => {
        const dt = Math.min(100, now - last);
        last = now;
        if (!document.hidden) live.forEach(s => s.tick(dt));
        requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
})();
