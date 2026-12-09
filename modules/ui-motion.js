// Shared interaction motion. Presentation only: this module never reads or writes training data.
// Spatial springs can be interrupted without losing velocity; effects use critical damping.
const states = new WeakMap();
const active = new Set();
let frame = 0, previousAt = 0;
const reduced = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

// Material 3 Expressive separates routine/high-frequency motion from prominent
// spatial motion. Explicit caller stiffness/damping always wins. Legacy calls
// without a role keep their exact previous defaults (700 / .9).
export const MOTION_SCHEMES = Object.freeze({
    standard: Object.freeze({ stiffness: 700, damping: .9 }),
    expressive: Object.freeze({ stiffness: 560, damping: .84 })
});

export function motionValue(el, key, fallback = 0) {
    return states.get(el)?.get(key)?.value ?? fallback;
}
export function stopMotion(el, key) {
    const state = states.get(el)?.get(key);
    if (state) {
        // Invalidate every previously returned disposer, including when a
        // drag or user gesture replaces this spring via setMotionValue.
        state.run = (state.run || 0) + 1;
        active.delete(state); state.complete = null;
    }
}
export function setMotionValue(el, key, value, write) {
    stopMotion(el, key);
    let map = states.get(el);
    if (!map) states.set(el, map = new Map());
    const state = map.get(key) || { el, key, velocity: 0 };
    Object.assign(state, { value, target: value, velocity: 0, write });
    map.set(key, state);
    write(value);
}
export function spring(el, key, target, options = {}) {
    if (!el) { options.complete?.(); return () => {}; }
    let map = states.get(el);
    if (!map) states.set(el, map = new Map());
    let state = map.get(key);
    if (!state) {
        state = { el, key, value: options.from ?? target, velocity: 0 };
        map.set(key, state);
    }
    // Each retarget gets a unique run token. A disposer returned by an older
    // no-callback spring must never stop a newer spring on the same property.
    const run = (state.run || 0) + 1;
    const motionScheme = MOTION_SCHEMES[options.scheme] || MOTION_SCHEMES.standard;
    Object.assign(state, {
        run, target, stiffness: options.stiffness ?? motionScheme.stiffness,
        damping: options.damping ?? motionScheme.damping,
        write: options.write || (v => el.style.setProperty(key, String(v))),
        complete: options.complete, precision: options.precision ?? .02
    });
    if (options.restart !== undefined) { state.value = options.restart; state.velocity = 0; }
    if (options.velocity !== undefined) state.velocity = options.velocity;
    state.write(state.value);
    // Zero-distance springs are common during the initial mount of large
    // segmented groups. They already have their target paint, so spending a
    // requestAnimationFrame (and style write) cannot produce any motion.
    // Preserve synchronous completion and avoid a needless frame entirely.
    if (reduced() || globalThis.document?.visibilityState === 'hidden' ||
        (Math.abs(state.target - state.value) < state.precision &&
            Math.abs(state.velocity) < state.precision)) {
        settle(state);
        return () => {};
    }
    active.add(state);
    if (!frame) { previousAt = performance.now(); frame = requestAnimationFrame(tick); }
    return () => { if (state.run === run) stopMotion(el, key); };
}
function settle(state) {
    state.value = state.target; state.velocity = 0;
    state.write(state.target); active.delete(state);
    const complete = state.complete; state.complete = null; complete?.();
}
function tick(now) {
    // A fixed three-way split at 60Hz feels fine, but at 30Hz it silently
    // discards half the elapsed time when frames exceed the old 32ms cap.
    // Preserve bounded wall-clock progress after a dropped frame without
    // giving a high-stiffness spring an unstable single integration step.
    // At 60/120Hz this remains about 3/2 small steps per paint.
    const elapsed = Math.min(Math.max(0, (now - previousAt) / 1000), .064);
    const steps = Math.max(1, Math.ceil(elapsed / .008));
    const dt = elapsed / steps;
    previousAt = now;
    active.forEach(state => {
        if (!state.el.isConnected) { active.delete(state); state.complete = null; return; }
        for (let step = 0; step < steps; step++) {
            state.velocity += (state.stiffness * (state.target - state.value)
                - 2 * state.damping * Math.sqrt(state.stiffness) * state.velocity) * dt;
            state.value += state.velocity * dt;
        }
        state.write(state.value);
        if (Math.abs(state.target - state.value) < state.precision && Math.abs(state.velocity) < state.precision)
            settle(state);
    });
    frame = active.size ? requestAnimationFrame(tick) : 0;
}
// Initial focus and later keyboard navigation must choose from the *same*
// genuinely usable items. :not(:disabled) alone includes aria-disabled,
// hidden and inert controls (and menus can change while open).
function availableMenuItems(menu) {
    return [...menu.querySelectorAll('[role="menuitem"]')].filter(el => {
        if (el.disabled || el.getAttribute('aria-disabled') === 'true' ||
            el.getAttribute('tabindex') === '-1' ||
            el.closest('[inert],[hidden],[aria-hidden="true"],.wpb-closing')) return false;
        const hiddenDetail = el.closest('details:not([open])');
        if (hiddenDetail && !el.closest('summary')) return false;
        const style = getComputedStyle(el);
        return style.visibility !== 'hidden' && style.display !== 'none' && !!el.getClientRects().length;
    });
}
const contextMenuAnchors = new WeakMap(), menuFrames = new WeakSet();
export function registerContextMenu(menu, anchor) {
    if (!menu || !anchor) return () => {};
    const record = { anchor, focus: true, observer: null };
    contextMenuAnchors.set(menu, record);
    if (typeof ResizeObserver !== 'undefined') {
        record.observer = new ResizeObserver(() => positionContextMenu(menu));
        record.observer.observe(menu); record.observer.observe(anchor);
    }
    positionContextMenu(menu, true);
    return () => { record.observer?.disconnect(); contextMenuAnchors.delete(menu); };
}
// Measure the actual rows and current anchor. One owner handles text reflow,
// viewport changes, live-dock clearance and the first keyboard focus.
function positionContextMenu(el, immediate = false) {
    if (!el?.isConnected || !contextMenuAnchors.has(el)) return;
    el.dataset.piM3Menu = '1';
    const apply = () => {
        menuFrames.delete(el);
        const record = contextMenuAnchors.get(el), root = el.closest('.wpb');
        if (!el.isConnected || !record?.anchor?.isConnected || !root) return;
        const viewport = globalThis.visualViewport;
        const topLimit = (viewport?.offsetTop || 0) + 8;
        const leftLimit = (viewport?.offsetLeft || 0) + 8;
        const rightLimit = Math.min(window.innerWidth, viewport ? viewport.offsetLeft + viewport.width : Infinity) - 8;
        let bottomLimit = Math.min(window.innerHeight, viewport ? viewport.offsetTop + viewport.height : Infinity) - 8;
        for (const barrier of root.querySelectorAll('.wpb-live-dock,.wpb-tabbar')) {
            const r = barrier.getBoundingClientRect();
            if (r.width && r.height && r.bottom > 0 && r.top < window.innerHeight &&
                !(barrier.classList.contains('wpb-tabbar') && r.height > r.width * 2) &&
                getComputedStyle(barrier).visibility !== 'hidden') bottomLimit = Math.min(bottomLimit, r.top - 8);
        }
        const maxHeight = Math.max(1, bottomLimit - topLimit), maxWidth = Math.max(1, rightLimit - leftLimit);
        el.style.setProperty('--pi-menu-max-height', `${maxHeight}px`);
        el.style.setProperty('--pi-menu-max-width', `${maxWidth}px`);
        const anchor = record.anchor.getBoundingClientRect(), height = el.offsetHeight, width = el.offsetWidth;
        const flip = anchor.bottom + 6 + height > bottomLimit && anchor.top - height - 6 >= topLimit;
        const rawTop = flip ? anchor.top - height - 6 : anchor.bottom + 6;
        const shift = Math.max(topLimit - rawTop, Math.min(0, bottomLimit - rawTop - height));
        const left = Math.max(leftLimit, Math.min(rightLimit - width, anchor.right - width));
        el.style.setProperty('--pi-menu-left', `${left}px`);
        el.style.setProperty('--pi-menu-top', `${rawTop}px`);
        el.style.setProperty('--pi-menu-shift-y', `${shift}px`);
        el.style.transformOrigin = flip ? 'bottom right' : 'top right';
        el.dataset.piMenuReady = '1';
        if (record.focus) {
            record.focus = false;
            (availableMenuItems(el)[0] || el).focus({ preventScroll: true });
        }
    };
    if (immediate) { apply(); return; }
    if (menuFrames.has(el)) return;
    menuFrames.add(el); requestAnimationFrame(apply);
}
const pixels = (el, name) => v => el.style.setProperty(name, `${v}px`);
const surfaceSelector = '[data-view-frame], [data-pi-workout-page], [data-sheet-drag], .wpb-pop, .wpb-dialog, .wpb-session-dialog, .wpb-slideL, .wpb-slideR, .wpb-state-enter, .wpb-float-in, .wpb-notice-in';
const groupSelector = '.wpb-segmented, .wpb-premium-tabs, .wpb-exercise-tabs, .wpb-library-flag-filter, .wpb-progress-grouping, .wpb-plan-panes, .wpb-exercise-window-tabs, .wpb-exercise-metric-tabs, .wpb-effort-scale, .wpb-tabbar, [role="tablist"]';
const surfaceOwners = new WeakMap();
const exitOwners = new WeakMap();
const primaryRoutes = ['home','plan','progress','profile','settings'];
let lastPrimaryRoute = -1;
let lastPrimaryChangeAt = -Infinity;

function enterSurface(el, initial = false) {
    if (el.closest('.wpb-closing')) return;
    const key = el.getAttribute('data-view-frame') ?? el.getAttribute('data-motion-key') ?? 'mounted';
    if (surfaceOwners.get(el) === key) return;
    const first = !surfaceOwners.has(el);
    surfaceOwners.set(el, key); el.dataset.piSurface = '1';
    const viewport = el.matches('[data-view-frame], [data-pi-workout-page]');
    const sheet = el.matches('[data-sheet-drag]');
    const dialog = el.matches('.wpb-pop,.wpb-dialog,.wpb-session-dialog');
    // Top-level navigation is a connected motion system: neighboring pages
    // arrive from their actual relative tab direction. Deep-link, exercise,
    // full-screen log and sheet transitions keep their own existing semantics.
    const route = el.matches('[data-view-frame]')
        ? primaryRoutes.indexOf(el.getAttribute('data-view-frame')) : -1;
    const navTravel = route >= 0 && lastPrimaryRoute >= 0 && route !== lastPrimaryRoute
        ? Math.sign(route - lastPrimaryRoute) : 0;
    // On consecutive tab switches, retain spatial direction but avoid
    // replaying a full card cascade or sending the surface the same long
    // distance every time. A deliberate next navigation gets full motion.
    const now = performance.now();
    const rapid = navTravel !== 0 && now - lastPrimaryChangeAt < 420;
    if (route >= 0 && route !== lastPrimaryRoute) {
        lastPrimaryRoute = route;
        lastPrimaryChangeAt = now;
    }
    if (route >= 0) {
        el.dataset.piNavDirection = navTravel < 0 ? 'back' : navTravel > 0 ? 'forward' : 'stationary';
        if (rapid) el.dataset.piNavQuick = '1';
        else delete el.dataset.piNavQuick;
        const reveal = rapid ? 3 : 8;
        el.style.setProperty('--pi-page-reveal-x', navTravel > 0 ? reveal + 'px' : navTravel < 0 ? -reveal + 'px' : '0px');
    }
    // The page is the opaque canvas and containing block for fixed controls.
    // Fading/scaling it stacks with child entrances and exposes the shell as a flash.
    // Keep route direction metadata; only bounded content entrances carry that motion.
    if (viewport) {
        setMotionValue(el, '--pi-surface-x', 0, pixels(el, '--pi-surface-x'));
        setMotionValue(el, '--pi-surface-y', 0, pixels(el, '--pi-surface-y'));
        setMotionValue(el, '--pi-surface-opacity', 1, v => el.style.setProperty('--pi-surface-opacity', String(v)));
        setMotionValue(el, '--pi-surface-scale', 1, v => el.style.setProperty('--pi-surface-scale', String(v)));
        return;
    }
    const dir = el.matches('.wpb-slideR') || el.getAttribute('data-motion-direction') === 'r'
        ? -1 : el.matches('.wpb-slideL') || el.getAttribute('data-motion-direction') === 'l'
        ? 1 : navTravel;
    const y = sheet ? 52 : dialog ? 8 : el.matches('.wpb-notice-in') ? -6 : dir ? 0 : 4;
    const quiet = initial || reduced();
    const restart = (name, value) => !first && !quiet && !active.has(states.get(el)?.get(name)) ? value : undefined;
    spring(el, '--pi-surface-x', 0, {
        from: quiet ? 0 : dir * (route >= 0 ? rapid ? 16 : 34 : 18),
        restart: restart('--pi-surface-x', dir * (route >= 0 ? rapid ? 16 : 34 : 18)),
        write: pixels(el, '--pi-surface-x'), stiffness: route >= 0 ? 660 : 700,
        damping: route >= 0 ? .88 : .9
    });
    spring(el, '--pi-surface-y', 0, { from: quiet ? 0 : y,
        restart: restart('--pi-surface-y', y), write: pixels(el, '--pi-surface-y'),
        damping: sheet ? .94 : 1 });
    spring(el, '--pi-surface-opacity', 1, { from: quiet || !(sheet || dialog) ? 1 : .55,
        restart: restart('--pi-surface-opacity', sheet || dialog ? .55 : 1),
        stiffness: 1200, damping: 1, precision: .001 });
    if (dialog || route >= 0)
        spring(el, '--pi-surface-scale', 1, {
            from: quiet ? 1 : dialog ? .97 : .985,
            restart: restart('--pi-surface-scale', dialog ? .97 : .985),
            stiffness: 770, damping: .88, precision: .001
        });
    if (sheet)
        spring(el, '--pi-sheet-radius', 29, { from: quiet ? 29 : 46,
            restart: restart('--pi-sheet-radius', 46),
            write: pixels(el, '--pi-sheet-radius'), stiffness: 740, damping: .87 });
}
export function exitMotion(wrapper, complete) {
    // A sheet can reverse direction while it is closing. Invalidate any
    // earlier close transaction before wiring this one, so its stale callback
    // cannot remove a newly reopened React-owned sheet.
    exitOwners.get(wrapper)?.cancel();
    let cancelled = false;
    const panels = [...wrapper.querySelectorAll('[data-sheet-drag],.wpb-pop,.wpb-dialog,.wpb-session-dialog')];
    const backs = [...wrapper.querySelectorAll('.wpb-backdrop')];
    let pending = panels.length + backs.length;
    const stops = [];
    const transaction = {
        cancel: () => {
            if (cancelled) return;
            cancelled = true;
            if (exitOwners.get(wrapper) === transaction) exitOwners.delete(wrapper);
            stops.forEach(stop => stop());
        }
    };
    if (!pending) { complete(); return () => {}; }
    exitOwners.set(wrapper, transaction);
    const done = () => {
        if (cancelled || --pending !== 0) return;
        if (exitOwners.get(wrapper) !== transaction) return;
        exitOwners.delete(wrapper);
        complete();
    };
    panels.forEach(el => {
        el.dataset.piSurface = '1';
        spring(el, '--pi-surface-opacity', 0, { stiffness: 1400, damping: 1, precision: .001 });
        if (el.matches('[data-sheet-drag]'))
            spring(el, '--pi-sheet-radius', 42, { write: pixels(el, '--pi-sheet-radius'),
                stiffness: 740, damping: 1 });
        stops.push(spring(el, '--pi-surface-y', el.matches('[data-sheet-drag]') ? 64 : 8,
            { write: pixels(el, '--pi-surface-y'), stiffness: 1100, damping: 1, complete: done }));
    });
    backs.forEach(el => {
        el.dataset.piBackdrop = '1';
        stops.push(spring(el, '--pi-backdrop-opacity', 0, { from: 1, stiffness: 1400, damping: 1, precision: .001, complete: done }));
    });
    return transaction.cancel;
}
export function resumeMotion(wrapper) {
    if (!wrapper) return;
    // Cancel the pending close before starting the reverse springs.
    exitOwners.get(wrapper)?.cancel();
    wrapper.querySelectorAll('[data-sheet-drag],.wpb-pop,.wpb-dialog,.wpb-session-dialog').forEach(el => {
        if (!surfaceOwners.has(el)) { enterSurface(el); return; }
        spring(el, '--pi-surface-y', 0, { write: pixels(el, '--pi-surface-y'), damping: .94 });
        spring(el, '--pi-surface-opacity', 1, { stiffness: 1200, damping: 1, precision: .001 });
        if (el.matches('[data-sheet-drag]'))
            spring(el, '--pi-sheet-radius', 29, { write: pixels(el, '--pi-sheet-radius'),
                stiffness: 740, damping: .87 });
    });
    wrapper.querySelectorAll('.wpb-backdrop').forEach(el => {
        el.dataset.piBackdrop = '1';
        spring(el, '--pi-backdrop-opacity', 1, { from: 0, stiffness: 1200, damping: 1, precision: .001 });
    });
}
export function settleSheet(el, velocity = 0) {
    return spring(el, '--pi-surface-y', 0, { velocity, write: pixels(el, '--pi-surface-y'), damping: .94 });
}
export function moveSheet(el, value) {
    el.dataset.piSurface = '1';
    setMotionValue(el, '--pi-surface-y', value, pixels(el, '--pi-surface-y'));
}

export function installAppMotion(root) {
    if (!root) return () => {};
    root.dataset.piMotion = 'expressive';
    // The module can survive React app-shell replacement. Never carry a
    // previous mount's direction or quick-switch timing into a new session.
    lastPrimaryRoute = -1;
    lastPrimaryChangeAt = -Infinity;
    // connectedSource/detailOrigin are scoped below within this function and
    // initialize themselves on each mount; accessing them here is a TDZ error.
    const pressed = new Map(), controls = new WeakMap(), choiceStates = new WeakMap(), referenceKeys = new WeakMap();
    const media = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    // R74: Back and Escape both return keyboard users to the selected Library
    // row *after* React has removed the detail pane. Never fork detail state.
    let libraryReturnFocus = null;
    const libraryRows = () => [...root.querySelectorAll('.wpb-library-results .wpb-library-row')];
    const libraryRowLabel = row => row?.textContent?.replace(/\s+/g, ' ').trim() || '';
    const rememberLibraryReturn = event => {
        if (!event.target.closest?.('.wpb-exercise-detail button[aria-label="Back to library"]')) return;
        const rows = libraryRows();
        const origin = rows.find(row => row.getAttribute('aria-current') === 'true') ||
            rows.find(row => row.contains(document.activeElement)) || rows[0];
        // Keep *identity* across responsive unmount/remount, not just a stale
        // DOM node. Otherwise the fallback first row steals keyboard focus.
        libraryReturnFocus = origin ? {
            node: origin, label: libraryRowLabel(origin), index: rows.indexOf(origin)
        } : null;
    };
    const returnLibraryFocusAfterExit = () => {
        if (!libraryReturnFocus || root.querySelector('.wpb-exercise-detail')) return;
        const original = libraryReturnFocus;
        libraryReturnFocus = null;
        requestAnimationFrame(() => {
            if (root.querySelector('.wpb-exercise-detail')) return;
            const rows = libraryRows();
            const target = rows.find(row => libraryRowLabel(row) === original.label) ||
                rows[original.index] || (original.node.isConnected ? original.node : null);
            if (target?.isConnected && !target.disabled)
                target.focus({ preventScroll: true });
        });
    };
    const positionOpenMenus = () => root.querySelectorAll('.wpb-context-menu')
        .forEach(el => positionContextMenu(el));

    // Material 3 selection tracks sit behind the actual React-owned buttons. Geometry is
    // measured, never guessed, so four-column and two-column selectors share one behavior.
    const selectionTracks = new WeakMap();
    const trackSelector = '.wpb-progress .wpb-premium-tabs, .wpb-settings .wpb-segmented, .wpb-exercise-tabs, .wpb-library-flag-filter, .wpb-progress-grouping, .wpb-plan-panes, .wpb-exercise-window-tabs, .wpb-tabbar';
// One lead-card entrance carries navigation context without moving a row of cards.
// Workout logger controls, engine values and React-owned children never participate.
const entranceKeys = new WeakMap();
const entranceSelector = '.wpb-home-hero, .wpb-progress .wpb-overview-recap, .wpb-profile .wpb-profile-score-hero, .wpb-plan-view .wpb-action-tile, .wpb-program .wpb-day-card, .wpb-progress .wpb-progress-glance-item, .wpb-profile .wpb-profile-share-card, .wpb-settings .wpb-settings-card, .wpb-plan-view .wpb-plan-glance-tile, .wpb-plan-view .wpb-plan-selected-week';
// Record the real source geometry before React navigates. The next mounted
// destination uses a short, bounded translation of its first meaningful card.
// This is spatial continuity (not a cloned shared element or a second router).
let connectedSource = null;
let detailOrigin = null;
const enteredExerciseDetails = new WeakSet();
const connectedOriginSelector = '.wpb-tabbar .wpb-tab, .wpb-home .wpb-action-tile, .wpb-home .wpb-home-hero .wpb-primary-action, .wpb-library .wpb-library-row';
function rememberConnectedOrigin(event) {
    const source = event.target.closest?.(connectedOriginSelector);
    if (!source || source.disabled || source.closest('.wpb-workout,[data-pi-workout-page]')) return;
    const current = root.querySelector('.wpb-tab[aria-current="page"]')?.getAttribute('data-tab');
    const destination = source.getAttribute('data-tab');
    if (destination && destination === current) return;
    const rect = source.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2,
        at: performance.now() };
    if (source.matches('.wpb-library .wpb-library-row')) {
        // The Library detail uses its own opaque full-screen surface.
        // Do not let a row tap poison the next top-level navigation entrance.
        detailOrigin = center;
        connectedSource = null;
        return;
    }
    detailOrigin = null;
    connectedSource = { ...center, from: current, target: destination };
}
function stageExerciseDetail(el, initial = false) {
    if (enteredExerciseDetails.has(el)) return;
    const lead = el.querySelector('.wpb-exercise-detail-header>div:last-child') ||
        el.querySelector('.wpb-exercise-figure-wrap');
    if (!lead) return; // Detail content may mount after its opaque backdrop.
    enteredExerciseDetails.add(el);
    const source = detailOrigin;
    detailOrigin = null;
    if (initial || reduced() || !source || performance.now() - source.at > 1400) return;
    const rect = lead.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    // Translate content only: never fade or scale the backdrop, the Back control
    // or hit-target geometry. The source is a real tapped Library row.
    const clamp = (v, limit) => Math.max(-limit, Math.min(limit, v));
    el.style.setProperty('--pi-detail-arrive-x',
        `${clamp((source.x - (rect.left + rect.width / 2)) * .18, 22)}px`);
    el.style.setProperty('--pi-detail-arrive-y',
        `${clamp((source.y - (rect.top + rect.height / 2)) * .12, 15)}px`);
    el.dataset.piDetailLinked = '1';
}
function stagePage(el, initial = false) {
    if (!el.matches('[data-view-frame]')) return;
    const key = el.getAttribute('data-view-frame');
    if (entranceKeys.get(el) === key) return;
    entranceKeys.set(el, key);
    if (initial || reduced() || !key || key === 'workout' || el.closest('[data-pi-workout-page]')) return;
    const rapid = el.dataset.piNavQuick === '1';
    if (rapid) delete el.dataset.piCascade;
    else el.dataset.piCascade = '1';
    const cards = [...el.querySelectorAll(entranceSelector)].filter(item =>
        !item.closest('.wpb-workout,[data-pi-workout-page],[data-sheet-drag]')).slice(0, 1);
    const source = connectedSource;
    const linked = !rapid && source && !source.target && performance.now() - source.at < 1100 &&
        source.from !== key;
    if (linked && cards.length) {
        const lead = cards[0], rect = lead.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
            // Use the true origin direction, but never fly UI from the bottom bar
            // through the workout or across the screen. No element is cloned.
            const clamp = (value, distance) => Math.max(-distance, Math.min(distance, value));
            lead.style.setProperty('--pi-connected-x', `${clamp((source.x - (rect.left + rect.width / 2)) * .10, 12)}px`);
            lead.style.setProperty('--pi-connected-y', '0px');
            lead.dataset.piConnected = 'source';
        }
        connectedSource = null;
    }
    // Each fresh quick-switch owns its navigation; a stale tab-origin cannot
    // carry a second, unrelated connected-card movement into the next screen.
    if (rapid) connectedSource = null;
    cards.forEach(item => {
        // A primary route is a change of context, not a five-card procession.
        // The indicator already shows selection; at most one lead card arrives.
        delete item.dataset.piReveal;
        item.style.removeProperty('--pi-reveal-delay');
        if (!rapid) item.dataset.piReveal = '1';
    });
}
const navSurface = button => {
    // R38: the selected destination inherits its real opaque tonal fill
    // from the saved theme. The old 14%-alpha color produced an almost
    // invisible interior, leaving a hollow ring crowding the label.
    const style = getComputedStyle(button);
    return style.getPropertyValue('--pi-r38-nav-indicator-fill').trim() ||
        `color-mix(in srgb, ${style.color} 14%, transparent)`;
};

/* Shared disclosure orchestration.
   The content is still mounted/removed by React: this layer observes actual
   semantic state and animates only the card shell/arriving content. Never
   clone a live form or delay a program/logging state change to finish a tween. */
const disclosureSelector = '.wpb-program .wpb-day-card, .hp-card, .wpb-profile-achievement-toggle, .wpb-progress-disclosure, .wpb-settings details.wpb-advanced';
const disclosureStates = new WeakMap();
function disclosure(el, initial = false) {
    const day = el.matches('.wpb-program .wpb-day-card');
    const history = el.matches('.hp-card');
    const native = el.matches('details');
    const trigger = day ? el.querySelector('.wpb-day-toggle') :
        history ? el.querySelector('.hp-action[aria-expanded]') :
        el.matches('.wpb-profile-achievement-toggle') ? el :
        native ? el.querySelector('summary') : null;
    if (!trigger) return;
    const panel = day ? el.querySelector(':scope > .wpb-expand') :
        history ? el.querySelector(':scope > .hp-blocks') :
        el.matches('.wpb-profile-achievement-toggle')
            ? (el.nextElementSibling?.matches('.wpb-profile-achievement-board') ? el.nextElementSibling : null) :
        native ? el.querySelector(':scope > .wpb-advanced-body') :
        el.querySelector(':scope > *:not(summary)');
    const open = native ? el.open : day ? !!panel : trigger.getAttribute('aria-expanded') === 'true';
    const previous = disclosureStates.get(el);
    if (day) {
        // The day header currently omits expanded semantics. Reflect the real
        // mounted panel without changing its React click/scroll behavior.
        if (trigger.getAttribute('aria-expanded') !== (open ? 'true' : 'false'))
            trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (panel && el.id) {
            const id = el.id + '-content';
            panel.id = id;
            trigger.setAttribute('aria-controls', id);
        } else trigger.removeAttribute('aria-controls');
    }
    el.dataset.piDisclosure = open ? 'open' : 'closed';
    if (previous === open && !initial) return;
    disclosureStates.set(el, open);
    if (day || history) {
        const target = open ? 21 : 16;
        if (previous === undefined || initial)
            setMotionValue(el, '--pi-disclosure-radius', target, pixels(el, '--pi-disclosure-radius'));
        else
            spring(el, '--pi-disclosure-radius', target, { write: pixels(el, '--pi-disclosure-radius'), stiffness: 760, damping: .84, precision: .015 });
    }
    if (open && panel && previous === false && !reduced()) {
        panel.dataset.piExpandEnter = '1';
    }
}

    // Observed elements are held strongly by ResizeObserver. Release detached
    // route/tab groups immediately instead of retaining them for the lifetime
    // of the app shell during long training sessions.
    const observedTracks = new Set();
    const pendingTracks = new Set();
    let trackFrame = 0;
    const flushTracks = () => {
        trackFrame = 0;
        // Read all selected track geometry together after ResizeObserver
        // batches are delivered, rather than alternating layout writes with
        // each callback. Current selection is resolved at flush, not enqueue.
        const groups = [...pendingTracks];
        pendingTracks.clear();
        const measured = [];
        for (const group of groups) {
            const selected = choiceStates.get(group);
            if (observedTracks.has(group) && root.contains(group) &&
                Number.isInteger(selected) && selected >= 0)
                measured.push([group, measureTrack(group, [...group.children].filter(el => el.matches('button')), selected)]);
        }
        for (const [group, m] of measured) applyTrack(group, m, true);
    };
    const trackResize = typeof ResizeObserver === 'function' ? new ResizeObserver(entries => {
        for (const entry of entries) {
            if (observedTracks.has(entry.target) && root.contains(entry.target))
                pendingTracks.add(entry.target);
        }
        if (pendingTracks.size && !trackFrame)
            trackFrame = requestAnimationFrame(flushTracks);
    }) : null;
    function selectedSurface(group, button) {
        // The original theme uses contrast-tested selected fills that may NOT be
        // its bright accent color (e.g. lime uses a dark surface with light text).
        // Temporarily resolve the original CSS cascade before enabling the moving
        // overlay; all attributes are restored synchronously before the next paint.
        const tracked = group.hasAttribute('data-pi-m3-track');
        if (tracked) delete group.dataset.piM3Track;
        const css = getComputedStyle(button);
        const color = css.backgroundColor;
        // Exercise detail uses a theme-tonal gradient instead of a solid fill.
        const fill = (color === 'transparent' || color === 'rgba(0, 0, 0, 0)') && css.backgroundImage !== 'none'
            ? css.backgroundImage : color;
        if (tracked) group.dataset.piM3Track = '1';
        return fill;
    }
    /* PERFORMANCE (B1033): selection tracks are measured and painted in two passes.
       The old single pass read a group's geometry, wrote its CSS variables, then read the
       next group's — every read after a write forced a full style recalculation against the
       app's whole stylesheet. On a 4x-throttled phone a Settings mount spent ~370 ms there.
       The selected fill is sampled once per group (it is a property of the group's theme
       role, not of which button is selected); refreshTrackTheme re-samples on theme change. */
    function measureTrack(group, buttons, selected) {
        if (!group.matches(trackSelector) || selected < 0 || !buttons[selected]) return null;
        const button = buttons[selected];
        const nav = group.matches('.wpb-tabbar');
        const fill = selectionTracks.has(group) ? null : nav ? navSurface(button) : selectedSurface(group, button);
        const width = nav ? Math.min(60, button.offsetWidth * .78) : button.offsetWidth;
        return { fill, target: {
            '--pi-m3-track-x': button.offsetLeft + (nav ? (button.offsetWidth - width) / 2 : 0),
            '--pi-m3-track-y': button.offsetTop + (nav ? 3 : 0),
            '--pi-m3-track-width': width,
            '--pi-m3-track-height': nav ? 27 : button.offsetHeight
        } };
    }
    function applyTrack(group, m, instant = false) {
        if (!m) return;
        let state = selectionTracks.get(group);
        if (!state) {
            state = { fill: m.fill }; selectionTracks.set(group, state);
            group.style.setProperty('--pi-m3-track-fill', m.fill);
            group.dataset.piM3Track = '1';
        }
        if (trackResize && !observedTracks.has(group)) {
            trackResize.observe(group);
            observedTracks.add(group);
        }
        for (const [key, value] of Object.entries(m.target)) {
            // ResizeObserver may fire for a parent resize with no change in
            // this indicator's bounds. Don't repaint identical CSS variables
            // or interrupt a valid spring still travelling to that target.
            if (state[key] === undefined || Math.abs(state[key] - value) > .05) {
                if (instant || state[key] === undefined)
                    setMotionValue(group, key, value, pixels(group, key));
                else
                    spring(group, key, value, { write: pixels(group, key), stiffness: 800, damping: .89, precision: .01 });
            }
            state[key] = value;
        }
    }
    // A brief touch-origin state layer on navigation and choices, not the dense workout set grid.
    // It never inserts a DOM child, changes a hit target, or consumes a click.
    const inkTargets = '.wpb-tab, .wpb-segmented > button, .wpb-premium-tabs > button, .wpb-exercise-tabs > button, .wpb-exercise-window-tabs > button, .wpb-exercise-metric-tabs > button, .wpb-progress-grouping > button, .wpb-plan-panes > button, .wpb-wizard-option, .wpb-wizard-choice, .wpb-wizard-preset, .wpb-filter-chip, .wpb-library-flag, .wpb-onboarding-primary, .wpb-onboarding-secondary, .wpb-home-create, .wpb-home .wpb-action-tile, .wpb-calendar-date[data-workouts], [role="tablist"] > button, button.wpb-toggle, .wpb-context-menu-item, .wpb-sheet-close';
    function ink(el, x, y) {
        if (reduced() || !el.matches(inkTargets)) return;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const px = Number.isFinite(x) ? Math.max(0, Math.min(r.width, x - r.left)) : r.width / 2;
        const py = Number.isFinite(y) ? Math.max(0, Math.min(r.height, y - r.top)) : r.height / 2;
        el.style.setProperty('--pi-ink-x', `${px}px`);
        el.style.setProperty('--pi-ink-y', `${py}px`);
        // Alternate identical CSS keyframes on successive taps to restart
        // the state layer without a forced synchronous layout read. This
        // keeps fast repeated press feedback snappy on low-end phones.
        el.dataset.piInk = el.dataset.piInk === 'a' ? 'b' : 'a';
    }
    const inkEnd = e => {
        // A cancelled first ripple can be followed by a newer press on
        // the same button. Its stale event must never clear the new one.
        if (e.target?.dataset && (
            (e.animationName === 'piInkBurstA' && e.target.dataset.piInk === 'a') ||
            (e.animationName === 'piInkBurstB' && e.target.dataset.piInk === 'b')
        )) delete e.target.dataset.piInk;
        if (e.animationName === 'piContentCascade' && e.target?.dataset) delete e.target.dataset.piReveal;
        if (e.animationName === 'piDisclosureContent' && e.target?.dataset) delete e.target.dataset.piExpandEnter;
        if (e.animationName === 'piExpressiveStepIn' && e.target?.dataset) delete e.target.dataset.piStepEnter;
        if (e.target?.matches?.('.wpb-context-menu')) positionContextMenu(e.target);
    };
    const clearInk = () => root.querySelectorAll('[data-pi-ink]').forEach(el => delete el.dataset.piInk);
    // Corner radii are read for every queued control first, then written, so a screen with
    // forty segmented buttons costs one style/layout pass instead of forty.
    const controlQueue = [];
    function control(el) {
        if (controls.has(el)) return;
        controls.set(el, true); controlQueue.push(el);
    }
    function flushControls() {
        if (!controlQueue.length) return;
        const reads = controlQueue.splice(0).filter(el => el.isConnected).map(el => {
            const css = getComputedStyle(el), box = el.getBoundingClientRect();
            return [el, ['TopLeft','TopRight','BottomRight','BottomLeft'].map(corner =>
                Math.min(parseFloat(css[`border${corner}Radius`]) || 0, box.height / 2, box.width / 2))];
        });
        for (const [el, radii] of reads) {
            radii.forEach((radius, i) => el.style.setProperty(`--pi-corner-${i}`, `${radius}px`));
            el.dataset.piControl = '1';
        }
    }
    const disabled = el => !el || el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[inert],.wpb-closing');
    // A control that has just mounted takes its selected shape instantly: only a change the
    // lifter makes morphs. Springing every pre-selected chip on mount repainted ~100 controls
    // for ~20 frames on each screen entry (each frame a full style recalculation).
    const shapedOnce = new WeakSet();
    function shape(el, held = false) {
        const selected = el.dataset.piChoice === 'selected';
        const expressive = el.matches('.wpb-wizard-option,.wpb-wizard-choice,.wpb-wizard-preset,.wpb-filter-chip,.wpb-library-flag,.wpb-home-create');
        const effort = !!el.closest('.wpb-m3-effort-choices');
        const change = selected ? (effort ? 20 : expressive ? 11 : 7) : 0;
        if (!held && !shapedOnce.has(el)) {
            shapedOnce.add(el);
            setMotionValue(el, '--pi-control-shape', change, pixels(el, '--pi-control-shape'));
            return;
        }
        shapedOnce.add(el);
        spring(el, '--pi-control-shape', change - (held ? expressive ? 5 : 3 : 0),
            { from: 0, write: pixels(el, '--pi-control-shape'),
                stiffness: expressive ? 680 : 850, damping: expressive ? .81 : .9 });
    }
    // Utilitarian logging controls own their pre-existing compact feedback.
    // Do not morph/compress the set-complete check, numeric steppers, RIR row,
    // or Target/Last selector. Expressive feedback continues elsewhere.
    const protectedWorkoutPress = el => !!el && (
        !!el.closest('[data-testid^="set-"],.wpb-set-controls,.wpb-m3-effort-choices') ||
        el.matches('.wpb-set-complete,.wpb-set-stepper,.wpb-target-toggle')
    );
    function press(el, id, x = null, y = null) {
        if (disabled(el) || protectedWorkoutPress(el)) return;
        // A second pointer/keyboard press may supersede an interrupted first one.
        if (pressed.has(id)) release(id);
        control(el); flushControls(); pressed.set(id, { el, x, y });
        ink(el, x, y);
        const expressiveAction = el.matches('.wpb-home .wpb-action-tile,.wpb-home .wpb-primary-action,.wpb-home-create,.wpb-wizard .wpb-wizard-option,.wpb-wizard .wpb-wizard-next-action');
        spring(el, '--pi-control-scale', expressiveAction ? .956 : .97,
            { from: 1, stiffness: expressiveAction ? 930 : 1300,
                damping: expressiveAction ? .83 : 1, precision: .001 });
        shape(el, true);
    }
    function release(id) {
        const held = pressed.get(id); if (!held) return;
        pressed.delete(id);
        const expressiveAction = held.el.matches('.wpb-home .wpb-action-tile,.wpb-home .wpb-primary-action,.wpb-home-create,.wpb-wizard .wpb-wizard-option,.wpb-wizard .wpb-wizard-next-action');
        spring(held.el, '--pi-control-scale', 1,
            { stiffness: expressiveAction ? 640 : 850,
                damping: expressiveAction ? .72 : .78, precision: .001 });
        shape(held.el);
    }
    const button = e => e.target.closest?.('button');
    const down = e => { if (e.button === 0) press(button(e), e.pointerId, e.clientX, e.clientY); };
    const up = e => release(e.pointerId);
    const move = e => { const h = pressed.get(e.pointerId); if (h && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 12) release(e.pointerId); };
    const keydown = e => {
        // Contextual program actions are a real role=menu. Keep keyboard focus
        // within its existing items for arrows/Home/End; Escape delegates to the
        // original React dismissal layer and returns to the initiating control.
        // No new menu elements, event handlers on items or backdrop gestures.
        const menu = e.target.closest?.('.wpb-context-menu[role="menu"]');
        if (menu && !e.altKey && !e.ctrlKey && !e.metaKey &&
            !e.isComposing && !e.target.matches('input,textarea,select,[contenteditable]')) {
            if (e.key === 'Escape') {
                const dismiss = root.querySelector('.wpb-dismiss-layer');
                if (dismiss) {
                    e.preventDefault(); e.stopPropagation();
                    dismiss.click();
                    return;
                }
            }
            if (e.key === 'Tab') {
                // Closing via React restores the anchor. Prevent the browser
                // from simultaneously moving focus through a disappearing menu.
                e.preventDefault();
                root.querySelector('.wpb-dismiss-layer')?.click();
                return;
            }
            if (['ArrowDown','ArrowUp','Home','End'].includes(e.key)) {
                const items = availableMenuItems(menu);
                if (items.length) {
                    const at = items.indexOf(e.target.closest('[role="menuitem"]'));
                    // Focus can be on the menu container when every action was
                    // previously disabled. Down starts at first, Up at last.
                    const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 :
                        at < 0 ? (e.key === 'ArrowDown' ? 0 : items.length - 1) :
                        (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
                    e.preventDefault(); e.stopPropagation();
                    const chosen = items[next];
                    chosen.focus({ preventScroll: true });
                    // Reveal the focused row inside an overflowing menu without
                    // scrolling the page or moving its anchor underneath it.
                    const top = chosen.offsetTop, bottom = top + chosen.offsetHeight;
                    if (top < menu.scrollTop + 4) menu.scrollTop = Math.max(0, top - 4);
                    else if (bottom > menu.scrollTop + menu.clientHeight - 4)
                        menu.scrollTop = bottom - menu.clientHeight + 4;
                    return;
                }
            }
        }
        // Give the five primary destinations the same keyboard continuity as
        // the inner tab groups. React remains the sole owner of route changes;
        // focus follows the activated native button, never a cloned indicator.
        const nav = e.target.closest?.('.wpb-tabbar button[data-tab]');
        if (nav && !e.altKey && !e.ctrlKey && !e.metaKey && !e.isComposing &&
            ['ArrowRight','ArrowLeft','ArrowUp','ArrowDown','Home','End'].includes(e.key)) {
            const bar = nav.closest('.wpb-tabbar');
            const vertical = getComputedStyle(bar).flexDirection.startsWith('column');
            if ((vertical && ['ArrowLeft','ArrowRight'].includes(e.key)) ||
                (!vertical && ['ArrowUp','ArrowDown'].includes(e.key))) return;
            const destinations = [...bar.querySelectorAll('button[data-tab]')].filter(el => !disabled(el));
            const at = destinations.indexOf(nav);
            if (at >= 0 && destinations.length > 1) {
                const next = e.key === 'Home' ? 0 : e.key === 'End' ? destinations.length - 1 :
                    (at + (['ArrowRight','ArrowDown'].includes(e.key) ? 1 : -1) + destinations.length) % destinations.length;
                e.preventDefault();
                destinations[next].focus({ preventScroll: true });
                destinations[next].click();
            }
            return;
        }
        // Progress is a real tablist: arrow/Home/End keys move focus AND activate the
        // selected panel. Settings' independent toggle buttons retain native semantics.
        const tab = e.target.closest?.('.wpb-progress .wpb-premium-tabs [role="tab"], .wpb-exercise-tabs button[aria-selected], .wpb-exercise-window-tabs button[role="tab"], .wpb-exercise-metric-tabs button[role="tab"]');
        if (tab && !e.altKey && !e.ctrlKey && !e.metaKey &&
            ['ArrowRight','ArrowLeft','Home','End'].includes(e.key)) {
            const tabs = [...tab.parentElement.children].filter(el => el.matches('[role="tab"]') && !disabled(el));
            if (tabs.length > 1) {
                const at = tabs.indexOf(tab);
                const next = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 :
                    (at + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
                e.preventDefault();
                tabs[next].focus({ preventScroll: true });
                tabs[next].click();
            }
            return;
        }
        if (!e.repeat && !e.isComposing && (e.key === ' ' || e.key === 'Enter'))
            press(button(e), 'keyboard');
    };
    const keyup = e => { if (e.key === ' ' || e.key === 'Enter') release('keyboard'); };
    const selectionQueue = new Map();
    function selection(group, initial = false) {
        selectionQueue.set(group, selectionQueue.get(group) || initial);
    }
    function flushSelections() {
        if (!selectionQueue.size) return [];
        const work = [];
        for (const [group, initial] of selectionQueue) {
            if (!group.isConnected) continue;
            const buttons = [...group.children].filter(el => el.matches('button'));
            const selected = buttons.findIndex(b => b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-selected') === 'true' || b.getAttribute('aria-current') === 'page');
            const previous = choiceStates.get(group); choiceStates.set(group, selected);
            if (previous === selected && !initial) {
                // DOM moves can detach and reattach the same group without
                // changing selection. Rejoin observation without replaying motion.
                if (trackResize && selectionTracks.has(group) && !observedTracks.has(group)) {
                    trackResize.observe(group);
                    observedTracks.add(group);
                }
                continue;
            }
            work.push({ group, buttons, selected, initial });
        }
        selectionQueue.clear();
        return work;
    }
    function paintSelections(work) {
        for (const { group, buttons, selected, initial, track } of work) {
            applyTrack(group, track, initial);
            // The measured indicator already supplies selection continuity. Avoid
            // springing its width/shape separately: this created two competing
            // movements on every tab or segment change.
            const rir = group.matches('.wpb-effort-scale');
            // Only the effort scale uses intentional proportional button growth.
            // Plan, Progress and Library tab widths remain native; shifting
            // neighboring hit targets during selection breaks spatial continuity.
            // The existing measured track moves without altering those targets.
            delete group.dataset.piM3Fluid;
            buttons.forEach((b, i) => {
                if (!rir && !b.hasAttribute('aria-selected') && !b.hasAttribute('aria-pressed') && !b.hasAttribute('aria-current') && !group.matches('.wpb-tabbar')) return;
                control(b); b.dataset.piChoice = i === selected ? 'selected' : 'unselected';
                if (rir) {
                    const neighbor = selected >= 0 && Math.abs(i - selected) === 1;
                    const grow = i === selected ? 1.18 : neighbor ? .91 : 1;
                    spring(b, '--pi-choice-grow', grow, {
                        from: initial ? grow : 1, damping: .9,
                        stiffness: 850, precision: .001
                    });
                } else {
                    stopMotion(b, '--pi-choice-grow');
                    b.style.removeProperty('--pi-choice-grow');
                }
                shape(b);
            });
        }
    }
    // One read pass, then one write pass, for everything a DOM change queued: selection tracks,
    // filled-action contrast and control corner radii.
    const flushMotionWork = () => {
        const work = flushSelections() || [];
        const filled = filledQueue.splice(0).filter(el => el.isConnected);
        for (const el of filled) if (el.dataset.piContrastCorrected === '1') {
            el.style.removeProperty('color');
            delete el.dataset.piContrastCorrected;
        }
        for (const w of work) w.track = measureTrack(w.group, w.buttons, w.selected);
        const contrast = filled.map(el => [el, filledActionCorrection(el)]);
        paintSelections(work);
        for (const [el, on] of contrast) if (on) {
            el.style.setProperty('color', on, 'important');
            el.dataset.piContrastCorrected = '1';
        }
        flushControls();
    };
    // R35: resolve 'on' colors from the ACTUAL filled surface, not the
    // accent hue. Most saved themes already pair correctly; on the rare
    // noncompliant pair (e.g. Lime), choose the higher-contrast neutral.
    // This is paint-only: no exercise, workout or button data is touched.
    const filledActionSelector = '.wpb-home .wpb-home-hero .wpb-primary-action, .wpb-home-create, .wpb-onboarding-primary, .wpb-wizard-next-action';
    const contrastCanvas = document.createElement('canvas');
    contrastCanvas.width = contrastCanvas.height = 1;
    const contrastContext = contrastCanvas.getContext('2d', { willReadFrequently: true });
    const colorLuminance = color => {
        if (!contrastContext || !color || color === 'transparent') return null;
        contrastContext.clearRect(0, 0, 1, 1);
        contrastContext.fillStyle = color;
        contrastContext.fillRect(0, 0, 1, 1);
        const rgba = contrastContext.getImageData(0, 0, 1, 1).data;
        if (rgba[3] !== 255) return null; // composite surfaces are not a valid solid pair
        const values = [rgba[0], rgba[1], rgba[2]].map(v => {
            const c = v / 255;
            return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
        });
        return .2126 * values[0] + .7152 * values[1] + .0722 * values[2];
    };
    const contrastRatio = (a, b) =>
        a === null || b === null ? 0 : (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    // Read-only: the 'on' color a failing pair needs, or null. Painted by flushMotionWork.
    function filledActionCorrection(el) {
        const css = getComputedStyle(el);
        if (css.visibility === 'hidden' || css.display === 'none') return null;
        const bg = colorLuminance(css.backgroundColor);
        if (bg === null || contrastRatio(bg, colorLuminance(css.color)) >= 4.5) return null;
        // White and black are always a compliant pair with an opaque sRGB
        // surface; only failing theme pairings receive an explicit override.
        return contrastRatio(bg, 0) >= contrastRatio(bg, 1) ? '#000000' : '#ffffff';
    }
    const filledQueue = [];
    function correctFilledAction(el) {
        if (el && el.isConnected && !filledQueue.includes(el)) filledQueue.push(el);
    }
    const refreshFilledActionContrast = () => {
        root.querySelectorAll(filledActionSelector).forEach(correctFilledAction);
        flushMotionWork();
    };
    function refreshTrackTheme() {
        // ThemePicker updates the same React buttons in place. The active ink fill
        // must follow its new inline token even if the selected index did not change.
        root.querySelectorAll(trackSelector).forEach(group => {
            const state = selectionTracks.get(group);
            const chosen = group.querySelector('button[aria-selected="true"],button[aria-pressed="true"]');
            const fill = chosen ? (group.matches('.wpb-tabbar') ? navSurface(chosen) : selectedSurface(group, chosen)) : null;
            if (state && fill && fill !== 'transparent' && fill !== state.fill) {
                state.fill = fill;
                group.style.setProperty('--pi-m3-track-fill', fill);
            }
        });
    }
    const themeSelection = e => {
        if (e.target.closest?.('[data-theme-option]'))
            requestAnimationFrame(() => {
                refreshTrackTheme();
                refreshFilledActionContrast();
            });
    };
    function reference(el, initial = false) {
        const key = el.getAttribute('data-motion-key'), before = referenceKeys.get(el); referenceKeys.set(el, key);
        if (initial || before === undefined || before === key) return;
        el.dataset.piSurface = '1';
        const moving = active.has(states.get(el)?.get('--pi-surface-y'));
        spring(el, '--pi-surface-y', 0, { restart: moving ? undefined : key === 'last' ? 5 : -5, write: pixels(el, '--pi-surface-y'), damping: 1, stiffness: 900 });
        setMotionValue(el, '--pi-surface-opacity', 1, v => el.style.setProperty('--pi-surface-opacity', String(v)));
    }
    function toggle(el, initial = false) {
        const thumb = el.firstElementChild;
        if (!thumb) return;
        const on = el.getAttribute('aria-checked') === 'true';
        const travel = Math.max(0, el.clientWidth - thumb.clientWidth - 2 * (parseFloat(getComputedStyle(thumb).left) || 3));
        thumb.dataset.piThumb = '1';
        spring(thumb, '--pi-switch-x', on ? travel : 0, { from: initial ? on ? travel : 0 : on ? 0 : travel,
            write: pixels(thumb, '--pi-switch-x'), stiffness: 850, damping: .9 });
    }
    function option(el) {
        if (el.closest(groupSelector) || el.matches('.wpb-set-complete,[role="switch"]')) return;
        control(el); el.dataset.piChoice = el.getAttribute('aria-pressed') === 'true' ? 'selected' : 'unselected'; shape(el);
    }
    const enteredWizard = new WeakSet();
    function wizardStep(el, initial = false) {
        if (enteredWizard.has(el)) return;
        enteredWizard.add(el);
        if (initial || reduced()) return;
        // A keyed fieldset is mounted for each real step; animate the entire
        // authored step once. No control is cloned or delayed.
        el.dataset.piStepEnter = '1';
    }
    function scan(node, initial = false) {
        if (node.nodeType !== 1 || !root.contains(node)) return;
        // The observer delivers many isolated buttons/labels during React
        // updates. Leaf nodes have no descendants: skip twelve subtree
        // selector queries while keeping self-matches and branch scans intact.
        const descend = node.firstElementChild !== null;
        const each = (selector, fn) => {
            if (node.matches(selector)) fn(node, initial);
            if (descend) node.querySelectorAll(selector).forEach(el => fn(el, initial));
        };
        each(surfaceSelector, enterSurface);
        each('[data-view-frame]', stagePage);
        each('.wpb-exercise-detail', stageExerciseDetail);
        each('.wpb-wizard-step', wizardStep);
        each(disclosureSelector, disclosure);
        each(groupSelector, selection);
        each(filledActionSelector, correctFilledAction);
        each('.wpb-toggle[aria-checked]', toggle);
        each('.wpb-context-menu', positionContextMenu);
        each('button[aria-pressed]:not(.wpb-set-complete)', option);
        each('[data-pi-reference]', reference);
        each('.wpb-backdrop', el => {
            if (el.dataset.piBackdrop || el.closest('.wpb-closing')) return;
            el.dataset.piBackdrop = '1';
            spring(el, '--pi-backdrop-opacity', 1, { from: initial ? 1 : 0, damping: 1, stiffness: 1200, precision: .001 });
        });
    }
    scan(root, true);
    flushMotionWork();
    const observer = new MutationObserver(records => {
        const groups = new Set(), disclosures = new Set();
        records.forEach(record => {
            if (record.type === 'childList') {
                record.addedNodes.forEach(node => scan(node));
                // Skip moved nodes that still belong to the same root after
                // React's batch; only truly detached groups are unobserved.
                if (trackResize && observedTracks.size) {
                    const release = group => {
                        if (!root.contains(group) && observedTracks.delete(group)) {
                            pendingTracks.delete(group);
                            trackResize.unobserve(group);
                        }
                    };
                    record.removedNodes.forEach(node => {
                        if (node.nodeType !== 1) return;
                        if (node.matches(trackSelector)) release(node);
                        if (node.firstElementChild)
                            node.querySelectorAll(trackSelector).forEach(release);
                    });
                }
                const host = record.target.nodeType === 1 ? record.target.closest(disclosureSelector) : null;
                if (host) disclosures.add(host);
                const detail = record.target.nodeType === 1 ? record.target.closest('.wpb-exercise-detail') : null;
                if (detail) stageExerciseDetail(detail);
            } else {
                const el = record.target;
                if (record.attributeName === 'data-motion-key') { if (el.matches('[data-pi-reference]')) reference(el); else enterSurface(el); }
                if (record.attributeName === 'data-view-frame') { enterSurface(el); stagePage(el); }
                if (record.attributeName === 'aria-checked' && el.matches('.wpb-toggle')) toggle(el);
                if (record.attributeName === 'aria-pressed' && el.matches('button')) option(el);
                if (record.attributeName === 'aria-expanded' || record.attributeName === 'open') {
                    const host = el.closest(disclosureSelector);
                    if (host) disclosures.add(host);
                }
                const group = el.closest(groupSelector); if (group) groups.add(group);
            }
        });
        groups.forEach(group => selection(group));
        flushMotionWork();
        disclosures.forEach(el => disclosure(el));
        returnLibraryFocusAfterExit();
    });
    observer.observe(root, { subtree: true, childList: true, attributes: true,
        attributeFilter: ['data-view-frame','data-motion-key','aria-pressed','aria-selected','aria-current','aria-checked','aria-expanded','open'] });
    const settleAll = () => {
        [...pressed.keys()].forEach(release);
        [...active].filter(state => root.contains(state.el)).forEach(settle);
        clearInk();
    };
    const visibility = () => { if (document.visibilityState === 'hidden') settleAll(); };
    const preference = () => { if (media.matches) settleAll(); };
    root.addEventListener('animationend', inkEnd);
    root.addEventListener('pointerdown', down, { passive: true });
    document.addEventListener('pointerup', up, { passive: true });
    document.addEventListener('pointercancel', up, { passive: true });
    document.addEventListener('pointermove', move, { passive: true });
    root.addEventListener('click', rememberConnectedOrigin, true);
    root.addEventListener('click', rememberLibraryReturn, true);
    root.addEventListener('click', themeSelection);
    root.addEventListener('keydown', keydown); document.addEventListener('keyup', keyup);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('blur', settleAll);
    root.addEventListener('scroll', positionOpenMenus, true);
    window.addEventListener('resize', positionOpenMenus);
    globalThis.visualViewport?.addEventListener('scroll', positionOpenMenus);
    globalThis.visualViewport?.addEventListener('resize', positionOpenMenus);
    media?.addEventListener('change', preference);
    return () => {
        observer.disconnect(); trackResize?.disconnect(); observedTracks.clear();
        if (trackFrame) cancelAnimationFrame(trackFrame);
        trackFrame = 0; pendingTracks.clear();
        settleAll(); delete root.dataset.piMotion;
        lastPrimaryRoute = -1;
        lastPrimaryChangeAt = -Infinity;
        connectedSource = null;
        detailOrigin = null;
        root.removeEventListener('animationend', inkEnd);
        root.removeEventListener('pointerdown', down); document.removeEventListener('pointerup', up);
        document.removeEventListener('pointercancel', up); document.removeEventListener('pointermove', move);
        root.removeEventListener('click', rememberConnectedOrigin, true);
        root.removeEventListener('click', rememberLibraryReturn, true);
        libraryReturnFocus = null;
        root.removeEventListener('click', themeSelection);
        root.removeEventListener('keydown', keydown); document.removeEventListener('keyup', keyup);
        document.removeEventListener('visibilitychange', visibility);
        window.removeEventListener('blur', settleAll);
        root.removeEventListener('scroll', positionOpenMenus, true);
        window.removeEventListener('resize', positionOpenMenus);
        globalThis.visualViewport?.removeEventListener('scroll', positionOpenMenus);
        globalThis.visualViewport?.removeEventListener('resize', positionOpenMenus);
        media?.removeEventListener('change', preference);
    };
}
