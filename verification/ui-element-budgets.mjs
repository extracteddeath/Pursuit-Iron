/** Initial measured B1024 audit ceilings. These are review candidates,
 * not defects; ratchet lower after verified shared-owner consolidation.
 * The audit spans all JSX modules, not only inline styles or the Home screen.
 */
export const uiElementBudget=Object.freeze({
 rawInteractive:497,
 rawSurfaceCandidates:82, // B1091: native screens use shared cards; non-surface names no longer read as cards
 minSharedComponents:235
});
