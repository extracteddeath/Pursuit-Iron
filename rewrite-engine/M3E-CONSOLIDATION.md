# Whole-app Material 3 Expressive consolidation

Status: **started after supported substantive engine implementation closure**. This is a separate, mandatory release gate. Existing approved scope, explicit refusals and deferred features are unchanged. Do not treat a successful isolated engine journey as a whole-app design signoff.

## Ownership and constraints

The existing presentation system remains authoritative. Extend `modules/m3e-foundation.js` (semantic palette projection, typography, spacing, shapes, touch targets, window classes), `modules/presentation-theme.js` (saved palette and non-neon Graphite default), `modules/ui-primitives.js` (native semantic controls, cards and review bodies), `modules/ui-motion.js` (spring ownership and reduced motion), `modules/ui-layout.js` (notice geometry), `modules/original-app-frame.js` (installed shell and shared focus behavior), `app.css` (incumbent/shared component paint) and `modules/rewrite-training.css` (rewrite layout). Avoid a competing token system or prototype routes. Do not copy an existing component merely to change its skin.

The original logger is a documented density exception: one exercise at a time, complete lineup/reorder, full-width flat set rows, stable five-column tracks, compact numeric fields and steppers, visible RIR and previous effort, labeled tools, inline actual-weight plate calculator, warmups/history, Previous/Next, timer and wake lock. Preserve accessibility and direct interactions. Do not turn set rows into cards, hide tools, replace the working session state machine or alter stored prescriptions.

Presentation changes must not change CAS, consent fingerprints, training authority, timing semantics, exact equipment or personal identity, progression, backup/restore, or recorded actuals. Do not deploy, update frozen PR1334 or change production 1111. Native Kotlin stage, experimental channels and bespoke finisher remain separate/deferred.

## Route-by-route coverage register

| Mounted destination / flow | Existing owners and preserved behavior | Consolidation deliverable | Current status |
|---|---|---|---|
| Today/Home | RewriteTodayHero, week/calendar projection, GamePlan, shared shell, current selection and Start/Resume authority | Hero hierarchy, consistent review/equipment/empty/resume controls, exact short-session summary and responsive start preview | Shared review body wired; rest pending |
| Plan / Program / cycle | UiRootHeader, program directory, split/block/week navigation, saved prescriptions, reconstruction and pair editors | Consistent navigation, cards/list density, week selector, reviewed dose/order/rest/method and exact scope; no duplicate Plan/Program authority | Shared settings review wired; rest pending |
| Builder / gallery / import | Existing construction form, twelve audited editable starters, shared import | Reconcile grouped controls and stage navigation, review hierarchy, selectable and refused states; preserve all choices and authoring | Pending |
| Coach / Endless | Existing Coach workspace and review consent | Consistent next-block and phase/recovery review, quantitative dose hierarchy, accessible evidence disclosures and undo | Shared settings review wired; full Coach polish pending |
| Scheduled workout / Freestyle | Original logger, full-width sets, session runtime, original tab/dock and wake lock | Preserve density; improve visual consistency, prevent real sticky-title overlaps, retain compact labeled tools, actual RIR/plate/history/timers and responsive keyboard | Freestyle/equipment/setup review wired; logger untouched |
| Exercises / exercise detail | Existing catalog, filters, favorites, goals, custom definitions, fifteen exact illustrations | Shared list rows, filter/chip states, detail/figure controls, exact identity and setup labels, reduced motion | Pending |
| Gyms / equipment / setup | Registry and variant editor, setup controls, exact stock | Shared fields/selectors, list sections, action hierarchy, review visibility and explicit zero stock | Gym/setup review wired; rest pending |
| Progress / History / Lifts / Volume / Body / Strength | Existing tabs and exact receipt-backed dashboards | Consistent chart/metric labels, date and filter states, history row spacing and correction review; preserve actual versus issued distinction | History correction/profile review wired; rest pending |
| You / Settings / profile / injury | Existing ten-section directory, exact settings navigation, workout/preferences/recovery journal | Shared list and settings row anatomy, grouped controls, loading/error/empty states, profile and injury clarity | Profile/injury reviews wired; rest pending |
| Migration / backup / restore / support | Existing transfer screen, encrypted restore, local diagnostics, historical changelog | Consistent review hierarchy, readable impact disclosures, explicit destructive consent, focus and safe-area behavior | Restore review wired; rest pending |
| Utilities / dialogs / sheets | Existing primitive and motion owners, plate/strength calculators, calendar export and native-style overlays | Consolidate component variants, keyboard focus, reduced motion, accessible close/actions, no overlap | Pending |

## First implementation slice

Commits a97f960, 22f07bf, bc8de7a: `UiReviewBody` is a native div with forwarded ref, existing attributes, caller-owned children and no training decision logic. Twelve existing inline review surfaces use it. Shared M3E typography, gap, full-width 48px direct actions, short-session summary and explicit omitted-row treatment live in the existing rewrite layout stylesheet. No change to labels, review fingerprints, event handlers or original logger. First mounted repeat on 22f07bf (49013916057/job 150759433851) passed both exact 23-field alternating-method records before CSS was added. Do not claim CSS or whole-app acceptance from that run.

Commits 62a1128 / 7cecbcf: extend the existing mounted alternating-method journey rather than adding a duplicate suite. Check actual pair, prescription and start review bodies at 320/393/840/1280 widths, Graphite and Mint direction fixtures, direct primary/cancel touch sizes, horizontal containment and reachability. Capture real review images and preserve existing functional assertions. This is a candidate acceptance probe, not proof until CI succeeds; desktop-width emulation is not physical Android or desktop hardware validation.

## Review hierarchy and canonical names — continuation

aacab0d consolidates the four existing week-local prescription/rest/order/pair comparison variants within UiReviewBody: one token-owned comparison group per changed week, readable label typography, bounded wrapping, shared semantic surface colors, emphasized retained-authority disclosures and forced-colors support. Direct action width/height uses the existing 48px minimum with wrapping, not a separate control owner. The original logger is untouched; no data, event or consent change. This is a candidate pending actual responsive mounted acceptance.

b3c782a corrects the shortened-session summary to use the same canonical exercise names as the full start preview (observed baseline "Db Curl" versus "Dumbbell Curl"), retaining exact personal snapshot naming. 20b8d31 adds a strict public-text check to the existing actual mounted shortened-bodyweight journey, without changing the prior 15-field runtime acceptance. Dedicated 49014561387 queued. Do not claim current CSS/name changes visually accepted before actual successful exact-head inspection.

## Mandatory completion conditions

- Every route above mapped to existing shared component owners, duplicates resolved or documented as a purposeful exception, no competing design system.
- All review and disclosure routes retain exact consent and history authority. Test state and navigation boundaries, error/refusal/empty/loading states, focus, keyboard, reduced-motion and explicit undo.
- Mounted light/dark and existing palette checks at 320, 393, 840 and desktop; 48px hit targets or documented original compact logger exceptions; text contrast, no horizontal clipping, safe-area and vertical reachability, no sticky-header overlap. Review actual screenshots independently, preserve prior accepted hashes.
- Compare original logger and rewrite at 320/393/840, including actual training and timer. Preserve one-exercise canvas, direct tool labels, full-width rows, quick reorder and inline calculator. Address clipping in actual mounted screen before claiming a fix; a scrolled screenshot alone is not proof of a sticky-header bug.
- Regression of engine journeys and installed/offline checks; performance and physical-device/personal-copy migration acceptance remain separate release gates. Do not mark M3E complete from the first shared review slice.

