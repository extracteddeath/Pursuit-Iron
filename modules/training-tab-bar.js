// Canonical original Pursuit Iron navigation, extracted without changing its DOM or semantics.
// No training authority, persistence or engine imports belong in this presentation component.
import {jsx as _jsx,jsxs as _jsxs} from 'react/jsx-runtime';
import {useRef,useLayoutEffect} from 'react';
import {Home as HomeIcon,Calendar,TrendingUp,Dumbbell,User} from 'lucide-react';
import {UiClickable} from './ui-primitives.js';
export function TabBar({ view, onNav, disabled = false }) {
    const railRef = useRef(null);
    // A fixed 72px offset let the minimized workout dock cover the first 50px
    // of the responsive bottom navigation. The nav can exceed 120px at phone
    // widths and enlarged text. Measure its real block extent instead; in rail
    // mode the dock stays at the ordinary bottom inset.
    useLayoutEffect(() => {
        const rail = railRef.current;
        const host = rail?.closest('.wpb');
        if (!rail || !host) return;
        const measure = () => {
            const bounds = rail.getBoundingClientRect();
            const verticalRail = getComputedStyle(rail).flexDirection === 'column' &&
                getComputedStyle(rail).display.includes('flex');
            const occupied = verticalRail ? 4 :
                Math.max(0, Math.ceil(host.getBoundingClientRect().bottom - bounds.top));
            const value = occupied + 'px';
            if (host.style.getPropertyValue('--pi-nav-dock-clearance') !== value)
                host.style.setProperty('--pi-nav-dock-clearance', value);
        };
        measure();
        const observer = typeof ResizeObserver === 'function' ?
            new ResizeObserver(measure) : null;
        observer?.observe(rail);
        observer?.observe(host);
        window.addEventListener('resize', measure, { passive: true });
        window.visualViewport?.addEventListener('resize', measure, { passive: true });
        return () => {
            observer?.disconnect();
            window.removeEventListener('resize', measure);
            window.visualViewport?.removeEventListener('resize', measure);
            host.style.removeProperty('--pi-nav-dock-clearance');
        };
    }, []);
    /* B1080: five destinations by moment of use (feature map). Settings is no longer a tab; it is a
       screen inside You, so the You tab stays selected while it is open. */
    const tabs = [["home", "Today", HomeIcon], ["plan", "Plan", Calendar], ["progress", "Progress", TrendingUp], ["library", "Exercises", Dumbbell], ["profile", "You", User]];
    const current = view === "settings" ? "profile" : view;
    return _jsx("div", { ref: railRef, className: "wpb-tabbar", role: "navigation", "aria-label": "Primary", children: tabs.map(([id, label, Icon]) =>
        _jsxs(UiClickable, { className: "wpb-tab", disabled, onClick: () => onNav(id), "aria-label": label,
            "data-tab": id, "aria-current": current === id ? "page" : undefined, children: [
                _jsx(Icon, { size: 21, strokeWidth: current === id ? 2.6 : 2, "aria-hidden": true }),
                _jsx("span", { className: "wpb-tab-label-full", children: label })
            ] }, id)) });
}
