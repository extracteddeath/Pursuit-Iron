# Pursuit Iron — external prototype adoption contract

## Source and authority
User-supplied “Pursuit Iron rewrite — UI prototype-project.zip”, including the exported artboards and `ds/pursuit-iron-expressive/tokens.json` (Pursuit Iron Expressive v1, Main.dc.html version 20). Reference, not runtime dependency. The user prefers the current web app theme colors and permits selective use of the prototype colors or grading when useful. This supersedes any inference that the prototype should replace the palette system. Do not publish the supplied ZIP, editor runtime, or complete third-party artboards to the public repository; retain this implementation contract as the portable reference.

## Color and component contract
- Existing theme keys, saved selection, defaults, primary hue, base palette and contrast derivation remain authoritative. No forced migration to Ember/Teal/Violet; do not confuse prototype Ember with existing Pursuit Ember.
- Map the prototype's primary, primary-container, secondary-container, tertiary-container and ordered surfaces to the existing `m3eColorRoles` output. Primary is for a task's main action; primary-container is for the selected/current focal region; secondary-container for quiet selections; tertiary for distinctly meaningful information; surface-container levels communicate grouping rather than arbitrary card decoration. Error/warning retain their existing semantic roles. Do not use raw prototype hexes in components. Any future added palette must be optional, contrast-tested and non-destructive.
- Borrow the reference's 2px grouped-row seams, 8–16px internal rhythm, 16px phone gutters, differentiated selected shape, deliberate 24–32px hero/sheet shapes, tabular numerals and strong display/section hierarchy. Existing shared scale and 48px minimum remain authoritative; do not globally increase density in the logger or overshoot current accessible motion. Roboto Flex is a reference typography direction, not an authorization for new network-only fonts. Use local fallbacks and preserve offline/reduced-motion behavior.
- Maintain current palette tests and independently inspect all four viewport widths and both base families. No visual acceptance from the prototype itself.

## Screen task ownership (reference -> implementation)
| Source | Adopt | Retain / refuse |
|---|---|---|
| Main, TodayTablet | single next workout action; concise readiness/progression explanation; contextual coach decision | exact review/issuance authority; no invented guidance |
| Plan, Session, PlanTablet | schedule first; selected day detail, explicit Program route; list-detail layout | strict/flexible order, actual week and session identity |
| Program | unified block/day/exercise editor, contextual edits and undo, active block summary | actual scoped consent, saved manual prescriptions, engine-protected edits |
| Coach | phase progression, actionable next decision, evidence after summary | real permissions, consent and readiness; no canned proposals |
| Builder | one focused task per stage, explanatory choices, compact step indicator, consistent footer | all actual modes, splits, constraints, advanced lift/phase prescriptions, draft retention and refusal routes |
| Review | concise before/after visual dose, retained selections, clear approval | exact dose/credit distinction, no false PRs, explicit approval/revocation and source details |
| Progress, ProgressTablet, StrengthStandards | readable real trends, metric context, evidence and comparison | exact comparable scopes, missing actuals not zero, verified history |
| Workout, WorkoutTablet | contextual coaching, clear target/last state, persistent lineup on expanded view | existing flat full-width rows, reorder, labeled tools, inline plate calculator, RIR, timer, wake lock, no overlays over entry |
| Exercises, Search, Tools, Settings, You, Gyms, Data, Injuries, Reminders, Onboarding | consistent task-first navigation, progressive disclosure, grouped lists, adaptive workspace | actual feature reachability, stock and data authority, offline guarantees |

Expanded layout: meaningful list/detail or independent task/evidence panes only when space permits; do not simply stretch the reference's fixed 390/1280px artboards. Verify 320/393/840/1280, landscape and keyboard reachability. No simulated prototype engine, fake charts or substituted data. No feature removal. Production 1111, frozen PR1334, personal data, original logger efficiency and prior acceptance remain protected.

## First implementation
Current block is the visual focal point with primary-container and selected shape, completed/upcoming rows subordinate; same block/week navigation and progress. Direct-volume chart renders planned vs actual canonical block-average milli-sets on a common scale, with no bar and explicit unavailable text for absent actuals. Exact planned/credited/actual tables remain accessible through disclosure. The existing palette projection and theme source remain byte-identical. Test both read-only authoritative comparison and pristine untrained actual refusal; inspect latest actual screenshots before sign-off.
