/** Measured staging limits: decrease only after a verified owner cleanup.
 * The B1011 family is isolated after original B1009/B1010 budgets. No new !important debt.
 */
export const uiStyleBudget=Object.freeze({
  // B1079: Compose M3E foundation (round buttons, tonal cards, pill groups) retired
  // superseded outlines; total measured after the rewrite pass.
  // B1080: feature-map navigation (Settings inside You, Exercises tab) reuses the grouped-list
  // owner and adds only selectors: +295.
  cssCharacters:661325,
  // Monotonic priority debt ceiling: reductions are welcome, additions are not.
  cssPriorityDeclarations:1575,
  appInlineObjects:793,
  settingsInlineObjects:6,
  b1011CssCharacters:8577,
  b1012CssCharacters:4715,
  b1026CssCharacters:3836,
  b1027CssCharacters:3513,
  b1028CssCharacters:24659,
  b1078CssCharacters:2562
});
