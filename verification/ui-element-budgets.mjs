/** Initial measured B1024 audit ceilings. These are review candidates,
 * not defects; ratchet lower after verified shared-owner consolidation.
 * The audit spans all JSX modules, not only inline styles or the Home screen.
 */
export const uiElementBudget=Object.freeze({
 rawInteractive:5, // B1097: only the shared primitives (UiSummary, UiChoice, UiAssistChip, UiSheetClose, UiSearchField) own native controls
 rawSurfaceCandidates:29, // B1092: remaining names are parts inside shared owners (InfoCard, action tiles, share card)
 minSharedComponents:900
});
