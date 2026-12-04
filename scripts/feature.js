// Scientist World is a section of its own between the front page and the papers: the page darkens into
// it, the stage holds still while scrolling turns the papers into the planet, and the page lightens out
// of it. The planet assembles once. Once the section has been scrolled past it is gone for the visit:
// the list then starts where the front page's small row was, small at the top and full size below.
(() => {
    const stage = document.querySelector('.feature');
    if (!stage) return;
    const root = document.documentElement;
    const pin = stage.querySelector('.feature-pin');
    const inner = stage.querySelector('.feature-inner');
    const copy = stage.querySelector('.feature-copy');
    const line = stage.querySelector('.feature-line');
    const cv = stage.querySelector('.feature-art');
    const ctx = cv.getContext('2d');
    const TEXT = line.textContent;

    const clamp = v => Math.max(0, Math.min(1, v));
    const ease = p => 1 - Math.pow(1 - p, 3);
    const smooth = p => p * p * (3 - 2 * p);
    const seeded = a => () => {
        a |= 0; a = a + 0x6D2B79F5 | 0;
        let t = Math.imul(a ^ a >>> 15, 1 | a);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
    const rnd = seeded(11);
    const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
    const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`; };

    // the paper's own colours, one per region; the rings run through violet, pink and gold
    const COL = ['#e8508f', '#9b5de5', '#f27b42', '#6f6bea', '#f0a83a', '#c84fc0', '#ef5d6f', '#8f7cf0'];
    const RING = ['#8f7cf0', '#e8508f', '#f0a83a', '#8f7cf0'];

    /* ---------- the planet, in unit space ---------- */

    const TILT = -0.42, ROLL = -0.32;
    const cT = Math.cos(TILT), sT = Math.sin(TILT), cR = Math.cos(ROLL), sR = Math.sin(ROLL);
    const spin = (x, z, a) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];
    const depth = (x, y, z) => y * sT + z * cT;
    const rotAt = p => 0.35 + 2.3 * p;
    const ringAt = p => 1.4 * p;

    const NREG = 8;
    const seeds = [...Array(NREG)].map((_, i) => {
        const y = 1 - 2 * (i + .5) / NREG + (rnd() - .5) * .25, r = Math.sqrt(Math.max(0, 1 - y * y)), th = i * 2.399963 + rnd() * .6;
        return [Math.cos(th) * r, y, Math.sin(th) * r];
    });
    const N = innerWidth <= 720 ? 1150 : 1900;
    const dots = [];
    for (let i = 0; i < N; i++) {
        const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), th = i * 2.399963;
        const x = Math.cos(th) * r, z = Math.sin(th) * r;
        const wob = .22 * Math.sin(3.1 * x + 2.2 * y) * Math.cos(2.7 * z - 1.3 * y);
        let reg = 0, bd = 9;
        seeds.forEach((s, k) => {
            const d = Math.acos(Math.max(-1, Math.min(1, x * s[0] + y * s[1] + z * s[2]))) + wob * (k % 2 ? 1 : -1);
            if (d < bd) { bd = d; reg = k; }
        });
        dots.push({ x, y, z, reg, u: rnd() - .5, v: rnd() - .5, dl: rnd(), curl: rnd() - .5, tone: rnd() < .3 ? .8 : 1 });
    }
    const rings = [];
    [[1.46, Math.round(N / 8.5)], [1.62, Math.round(N / 7.5)]].forEach(([rr, n], o) => {
        for (let i = 0; i < n; i++) {
            const th = (i + o * .5) / n * Math.PI * 2;
            const u = th / (Math.PI * 2) * 3, j = Math.min(2, Math.floor(u));
            rings.push({ rr, th, o, f: (i / n + o * .08) % 1, col: mix(RING[j], RING[j + 1], u - j) });
        }
    });

    // the order the papers dissolve in, and a slight tilt for each
    const tilt = seeds.map(() => (rnd() - .5) * .5);
    // three more papers land later, each on the region facing us at the time
    let prev = -1;
    const LAND = [0.74, 0.81, 0.88].map((t0, j) => {
        const ta = t0 + .1;
        let reg = 0, bz = -9;
        seeds.forEach((s, k) => {
            const [x, z] = spin(s[0], s[2], rotAt(ta));
            const Z = depth(x, s[1], z);
            if (k !== prev && Z > bz) { bz = Z; reg = k; }
        });
        prev = reg;
        return { t0, ta, reg, j };
    });

    /* ---------- layout: where the planet sits on this screen ---------- */

    let W = 1, H = 1, DPR = 1, cx = 0, cy = 0, R = 1, pw = 1, narrow = false;
    let papers = [];
    const project = (x, y, z) => {
        const y2 = y * cT - z * sT, z2 = y * sT + z * cT;
        return [cx + (x * cR - y2 * sR) * R, cy + (x * sR + y2 * cR) * R, z2];
    };

    const layout = () => {
        W = pin.clientWidth;
        H = pin.clientHeight;
        DPR = Math.min(2, devicePixelRatio || 1);
        cv.width = Math.round(W * DPR);
        cv.height = Math.round(H * DPR);
        narrow = W <= 720;
        if (narrow) {
            const top = copy.offsetTop + copy.offsetHeight + 20;
            R = Math.min(W * .27, (H - top) * .22);
            cx = W / 2;
            cy = top + (H - top) * .47;
        } else {
            const left = copy.offsetLeft + copy.offsetWidth + 28;
            R = Math.min(H * .24, (W - 14 - left) / 3.76);
            cx = left + 1.88 * R;
            cy = H * .5;
        }
        pw = R * (narrow ? .36 : .34);
        const rx = R * (narrow ? 1.45 : 1.7), ry = R * (narrow ? 1.2 : 1.3);
        // each paper waits next to the region it becomes, so the streams do not cross
        const order = seeds.map((s, i) => {
            const [x, z] = spin(s[0], s[2], rotAt(.3));
            const [X, Y] = project(x, s[1], z);
            return [Math.atan2((Y - cy) / ry, (X - cx) / rx), i];
        }).sort((a, b) => a[0] - b[0]);
        papers = [];
        order.forEach(([, reg], i) => {
            const b = i / NREG * Math.PI * 2 - Math.PI + Math.PI / NREG;
            papers[reg] = { reg, x: cx + Math.cos(b) * rx, y: cy + Math.sin(b) * ry, r: tilt[reg], d: .02 + ((i + 3) % NREG) * .045 };
        });
        inner.style.setProperty('--lx', cx.toFixed(1) + 'px');
        inner.style.setProperty('--py', cy.toFixed(1) + 'px');
        inner.style.setProperty('--pr', R.toFixed(1) + 'px');
        inner.style.setProperty('--ly', (cy + R * (narrow ? 1.5 : 1.5)).toFixed(1) + 'px');
    };

    /* ---------- drawing ---------- */

    const dot = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); };
    const paper = (x, y, s, a, rot, bar) => {
        const w = pw * s, h = w * 1.3;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.globalAlpha = a;
        ctx.fillStyle = '#f2f2f2';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-w / 2, -h / 2, w, h, w * .07); else ctx.rect(-w / 2, -h / 2, w, h);
        ctx.fill();
        ctx.fillStyle = bar;
        ctx.fillRect(-w * .34, -h * .36, w * .58, h * .065);
        ctx.fillStyle = '#c3c3c3';
        for (let l = 0; l < 6; l++) ctx.fillRect(-w * .34, -h * .2 + l * h * .1, l === 5 ? w * .38 : w * .68, h * .032);
        ctx.restore();
    };

    const draw = p => {
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        ctx.clearRect(0, 0, W, H);
        const rot = rotAt(p), sp = ringAt(p);

        // papers, until they dissolve
        for (const q of papers) {
            const f = clamp((p - q.d) / .09);
            if (f < .99) paper(q.x, q.y, 1 - .25 * f, 1 - smooth(f), q.r, COL[q.reg]);
        }

        // a faint atmosphere once the planet has formed
        const formed = smooth(clamp((p - .4) / .3));
        if (formed > .01) {
            const g = ctx.createRadialGradient(cx, cy, R * .9, cx, cy, R * 1.45);
            g.addColorStop(0, `rgba(155, 93, 229, ${.13 * formed})`);
            g.addColorStop(1, 'rgba(155, 93, 229, 0)');
            ctx.fillStyle = g;
            ctx.fillRect(cx - R * 1.5, cy - R * 1.5, R * 3, R * 3);
        }

        // regions light up when a new paper lands on them
        const pulse = new Float32Array(NREG);
        for (const q of LAND) {
            const v = (p - q.ta) / .06;
            if (v > 0 && v < 1) pulse[q.reg] = Math.max(pulse[q.reg], Math.sin(Math.PI * Math.sqrt(v)));
        }

        const back = [], front = [], flying = [], ringB = [], ringF = [];
        for (const d of dots) {
            const q = papers[d.reg];
            const e = ease(clamp((p - q.d - d.dl * .1) / .22));
            if (e <= 0) continue;
            const [x, z] = spin(d.x, d.z, rot);
            const [X, Y, Z] = project(x, d.y, z);
            if (e >= 1) { (Z < 0 ? back : front).push([X, Y, Z, d]); continue; }
            // from a spot on the paper, along a curve, to its place on the planet
            const c = Math.cos(q.r), s = Math.sin(q.r), w = pw, h = pw * 1.3;
            const sx = q.x + d.u * w * c - d.v * h * s, sy = q.y + d.u * w * s + d.v * h * c;
            const mx = (sx + X) / 2, my = (sy + Y) / 2, k = d.curl * .5;
            const kx = mx - (Y - sy) * k, ky = my + (X - sx) * k;
            const t = e, it = 1 - t;
            flying.push([it * it * sx + 2 * it * t * kx + t * t * X, it * it * sy + 2 * it * t * ky + t * t * Y, Z, d, e]);
        }
        const ringOn = p >= .5;
        if (ringOn) {
            for (const r of rings) {
                const a = clamp((p - .5 - r.f * .2) / .02);
                if (a <= 0) continue;
                const ang = r.th + sp * (1 + .1 * r.o);
                const [X, Y, Z] = project(Math.cos(ang) * r.rr, 0, Math.sin(ang) * r.rr);
                if (Z < 0 && Math.hypot(X - cx, Y - cy) < R * .98) continue;
                (Z < 0 ? ringB : ringF).push([X, Y, Z, r, a]);
            }
        }

        for (const [X, Y, Z, r, a] of ringB) { ctx.globalAlpha = .32 * a; ctx.fillStyle = r.col; dot(X, Y, R * .0065); }
        for (const [X, Y, Z, d] of back) { ctx.globalAlpha = .13; ctx.fillStyle = COL[d.reg]; dot(X, Y, R * .007); }
        front.sort((a, b) => a[2] - b[2]);
        for (const [X, Y, Z, d] of front) {
            const g = pulse[d.reg];
            ctx.globalAlpha = Math.max((.42 + .58 * Z) * d.tone, g);
            ctx.fillStyle = COL[d.reg];
            dot(X, Y, R * (.0105 + .0085 * Z) * (1 + .55 * g));
        }
        for (const [X, Y, Z, r, a] of ringF) { ctx.globalAlpha = .9 * a; ctx.fillStyle = r.col; dot(X, Y, R * .0085); }
        for (const [x, y, Z, d, e] of flying) {
            ctx.globalAlpha = .5 + .45 * e;
            ctx.fillStyle = COL[d.reg];
            dot(x, y, R * (.007 + .005 * e));
        }
        ctx.globalAlpha = 1;

        // new papers keep landing on the world
        for (const q of LAND) {
            const u = (p - q.t0) / .1;
            if (u < 0 || u > 1) continue;
            const e = smooth(u);
            const s0 = seeds[q.reg];
            const [x, z] = spin(s0[0] * .9, s0[2] * .9, rot);
            const [X1, Y1] = project(x, s0[1] * .9, z);
            const X0 = narrow ? cx + (q.j - 1) * R * 1.2 : cx + R * 2.5, Y0 = narrow ? cy - R * 2.1 : cy - R * 1.7 + q.j * R * .9;
            paper(X0 + (X1 - X0) * e, Y0 + (Y1 - Y0) * e, 1 - .8 * e, Math.min(1, u * 5) * (1 - clamp((u - .8) / .2)), tilt[q.reg] * (1 - e), COL[q.reg]);
        }

        // the line underneath types itself out once the world is whole
        const n = Math.round(clamp((p - .66) / .14) * TEXT.length);
        if (line.dataset.n !== String(n)) {
            line.dataset.n = n;
            line.innerHTML = `<span>${TEXT.slice(0, n)}</span><span class="rest">${TEXT.slice(n)}</span>`;
        }
    };

    /* ---------- scroll: the stage holds while the planet assembles, once ---------- */

    // without motion, or when the page opens on something below the stage, the planet is already whole
    const below = h => {
        try {
            const t = h && h.length > 1 && document.getElementById(decodeURIComponent(h.slice(1)));
            return !!t && !!(stage.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING);
        } catch (e) { return false; }
    };
    const cover = document.querySelector('.cover');
    const picks = document.querySelector('.picks');
    const sheet = document.querySelector('.sheet');
    const site = sheet.querySelector('.site');
    const pubs = sheet.querySelector('.pubs');
    const cards = [...pubs.children];
    const first = cards.slice(0, 3);       // the row that is also the front page's small row
    const bodies = first.map(c => c.querySelector('.paper-body'));
    const wide = matchMedia('(min-width: 1101px)');

    let done = below(location.hash);       // the section is gone for this visit
    let folded = done || matchMedia('(prefers-reduced-motion: reduce)').matches;   // its long held stretch is gone
    let formed = folded;                   // the planet has reached its last frame; it never comes apart again
    // a reload starts from the top, so the planet assembles on every visit
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    root.classList.add('deck');

    let G = null;                          // the choreography, as scroll positions in px
    let M = null;                          // after the section: how the list's first row follows the scroll
    let target = formed ? 1 : 0, shown = target, raf = 0, on = true, idle = 0, lastO = -1, lastK = -1, lastY = scrollY;

    const geometry = () => {
        const H = pin.offsetHeight;
        const P0 = stage.getBoundingClientRect().top + scrollY;    // the stage reaches the top of the screen and holds
        const P1 = P0 + 1.3 * H, U = P1 + .25 * H;                  // the planet assembles; then the stage lets go
        G = { H, P0, P1, U, T: Math.round(U - P0 + H) };
        if (!folded) stage.style.setProperty('--track', G.T + 'px');
    };

    /* ---------- after the section: one list, small at the top of the page, full size further down ---------- */

    // k = 0 is the small row of the front page, k = 1 the list as it is everywhere else
    const setK = k => {
        if (k === lastK) return;
        lastK = k;
        sheet.classList.toggle('small', k < .5);
        if (k >= 1) {
            site.style.maxWidth = pubs.style.columnGap = '';
            first.forEach(c => { c.style.marginBottom = ''; });
            bodies.forEach(b => { b.style.removeProperty('--grow'); b.style.removeProperty('--links'); });
            return;
        }
        const links = clamp((k - .55) / .4).toFixed(3);
        site.style.maxWidth = `calc(${(980 + 540 * k).toFixed(2)}px + 2 * var(--pad))`;
        pubs.style.columnGap = `calc(${(64 * (1 - k)).toFixed(2)}px + clamp(32px, 3vw, 44px) * ${k.toFixed(4)})`;
        first.forEach(c => { c.style.marginBottom = (M.spacer * (1 - k)).toFixed(1) + 'px'; });
        bodies.forEach(b => {
            b.style.setProperty('--grow', k.toFixed(4));
            b.style.setProperty('--links', links);
        });
    };
    // the list starts exactly where the small row was; the rows after the first wait below the screen
    const measure = () => {
        M = null;
        sheet.style.removeProperty('--pull');
        const p = picks && wide.matches ? picks.getBoundingClientRect() : null;
        if (!p || !p.height) return;
        const H = innerHeight, A = p.top + scrollY;
        sheet.style.setProperty('--pull', (cover.getBoundingClientRect().bottom - p.top).toFixed(2) + 'px');
        M = { D: Math.max(220, A - .1 * H), spacer: Math.max(0, H - (p.bottom + scrollY) + 70) };
    };
    const morph = () => setK(M ? smooth(clamp(scrollY / M.D)) : 1);
    const land = () => {
        const t = document.getElementById(decodeURIComponent(location.hash.slice(1)));
        if (t) t.scrollIntoView();
    };
    // scrolled past: the section goes, the small row hands over to the list, and nothing on screen moves
    const retire = () => {
        const before = pubs.getBoundingClientRect().top;
        done = folded = formed = true;
        clearTimeout(idle);
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
        root.classList.add('deck-done');
        measure();
        lastK = -1;
        setK(1);
        const moved = pubs.getBoundingClientRect().top - before;
        if (Math.abs(moved) > .5) scrollTo(scrollX, scrollY + moved);
        morph();
    };

    /* ---------- the section itself ---------- */

    const paint = () => {
        if (done) { morph(); return; }
        let y = scrollY;
        // turning back once the planet is whole does not wait for the scroll to rest
        const back = formed && y < lastY - .5;
        lastY = y;
        if (back) {
            settle(true);
            if (done) return;
            lastY = y = scrollY;
        }
        // what is on the stage comes up as it arrives and goes down as it leaves
        const top = folded || y < G.P0 ? G.P0 - y : y <= G.U ? 0 : G.U - y;
        const o = 1 - smooth(clamp((Math.abs(top) / G.H - .12) / .7));
        if (Math.abs(o - lastO) > 4e-3 || (o === 1) !== (lastO === 1)) {
            lastO = o;
            inner.style.opacity = o.toFixed(3);
        }
        if (!formed) {
            target = clamp((y - G.P0) / (G.P1 - G.P0));
            if (target >= 1) formed = true;
        }
        if (formed) {
            clearTimeout(idle);
            idle = setTimeout(settle, 180);
        }
    };
    const settle = quiet => {
        if (done) return;
        if (sheet.getBoundingClientRect().top <= 0) { retire(); return; }
        if (folded) return;
        // the planet is whole: the long held stretch goes, and nothing on screen moves
        folded = true;
        const y = scrollY;
        stage.style.removeProperty('--track');
        if (y >= G.P0) scrollTo(scrollX, y <= G.U ? G.P0 : y - (G.T - G.H));
        lastO = -1;
        if (quiet === true) return;        // called from paint, which carries on with the new position
        lastY = scrollY;
        paint();
        if (on) kick(); else draw(shown = target);
    };
    const frame = () => {
        raf = 0;
        const d = target - shown;
        shown = Math.abs(d) < 4e-4 ? target : shown + d * .14;
        draw(shown);
        if (shown !== target) raf = requestAnimationFrame(frame);
    };
    const kick = () => { if (!done && on && !raf && shown !== target) raf = requestAnimationFrame(frame); };
    const relayout = () => {
        if (done) { measure(); lastK = -1; morph(); return; }
        geometry(); layout(); lastO = -1; paint(); draw(shown);
    };

    if (done) {
        // opened on a paper: no section, and the list at full size under the link's target
        root.classList.add('deck-done');
        measure();
        setK(1);
        land();
        morph();
    } else relayout();
    addEventListener('scroll', () => { paint(); kick(); }, { passive: true });
    addEventListener('resize', relayout);
    // a link into the list finds it at full size
    addEventListener('click', e => {
        const a = done && e.target.closest && e.target.closest('a[href^="#"]');
        if (a && below(a.getAttribute('href'))) setK(1);
    }, true);
    addEventListener('hashchange', () => {
        if (!done || !below(location.hash)) return;
        setK(1);
        land();
        morph();
    });
    new IntersectionObserver(([e]) => { on = e.isIntersecting; if (on) { paint(); kick(); } }).observe(stage);
    const ro = new ResizeObserver(relayout);
    ro.observe(pin);
    if (cover) ro.observe(cover);
    if (document.fonts) document.fonts.ready.then(relayout);
    // the dark theme sets the copy in other fonts, which can move the planet on phones
    new MutationObserver(relayout).observe(document.body, { attributes: true, attributeFilter: ['class'] });
})();
