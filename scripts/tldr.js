// TL;DR on demand: hovering the button over a teaser shows the paper's TL;DR; a click keeps it there.
(() => {
    document.querySelectorAll('.paper').forEach(card => {
        const btn = card.querySelector('.tldr-btn');
        const box = card.querySelector('.tldr');
        if (!btn || !box) return;

        // the words rise in one after another
        const p = box.querySelector('p');
        const words = p.textContent.split(/(\s+)/);
        p.textContent = '';
        let i = 0;
        for (const w of words) {
            if (!w) continue;
            if (/^\s+$/.test(w)) { p.append(w); continue; }
            const s = document.createElement('span');
            s.className = 'w';
            s.style.setProperty('--i', i++);
            s.textContent = w;
            p.append(s);
        }

        const frame = btn.parentElement;
        let kept = false;      // a click keeps it open
        let quiet = false;     // just closed by a click: hovering does not reopen it until the pointer has left
        let timer = 0;
        const show = on => {
            clearTimeout(timer);
            if (card.classList.contains('tldr-on') === on) return;
            card.classList.toggle('tldr-on', on);
            btn.setAttribute('aria-expanded', String(on));
            dispatchEvent(new CustomEvent('tldr', { detail: card }));
        };
        const close = () => { kept = false; quiet = true; show(false); };
        btn.hidden = false;
        // hovering the button shows the TL;DR for as long as the pointer stays on the teaser
        btn.addEventListener('pointerenter', e => {
            if (e.pointerType !== 'mouse' || kept || quiet) return;
            clearTimeout(timer);
            timer = setTimeout(() => show(true), 90);
        });
        btn.addEventListener('pointerleave', () => { if (!card.classList.contains('tldr-on')) clearTimeout(timer); });
        frame.addEventListener('pointerleave', () => { quiet = false; if (!kept) show(false); });
        // a click keeps it, and the next click turns it back into the teaser
        btn.addEventListener('click', () => {
            if (kept) close(); else { kept = true; show(true); }
        });
        // so does a click on the TL;DR itself, unless text is being selected
        box.addEventListener('click', () => { if (getSelection().isCollapsed) close(); });
        card.addEventListener('keydown', e => {
            if (e.key === 'Escape' && card.classList.contains('tldr-on')) { close(); btn.focus(); }
        });
    });
})();
