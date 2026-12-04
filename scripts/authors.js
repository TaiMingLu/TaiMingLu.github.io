// Every author list stays on one line. Names go from the end first ("et al."), never my own;
// if that is still too long, the names between the first author and me fold into "…".
(() => {
    const lists = [...document.querySelectorAll('.paper .authors')].map(p => {
        const names = [...p.children];
        p.style.textOverflow = 'clip';     // the line is fitted here, so nothing is ever cut with dots
        return {
            p,
            card: p.closest('.paper'),
            cardW: -1,
            names: names.map(n => n.outerHTML),
            me: Math.max(0, names.findIndex(n => n.classList.contains('author_myself'))),
            w: null,                       // the width of each piece, per pixel of font size
            shown: '',
        };
    });

    // Each piece is measured once per font; after that a fit is arithmetic, so a card that is changing
    // size can be refitted on every frame. The measuring copies of all lists go in together and are read
    // together, so the page is laid out once for all of them.
    const probe = l => {
        const m = l.p.cloneNode(false);
        m.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;width:max-content;overflow:visible;margin:0';
        m.innerHTML = l.names.map(n => `<span>${n}</span>`).join('') + '<span>, </span><span>, et al.</span><span>…</span>';
        l.p.parentNode.appendChild(m);
        return m;
    };
    const read = (l, m) => {
        const f = parseFloat(getComputedStyle(m).fontSize) || 1;
        const ws = [...m.children].map(c => c.getBoundingClientRect().width / f);
        const n = l.names.length;
        // a list that is not on the page right now (the small row on a phone) has no widths yet
        l.w = ws[n] > 0 ? { names: ws.slice(0, n), sep: ws[n], etal: ws[n + 1], dots: ws[n + 2] } : null;
    };

    // which names fit: [how many from the start, the index of a name kept after the fold or -1]
    const plan = (l, room, f) => {
        const { names, sep, etal, dots } = l.w;
        const all = names.length, me = l.me;
        const width = (head, last) => {
            let w = 0, parts = head;
            for (let i = 0; i < head; i++) w += names[i];
            if (last >= head) { w += dots + names[last]; parts += 2; }
            w += Math.max(0, parts - 1) * sep;
            if (Math.max(head, last + 1) < all) w += etal;
            return w * f;
        };
        // 1. drop names from the end, down to my own
        for (let n = all; n >= me + 1; n--) if (width(n, -1) <= room) return [n, -1];
        // 2. keep the first author(s) and me, fold the names in between
        for (let head = me - 1; head >= 1; head--) if (width(head, me) <= room) return [head, me];
        return me >= 2 ? [1, me] : [me + 1, -1];
    };

    const fit = ls => {
        // put the measuring copies in, read everything, take them out, then write
        const fresh = ls.filter(l => !l.w);
        const probes = fresh.map(probe);
        fresh.forEach((l, i) => read(l, probes[i]));
        const plans = ls.map(l => l.w && plan(l, l.p.clientWidth - 1, parseFloat(getComputedStyle(l.p).fontSize)));
        probes.forEach(m => m.remove());
        ls.forEach((l, i) => {
            if (!plans[i]) return;
            const [head, last] = plans[i];
            const key = head + ':' + last;
            if (key === l.shown) return;
            l.shown = key;
            const parts = l.names.slice(0, head);
            if (last >= head) parts.push('…', l.names[last]);
            l.p.innerHTML = parts.join(', ') + (Math.max(head, last + 1) < l.names.length ? ', et al.' : '');
        });
    };

    let queued = false;
    const refit = () => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => { queued = false; fit(lists); });
    };
    // other fonts, other widths
    const remeasure = () => { lists.forEach(l => { l.w = null; }); refit(); };

    fit(lists);
    addEventListener('resize', refit);
    if (document.fonts) {
        document.fonts.ready.then(remeasure);
        document.fonts.addEventListener('loadingdone', remeasure);
    }
    // a card that changes width on its own (the first row grows and shrinks with the scroll) refits its line
    if ('ResizeObserver' in window) {
        const byCard = new Map(lists.map(l => [l.card, l]));
        let dirty = new Set(), frame = false;
        const ro = new ResizeObserver(entries => {
            entries.forEach(e => {
                const l = byCard.get(e.target), w = Math.round(e.contentRect.width * 2);
                if (!l || w === l.cardW) return;
                if (l.cardW >= 0) dirty.add(l);
                l.cardW = w;
            });
            if (!dirty.size || frame) return;
            frame = true;
            requestAnimationFrame(() => {
                frame = false;
                const d = [...dirty];
                dirty = new Set();
                fit(d);
            });
        });
        byCard.forEach((l, c) => { if (c) ro.observe(c); });
    }
    // the dark theme sets authors in a different font
    new MutationObserver(remeasure).observe(document.body, { attributes: true, attributeFilter: ['class'] });
})();
