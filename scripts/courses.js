// Courses page: pick a major and its courses stay lit across the four years.
(() => {
    const root = document.querySelector('.courses');
    if (!root) return;

    const keys = [...root.querySelectorAll('.cs-keys button')];
    const courses = [...root.querySelectorAll('.c')];
    let locked = null;   // the major chosen by a click
    let peek = null;     // what the pointer is over: a major's name, or one course

    const draw = () => {
        const show = peek || locked;
        root.classList.toggle('solo', !!show);
        const lit = el => !show || (typeof show === 'string' ? el.classList.contains(show) : el === show);
        courses.forEach(c => c.classList.toggle('on', lit(c)));
        keys.forEach(k => {
            k.classList.toggle('on', !show || k.dataset.major === show);
            k.setAttribute('aria-pressed', String(locked === k.dataset.major));
        });
    };

    const mouse = e => e.pointerType === 'mouse';

    keys.forEach(k => {
        const major = k.dataset.major;
        k.addEventListener('click', () => { locked = locked === major ? null : major; peek = null; draw(); });
        k.addEventListener('pointerenter', e => { if (mouse(e)) { peek = major; draw(); } });
        k.addEventListener('pointerleave', e => { if (mouse(e)) { peek = null; draw(); } });
    });

    // a course named in the sentence above the calendar points at its place in it
    root.querySelectorAll('.cs-rec a[data-course]').forEach(a => {
        const course = document.getElementById(a.dataset.course);
        if (!course) return;
        const on = () => { peek = course; draw(); };
        const off = () => { peek = null; draw(); };
        a.addEventListener('pointerenter', e => mouse(e) && on());
        a.addEventListener('pointerleave', e => mouse(e) && off());
        a.addEventListener('focus', on);
        a.addEventListener('blur', off);
    });

    draw();
})();
