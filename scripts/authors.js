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

    // "et al." stands for names. Pointing at it, or pressing it, unfolds the whole list over the lines
    // below; the line itself keeps its height, so nothing on the page moves.
    const held = (names, mark) => `<span class="au-h">${names.join(', ')}</span>`
        + `<span class="au-p" role="button" tabindex="0" aria-label="Show all authors">${mark}</span>`;
    let open = null, kept = false, wait = 0;
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const folding = new Map();      // a list on its way back to one line, and the timer that ends it
    const finish = p => {
        clearTimeout(folding.get(p));
        folding.delete(p);
        p.classList.remove('open', 'in');
        p.style.height = '';
        p.style.removeProperty('--h0');
        p.style.removeProperty('--h1');
    };
    // now: no folding, straight back to the line (the list is about to be fitted again);
    // focus: the keyboard closed it, so the focus goes back to the mark once it is there again
    const close = (now, focus) => {
        clearTimeout(wait);
        if (!open) return;
        const p = open;
        open = null;
        kept = false;
        p.classList.remove('in');
        const end = () => {
            finish(p);
            const m = focus && p.querySelector('.au-p');
            if (m) m.focus();
        };
        if (now || calm.matches) return end();
        folding.set(p, setTimeout(() => {
            end();
            p.classList.add('back');
            setTimeout(() => p.classList.remove('back'), 260);
        }, 220));
    };
    const show = (p, keep) => {
        clearTimeout(wait);
        if (open !== p) {
            close();
            if (folding.has(p)) {
                // it was folding: it unfolds again from where it is
                clearTimeout(folding.get(p));
                folding.delete(p);
            } else {
                // the box starts around the one line and grows to the height of the whole list
                const line = p.getBoundingClientRect().height;
                p.style.height = line + 'px';
                p.classList.remove('back');
                p.classList.add('open');
                const box = p.firstElementChild, pad = getComputedStyle(box);
                box.style.height = 'auto';
                p.style.setProperty('--h1', box.getBoundingClientRect().height + 'px');
                box.style.height = '';
                p.style.setProperty('--h0', line + parseFloat(pad.paddingTop) + parseFloat(pad.paddingBottom) + 'px');
                box.getBoundingClientRect();
            }
            p.classList.add('in');
            open = p;
        }
        kept = kept || keep;
    };
    const mark = e => e.target instanceof Element ? e.target.closest('.au-p') : null;
    document.addEventListener('pointerover', e => {
        const m = e.pointerType === 'mouse' && mark(e);
        if (!m) return;
        clearTimeout(wait);
        wait = setTimeout(() => { if (m.isConnected) show(m.closest('.authors'), false); }, 90);
    });
    document.addEventListener('pointerout', e => { if (mark(e)) clearTimeout(wait); });
    document.addEventListener('click', e => {
        const m = mark(e);
        if (m) show(m.closest('.authors'), true);
    });
    document.addEventListener('pointerdown', e => { if (open && !open.contains(e.target)) close(); });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && open) {
            close(false, open.contains(document.activeElement));
        } else if ((e.key === 'Enter' || e.key === ' ') && mark(e)) {
            e.preventDefault();
            const p = e.target.closest('.authors');
            show(p, true);
            const first = p.querySelector('.au-h a');
            if (first) first.focus();
        }
    });
    addEventListener('resize', () => { close(true); [...folding.keys()].forEach(finish); });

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
            // the names that do not fit stay in the line, hidden behind the mark that stands for them
            const end = Math.max(head, last + 1);
            let line = l.names.slice(0, head).join(', ');
            if (last >= head) line += ', ' + held(l.names.slice(head, last), '…') + ', ' + l.names[last];
            if (end < l.names.length) line += ', ' + held(l.names.slice(end), 'et al.');
            if (open === l.p) close(true);
            if (folding.has(l.p)) finish(l.p);
            l.p.innerHTML = `<span class="au">${line}</span>`;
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

    lists.forEach(({ p }) => {
        p.addEventListener('pointerleave', e => { if (open === p && !kept && e.pointerType === 'mouse') close(); });
        p.addEventListener('focusout', e => { if (open === p && kept && e.relatedTarget && !p.contains(e.relatedTarget)) close(); });
    });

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
                if (l.cardW >= 0) { dirty.add(l); if (open === l.p) close(true); }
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
