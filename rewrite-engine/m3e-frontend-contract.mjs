// Cross-platform route/feature coverage. OPEN is intentional until integrated acceptance.
// This is not a new training authority, nor an alternate route implementation.
export const ROOT_DESTINATIONS=Object.freeze(['today','plan','progress','exercises','profile']);
export const ROUTE_CONTRACTS=Object.freeze([
  {
    "id": "onboarding",
    "title": "Setup and activation",
    "features": [
      "F01",
      "F04",
      "F14",
      "F16",
      "F21",
      "F22"
    ],
    "commands": [
      "reviewCreatePlan",
      "readGymDashboard",
      "reviewGymChange",
      "acceptGymChange",
      "reviewRestore",
      "acceptRestore"
    ],
    "purpose": "New vs restore vs compatible automatic upgrade; clear permissions, equipment, experience, goal and next action.",
    "status": "open"
  },
  {
    "id": "today",
    "title": "Today",
    "features": [
      "F04",
      "F08",
      "F10",
      "F12",
      "F15",
      "F17",
      "F18"
    ],
    "commands": [
      "read",
      "reviewStart",
      "acceptStart",
      "reviewClock"
    ],
    "purpose": "Next executable session, resume takes precedence, Game Plan, weekly strip, readiness, short session and calendar exception.",
    "status": "open"
  },
  {
    "id": "plan",
    "title": "Plan",
    "features": [
      "F01",
      "F02",
      "F03",
      "F04",
      "F15",
      "F17",
      "F19"
    ],
    "commands": [
      "read",
      "comparePlan",
      "reviewPlanSettings",
      "acceptPlanSettings",
      "undoPlanSettings"
    ],
    "purpose": "Selected cycle/block/week; calendar, schedule and direct/credited dose, session detail; no duplicated editor.",
    "status": "open"
  },
  {
    "id": "program",
    "title": "Program and cycle editor",
    "features": [
      "F01",
      "F02",
      "F03",
      "F05",
      "F09",
      "F13",
      "F15",
      "F19"
    ],
    "commands": [
      "reviewCreatePlan",
      "reviewPlanSettings",
      "reviewReconstruction",
      "comparePlan",
      "acceptPlanSettings",
      "undoPlanSettings"
    ],
    "purpose": "Block comparison, exercise order, exact sets/reps/RIR/rest, retain manual ownership, review changes and undo.",
    "status": "open"
  },
  {
    "id": "builder",
    "title": "Program/cycle creation",
    "features": [
      "F01",
      "F02",
      "F03",
      "F04",
      "F05",
      "F09",
      "F13",
      "F14",
      "F15",
      "F19"
    ],
    "commands": [
      "reviewCreatePlan",
      "acceptPlanSettings"
    ],
    "purpose": "Distinct Fixed program, fixed cycle and Auto Coach entry; guided and advanced choices, review dose/time and constraints.",
    "status": "open"
  },
  {
    "id": "auto-coach",
    "title": "Auto Coach",
    "features": [
      "F01",
      "F02",
      "F03",
      "F04",
      "F07",
      "F09",
      "F10",
      "F11",
      "F12",
      "F15",
      "F19"
    ],
    "commands": [
      "reviewNextBlock",
      "reviewPlanSettings",
      "reviewVolumeExperiment",
      "reviewVolumeChange",
      "acceptPlanSettings",
      "undoPlanSettings"
    ],
    "purpose": "Permissions, continuous lifecycle, queued preferences, explicit renewal, recovery and bounded evidence reviews.",
    "status": "open"
  },
  {
    "id": "workout",
    "title": "Workout execution",
    "features": [
      "F05",
      "F06",
      "F08",
      "F09",
      "F10",
      "F13",
      "F14",
      "F15",
      "F16",
      "F18"
    ],
    "commands": [
      "read",
      "reviewStart",
      "acceptStart",
      "event",
      "reviewClock",
      "adjustRest",
      "recoverClock",
      "acknowledgeRestAlert",
      "readWorkoutEquipment",
      "reviewWorkoutEquipment",
      "acceptWorkoutEquipment",
      "readWorkoutNotes",
      "saveWorkoutNote",
      "reviewWorkoutAdvice",
      "acceptWorkoutAdvice"
    ],
    "purpose": "Set grid, Focus, warmups, pairs, extensions, actuals, timers, short sessions, notes, equipment, safe leave and finish.",
    "status": "open"
  },
  {
    "id": "completion",
    "title": "Completion",
    "features": [
      "F06",
      "F07",
      "F10",
      "F11",
      "F12",
      "F16",
      "F17",
      "F18"
    ],
    "commands": [
      "event",
      "readPerformanceDashboard",
      "readWorkoutNotes",
      "saveWorkoutFeedback"
    ],
    "purpose": "Actual totals and independent PRs, feedback optional, durable receipt and return.",
    "status": "open"
  },
  {
    "id": "progress",
    "title": "Progress overview and charts",
    "features": [
      "F02",
      "F06",
      "F07",
      "F11",
      "F12",
      "F16",
      "F17"
    ],
    "commands": [
      "readPerformanceDashboard",
      "readVolumeExperiment",
      "readStrengthDashboard",
      "readProfileDashboard"
    ],
    "purpose": "Overview, History, Lifts, Volume, Body; actual vs planned, explicit missing data and comparable scope.",
    "status": "open"
  },
  {
    "id": "history",
    "title": "History and session detail",
    "features": [
      "F06",
      "F07",
      "F14",
      "F16",
      "F17"
    ],
    "commands": [
      "readHistory",
      "reviewHistoryCorrection",
      "acceptHistoryCorrection",
      "readWorkoutNotes",
      "saveWorkoutNote",
      "saveWorkoutFeedback"
    ],
    "purpose": "Calendar, filters, details, actual set edits and archive coverage, verified replay.",
    "status": "open"
  },
  {
    "id": "exercises",
    "title": "Exercises and detail",
    "features": [
      "F05",
      "F06",
      "F07",
      "F09",
      "F13",
      "F14",
      "F16",
      "F17",
      "F18"
    ],
    "commands": [
      "readExerciseAlternatives",
      "reviewSavedExerciseSwap",
      "readPerformanceDashboard",
      "readWorkoutNotes"
    ],
    "purpose": "Canonical catalog, search/filter/recent/favorite/custom disposition, detail, muscles, variants, figures, history, swap and tools.",
    "status": "open"
  },
  {
    "id": "profile",
    "title": "You / profile",
    "features": [
      "F06",
      "F16",
      "F17",
      "F21"
    ],
    "commands": [
      "readProfileDashboard",
      "reviewProfileChange",
      "acceptProfileChange",
      "readStrengthDashboard"
    ],
    "purpose": "Identity, strength standards, club, body details, level, achievements, share and history coverage.",
    "status": "open"
  },
  {
    "id": "settings",
    "title": "Settings",
    "features": [
      "F03",
      "F04",
      "F05",
      "F08",
      "F14",
      "F15",
      "F16",
      "F20",
      "F21",
      "F22"
    ],
    "commands": [
      "read",
      "reviewPlanSettings",
      "acceptPlanSettings"
    ],
    "purpose": "Grouped training, workout, preferences, scheduling, appearance, reminders, engine management, diagnostics, backup and About.",
    "status": "open"
  },
  {
    "id": "gyms",
    "title": "Gym and inventory",
    "features": [
      "F05",
      "F13",
      "F14",
      "F16",
      "F22"
    ],
    "commands": [
      "readGymDashboard",
      "reviewGymChange",
      "acceptGymChange",
      "reviewPlateCalculator"
    ],
    "purpose": "Default gym, variants, exact stock, attachment, units, bar/smith weight, increment and manual/deferred inventory.",
    "status": "open"
  },
  {
    "id": "recovery",
    "title": "Injury and recovery",
    "features": [
      "F10",
      "F11",
      "F12",
      "F13",
      "F18"
    ],
    "commands": [
      "readInjuryDashboard",
      "reviewInjuryChange",
      "acceptInjuryChange",
      "reviewInjuryWorkoutChange",
      "acceptInjuryWorkoutChange"
    ],
    "purpose": "Report/edit/resolve/reopen; reviewed remaining-work modifications; explain protective constraints.",
    "status": "open"
  },
  {
    "id": "data",
    "title": "Data and sharing",
    "features": [
      "F03",
      "F06",
      "F16",
      "F22"
    ],
    "commands": [
      "exportBackup",
      "reviewRestore",
      "acceptRestore",
      "exportProgramShare",
      "reviewProgramShare",
      "acceptPlanSettings"
    ],
    "purpose": "Encrypted local backup, restore safety checkpoint, import/share, migration, archive and export.",
    "status": "open"
  },
  {
    "id": "engine",
    "title": "Engine management",
    "features": [
      "F03",
      "F04",
      "F16",
      "F20",
      "F21",
      "F22"
    ],
    "commands": [
      "read",
      "reviewReconstruction",
      "acceptPlanSettings",
      "undoPlanSettings"
    ],
    "purpose": "Stable/experimental channels, compatible preferences, reviewed trials/rollback and no silent fallback.",
    "status": "open"
  },
  {
    "id": "utilities",
    "title": "Utilities and global search",
    "features": [
      "F14",
      "F17",
      "F18",
      "F20",
      "F22"
    ],
    "commands": [
      "readGymDashboard",
      "reviewPlateCalculator"
    ],
    "purpose": "Plate, 1RM/RIR calculator, context search, reminders and offline help; no invented stock or training evidence.",
    "status": "open"
  }
].map(r=>Object.freeze({...r,features:Object.freeze(r.features),commands:Object.freeze(r.commands)})));
export const COMPONENT_OWNERS=Object.freeze({
  theme:'modules/presentation-theme.js',tokens:'modules/m3e-foundation.js',
  actions:'modules/ui-primitives.js:UiAction/UiIconAction/UiClickable',
  selection:'modules/ui-primitives.js:UiChoice/UiSegmented/UiAssistChip',
  fields:'modules/ui-primitives.js:UiField/UiSearchField',
  surfaces:'modules/ui-primitives.js:UiCard/UiSection/UiListItem',
  headers:'modules/ui-primitives.js:UiRootHeader/UiHeader/UiSectionTitle',
  sheets:'modules/ui-sheet.js:UiSheet',motion:'modules/ui-motion.js',
  indicators:'modules/ui-primitives.js:UiWavyProgress/UiWavyRing',
  feedback:'modules/ui-primitives.js:UiStatus/UiBanner',
  setTable:'modules/original-workout-set-table.js',
  exerciseRail:'modules/workout-exercise-rail.js',
  controller:'rewrite-engine/browser-training-screen.mjs:createTrainingScreenSession'
});
export const RELEASE_GATES=Object.freeze(['feature-crosswalk','authority-graph','atomic-data-and-migration','programming-quality','complete-browser-journeys','mobile-accessibility','responsive-theme-motion','offline-cold-recovery','target-device-performance','isolated-https-upgrade','explicit-publication-approval']);
