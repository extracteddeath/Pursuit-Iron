/** Measured staging limits: decrease only after a verified owner cleanup.
 * The B1011 family is isolated after original B1009/B1010 budgets. No new !important debt.
 */
export const uiStyleBudget=Object.freeze({
  // B1079: Compose M3E foundation (round buttons, tonal cards, pill groups) retired
  // superseded outlines; total measured after the rewrite pass.
  // B1080: feature-map navigation adds selectors only (+295); retiring the four Plan pane tabs
  // (Plan is one scroll) removes their owner and priority overrides.
  // B1091: native Today/Plan/Progress overview/You/Exercises tools, settings pages; dead owners retired.
  // B1093: repaired search/cycle controls and stable header; condensed historical comments.
  // B1094: retired unused phase panel and metrics selectors after moving phase guidance.
  // Combined polish + cycle redesign; measured merged source, no new priority debt.
  // B1113: Plan exercise names wrap instead of truncating (+8, no new priority debt).
  cssCharacters:674831,
  // Monotonic priority debt ceiling: reductions are welcome, additions are not.
  cssPriorityDeclarations:1466, // B1097: retired Library search and achievement-sheet !important rules (shared search bar, UiSheet)
  // B1091: native Today/Plan/You/Progress surfaces are CSS-owned (-74 inline objects).
  appInlineObjects:718,
  settingsInlineObjects:6,
  b1011CssCharacters:8577,
  b1012CssCharacters:4715,
  b1026CssCharacters:3836,
  b1027CssCharacters:3513,
  b1028CssCharacters:24659,
  b1078CssCharacters:2562
});
