// Dark mode is the Easter egg. Its stylesheet waits off the critical path; this adds the moving parts while
// it is on: a heads-up frame with live readouts, a tear across the screen when the switch flips, and
// headings that decode into place.
(() => {
    const body = document.body;
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const pad = (n, w) => String(Math.max(0, Math.round(n))).padStart(w, '0');

    // the stylesheet was fetched as a print sheet so it never held up the page; every rule in it is scoped
    const css = document.querySelector('link[href$="cyber.css"]');
    if (css) {
        const use = () => { css.media = 'all'; };
        css.sheet ? use() : css.addEventListener('load', use);
    }

    // the dark faces start downloading when the pointer reaches the switch
    const toggle = document.querySelector('.theme-toggle');
    const warm = () => {
        if (document.fonts) ['700 1em Inlanders', '700 1em BlenderPro', '400 1em Play', '700 1em Play'].forEach(f => document.fonts.load(f));
    };
    if (toggle) ['pointerenter', 'touchstart', 'focus'].forEach(t => toggle.addEventListener(t, warm, { once: true, passive: true }));

    let hud, glow, clock, xs, ys, rail, pct, timer, raf = 0, px = -999, py = -999, watch, dark;

    const build = () => {
        glow = document.createElement('div');
        glow.className = 'cy-glow';
        hud = document.createElement('div');
        hud.className = 'cy-hud';
        hud.innerHTML = '<i class="cy-k cy-k1"></i><i class="cy-k cy-k2"></i><i class="cy-k cy-k3"></i><i class="cy-k cy-k4"></i>'
            + '<i class="cy-beam"></i>'
            + '<div class="cy-side"><span></span>     <b>X</b> <span>0000</span>   <b>Y</b> <span>0000</span></div>'
            + '<div class="cy-rail"><i></i><span>000</span></div>';
        [glow, hud].forEach(el => { el.setAttribute('aria-hidden', 'true'); body.appendChild(el); });
        [clock, xs, ys] = hud.querySelectorAll('.cy-side span');
        rail = hud.querySelector('.cy-rail');
        pct = rail.querySelector('span');
    };

    const paint = () => {
        raf = 0;
        glow.style.setProperty('--mx', px + 'px');
        glow.style.setProperty('--my', py + 'px');
        xs.textContent = pad(px, 4);
        ys.textContent = pad(py, 4);
        const room = document.documentElement.scrollHeight - innerHeight;
        const p = room > 0 ? Math.min(1, Math.max(0, scrollY / room)) : 0;
        rail.style.setProperty('--p', p.toFixed(4));
        pct.textContent = pad(p * 100, 3);
    };
    const ask = () => { if (!raf) raf = requestAnimationFrame(paint); };
    const move = e => { if (e.pointerType === 'mouse') { px = e.clientX; py = e.clientY; ask(); } };
    const time = () => { clock.textContent = new Date().toTimeString().slice(0, 8); };
    const spark = e => {
        if (calm.matches || e.button) return;
        const s = document.createElement('i');
        s.className = 'cy-spark';
        s.style.left = e.clientX + 'px';
        s.style.top = e.clientY + 'px';
        hud.appendChild(s);
        setTimeout(() => s.remove(), 460);
    };

    // a heading arrives as noise and settles into its letters, left to right
    const GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#/<>_';
    const decode = el => {
        if (calm.matches || el.cyBusy) return;
        const node = [...el.childNodes].find(n => n.nodeType === 3 && n.nodeValue.trim());
        if (!node) return;
        const text = node.nodeValue, t0 = performance.now(), dur = 340 + text.length * 30;
        let last = 0;
        el.cyBusy = true;
        const step = now => {
            const f = Math.min(1, (now - t0) / dur);
            if (f < 1 && now - last < 36) return requestAnimationFrame(step);
            last = now;
            const done = Math.floor(f * text.length);
            let out = text.slice(0, done);
            for (let i = done; i < text.length; i++) out += /\s/.test(text[i]) ? text[i] : GLYPHS[Math.random() * GLYPHS.length | 0];
            node.nodeValue = out;
            if (f < 1) requestAnimationFrame(step);
            else el.cyBusy = false;
        };
        requestAnimationFrame(step);
    };

    const burst = () => {
        if (calm.matches) return;
        const el = document.createElement('div');
        el.className = 'cy-burst';
        el.setAttribute('aria-hidden', 'true');
        const neon = ['#fcee09', '#00f0ff', '#ff2a6d'];
        const r = (a, b) => a + Math.random() * (b - a);
        let html = '<b></b>';
        for (let i = 0; i < 10; i++) {
            const thin = i % 3 === 2;
            html += `<i style="--t:${r(0, 96).toFixed(1)}%;--h:${(thin ? r(2, 5) : r(10, 54)).toFixed(0)}px;--x:${r(-34, 34).toFixed(0)}px;`
                + `--d:${r(.16, .36).toFixed(2)}s;--dl:${r(0, .26).toFixed(2)}s;`
                + `--bg:${thin ? neon[i % neon.length] : 'transparent'};--f:${thin ? 'none' : 'invert(1) hue-rotate(170deg)'}"></i>`;
        }
        el.innerHTML = html;
        body.appendChild(el);
        body.classList.add('cy-jolt');
        setTimeout(() => body.classList.remove('cy-jolt'), 360);
        setTimeout(() => el.remove(), 900);
    };

    const enter = () => {
        if (!hud) build();
        time();
        timer = setInterval(time, 1000);
        addEventListener('pointermove', move, { passive: true });
        addEventListener('pointerdown', spark, { passive: true });
        addEventListener('scroll', ask, { passive: true });
        addEventListener('resize', ask, { passive: true });
        ask();
        if ('IntersectionObserver' in window) {
            watch = new IntersectionObserver(seen => seen.forEach(e => {
                if (e.isIntersecting) { watch.unobserve(e.target); decode(e.target); }
            }), { threshold: .6 });
            document.querySelectorAll('.name, .section-title span, .feature-title, .cs-title, .yr').forEach(el => watch.observe(el));
        }
    };

    const leave = () => {
        clearInterval(timer);
        removeEventListener('pointermove', move);
        removeEventListener('pointerdown', spark);
        removeEventListener('scroll', ask);
        removeEventListener('resize', ask);
        if (watch) watch.disconnect();
    };

    const sync = () => {
        const now = body.classList.contains('dark');
        if (now === dark) return;
        const first = dark === undefined;
        dark = now;
        if (first && !now) return;      // the page opens light: nothing to do until the switch is used
        if (!first) burst();            // a page that arrives dark, from another page of the visit, just is
        now ? enter() : leave();
    };
    new MutationObserver(sync).observe(body, { attributes: true, attributeFilter: ['class'] });
    sync();
})();
