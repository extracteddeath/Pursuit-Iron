// User-facing release history. App renders this catalog; it does not maintain a second copy.
import { Accessibility, Activity, AlertTriangle, Award, Ban, BarChart3, Brain, Calendar, Check, CheckCircle2, Clock, Dumbbell, Flame, GripVertical, HardDrive, HelpCircle, Home as HomeIcon, Info, Layers, Library, Maximize2, Medal, Milestone, Minus, Palette, Play, Plus, PlusCircle, RefreshCw, Repeat, Save, Search, Settings2, Share2, Shield, Smartphone, Sparkles, Target, Timer, Trash2, TrendingUp, Trophy, Undo2, Wand2, Zap } from 'lucide-react';

export const CHANGELOG = [
    { version: "4.0.0", build: "1092", items: [
        "Five tabs, one place for everything: Today, Plan, Progress, Exercises and You. Each settings group in You opens its own page.",
        "Today shows the week at a glance and the session's size and muscles; Plan lists each session as a card, and the next one shows its exercises.",
        "Progress opens on an overview: your last 7 days, four weeks of consistency, your main lift's trend and your latest records.",
        "Search from the top of any tab. Not today? Skip the next session from Today; it counts as passed for the week.",
        "Exercises has Plates, 1RM and RIR load tools, and the workout's rest timer no longer sits on the Next button."
    ] },
    { version: "4.0.0", build: "1027", items: [
        "Buttons filled with your theme colour (Finish workout, Add exercise, the warm-up button and dialog confirms) now use readable dark-on-accent text.",
        "Progress tabs and other segmented controls no longer split words across lines.",
        "Home has a bolder Up next card, even shortcut tiles, and saved routines live in Freestyle instead of the program list.",
        "Library exercises are colour-coded by push, pull, legs and core."
    ] },
    { version: "4.0.0", build: "1026", items: [
        "Home opens with your week: Monday to Sunday at a glance, scheduled days marked, and a weekly streak.",
        "The Last 7 days card compares sessions with your plan and shows time trained, your best set and your most-trained muscle. Share recap sends it to a friend.",
        "Something hurt? Pain check on any exercise asks where and how bad, shows today’s plan, and halves or skips the lifts that load that area. Undo restores the workout.",
        "Freestyle can start from a routine you saved after an earlier freestyle workout, in one tap.",
        "Program share codes work again. Share program gives a PI2 code; paste it into Settings → Add a shared program for an editable copy."
    ] },
    { version: "4.0.0", build: "953", items: [
        "Exercise titles, set counts and lift tags sit closer together, with less space above workout actions.",
        "Warm-up, Superset, Swap and Session note stay on one swipeable row with comfortable tap targets."
    ] },
    { version: "4.0.0", build: "944", items: [
        "You can adjust workout readiness from Workout options, even after starting; changing the answer never compounds a previous load reduction.",
        "Readiness changes only suggested working weights that are still unlogged. Your manual entries, completed sets, current reps and target effort remain untouched.",
        "Loads follow your gym’s usable weight increments. The check-in now uses an accessible, scrollable sheet with a persistent heading."
    ] },
    { version: "4.0.0", build: "943", items: [
        "Home and Preview only flag meaningful upcoming adjustments: load changes, plateau responses, and recent changes to planned set counts. Earning an extra rep is ordinary progression, not an undoable plan edit.",
        "Keep the previous load without giving up earned rep targets. Your logged sets, planned effort, and training program remain intact.",
        "Adjustment cards are shorter. Open Why and target details for the full rationale and per-set comparison; the review sheet keeps Close visible."
    ] },
    { version: "4.0.0", build: "942", items: [
        "Calculators keep their heading and Close action reachable, follow larger text, and use the same controls as the rest of the app.",
        "Malformed weights and fractional reps stay editable instead of becoming different numbers. Plate results explain empty inventories and targets below the bar.",
        "Tap a training percentage to see how to load it with your gym’s plates.",
        "Gym unit changes convert available loads and limits together. Bar weights, rack lists and plate counts are checked before Done, with Cancel preserving saved settings."
    ] },
    { version: "4.0.0", build: "941", items: [
        "New lifts can show a labelled starting estimate from recent related sets or your profile. Logged progression targets and workouts in progress keep their values.",
        "Light training no longer makes a muscle look as exhausted as a full session. Recovery still reflects effort and time since training.",
        "Injury entries record how it felt and show the planned effect before you apply workout changes.",
        "Each gym can save its available plate pairs. Plate calculations respect those counts, including sizes you do not own."
    ] },
    { version: "4.0.0", build: "940", items: [
        "Manual set and rep edits stay local until Apply, with clear labels, validation and Cancel. Changing reps keeps an untouched weekly set schedule.",
        "Program exercise controls reflow with larger text. Review, workout launch and system Back guide you back to unfinished target edits, and Back preserves saved-draft review.",
        "Malformed rep ranges no longer become guessed progression targets. Preview leads back to Program to fix them before starting. Existing workouts remain resumable with their recorded values."
    ] },
    { version: "4.0.0", build: "939", items: [
        "Library search and filters scroll away to leave more room for exercises. Use Find in the compact toolbar to return to search.",
        "Library lists and exercise details share consistent styles, larger text and clearer controls.",
        "Goal editing keeps invalid numbers unsaved, with Cancel and an explicit Remove goal action."
    ] },
    { version: "4.0.0", build: "938", items: [
        "Theme names now follow larger text settings and reflow into readable choices.",
        "Training preferences share consistent controls, spacing and named keyboard groups."
    ] },
    { version: "4.0.0", build: "937", items: [
        "Exercise Library search, filter rails and lists now use a consistent shared spacing and theme system.",
        "Tab navigation moves one lead card on a shorter, predictable horizontal axis."
    ] },
    { version: "4.0.0", build: "936", items: [
        "A new training week no longer drops 50 lb to 49.5 lb merely because an estimated load landed one tiny step below completed straight sets.",
        "Real load corrections, missed targets, mixed-load sessions and available equipment increments still control progression."
    ] },
    { version: "4.0.0", build: "935", items: [
        "History corrections keep incomplete numbers in the editor instead of silently dropping logged sets. Fix the value or remove the set deliberately before saving.",
        "The history editor now keeps its heading and actions reachable, with larger text, keyboard clearance, and consistent shared controls. Cancel and Back discard staged edits.",
        "Completed-day marks and missing-training-max warnings use the correct theme colors."
    ] },
    { version: "4.0.0", build: "934", items: [
        "Home’s greeting scrolls with the content while the title and tools stay steady. Program controls are ready to tap without an extra layout jump.",
        "Program and day menus follow your text size, show full names, stay clear of the workout dock, and keep keyboard focus visible when scrolling.",
        "Program switching and gym setup share consistent sheet styles. Add gym choices follow larger text, and equipment edits still apply only when you choose Done."
    ] },
    { version: "4.0.0", build: "933", items: [
        "Training-max fields keep decimal points while you type. Apply stages your changes for the program’s save review; Cancel discards them.",
        "Save review now shows each changed lift’s training max before and after, with units. Larger text and one-rep-max conversion are easier to use."
    ] },
    { version: "4.0.0", build: "932", items: [
        "Pinned notes and equipment setup now save together in Program, Workout and Library. Cancel discards both, and Remove clears all saved fields.",
        "The note editor is easier to use on narrow screens and follows your text size, with labelled setup controls and reachable actions."
    ] },
    { version: "4.0.0", build: "931", items: [
        "Exercise options follow your text size and keep Close visible while you scroll. Drag-to-dismiss now works in options, gyms, program switching and achievements.",
        "Removal confirmation resets when closed, and superset actions respect your program settings."
    ] },
    { version: "4.0.0", build: "930", items: [
        "Share as text matches the week you selected, including alternating exercises, deloads and percentage loads.",
        "Sharing keeps Close and Copy within reach at larger text sizes and reports when clipboard access fails.",
        "Plan load-wave labels follow your text size and support keyboard scrolling."
    ] },
    { version: "4.0.0", build: "929", items: [
        "Volume headings are easier to tap, contributor text follows your text size, and long session names reflow above exercise names on compact screens.",
        "Muscle labels remain visible while you scroll block weeks, including by keyboard. Volume details respect reduced motion and accessible focus."
    ] },
    { version: "4.0.0", build: "928", items: [
        "Expanded muscle-volume details show all contributors and wrap complete exercise names, rather than hiding entries or clipping labels.",
        "Training calculations, plans, and workout history are unchanged."
    ] },
    { version: "4.0.0", build: "927", items: [
        "Weekly muscle-volume charts and the block ramp now share a focused display module across Plan, Program, and Progress.",
        "Muscle-volume contributors open by keyboard as well as touch, with a visible focus state and no change to calculations or saved training."
    ] },
    { version: "4.0.0", build: "926", items: [
        "Plan's volume load wave now lives in one focused presentation module. Planned-set totals, week numbering and deloads still come from the same training engine."
    ] },
    { version: "4.0.0", build: "925", items: [
        "Navigation and segment selection now keep neighboring choices steady while the selected indicator moves. Removed competing stretch and button-width animations without changing saved training."
    ] },

    { version: "4.0.0", build: "924", items: [
        "Switching main tabs is calmer: the selected indicator provides feedback without making several dashboard cards and the tab icon bounce at once."
    ] },
    { version: "4.0.0", build: "923", items: [
        "Faster startup and workout reopening with a long training history, while keeping the same prescriptions and loading rules.",
        "Coaching now refreshes after corrections to reported effort or your program, and recovery estimates update as time passes.",
        "Home and Settings keep their headings, gym names and saved counts readable when text is enlarged."
    ] },
    { version: "4.0.0", build: "922", items: [
        "A second app window now waits before opening your training data, protecting workouts from stale saves. Unexpected changes from an older window pause saving and offer a backup before reload.",
        "The privacy policy now opens correctly in the installed app and remains available offline."
    ] },
    { version: "4.0.0", build: "921", items: [
        "Backup and restore reviews now follow your text size. On narrow screens, each record keeps its Add, Update and Remove counts together, with clearer weight-unit choices."
    ] },
    { version: "4.0.0", build: "920", items: [
        "Faster program and cycle building, with the same training prescriptions and constraints."
    ] },
    { version: "4.0.0", build: "919", items: [
        "Progression choices in Program and Workout now drive the actual generated targets. Returning to Auto restores the saved weekly methods, and past workout methods stay as logged.",
        "Review program saves with exact before-and-after details. Weekly progression shows your current methods separately from the original selection explanation.",
        "Progression choices have clearer explanations and a Close action that stays visible. Save reviews adapt to larger text."
    ] },
    { version: "4.0.0", build: "918", items: [
        "Lift progression shows the correct weeks, alternating exercises and deload. Plan volume follows the week you select and separates working sets from muscle credits.",
        "Custom program settings explain conflicting exercise constraints before saving. Block lengths keep what you type and show clear limits.",
        "Plan info is easier to read on small screens and with larger text, with a Close action that stays in view."
    ] },
    { version: "4.0.0", build: "917", items: [
        "Program settings keep Save and Cancel in view, with larger choices and text that adapts to your display size.",
        "Open and Switch on Home respond reliably after scrolling. Keyboard navigation and selection states are clearer in program settings."
    ] },
    { version: "4.0.0", build: "905", items: ["Review generated rebuilds and weekly volume repairs before applying them, with changed exercises and week-by-week set, rep, effort and rest targets.", "Restore exact earlier layouts from Plan info, including settings and manual edits. Keep up to three recent copies within a storage budget.", "Portrait tablets now show the session lineup beside the workout. Focus and phone logging keep their existing controls.", "Plateau options let you keep the plan, choose double progression, review a variation, or use lighter automatic targets today. Completed work and manual entries stay protected."] },
    { version: "4.0.0", build: "882", items: ["Switching from Strong or Hevy? Export your workouts as CSV there, then choose the file in Settings → Backup & restore. You review what will be added before anything changes, and Undo is one tap.", "Each lift says the one method that actually sets today's load, and Why beside the target opens the full explanation. Coach no longer says a load was reduced when it wasn't.", "New Keep screen on switch under Settings → During a workout. A Privacy policy link is now under About."] },
    { version: '4.0.0', build: '830', items: ['Completed sets show logged effort directly under reps. Tap the RIR value to edit.', 'Removed the separate add-effort row and extra completed target effort line for a tighter workout list.', 'Muted logged values, Undo, rest navigation and numeric entry remain available.'] },
    { version: '4.0.0', build: '829', items: ['Restored full set rows instead of collapsing completed sets into summaries.', 'Finished sets now fade to muted controls with read-only weight and reps, while the current set stands out.', 'Reps-left editing, Undo, rest navigation, numeric entry and logged progression evidence remain available.'] },
    { version: "4.0.0", build: "828", items: ["Completed sets once again show their set number, logged weight and reps in a quiet compact row.", "Reps-left entry expands beneath the row, with Undo and prior-set details preserved."] },
    { version: "4.0.0", build: "827", items: ["Smaller set-complete buttons and narrower weight fields give the steppers more room.", "Completed sets collapse into quiet reps-left bars, keeping the highlight on your current set.", "Change effort or undo completion from the bar; numeric tap-to-select and rest navigation remain available."] },
    { version: "4.0.0", build: "826", items: ["Restored the workout layout from build 824, removing the extra reserved space between sets.", "Tap a weight or reps field to select its value and quickly type a replacement.", "Next exercise and Finish workout stay available while the rest timer is running.", "The recent history alignment and weight-suggestion fixes remain in place."] },
    { version: "4.0.0", build: "824", items: ["The Last column, Last time shortcut and Focus view now show the same most recent workout and matching set.", "A new set no longer repeats the final set from your previous workout. Planned effort is kept separate from reported effort.", "Clear rep misses can lower an excessive load even when fewer sets were completed. New targets start at the bottom of your rep range.", "Generated and custom programs share this correction. Resuming refreshes untouched suggestions while preserving completed sets and manual entries."] },
    { version: "4.0.0", build: "816", items: ["Progression history is now owned by the exact program and workout day, preventing repeated lifts on another day from advancing the wrong prescription.", "Adaptive stall and fatigue decisions no longer borrow evidence from another program.", "Percentage training-max updates now use the active program’s AMRAP evidence and parse imported numeric values safely.", "Malformed imported engine settings, phases and tiered-progression state now fail safely instead of producing plausible but incorrect prescriptions.", "A new permanent boundary-integrity regression suite protects these cases across custom, percentage and tiered programs."] },
    { version: "4.0.0", build: "815", items: ["Custom workouts save their original targets, so later program edits cannot award an unearned weight increase.", "Percentage workouts now match the preview, including training-max units, rep-out sets and deloads.", "Recovery, interruption and exercise-edit flags remain attached to saved performance and protect future suggestions.", "Duplicate, empty or malformed workout records no longer advance a training block or hide valid history.", "Mixed-unit strength records and trends compare the same physical loads. Session estimates respect the accepted weekly set budget."] },
    {"version": "4.0.0", "build": "812", "items": ["Custom programs now use the same progression evaluator as generated plans and honor your selected method.", "Rep targets follow each set\u2019s previous performance. Reduced weights rebuild from the bottom of your range.", "Resumed workouts refresh untouched suggestions while protecting completed sets and manual entries.", "Custom settings save the no-superset option and preserve your exercise list and last-set techniques."]},
    {"version": "4.0.0", "build": "811", "items": ["Load suggestions handle incomplete or malformed equipment lists without crashing or inventing unavailable weights.", "Large imported plate inventories no longer require enumerating the entire stock before selecting a load.", "Invalid strength-history values cannot spoil valid strength estimates.", "Blank or incomplete rep targets use safe defaults instead of producing zero-rep working sets.", "Your themes, programs, completed sets and manual workout entries remain intact."]},
    {"version": "4.0.0", "build": "810", "items": ["Repeated exercises in custom programs now progress from the last session of the same training day.", "The suggestion and Last column use the same session, so a newer Legs workout cannot replace Lower's working load.", "A shorter workout on another day cannot qualify a longer day's load increase. Each day builds toward its own full set target.", "Resuming refreshes untouched automatic custom-plan loads while preserving completed sets and manually entered values.", "The reviewed theme contrast, phone layout, Plan estimates, reduced-motion sheets and workout audio improvements remain available."]},
    {"version":"4.0.0","build":"809","items":["Highlighted labels and training details are clearer across light and dark themes, with larger tap areas for common controls.","Finished sets and phase labels stay readable. Plan keeps its week navigation, and session estimates update when rest length or custom exercises change.","Sheets close smoothly and respect reduced-motion settings. Buttons release without an abrupt snap.","Workout chimes reuse one audio context while training and release it when you leave the workout.","The recent release-note repair, compact theme picker, manual entries and scheduled final-set techniques remain available."]},
    { version: "4.0.0", build: "808", items: ["Workout controls are quieter and prescribed rep ranges stay together. Small steppers, manual entries, and final-set techniques remain available.", "Plan puts Up Next near the top and shows one completion summary. Phase names, icons, week lengths, and all four plan views remain available.", "Choosing a later week brings its days into view beneath the week picker. The picker stays reachable as you scroll.", "Settings shows your saved theme in one row. Expand it to choose from every light and dark theme.", "What's new loads correctly on Home and from Settings. Dismissed notes stay dismissed, and the full changelog remains available."] },
    { version: "4.0.0", build: "807", items: ["Workouts now stay open if the device cannot save. Completed history is saved before the recovery copy is removed, with Retry save available when needed.", "Android Back and Minimize save your progress before leaving the workout. Update restarts also save the current app data first.", "An interruption during completion cleanup cannot create a second log of the same workout.", "Screen awake follows the workout and releases when you leave. Installed apps also support landscape and split-screen layouts.", "Block length uses a compact week field with minus/plus controls. Saved phase lengths remain consistent across cycle views.", "Custom routines keep their scheduled final-set techniques in later weeks."] },
    { version: "3.215.0", build: "771", items: ["Fixed generated-plan set counts at the shared engine-to-shell boundary: persisted array-shaped counts now resolve to one scalar, and ambiguous corrupt values recover from the immutable engine prescription instead of repeating/multiplying across Home, Program, Plan, Preview, or Workout.", "Cleaned up the workout SET / TARGET-LAST row: the phone columns have more breathing room and LAST shows load × reps only, without repeating RIR that is already shown in the suggestion/effort surfaces.", "Fixed cycle next-block dose previews reading nonexistent week 0; opening-set summaries now use the engine's 1-based week 1 prescription. Pursuit Engine 0.62.5 programming math is unchanged."] },
    { version: "3.214.0", build: "770", items: ["Workout History is now editable: correct date/time, duration, per-set load, reps and RIR, add/remove sets, or remove a lift; program/day/week ownership stays locked and derived progression/readiness data refreshes from the correction.", "Fixed custom-program double progression when a 10-15 rep range was stored as an array: 10 reps is the baseline, not the load-increase trigger; every prescribed set must reach 15 at the planned effort before weight goes up.", "Re-audited the live authority path: generated programs are created and audited by Pursuit Engine 0.62.5, workout set counts come from its week cells, and completed history is evaluated by its progression engine; legacy generated-plan progression remains bypassed."] },
    { version: "3.213.0", build: "769", items: ["Program and workout effort ranges now normalize engine array values such as [2,2] to a single clean 2 RIR label instead of showing 2,2.", "Finite-program week progress now advances from distinct completed days when modern history has explicit week/day data, so a repeated or duplicated workout cannot silently jump the plan into a later lower-volume week.", "The M162 double-progression rep-floor safety fix is retained unchanged; this update does not regenerate or reduce saved program volume."] },
    { version: "3.212.0", build: "768", items: ["Double progression now lowers an off-target load when completed reps fall below the bottom of the prescribed range, instead of carrying the heaviest logged set forward.", "A hard or unknown-effort rep-floor miss is recalibrated from the logged performance and snapped down to a load your equipment can actually make; intentionally easy short sets stay at the same load.", "Missing effort values now stay missing instead of being read as 0 RIR, so load calibration no longer treats unreported effort as failure."] },
    { version: "3.211.1", build: "767", items: ["All Programs search now uses one clean field, without a second background, border or focus ring around its text input."] },
    { version: "3.211.0", build: "766", items: [
        "All Programs now separates the plan you are training from saved programs, with compact cycle cards and consistent spacing.",
        "Distinct icons identify Hypertrophy, Strength, Peak, Strength & Size, and Recovery. Every cycle shows its phases in order; expand it for block details.",
        "Search by program, phase or folder, filter cycles and standalone plans, and show more programs when you need them. Each cycle counts as one plan."
    ] },
    { version: "3.210.0", build: "765", items: ["Turn a program into a training cycle: it becomes Block 1 (history and edits kept) and the later blocks are planned for you.", "Saved plans from earlier versions can be restored to your library or removed from the list, without touching workout history.", "Programs list: a cycle shows its split, days and focus once, and each block says where it stands (Training now, Up next, Later).", "Cycles you aren't training fold away; every block of a cycle has the cycle's icon.", "The program switch button now says \"Switch\", and upcoming cycle blocks no longer show a button that couldn't work."] },
    { version: "3.208.0", build: "763", items: ["Programs you wrote yourself (Build your own) now come across when you import a backup or update, keep your own sets and reps, and can be trained — they were being discarded.", "Fixed a crash when opening a workout: Quick workouts, programs with a typed single rep target like \"8\", and custom programs.", "Weight suggestions now match this week's reps — heavier as the reps drop — and always land on weights your equipment can make.", "New \"No squat rack\" option: a home barbell without a rack skips squats, bench and presses taken from a rack.", "Self-test runs in seconds; the full engine check is still in Settings.", "No sideways scrolling on Home or in the program builder, and backups download as pursuit-iron-backup-<date>.json.", "Runs on React, the same as the original app."] },
    { version: "3.207.0", build: "762", items: [
            "Every curated setup family now has explicit presentation metadata, so no variant silently falls back to a generic or misleading picture.",
            "Lateral raises now clearly distinguish dumbbell, standard cable, lean-away cable, cross-body single-arm cable, and machine setups in their artwork and labels.",
            "Pushdowns, overhead extensions, triceps kickbacks, rear-delt flyes, chest flyes, and glute kickbacks received the same full variation-coverage audit across Library, Program info, and Swap."
        ] },
    { version: "3.206.0", build: "761", items: [
            "Overhead cable extensions now explicitly identify the rope attachment everywhere setup details are shown.",
            "Attachment visuals now depict the actual implement — rope, dumbbell, EZ-bar, resistance band, V-bar, straight bar, or single handle — with larger, clearer artwork.",
            "Exercise Detail, Program info and Swap now use the same attachment-aware labels and compact full-width variant rows."
        ] },
    { version: "3.205.0", build: "760", items: [
            "Exercise setup alternatives now use compact full-width rows instead of oversized horizontal cards, so every option is readable without sideways scrolling.",
            "Overhead-extension variants now have distinct dumbbell, EZ-bar, band and cable visuals instead of sharing the same generic glyph."
        ] },
    { version: "3.204.0", build: "759", items: [
            "Training experience no longer squeezes its label in Settings; the choices get their own responsive row.",
            "Ocean and Citrus add two new light appearance themes with readable accent contrast.",
            "Block review waits for a completed block, uses only that program’s own workouts, and cannot carry a previous plan’s review into a newly started program."
        ] },
    { version: "3.189.0", build: "744", items: [[Sparkles, "Review plan updates", "Preview an updated version of an older plan before saving. Your original plan and workout history are retained."], [Check, "Clearer builder choices", "See equipment and session-length availability before building, with progress feedback while checks run."], [Check, "Merged reliability fixes", "Older-plan preservation, equipment matching and progression improvements now work alongside recent workout, restore and history fixes."]] },
    { version: "3.188.0", build: "743", items: ["Search workout history by exercise, workout or note; filter by program and date.", "Clearer starting targets and expandable prescription evidence.", "Correct mixed-unit group volume totals and retain names for earlier programs."] },
    { version: "3.187.0", build: "742", items: [
            "Review changed programs before saving. Choose this block or linked cycle blocks, with undo available after saving.",
            "Backup previews show actual additions, updates and removals. Draft conflicts are protected, and restore undo restores your prior settings too."
        ] },
    { version: "3.186.0", build: "741", items: [
            "Workout controls reserve their own space, with keyboard-aware height and clearer exercise navigation.",
            "Active cycles lead directly to the next workout preview; future blocks explain when they become available.",
            "Block completion lives under Block actions, including a clear final-block completion action.",
            "Short final cycle blocks can finish after their planned workouts; minimum-workout and recovery checks still apply."
        ] },
    { version: "3.185.0", build: "740", items: [
            "Fixed the cycle creation crash in both direct and guided setup.",
            "Cycle setup now uses the selected cycle goal for recommendations and shows its total length and exercise adaptation choice.",
            "Rejected builds keep a visible explanation and your answers for retry; invalid cycle templates stop before generation."
        ] },
    { version: "3.184.0", build: "739", items: [
            [Dumbbell, "Typing survives timer updates", "Fixed the portable runtime’s text-input event handling. Typed Weight/Reps values now update state immediately; no manual-value lock cache is used."],
            [Save, "Workout drafts recover before the first set", "Resume preserves entered values, selected exercise, paused timer and feedback. Storage failures show a retry warning."],
            [Settings2, "Review restores and exercise swaps", "Backup files preview counts before confirmation. Exercise alternatives warn about overlapping work, and cycle details compare the next planned block."],
            [Dumbbell, "Equipment increments stay consistent", "Engine 0.62.1 respects custom loading increments in both directions and keeps kilogram inventories labeled correctly."],
        ] },
    { version: "3.183.0", build: "738", items: [
            [Dumbbell, "Workout inputs restored to v661 state flow", "Removed the later manual-lock/precedence wrapper entirely. Weight and Reps again use v661’s direct set-state path, while compact hold-repeat steppers stay visually isolated from global button sizing."],
        ] },
    { version: "3.182.0", build: "737", items: [
            [Dumbbell, "Workout inputs use the latest manual value", "Typing and steppers now share one external input lock, so a newer keyboard value cannot snap back to an older stepped value. Compact hold-repeat steppers remain unchanged."],
        ] },
    { version: "3.181.0", build: "736", items: [
            [Dumbbell, "v661 workout input behavior restored", "Weight and Reps use the proven v661 direct-edit path again, with small hold-repeat steppers and no intermediate draft layer."],
        ] },
    { version: "3.179.0", build: "734", items: [
            [Settings2, "Workout inputs now keep manual Weight/Reps…", "Workout inputs now keep manual Weight/Reps edits authoritative while you type, including blank reps during editing."],
            [Dumbbell, "Set steppers are truly compact again…", "Set steppers are truly compact again, with a full invisible touch target and restored press-and-hold acceleration for large load changes."],
        ] },
    { version: "3.178.0", build: "733", items: [
            [Settings2, "Workout set controls are predictable again", "The compact set-row steppers are back, each tap changes exactly one increment, and manual load/reps edits stay user-owned instead of being eligible for later automatic rewrites."],
        ] },
    { version: "3.177.0", build: "732", items: [
            [Maximize2, "Workout layout repaired again", "Normal set rows now protect full load/reps values on phone widths without creating a second empty line, and Focus Mode is intentionally compact instead of stretching two giant value cards to fill the screen."],
        ] },
    { version: "3.176.0", build: "731", items: [
            [Sparkles, "Phone details are cleaner", "Profile stat units no longer run into their values, the closest achievement has a clear drill-in affordance, Home utility actions read as one tool group, and Settings helper copy takes less vertical space."],
        ] },
    { version: "3.175.0", build: "730", items: [
            [Settings2, "Settings switches are properly shaped", "Toggle tracks now stay compact pills while retaining a full 44px invisible touch target, so the thumb remains centered instead of stretching the control into a circle."],
        ] },
    { version: "3.174.0", build: "729", items: [
            [Sparkles, "Home, Profile, and Settings are calmer", "Settings uses one compact section jump control, Profile keeps the full achievement board collapsed until you ask for it, and Home removes duplicate quick actions while making backup a quieter utility row."],
        ] },
    { version: "3.173.0", build: "728", items: [
            [Shield, "Creation errors no longer escape into the app", "Single-program and cycle generation now fail closed without rethrowing a handled build error, so a rejected request stays in setup instead of becoming a startup-style crash."],
            [Repeat, "Cycle transitions are transactional too", "Advancing or looping a cycle now validates its cycle id, block index, ownership, active block, and next-program linkage before any saved state is replaced."],
        ] },
    { version: "3.172.0", build: "727", items: [
            [Layers, "Superset choice is always available", "Single-program and cycle creation now have a dedicated Workout constraints step, so straight sets remain selectable even when your active gym lets the wizard skip Equipment."],
            [Shield, "Cycle creation fails safely", "Training-cycle builds now validate every block before anything is saved. An incomplete result returns to setup instead of crashing the app."],
        ] },
    { version: "3.171.0", build: "726", items: [
            [RefreshCw, "Startup recovery has a real safe mode", "If saved state causes a crash after it loads, Safe start can open the app without reading or overwriting that data. Release checks now include deterministic startup and storage-recovery checks, with real-device launch kept as the final certification step."],
        ] },
    { version: "3.170.0", build: "725", items: [
            [RefreshCw, "Startup recovery is safer", "Installed-app updates no longer take over during first render. M101 can rescue the broken M100 cache, then future updates wait until you choose Restart."],
        ] },
    { version: "3.169.0", build: "724", items: [
            [Sparkles, "Final fit and finish across the app", "Long program and cycle names wrap cleanly on narrow phones, recovery messages use plain product language, and stale implementation labels have been removed from everyday screens."],
            [Maximize2, "Narrow screens keep the important words", "Primary cycle titles can use two lines before truncating, while status and action controls keep their own space instead of squeezing the name into an unreadable fragment."],
        ] },
    { version: "3.168.0", build: "723", items: [
            [Wand2, "Faster program and cycle setup", "Creation skips equipment when your active gym is already configured, keeps a compact setup summary visible before generation, and uses shorter plain-language choices throughout optional customization."],
            [Save, "Backup settings are easier to scan", "Backup and restore actions use clearer labels and shorter explanations while preserving the same safe merge behavior."],
        ] },
    { version: "3.167.0", build: "722", items: [
            [RefreshCw, "Clearer progress when the app is working", "Program generation and shared-program loading now show purposeful progress states instead of internal engine jargon or a blank wait. Errors have an obvious retry path, and restore messaging now matches the app’s safe merge behavior."],
        ] },
    { version: "3.166.0", build: "721", items: [
            [Sparkles, "Navigation now behaves like one coherent app", "Primary tabs reset stale drill-down history, detail screens return to the screen that opened them, and repeated taps on the active tab no longer replay page transitions."],
            [Check, "Clearer feedback after actions", "Save, undo, offline, and update messages now expose proper live status semantics so confirmations are announced consistently without adding more visual chrome."],
        ] },
    { version: "3.165.0", build: "720", items: [
            [Sparkles, "Clearer hierarchy on the screens you use between sets", "Home, Program, Progress, and Profile now give primary actions and training information more visual weight while flattening secondary metrics and metadata."],
        ] },
    { version: "3.164.0", build: "719", items: [
            [Settings2, "Controls feel more consistent", "Settings selectors, toggles, fields, dialogs, and destructive actions now share one compact interaction system across the app."],
        ] },
    { version: "3.163.0", build: "718", items: [
            [Sparkles, "Cleaner screens outside workouts", "Home, Program, Progress, Profile, Settings, Library, Cycles, empty states and dialogs now use shorter copy, tighter spacing and quieter surfaces."],
        ] },
    { version: "3.162.0", build: "717", items: [
            [Palette, "A calmer app outside the workout", "Home, Program, Progress, Profile, Settings, Library, Cycles, navigation, and empty states now share tighter spacing, quieter surfaces, and more consistent hierarchy. Workout logging remains on the restored M92 layout."],
            [Layers, "Less card and pill overload", "Secondary metrics, filters, day metadata, quick actions, and navigation use flatter structure and smaller radii so important training actions stand out instead of every element competing for attention."],
            [Maximize2, "Better use of phone and tablet width", "Primary non-workout pages now share a centered content width, compact mobile spacing, and cleaner headers while preserving full-width behavior on narrow phones."],
        ] },
    { version: "3.157.0", build: "712", items: [
            [Dumbbell, "Cleaner workout controls", "The workout keeps timer, set logging, and exercise navigation in the primary path. Reset timer and Add exercise moved into Workout Options so they no longer compete for phone-screen space."],
            [Maximize2, "Focused mode simplified", "Focused mode keeps one primary action with only previous and next exercise controls around it, reducing accidental taps while preserving every workout action through the options menu."],
        ] },
    { version: "3.156.0", build: "711", items: [
            [Timer, "Workout screen restored on compact phones", "The elapsed timer now keeps its full readout, focused-mode load and rep fields retain their large readable type, and the workout scrollbar is reduced to a thin track so it no longer steals usable width."],
            [Dumbbell, "Workout controls use space more deliberately", "On narrow phones the redundant header plate shortcut is removed because Plates remains available in the exercise action row. That reclaimed width protects the timer and Finish action without removing the calculator."],
            [Shield, "Program pages stay focused on training", "Program and Settings now stay focused on training choices instead of implementation details."],
            [Layers, "Cleaner product language", "Program Settings and What’s New now describe user-visible behavior in plain training language."],
        ] },
    { version: "3.154.0", build: "709", items: [
            [Layers, "One visual system across the whole app", "Home, program setup, workout logging, Settings, and sheets now share the same spacing, control heights, surface geometry, and visual hierarchy instead of feeling like screens built at different times."],
            [Dumbbell, "Workout logging puts the set first", "Set-entry fields, exercise navigation, coach cards, warm-up guidance, and focused logging now use clearer states and larger consistent inputs without changing prescriptions or workout behavior."],
            [Settings2, "Settings is faster to scan", "Section navigation, headings, rows, and segmented controls are denser and more consistent, making common settings faster to scan."],
        ] },
    { version: "3.153.0", build: "708", items: [
            [Layers, "Cleaner Program hierarchy on phones", "Program actions, day cards and collapsed exercise previews now use a tighter responsive hierarchy. Save/Update remains the obvious primary action while schedule, settings, day navigation and plan reference controls stay compact and predictable."],
            [Dumbbell, "Program pages are denser without feeling cramped", "Day cards, metadata, exercise previews and the Program action bar now use a tighter mobile hierarchy. Primary Save/Update remains visually dominant while reference and utility actions stop competing with the program name."],
            [Shield, "Touch targets and button states are more consistent", "Interactive controls now share clearer focus, pressed and disabled behavior, with safer minimum touch targets and responsive Program actions on narrow phones."],
        ] },
    { version: "3.152.0", build: "707", items: [
            [Layers, "Less gym hopping without compromising exercise order", "Compatible cable, dumbbell, barbell, Smith and machine work now clusters inside safe sequencing bands. Strength anchors and productive compound work still take precedence; setup convenience remains only a tie-break after training constraints are satisfied."],
            [Shield, "Priority work and supersets stay protected", "Specialization and high-priority accessories remain ahead of ordinary cleanup work, and existing superset pairs stay contiguous. Setup optimization cannot split a pair, move strength work behind accessories, or turn a no-superset program into a superset program."],
            [Clock, "Ordering is now prescription-neutral", "Setup-aware sequencing runs only after all volume, recovery, functional-coverage and arm-coverage repairs are finished. That prevents a harmless order change from feeding backward into exercise selection, set counts, pairing, or modeled session duration."],
        ] },
    { version: "3.151.0", build: "706", items: [
            [Layers, "Whole-body exercise economy", "The M81 quad fix now applies across chest, back, shoulders, arms, posterior chain, calves, forearms and core. Near-equivalent movements consolidate, while different anatomical jobs such as rows vs pulldowns, hinges vs curls, overhead vs non-overhead triceps, and straight- vs bent-knee calves stay distinct."],
            [Target, "Late repairs cannot sneak duplicates back in", "Exercise distribution, spillover, minimum-volume repair and final reconciliation now share the same semantic economy rule. The final coach audit checks the same invariant, so a future repair pass cannot quietly recreate an avoidable same-slot pairing."],
            [Dumbbell, "High-priority and constrained programs keep useful variety", "Strength-specific anchors, high-priority specialization, and genuinely different bodyweight mechanics remain legal when they serve different jobs or are needed under limited equipment. Economy no longer means blindly deleting useful coverage."],
        ] },
    { version: "3.150.0", build: "705", items: [
            [Layers, "Less redundant lower-body programming", "The engine now recognizes Hack Squat and Leg Press as the same bilateral knee-dominant compound slot when they are being used for the same hypertrophy job. It keeps true strength-anchor combinations legal, but replaces avoidable duplication with complementary work."],
            [Clock, "Program screens focus on training, not engine internals", "Internal engine labels no longer crowd the Program title. The weekly strip keeps the focus on training and marks today clearly."],
            [Shield, "Source-package self-test is runnable again", "The built-in quality checks are more reliable and can validate program generation without interrupting normal app use."],
        ] },
    { version: "3.149.0", build: "704", items: [
            [Shield, "Alternative plans have a stronger quality floor", "Program adjustments must preserve coach-quality warnings, functional coverage, and weekly recovery before they can be accepted."],
            [Repeat, "Specialization frequency moves are cleaner", "Specialization frequency changes now move only suitable hypertrophy work and avoid duplicating supersets or advanced-technique instructions onto tiny exposures."],
            [Target, "Strength-phase specificity follows your actual lift priorities", "Strength, intensification and peak scoring now values specificity to the lifts you actually prioritized rather than rewarding an exercise simply because it happens to be specific to any supported powerlift."],
        ] },
    { version: "3.148.0", build: "703", items: [
            [Palette, "A real visual-system reset", "Cards, navigation, headers, inputs and primary actions now use one restrained surface and radius system instead of a mix of large pills, decorative gradients and mismatched shadows. Accent color is reserved for active state and primary action so screens scan more like one product."],
            [CheckCircle2, "Button colors are theme-safe everywhere", "Buttons now inherit the active theme instead of falling back to the browser's default text color, primary actions always use the correct on-accent text token, disabled primary actions go neutral, and selected tinted controls use the contrast-safe accent ink token."],
            [Layers, "Program days keep their name space", "Strength and Hypertrophy no longer sit as large badges beside a day name. Phase moved into the quiet metadata row, while Next, Done and fit state use compact status labels so long day names stay on one line whenever the screen has room."],
            [Sparkles, "Less decoration, more hierarchy", "Decorative card gradients were removed from the main training surfaces. Phase, profile, support and movement-preview cards now use solid surfaces, subtle borders and small accent cues so the app feels calmer and more deliberate."],
        ] },
    { version: "3.147.0", build: "702", items: [
            [Dumbbell, "Workout logging is faster under your thumb", "Weight and rep fields now select cleanly when you tap them, rest has a clearer paused/ready state and real timer progress semantics, and the same set console works in focused and full workout modes. Prescriptions and progression logic are unchanged."],
            [Repeat, "Exercise swaps now explain why a replacement fits", "Replacement choices distinguish same-pattern swaps, weekly coverage fixes, and useful variations instead of putting one vague “similar” badge on different reasons. Search and ranking are easier to scan without changing the generator’s exercise rules."],
            [Layers, "Cycles finally read like a timeline", "Cycle list and detail views now show a segmented block timeline sized by block length, with completed, current, and upcoming phases visible at a glance alongside the existing week and session detail."],
            [TrendingUp, "Progress opens with the answer before the charts", "A compact at-a-glance strip now shows your last-7-day sessions, weekly set volume, and recent PR count. Long history, cycle, and replacement lists also use browser rendering hints so large logs stay smoother without changing stored data."],
        ] },
    { version: "3.146.0", build: "701", items: [
            [Palette, "A calmer, more consistent Pursuit Iron", "Home, programs, workouts, progress, cycles, the exercise library and Settings now share one spacing, surface and action hierarchy. The training engine is unchanged; this release is about making the same information easier to scan and the important action easier to find."],
            [Smartphone, "Workout and navigation controls are easier to use one-handed", "The bottom navigation has a clearer active state and larger visual target, workout progress is announced as a real progress control, and exercise navigation behaves more consistently on compact screens."],
            [Settings2, "Research tools no longer crowd normal Settings", "Settings now prioritizes everyday training, appearance, workout, profile, and backup controls instead of internal implementation details."],
            [Accessibility, "Better hierarchy for assistive technology", "Progress tabs now expose tab semantics and selected state, workout completion exposes progress-bar semantics, navigation identifies itself as primary navigation, and higher-contrast preferences strengthen important surface boundaries."],
        ] },
    { version: "3.112.0", build: "663", items: [
            [Activity, "Training cycles now stay connected from block to block", "Cycle Wizard can build one connected phase plan instead of three unrelated programs. Hypertrophy, Strength and Peak remain linked by one contract, future blocks stay locked previews, and each transition is rebuilt from the completed block's real workout history."],
            [Shield, "Recovery can be inserted without losing the planned phase", "If completed-workout evidence shows real fatigue, the Next cycle can insert a one-week Recovery block and leave the planned Strength or Peak preview waiting behind it. Early advances, edited future previews and other unsafe transitions fail closed instead of creating a mixed-engine cycle."],
            [Layers, "Cycle-owned blocks stay cycle-owned", "Reroll, reset, Program Settings, manual future-block activation and individual block deletion no longer bypass the cycle contract. Duplicating a block deliberately detaches a standalone copy; normal progression stays on Complete Block so history adaptation and rollback remain coherent."],
        ] },
    { version: "3.110.0", build: "661", items: [
            [Activity, "Named programs prescribe their own reps", "Main-Lift Waves, Texas Method and Ramping 5×5 now show the reps the programme actually calls for rather than a generic range — 5's PRO means five reps on every main set. Accessory lifts in those programs were showing one rep range while prescribing another; both now agree. Found by the built-in self-test."],
        ] },
    { version: "3.110.0", build: "661", items: [
            [AlertTriangle, "Fixed: named programs showed the wrong reps on their main lifts", "Programs built on a set percentage plan — Main-Lift Waves, GZCLP, Texas Method and the rest — were showing a general rep range on their main lifts instead of the reps the plan actually calls for. Main-Lift Waves runs five reps a set across its waves, for example, and the app was asking for three to six. The plan's own prescription is now what you see."],
            [AlertTriangle, "Fixed: a cable fly could be treated as a main lift", "On one Main-Lift Waves day the second main lift had been swapped out, but the program still treated whatever took its place — a rear delt fly — as a heavy main lift. It is now treated as the accessory it is."],
        ] },
    { version: "3.109.0", build: "660", items: [
            [Timer, "More work in the same hour", "Sixty-minute sessions now pair exercises that use opposing muscles — a push with a pull, say — so you rest less between them. A session fits about fifteen percent more work and still finishes a little sooner, and far fewer muscles end up with no work at all. If your gym is too busy to hold two stations, or you would rather not superset, you can turn it off when you make a program."],
        ] },
    { version: "3.108.0", build: "659", items: [
            [Dumbbell, "Your gym and your experience are remembered", "Equipment you switch on or off while making a program now stays that way for the next one — it belongs to your gym, so it only changes when you change gym. And training experience is asked once instead of every time; you can change it in Settings."],
            [Layers, "Your barbell limit is respected everywhere", "If you cap how many barbell movements a session can have, that limit now holds all the way through. It used to be applied when the session was first laid out and then ignored by later adjustments, so you could still end up with two barbell lifts — a squat and a row, say — on the same day."],
        ] },
    { version: "3.108.0", build: "657", items: [] },
    { version: "3.108.0", build: "656", items: [
            [Layers, "Torso / Limbs trains your delts", "On the Torso/Limbs split, side and rear delt work now lands on the limbs day beside your arms — which is the reason that split exists. It was moving your arms there and leaving the delts behind on an already-full torso day, so rear delts finished a week well under what they need. They now clear it."],
        ] },
    { version: "3.107.0", build: "655", items: [
            [Layers, "Upper work lands on upper days first", "Shoulder or arm work is no longer put on a leg day just because that day had spare time — it goes to an upper day when one has room, and still lands on a leg day when nothing else can take it. Programs that deliberately mix, like full body, are unaffected."],
        ] },
    { version: "3.106.0", build: "654", items: [
            [Layers, "A three-day upper/lower that actually balances", "Upper and lower now alternate without resetting each week \u2014 sessions run upper, lower, upper, then lower, upper, lower. Over a fortnight each gets three sessions instead of an uneven two and one, which is how this split is meant to run and why three days never fit it before."],
        ] },
    { version: "3.105.0", build: "653", items: [
            [Layers, "Every training day matches its own name", "A day called \u201cUpper \u00b7 Horizontal\u201d now opens on a flat press rather than an incline, a hinge day gets a hinge, a pull day gets its pull. Each day states the movement it is built around and the builder honours it \u2014 before this, only four of seventy-two days said what they wanted and the rest were left to whichever variation happened to score best."],
            [PlusCircle, "Exercises you add now survive a shuffle", "An exercise you added yourself used to disappear the next time you shuffled the program, updated the engine or reset it. It is now carried across, kept on the same kind of day, and the time it adds is shown separately so your plan is never marked over target for work you chose to add."],
            [Activity, "Less filler, same training", "Roughly nine thousand sets of low-value volume removed across the program library, with fewer sessions running past their stated length."],
        ] },
    { version: "3.103.0", build: "651", items: [
            [Zap, "Updating or dismissing the engine notice now sticks", "Choosing to update a program, or dismissing the offer, was only being remembered until you navigated away \u2014 and the update button was also warning you that manual changes would be replaced on programs you had never edited, because the weekly schedule every program is born with was being counted as an edit. Both are fixed, and dismissing now stays dismissed until a genuinely newer engine has something new to say."],
            [Repeat, "Start a program again from week 1", "Two ways, both in the shuffle sheet: keep the exercises you have now, or go back to the ones it was first built with. Either way it starts again at week 1 and every workout you have logged stays exactly where it is."],
            [Award, "Volume targets now match your training age", "Minimum and maximum useful volumes are no longer the same for a first-year lifter and a ten-year lifter. Beginners grow on less, advanced lifters need more, and the app now scales both ends accordingly."],
            [Layers, "Focusing forearms or traps gives them real work", "Choosing either as a focus now sets an actual volume floor for it instead of leaving it to whatever your other lifts happen to provide."],
        ] },
    { version: "3.102.0", build: "650", items: [
            [Layers, "Reducing a muscle now actually reduces it", "Setting a muscle to reduce had no effect on how many exercises it got \u2014 across eight test programs the count was identical every time, and the volume sometimes went up. A reduced muscle no longer competes for its own exercises; it keeps what it earns from your compound lifts, plus a maintenance slot if it would otherwise drop too low. The freed slots go to the muscles you focused."],
        ] },
    { version: "3.101.0", build: "649", items: [
            [Layers, "Deleting a training cycle no longer leaves its blocks orphaned", "Removing a cycle while keeping its blocks left every block still pointing at the cycle that was gone. The library then drew them as a nameless \u201cTraining cycle\u201d card, tapping it dropped you on the all-cycles list, and the second block was hidden inside the group entirely. Blocks you keep are now kept as ordinary programs, and any library already in this state repairs itself the next time the app opens."],
        ] },
    { version: "3.100.0", build: "648", items: [
            [Award, "Your Strength Score and the level beside it agree", "The level printed next to the score is now the level of that score, and the trend line ends on the same number shown above it. Both count the same lifts, including the ones scored against a barbell equivalent."],
            [Sparkles, "What's new is a headline again", "Home shows the full description for the release you just installed and a one-line title for each older change. Nothing is dropped and the full log is still one tap away."],
        ] },
    { version: "3.99.0", build: "647", items: [
            [Layers, "Better full-body pattern rotation", "Rotation compares a broader layout while protecting muscle coverage, focus points, reduced muscles and session limits."],
            [Timer, "Stronger program checks", "Program and cycle selection check session ceilings across every training week. Invalid candidates cannot receive a clean score."],
        ] },
    { version: "3.98.0", build: "646", items: [
            [HardDrive, "Safer startup and saving", "Slow or unreadable storage no longer starts an empty account over your data. Retry or restore a backup from a dedicated recovery screen. Pending saves keep their order."],
            [Wand2, "Clearer program and cycle setup", "Generation shows a working state, prevents duplicate submissions, and keeps your answers if it fails. Focus limits and selected options are clearer."],
            [Layers, "Sheets behave consistently", "Keyboard focus stays inside the open sheet and returns to the right control when nested pickers close."],
        ] },
    { version: "3.97.0", build: "645", items: [
            [Target, "Focus and reduced muscles guide generation", "Focus inputs are consistent across program and cycle generation. Candidate selection respects your priorities and maintenance targets."],
            [Layers, "Cycles compare complete layouts", "New cycles compare several coherent candidates across all blocks before choosing a layout."],
            [Minus, "Reduced muscles keep less work", "A final volume pass trims eligible work while protecting other muscles and fixed prescriptions."],
        ] },
    { version: "3.96.0", build: "644", items: [
            [Activity, "Movement previews rebuilt", "Clearer figures and equipment, corrected pull-ups and core movements, machine-specific loading, and supported bench positions. Pause, slow down, or drag through any movement."],
            [Layers, "More resilient progression", "Cycle templates now keep their own progression when created from a percentage-based split. Malformed imported phase windows no longer produce invalid progression values."],
        ] },
    { version: "3.95.0", build: "643", items: [
            [Layers, "New cycles start in their intended phase", "Starting a cycle from a peak block no longer carries that peak into a fresh hypertrophy wave. Each block uses its template's own progression window."],
            [TrendingUp, "Next-cycle loads and explanations agree", "Training-max changes use this program's AMRAP results. The preview now explains the same AMRAP set used to calculate the new load, including when summary reps differ."],
            [Activity, "Exercise motion follows your preferences", "Figures react immediately when reduced motion changes, stop while the app is hidden, and restart cleanly when you return or choose another exercise."],
        ] },
    { version: "3.94.0", build: "642", items: [
            [Target, "Focusing a small muscle now changes your program", "The focus picker promises that each level adds an exercise for that muscle, and for the smaller ones it usually could not keep that promise \u2014 measured, focusing forearms twice left them with no work at all in 58% of programs, because adding an exercise would break the session's stated exercise count and there was no existing movement to add a set to. A focus point that cannot be filled any other way now trades: either a lift is exchanged for a version of the same movement that also works the muscle you asked for, or a slot comes from a muscle that has sets to spare. Your session keeps its length and its number of exercises, and the program is built both ways and compared, so a trade is only kept when nothing else came off worse. Neck is the exception \u2014 nothing else in the exercise library trains it, so the picker now says so instead of implying otherwise."],
        ] },
    { version: "3.93.0", build: "641", items: [
            [Layers, "A cycle's blocks show what makes them different", "Every block of a training cycle listed the same split, the same day count and the same emphasis \u2014 three identical pairs of lines for a three-block cycle, which is what they have in common by design, since a cycle is one program periodised. Those details now sit once on the cycle's own header and each block shows its name, so the list is about half the height and the block you're actually on is the one that stands out. A block you've edited to differ from its siblings still shows its own details."],
            [Plus, "The Create and Quick buttons sit at the bottom again", "On phones with a home indicator, the bar reserved space for it and so did the tab bar underneath \u2014 the same gap counted twice, which pushed the buttons up the screen and left a dead strip below them covering whatever card was behind. The space is now reserved once, by whichever is actually last on screen."],
        ] },
    { version: "3.92.0", build: "640", items: [
            [RefreshCw, "Minimizing a workout no longer restarts it", "If you swapped an exercise and chose \u201cUpdate my program\u201d, the workout you were in the middle of could come back empty \u2014 most visibly after closing the app and reopening it. Two things were wrong. The session was still describing the day the way it looked before the swap, so when you came back the app compared the two, decided the saved workout belonged to a different day, and threw it away; and it was making that check on every single redraw, so the workout was often already gone before you tapped resume. Both are fixed, and a changed exercise no longer costs you the session: the day is rebuilt from your program and every set you logged against a lift that did not change comes back with it. The lift you swapped out starts fresh, as it does when you swap mid-workout."],
            [HomeIcon, "Home shows you what changed, not everything it knows", "The strength score, muscle recovery and the weekly recap used to sit on Home every single day once you had trained even once \u2014 so the program you opened the app to start was below all three, and most days none of them had anything new to tell you. They now appear when they have something to say: recovery when rest is actually advised, the strength score when you set a PR, the recap when you have trained that week, and at most two at a time. Nothing is gone \u2014 all of it is still on Progress whenever you want it, and warnings you should act on, like a deload being due, are never rationed."],
        ] },
    { version: "3.91.0", build: "639", items: [
            [Activity, "Your second curl of the week trains the brachialis", "Every program picked the same incline curl for every biceps slot \u2014 one exercise took 53 of 53 biceps slots across the whole config space, because selection ranks by a single priority number and never looks at what the first pick already trained. When a week holds two or more biceps slots, the second now goes to a neutral-grip movement, which loads the brachialis and the forearm rather than repeating the same supinated curl. Programs with more than one curl went from none to all 21 carrying a neutral grip, and every program keeps its best supinated curl as the first pick."],
            [AlertTriangle, "The volume check stopped advising work you never asked for", "Forearms, traps and neck are accessory work the app does not program for you, so it has never offered to add sets to them. That silence turned out to rest on those muscles sitting at exactly zero: the neutral-grip curl above puts a fraction of a set into your forearms, and the volume check immediately started telling 126 programs to add forearm work. It now decides by whether the muscle is one the app programs, or one you have put a movement in yourself \u2014 not by whether the number happens to be zero. If you do train a muscle and are missing a direction of it, you still get told which movement closes the gap, which is the advice this rule was always meant to protect."],
        ] },
    { version: "3.90.0", build: "638", items: [
            [Activity, "Deadlifts now progress at the right rate on 5/3/1 and GZCLP", "The deadlift was being treated as an upper-body lift, so it went up in the small jump \u2014 5 lb a cycle instead of 10, half what those programs prescribe. Squats got the full jump, deadlifts did not, on every named program that uses both. It was invisible because the deadlift is filed under lower back rather than legs. Deadlifts now advance like squats, in pounds and kilos. Nothing else about your loads changes."],
        ] },
    { version: "3.89.0", build: "637", items: [
            [Activity, "Long sessions fill up to the length you asked for", "A two-hour session used to stop early \u2014 days came in around 80 minutes, because a day was capped at nine exercises no matter how much time was left. Long sessions can now hold eleven, and a day short of its target is filled with the muscles furthest behind rather than more work for the one that already has the most. Days finishing under their target dropped by 41%, and weekly minimums missed dropped too. Nothing is added past a muscle\u2019s ceiling, past the length you chose, or past what a named program prescribes; shorter session lengths are unchanged."],
        ] },
    { version: "3.88.0", build: "636", items: [
            [Activity, "Heavy days are no longer scheduled back to back", "A deadlift day followed by a squat day was only ever judged on which muscles the two shared \u2014 and a squat and a deadlift do not share many, so the app saw nothing wrong with putting them on consecutive mornings. Loading your spine hard twice in a row is a cost the muscle comparison could not see. It now counts, including between the last training day of your week and the first day of the next, which has no rest between it either. Across every program the app can build, back-to-back heavy days fell by about half. The cost is a small rise in how often two days share some muscle work, which is the lesser of the two problems."],
            [Activity, "The suggested week and your actual week are the same week", "The suggested-schedule calendar could show a completely different arrangement from the one your program was built with \u2014 same program, two different weeks, depending on which screen you looked at. They now come from one place."],
        ] },
    { version: "3.87.0", build: "635", items: [
            [Activity, "Side and rear delts stop being blocked by your pressing", "Every press gives your front delts work, and that counted toward \u201cshoulders\u201d as a whole. When the total crossed a limit, the app refused to add any more shoulder work \u2014 including the side and rear delt work you were actually short of, which pressing does nothing for. Two parts of the app were using different shoulder limits; they now use the same one. Rear delt shortfalls fell across the board, and no existing program changes."],
        ] },
    { version: "3.86.0", build: "634", items: [
            [Activity, "The app no longer asks you to train muscles it never planned for", "Your program is built to cover thirteen muscle groups. Six others \u2014 traps, lower back, adductors, abductors, forearms, neck \u2014 have always been accessory work you add if you want it, and the builder has never targeted them. The volume check did not know that, so it would tell you to \u201cadd three sets to your traps\u201d in a plan that was never going to include direct trap work, and the one-click fix would then pad some other exercise to satisfy it. Across a sweep of generated programs, roughly one in five suggestions was of that kind. Those are gone. Warnings that you are doing too MUCH of something are unchanged and still apply to every muscle, and anything you add yourself still shows up in your volume charts."],
        ] },
    { version: "3.85.5", build: "633", items: [
            [Activity, "The share code is checked by using it", "Sharing a program hands over a short code that rebuilds the plan on someone else\u2019s phone. There is now a check that opens the share sheet, takes the code it shows, decodes it and rebuilds the program \u2014 then compares it lift by lift against the original. It also confirms that a program the code format genuinely cannot carry says so instead of handing out a code that would rebuild the wrong plan."],
        ] },
    { version: "3.85.4", build: "632", items: [
            [Activity, "Your weekly schedule is checked end to end", "Which weekday each session lands on is not decoration \u2014 the app uses it to work out how much rest a muscle got, and three separate bugs in the past came from a screen and the engine disagreeing about it. The schedule sheet is now its own component with a check that taps through it the way you would, saves, and then confirms the engine reads back exactly the week the sheet wrote. Nothing changed on screen."],
        ] },
    { version: "3.85.3", build: "631", items: [
            [Activity, "Program settings, tested the way you use them", "The program settings sheet is now its own component with a check that drives it exactly as a thumb would: open the program, open settings, pick an assistance style, save, commit \u2014 then read back what was stored and confirm it is the program the builder makes for that choice. Nothing changed on screen. This is the first slice out of the app\u2019s largest screen; the rest follow the same way, one piece and one check at a time."],
        ] },
    { version: "3.85.2", build: "630", items: [
            [Activity, "One type scale", "Text across the app was set at fourteen different sizes between 8\u00bd and 18 points, in half-point steps \u2014 the fingerprint of hundreds of small decisions made one screen at a time. It is now eight sizes on one scale, and a check refuses a new one. Half-point sizes rounded up, never down, so nothing got smaller; the change is subtle on any one screen and visible as consistency across all of them."],
        ] },
    { version: "3.85.1", build: "629", items: [
            [Activity, "Section labels look the same everywhere", "The small uppercase label above a section \u2014 \u201cAssistance work\u201d, \u201cThis day hit\u201d, \u201cAdd a gym\u201d \u2014 was drawn 113 slightly different ways across the app: seven font sizes, five letter-spacings. It is now one definition, used in 79 places, and a check refuses a hand-drawn one. Nothing else moved; this is the first of the visual clean-ups."],
        ] },
    { version: "3.85.0", build: "628", items: [
            [Activity, "A 40-minute plan is now a 40-minute plan", "The program builder priced a session by its sets, warm-ups and rests, and the plan screen priced it the same way plus the minutes every session actually has between exercises \u2014 walking to the next station, loading the bar. So the builder would declare a day fitted at 40 minutes and the plan would show you 47. Across every program the app can build, the builder believed 96 of 2,880 days ran over their limit; the number on screen ran over on 858 of them. From engine 15 there is one price for a day, and it is the one the builder holds the session to. The cost is stated plainly: with the minutes between exercises counted, fewer lifts fit, and about 4% fewer sets are programmed at a given session length \u2014 the sets you were never going to have time for. If you want them back, pick the next session length up; that is what the setting is for. Existing programs are unchanged."],
            [Activity, "What a 20-minute strength session actually costs", "Two heavy compounds with proper rest take about 30 minutes, not 20 \u2014 and the honest pricing now says so on the plan instead of hiding it. That is the one place the app still cannot fit what was asked, and it now shows it rather than pretending."],
        ] },
    { version: "3.84.0", build: "627", items: [
            [Activity, "Jack Shit, Triumvirate and 5\u00d710 Supplemental now build the program they name", "Those three assistance styles were saved with your program, printed on screen and carried in every share code \u2014 and the program builder never read them. The gallery's \u201cMain-Lift Waves \u00b7 5\u00d710\u201d preset came out with a full slate of accessories, and \u201cJack Shit \u2014 main lift only, nothing else\u201d produced seven lifts a day; only re-picking the style in settings changed anything, and that path rebuilt each day with an old version of the selector and skipped every repair step. From engine 14 the style shapes the program at creation: Jack Shit is the four main lifts and nothing else, Triumvirate and 5\u00d710 are the main lift plus two accessories, and switching styles in settings now rebuilds the whole program the same way. Programs you already have are unchanged unless you switch."],
            [Activity, "Triumvirate and Jack Shit programs can be shared by code", "A share code could carry the 5\u00d710 style but not the other two, so those programs silently fell back to the long text share. All three now travel in the code, and a shared Jack Shit arrives as Jack Shit."],
        ] },
    { version: "3.83.3", build: "626", items: [
            [Activity, "Every engine rule now has a name", "A program keeps replaying under the engine version that built it \u2014 that is what makes a seed, a share code and a reroll reproduce the layout you saw. The cost was that every rule an engine added lived in the code as a bare version number, thirty-nine of them, and the only way to learn what engine 10 changed was to search for the number. Every one of those rules is now listed once, by name, next to what it does and where it is applied \u2014 and a check refuses any future rule written the old way. Programs are unchanged to the byte."],
            [Activity, "Exercise selection takes its settings by name", "The routine that picks a day's exercises took eighteen unnamed arguments in a fixed order. One of the two places that called it passed only nine and silently accepted defaults for the rest \u2014 including which engine version to use. Both now pass every setting by name, so an omission is visible where it happens. Nothing changed in what gets picked; the omission itself is now recorded as a decision rather than an accident."],
        ] },
    { version: "3.83.2", build: "625", items: [
            [Activity, "The volume repair engine is now eight named steps", "After the app picks your exercises, a second engine repairs the week: it fills each session toward the length you asked for, holds every muscle at its minimum, guarantees no movement pattern is left out, trims what is over its ceiling, and last of all trims high-frequency work the plan cannot recover from. That engine was one function of sixteen hundred lines. It is now eight named steps in a declared order, sharing one set of helpers, with the engine-version rules visible in the list rather than buried between passes. Every program the app can build was generated on both versions and is identical to the byte; the sweep that guards every generation change moved by zero. Reordering two steps changed 1,019 of them, which is how you know the order is the engine."],
        ] },
    { version: "3.83.1", build: "624", items: [
            [Activity, "Nothing in your programs changed \u2014 the builder underneath them did", "The program builder used to be a long hand-written sequence of steps with the rules for older program versions threaded between them. It is now one readable list of named stages, each with the condition it runs under. Every program the app can build was generated on both versions \u2014 12,420 of them, across every engine version the app has ever shipped \u2014 and they are identical to the byte. The point is what comes next: the engine can now be improved one stage at a time with the whole sequence in view, rather than by adding one more patch to a function nobody could read end to end."],
            [Activity, "Every build of the app is now reproducible", "The app is assembled from a handful of libraries, and one of them was allowed to drift between versions. A fresh build of the same source came out twelve bytes different from what you were running \u2014 harmless here, but a build that cannot be reproduced cannot be trusted to prove a fix. Every library is now pinned to the exact version that shipped, and a clean install rebuilds the current app byte for byte."],
        ] },
    { version: "3.83.0", build: "623", items: [
            [Activity, "Programs named after a published routine now run that routine", "If you picked 5/3/1, the deadlift day did not contain a deadlift \u2014 it contained a Romanian deadlift 35 times out of 40, because the app chose the lift by which muscles the day was meant to work rather than by name. GZCLP's deadlift day had the same problem. The mechanism to pin a program's main lifts had been in the app all along, but it only ran if you arrived through the gallery; picking the same program from the wizard skipped it, and you got something wearing the name. The main lifts are now fixed whichever way you reach them, and the percentage scheme the program is named for comes with them."],
            [Activity, "The Texas Method's light day is light again", "Texas prescribes 5\u00d75 squats on the volume day, a deliberately easy 2\u00d75 on the recovery day, and one heavy set on the intensity day. The app was prescribing four working sets on all three, including the one designed for recovery \u2014 so you squatted double what the program asked on the day meant to let you recover, and the app then noticed the fatigue and suggested you cut sets. The program's own set counts now win for the lifts it prescribes. Accessory work is still ours to program."],
            [Activity, "A program is only offered at session lengths it can be run in", "A 5/3/1 main lift is three work sets plus warm-ups \u2014 twenty to twenty-five minutes before any assistance. The app was offering 5/3/1 at \u201cup to 20 minutes\u201d and GZCLP too, where the two main lifts filled every slot in the week and left no room for a row, a curl or anything else: some weeks trained no back at all. These programs now appear only in the brackets they actually fit, the same way a four-day program is only offered at four days. The same applies at the top end \u2014 two hours of a beginner template is not that template either."],
            [Activity, "GZCL programs are built from their own tiers", "A GZCLP day is a heavy main lift, a moderate second lift, and one or two high-rep accessories \u2014 and the accessories are where the program deliberately puts your back work, because the four barbell lifts contain no pulling at all. The app was sizing these days from your session length instead and filling the spare slots with whatever coverage wanted, which is how a GZCLP week ended up with curls and calf raises and no rows. The tiers now decide how many movements a day has and what the accessories are for; your equipment and your actual weak points still decide which movements."],
            [Activity, "You are never told to cut a muscle already at its minimum", "If a muscle was trained just enough and you were recovering poorly, the advice was to cut a set \u2014 which takes it below the point where training earns anything at all. Below the minimum, fatigue is a spacing problem, not a volume one, and the advice now says so instead."],
        ] },
    { version: "3.82.0", build: "622", items: [
            [Activity, "A new program no longer opens with days already ticked off", "If you built a new program on a split you had trained before, some of its days showed up already completed before you had done anything. The app names a program's days after the split \u2014 an upper/lower program always calls them Upper A, Lower A and so on \u2014 which is deliberate, because it is what lets a program keep your history when you regenerate it. But the completed markers were matching those names against your whole training history rather than against this program's, so last month's sessions were ticking off this morning's plan. Completion is now scoped to the program that earned it. Regenerating a program still keeps its ticks, and older sessions logged before the app tracked this are still counted rather than thrown away."],
        ] },
    { version: "3.81.0", build: "621", items: [
            [Activity, "Your training days are arranged so back-to-back sessions clash less", "The app decides which day of the week each session lands on, and it was solving the wrong problem \u2014 spreading overlap evenly around a ring of days as though every session sat the same distance from the next. Your week has rest days in it. On a five-day plan only three of the five pairs are genuinely back-to-back, and which two sessions landed side by side was left to chance. It now minimises the worst clash specifically: the one morning you would train a muscle that is still sore. Across every program the app can build, the volume shared by consecutive days fell by nearly half at the median, and the worst case on a split routine went from 28 shared sets to 15. No exercise selection changed and no muscle gets more or less work \u2014 only the order of your week. Programs you have already saved keep the schedule they were built with."],
        ] },
    { version: "3.80.0", build: "620", items: [
            [Activity, "Every week now tells you what it is for", "The week chips in your plan told you what a week costs \u2014 sets and minutes \u2014 and nothing about what it is doing. Now each one comes with a line: what it is (introduction, accumulation, intensification, peak, deload), the effort you should be leaving in the tank, the rep bracket on your main lift, how many sets have been added since week 1, and when the last-set techniques start appearing. Every word is read from the same prescription the session screen renders, so it cannot drift into describing a plan you are not actually running."],
        ] },
    { version: "3.79.0", build: "619", items: [
            [Activity, "Your shoulders finally get trained", "About one program in ten trained your side delts not at all \u2014 and nothing in the app could see it, because side delts are part of the shoulder rather than a muscle of their own. That is now about one in a thousand. The cause was that the app decided whether an exercise fitted your session using a cost that left out setup, walking to the machine and loading the bar, while the time it SHOWED you included all three. It packed sessions against a budget it was not really keeping, and the first thing squeezed out was the small isolation work at the end."],
            [Activity, "Three engine improvements, switched on together", "The rule that settles competing needs, the fix for de-emphasising a muscle, and honest session pricing have all been written and measured over the last several releases. They are now live. Across every program the app can build, muscles trained not at all dropped by 7,630 muscle-weeks and no session got longer. Some of those muscles now sit below the ideal amount rather than at zero \u2014 that is the trade, and a little of something beats none of it."],
            [Activity, "No program trains zero back", "A handful of short two-day plans came out with no pulling work at all \u2014 no rows, no pulldowns, nothing for your back or biceps in the entire week. The step that guarantees every movement pattern is covered was refusing to act, because the only slot it could trade was a lateral raise and a separate rule protected shoulder work above all else. A week that trains no back is a bigger problem than a week light on side delts, so the pattern check now wins that tie \u2014 but only as a last resort, after every trade that costs nothing has been tried. Across every program the app can build this moved 497 muscle-weeks off zero."],
            [Activity, "Where a 20-minute plan still cannot cover everything", "In a handful of two-day, 20-minute plans there are four exercise slots for the entire week, and no arrangement of four slots trains everything. The app no longer squeezes in a fifth by pretending the session is shorter than it is; instead it tells you plainly that moving to a 20\u201340 minute session closes most of the gaps, and how many."],
        ] },
    { version: "3.78.0", build: "618", items: [
            [Activity, "Focusing a muscle was making that muscle worse", "Picking a muscle to focus on could take it from 28 sets a week down to 18, and clicking it a second time was more likely to hurt than to help. The cause: focus made a muscle win more of the contests for a slot, and the slots it won were isolation work \u2014 so your overhead presses got traded for lateral raises and you ended up with less shoulder work than if you had never focused at all. Focus now asks for what it actually means: one more slot for that muscle, added on top, which can never cost it volume at the point it is granted. It still loses to any muscle that is not yet trained enough, because a preference should not buy away adequate training. Written and measured, switched on in a later release."],
        ] },
    { version: "3.77.0", build: "617", items: [
            [Activity, "The app and its own planner now agree on what \u201ctoo much\u201d means", "The program builder deliberately stops trimming once a muscle is within half a set of its recovery ceiling \u2014 sets come one at a time, so cutting a whole set to shave four tenths off lands further from the mark than leaving it. But the screens that judge your week had no such tolerance, so they called the builder\u2019s own output over the limit. That is what was driving the set-cutting. Both now read one number. Measured across 756 programs: the largest overshoot anywhere is four tenths of a set, and none of them is reported as over the limit any more."],
            [Activity, "The volume wave shows your deload, and shows the right weeks", "The chart in your plan\u2019s Blueprint was drawn one week behind the week chips beside it \u2014 same numbers, shifted along \u2014 and it left the deload out entirely, so the one card meant to show you the shape of your block could not show the trough at the end of it. The deload is now a bar of its own, marked, and every column matches the week it is labelled with."],
        ] },
    { version: "3.76.0", build: "616", items: [
            [Activity, "Your program is no longer trimmed for following it", "If you did exactly what your program prescribed, the app will not turn around and cut sets from it. The volume advice reads what you logged, and it had no way to tell \u201cyou trained more than we asked\u201d from \u201cyou did precisely what we asked.\u201d So a week that came out four tenths of a set above a recovery ceiling \u2014 a ceiling the app\u2019s own plan had set \u2014 was answered by removing two sets, every session, forever. Now the plan wins for its own volume, and when a plan really is above its ceiling the app says so and points at the program instead of quietly shaving it. Train MORE than the plan asked and the adjustment still applies, exactly as before \u2014 that is real extra load and the app should react to it."],
        ] },
    { version: "3.75.0", build: "615", items: [
            [Activity, "The rule that settles competing needs is written", "When two parts of your program both need work and there is only room for one, the app now has a single rule for who wins: a muscle getting no work at all beats a muscle that is merely under-trained, then the bigger shortfall, then the cheaper option. It is written and measured but not yet switched on, so your programs are unchanged in this release. Measured on all 24,840 configurations, it takes programs that train your side delts not at all down by 14%."],
            [Activity, "A muscle trained not at all was invisible to our own testing", "The measurement that guards every program change counted muscles that were under-trained, but not muscles that got no work whatsoever \\u2014 for every muscle except the side delts. So the worst thing the program builder can do was the one thing nothing watched, and a fix that took a muscle from nothing to something registered as making things worse. It is now counted, and the number is large: roughly half of all inadequately-trained muscle-weeks are muscles trained not at all. Nothing about your programs changes here \\u2014 this is the instrument, and several improvements already written have been waiting on it."],
        ] },
    { version: "3.74.0", build: "614", items: [
            [Activity, "The program allocator is now a single queue", "The second and last of the two gap-filling steps has been converted. The step that guarantees your side and rear shoulder work no longer decides and acts on its own \u2014 it states what it needs alongside every other request, and one decision point grants them. Programs are identical to before, verified across all 24,840 configurations the app can generate. Now that both steps share one queue, the next release can change how competing needs are settled by changing a single rule, so a muscle left at zero stops losing to a top-up that merely ran earlier."],
        ] },
    { version: "3.73.0", build: "613", items: [
            [Activity, "First half of the new program allocator", "The step that fills gaps in your program used to decide and act in one motion, which is why fixing one thing kept breaking another. It now states what it needs and a single decision point grants it. This is the first of two such steps to be converted, and it produces byte-for-byte the same programs as before \u2014 verified across every configuration the app can generate. The change is the groundwork that lets the next release resolve conflicts between competing needs properly."],
        ] },
    { version: "3.72.0", build: "612", items: [
            [Share2, "Share codes are ready for the new program engine", "A program share code carries the engine version that built it, so whoever opens it rebuilds exactly the program you saw. That field was one bit too small for the engine versions now in development \u2014 a code made by a newer engine would have quietly rebuilt as something else on your friend\u2019s phone, with no error. The field is now wider, every code already in circulation still opens exactly as before, and the check that was supposed to catch this has been fixed too: it only verified that a version was present, not that it was the right one."],
        ] },
    { version: "3.71.0", build: "611", items: [
            [Activity, "Groundwork, and a dead end worth recording", "Work continues on rebuilding how the app decides what goes into your program. This release adds no changes to the programs themselves. A promising fix for the muscle-reduce problem was built and measured, produced the best result so far on that specific issue, and made two other measures noticeably worse \u2014 so it was held rather than shipped. That is now the fifth such attempt, and together they confirm the larger rebuild is necessary rather than optional."],
        ] },
    { version: "3.70.0", build: "610", items: [
            [Check, "The muscle focus and reduce options are now fully measured", "Two of the program creation questions \u2014 which muscles to focus on and which to reduce \u2014 were never covered by the app\u2019s internal quality measurements, so problems with them could not be detected. They are now part of every measurement run, which tripled its size. That immediately confirmed a real issue being worked on: reducing a muscle can currently remove it from your program entirely instead of just training it less. A corrected version is built and held back until it can ship without side effects."],
        ] },
    { version: "3.69.0", build: "609", items: [
            [Activity, "Every build step now reports what it wanted", "The last of the program-building steps was connected to the new request tracking, completing the groundwork. Programs are unchanged. The full picture shows where the app is genuinely short of room: forty-minute sessions run completely full and still fall short of the number of exercises they promise, while two-hour sessions use only about three quarters of the time you set aside. Both are now measured rather than guessed at."],
        ] },
    { version: "3.68.0", build: "608", items: [
            [Activity, "Measuring what your program wanted but could not fit", "Building a program involves several steps that each try to add work, and most of what they ask for does not fit in the time available \u2014 it was simply dropped, unrecorded. The app now tracks every request and whether it was granted. Programs are unchanged. The first measurements were surprising: forty-minute sessions are the most contested of any length, granting only one request in five, and one step is turned down 86% of the time yet still occasionally outbids more important work purely because it runs earlier."],
        ] },
    { version: "3.67.0", build: "607", items: [
            [Activity, "Groundwork for a smarter program builder", "The part of the app that fills gaps in your program is being rebuilt so that every step states what it needs and one place decides what actually fits, instead of several steps each changing the program in turn and undoing one another. This release lays the first piece of that groundwork and changes nothing about the programs it produces \u2014 verified against every measurement the app has. It already revealed something useful: the step that tops up under-trained muscles asks for roughly fourteen times more than it ever gets, and nothing was recording those refusals."],
        ] },
    { version: "3.66.0", build: "606", items: [
            [Activity, "Naming the build steps correctly", "The build trace added last release grouped several steps under the wrong name, which made one of them look responsible for far more of your program than it actually is. The steps are now labelled accurately. Nothing about how programs are built has changed \u2014 but what the trace reports about it is now true, which matters for everything built on top of it."],
        ] },
    { version: "3.65.0", build: "605", items: [
            [Activity, "The build trace now goes one level deeper", "Filling out your program is not one step but several \u2014 topping up neglected muscles, covering missing movements, capping anything excessive \u2014 and the trace added last release could only see the group as a whole. It now shows each step separately. That immediately explained a problem that had resisted three earlier attempts: on very short sessions, one step tops up shoulder work using the last available slot, and a smaller muscle ends the week with none."],
        ] },
    { version: "3.64.0", build: "604", items: [
            [Activity, "Seeing exactly how a program gets built", "Your program is assembled by a chain of steps \u2014 pick the exercises, fill gaps in muscle coverage, merge duplicates, cap anything excessive, trim to fit your session length. Until now there was no way to see what each step did, only the finished result, which made some problems very hard to track down. There is now a full trace of every step: what it added, removed or swapped, how it changed each day\u2019s length, and which muscles gained or lost volume. It found a real issue on its first use."],
        ] },
    { version: "3.63.0", build: "603", items: [
            [Check, "Checking the checks", "Under the hood, this app is held together by a large set of automated checks that run on every build. This release adds one that audits the others \u2014 because a check that has quietly stopped measuring anything does not go quiet, it goes green. It immediately found that programs for the \u201cbrand new to lifting\u201d experience level had never been measured by any of them, so that entire group of programs was going unverified. It is now covered."],
        ] },
    { version: "3.62.0", build: "602", items: [
            [Clock, "A twenty-minute session is now twenty minutes", "It never was. Every short session the app built ran about ten minutes long \u2014 a 20-minute plan that actually took thirty \u2014 and the app had no way of noticing, because the checks that watch session length skipped short sessions entirely. Two exercises at three hard sets simply does not fit twenty minutes, so short sessions now prescribe two working sets instead of three. Fewer sets, but the session is the length you asked for, and the time saved often makes room for a third movement. Every session length in the app now finishes inside the band you picked."],
            [Check, "The exercise count shown when you pick a session length is now true", "Picking a session length showed you roughly how many exercises to expect, and for the shortest option that number was wrong \u2014 it advertised about five, more than it promised for a forty-minute session, and delivered two. The programs were always right; only the label was wrong. It now shows what you will actually get."],
        ] },
    { version: "3.61.0", build: "601", items: [
            [Activity, "Every week now trains your back", "About one program in ten contained no pulling work at all \u2014 no rows, no pulldowns, nothing for your back \u2014 for the whole week. Measured across 6,300 generated programs, 599 of them had it, and it was always the same pattern missing. It happened even with a full gym available: the app allocated slots muscle by muscle, and because back work is split across three muscles that each rank below chest or quads on their own, a short session could fill up before any of them earned a place. Two things now prevent it. When a movement pattern is missing and there is room, the app adds one. When there is no room, trimming a session to fit the clock is no longer allowed to take the last of it \u2014 the same protection your side and rear delts already had. Your main lift is never affected. Six configurations remain where four total exercises genuinely cannot cover everything; for those the app tells you what would fix it, as it already did."],
            [Shield, "Short sessions no longer lose a whole shoulder head", "Fitting a session to the clock had one last resort that ignored every protection above it, so it could drop the only side- or rear-delt movement in a program. Across the full configuration sweep this affected 370 programs; it now affects 243, and none of the remainder are caused by trimming."],
        ] },
    { version: "3.60.0", build: "600", items: [
            [Sparkles, "New programs are the best of six, not the first one rolled", "Building a program has always involved an element of chance \u2014 the app rolls a number and that decides which lifts land in which slots. It was handing over whatever came out of the first roll without ever looking at it, and the roll matters more than it sounds: measured across 126 setups, changing nothing but that number moved weekly volume by about two sets a muscle, and left a muscle with no work at all in roughly one program in six that a different roll would have covered. The app now builds six versions of your program, checks each one against your session length, your muscle coverage and its own volume targets, and gives you the best of them. Nothing else changes \u2014 your program still has a shareable code, still rerolls, still rebuilds exactly as before. It is simply no longer the first thing the dice produced."],
        ] },
    { version: "3.59.0", build: "599", items: [
            [TrendingUp, "An easy week no longer costs you weight permanently", "The first week of a block is meant to be a little easier \u2014 more reps left in reserve, not a lighter bar. But the load was being sized against that eased target, so a new block started lighter than the last one finished, and the following weeks held that weight and built reps instead of climbing back. The reduction stuck, and the next block started lower again. Measured over six blocks, a lifter following the program exactly went 95 to 85 to 80 and never recovered \u2014 one notch down per block, indefinitely. Easy weeks now keep your working weight and simply ask less effort of it. A genuine drop in strength still lowers the load, from your actual performance rather than the calendar."],
        ] },
    { version: "3.58.0", build: "598", items: [
            [Brain, "Recovery is judged against your program\u2019s own spacing", "If you train a muscle every day or two \u2014 a five-day full body rotation, say \u2014 you were being eased back constantly. The check that protects a day you trained exactly as scheduled required a recovery reading of 70, which quietly assumed every program leaves a muscle about two days. On a schedule built around 24-hour gaps the reading after a hard session is around 66, so chest, back and legs were all judged under-recovered every single day and trimmed, no matter how closely you followed the plan. Recovery is now measured against what your schedule\u2019s own spacing can realistically deliver, so training on plan counts as on plan. A genuinely bad reading still eases the day back."],
            [Activity, "Effort notes stay inside a range you\u2019d actually train in", "The \u201c\u2248 RIR\u201d note beside a set could print figures like 7.5, or even a negative number when a weight was heavier than the reps asked for. Those were arithmetically true and useless as targets. The note now stays quiet outside a sensible range and shows your program\u2019s number instead."],
        ] },
    { version: "3.57.0", build: "597", items: [
            [AlertTriangle, "Deload weeks no longer cost you your working weight", "A deload is prescribed at a lighter load on purpose \u2014 but once you logged it, it became the weight the app progressed you from. Train a block at 95, deload at 55 as instructed, log it, and the next block started you at 55. Every deload quietly reset you to about 60% and you climbed back from there, so following the deload as told meant never really moving up across blocks. It showed up as \u201cthe app never progresses me\u201d rather than anything obviously broken. The next load is now worked out from your last real training week, skipping the deload \u2014 while the deload week itself still lightens as it should."],
        ] },
    { version: "3.56.0", build: "596", items: [
            [Clock, "The app notices when your sessions don\u2019t fit your day", "Every workout you finish has always recorded how many of the prescribed sets you actually did, and nothing ever looked at it. That mattered more than it sounds: everything else in the app reads what you LOGGED, so leaving the last two exercises undone each session looked like you were simply training less \u2014 and the response was to prescribe more, to a session that was already too long. If you consistently finish well under your prescribed sets across at least six real sessions, the up-next card now says so and suggests a shorter session. One abandoned workout won\u2019t trigger it, and finishing your work never will."],
        ] },
    { version: "3.55.0", build: "595", items: [
            [TrendingUp, "Stalled lifts get the reason that actually fits", "When a lift stopped setting PRs the app could tell fatigue from ordinary noise, but everything else came back as \u201cyou\u2019ve hit a ceiling \u2014 deload and rebuild\u201d. Two common causes were being missed. If the muscle is getting less weekly work than it needs, that\u2019s under-training, not a ceiling, and deloading is the opposite of the fix \u2014 you\u2019ll now be told how many sets it\u2019s getting against how many it wants. And if a lift has flattened while your other work for the same muscle keeps climbing, the muscle is fine and the movement has gone stale, so you\u2019ll be told to swap the exercise rather than change the program. Falling reps with rising effort is still read as fatigue first, whatever the volume numbers say."],
        ] },
    { version: "3.54.0", build: "594", items: [
            [Activity, "One place to ask how much work a muscle is getting", "Internal groundwork, no change to your programs. Two separate lookups answered that question \u2014 one for muscles, one for the individual heads of a muscle like the side and rear delt \u2014 and asking the wrong one returned nothing, which looked exactly like a muscle getting no work at all. That misread caused a real misdiagnosis while building the last release. There\u2019s now a single lookup covering every muscle and every head, where an untrained muscle reads as zero and only a name that isn\u2019t a muscle reads as nothing, so the two can never be confused again."],
        ] },
    { version: "3.53.0", build: "593", items: [
            [Info, "When a muscle is short, we tell you what would actually fix it", "If your days, session length and equipment don\u2019t leave room for a muscle, the app used to say a longer session would cover it \u2014 without checking. Sometimes that\u2019s wrong: at two days a week no session length rescues a muscle that has no day to train on, and booking ninety minutes on that advice wastes your time. The app now rebuilds your program under each single change you could make \u2014 a longer session, another training day \u2014 and tells you which one actually closes the gap and how much of it. When nothing single-handedly helps, it says so plainly instead of inventing a fix, because your constraints being the limit is a real answer."],
        ] },
    { version: "3.52.0", build: "592", items: [
            [Activity, "Adding a training day now actually adds training", "Going from four days a week to five used to buy you almost nothing \u2014 on a full-body plan the whole week went from 106 sets to 107, and eighteen individual muscles came out with LESS work than they had on fewer days. The targets the generator filled to were fixed numbers for four muscles that happened to sit at the bare minimum, so once they were met it stopped, no matter how much room your week had. Targets are now drawn from each muscle\u2019s own range and scale with how often you train it, and they cover every major muscle rather than four."],
            [Layers, "Side and rear delts are trained on purpose", "The generator treated shoulders as one muscle, so it could answer a rear-delt shortfall by adding a press. Each head is now accounted for separately, and 177 fewer generated programs contain no side-delt work at all."],
            [Zap, "Muscles are filled in order of need, not order of code", "Targets were satisfied one at a time down a fixed list, so whatever sat at the end of that list got whatever was left \u2014 abs came out at zero sets on some plans, and calves were short on others. Each pass now serves whichever muscle is furthest below its target, so position in a list can\u2019t starve anything."],
            [Clock, "Sessions keep the exercise count they promise", "The wizard tells you roughly how many exercises to expect. The generator only ever checked the time, so it could build 8 or 9 movements into a session advertised as 7 while still landing inside the minutes."],
            [AlertTriangle, "A set trimmed for one muscle no longer lands on another", "When a session was shortened to fit your time, the per-exercise adjustments didn\u2019t move with the exercises. An adjustment meant for one lift could end up applied to a different one \u2014 in one case removing a calf set that a decision about back work had asked for. Custom set counts, superset links and round counts were all affected the same way."],
            [HelpCircle, "The coverage notice tells you what\u2019s actually short", "It only spoke when a muscle had literally zero sets. Now that shortfalls get spread rather than concentrated, that meant a short session could leave six muscles under their minimum and say nothing at all. It now names anything meaningfully short, and still stays quiet on long programs where everything is covered."],
        ] },
    { version: "3.51.0", build: "591", items: [
            [TrendingUp, "Easing back after a missed set no longer overshoots", "If you came up short of the bottom of a rep range, the app eased the weight back \u2014 but it sized the new weight for the TOP of the range while still asking you for the bottom. On a wide range like 10\u201320 reps that meant a weight picked for 20 reps and a set of 10, which is barely any effort at all. It also made the effort note beside the set report things like \u201c\u22487.5 RIR\u201d, which was accurate about the weight and useless as a target. The eased weight is now sized for the reps you\u2019re actually asked to do, so a small miss gets a small cut."],
        ] },
    { version: "3.50.0", build: "590", items: [
            [Layers, "The split we suggest is now the one that measures best", "The suggested split came from a short hand-written rule \u2014 three days meant full body, four meant upper/lower, five or six meant push/pull/legs. Nothing ever checked whether those were actually the best fit. Scoring every split that supports your day count against how well its week lands each muscle in its productive range, the old suggestion never ranked better than third for any combination of days, goal and experience. Push/pull/legs at five days was a clear example: it only has room for one leg day, so legs came out at the same volume as a three-day program while chest and back climbed past their useful ceiling. Suggestions now come from that scoring. Five days for muscle growth suggests full body; six still suggests push/pull/legs, which genuinely wins there; three days for strength suggests one of the dedicated strength templates that were in the app and never recommended. Beginners are kept away from six-day body-part splits regardless of score. Every split is still yours to choose \u2014 this only changes what we suggest first."],
        ] },
    { version: "3.49.0", build: "589", items: [
            [BarChart3, "The volume load wave shows every week again", "On longer blocks the last weeks of the chart looked missing. The row the bars sit in had a fixed height that was about 22px shorter than a full-height column needs once its set-count and week labels are counted, and because the bars hang from the bottom, anything that didn\u2019t fit was cut off the top. Bar height rises with planned sets and a block ramps up, so the tallest columns are the last ones \u2014 which is why the early weeks looked fine and the end of the block appeared to be cut off. The chart was drawing all of it; you just couldn\u2019t see the top. The row now sizes itself to whatever it\u2019s drawing, so it can\u2019t clip at any block length."],
        ] },
    { version: "3.48.0", build: "588", items: [
            [Save, "Starting a workout no longer looks like editing your program", "Leaving the plan screen after a session would ask whether to keep changes you never made. Right before a workout the app tunes that session\u2019s set volume to how you\u2019ve been recovering, and writes the result onto the copy of the program you have open. The check for unsaved changes compared everything, so it saw those two app-written values and concluded you\u2019d edited your program. They\u2019re rebuilt from scratch before every session and never carried forward, so there was never anything there to save. The check now ignores them, and a real edit \u2014 a swapped exercise, a rename, a changed setting \u2014 is still caught exactly as before."],
        ] },
    { version: "3.47.0", build: "587", items: [
            [Calendar, "Following your plan no longer costs you sets", "If a muscle looked under-recovered, the app could cut a set from that day \u2014 unless you were training on the schedule your program set out, in which case the plan was supposed to win. That exemption was measuring against the wrong week. It assumed your training days were spread evenly across seven, so on a five-day week it expected about 34 hours between sessions; your actual schedule puts two of them back to back, 24 hours apart. Turning up on Tuesday exactly as written looked like turning up early, the exemption was refused, and the set was cut. It now measures against the real weekday spacing your program schedules. A genuinely bad recovery reading can still ease a day back \u2014 that part is unchanged."],
        ] },
    { version: "3.46.0", build: "586", items: [
            [Ban, "You can unban an exercise again", "Banning was one tap and permanent \u2014 the only way back was Settings, which unbans everything at once. Open any exercise in the library and the ban button is now a toggle: tap it once to ban, tap it again to unban. The two places that ban an exercise and immediately swap in a replacement are unchanged, so a second tap there still means what it always did."],
            [Activity, "The one-click volume fix understands the forearm properly", "When a muscle came up short, the fix was always \u201cadd a set\u201d. For forearms that was wrong: carries, hangs and pinches are isometric holds that never take the wrist through a range, so if your program only had grip work, adding sets to it couldn\u2019t fix anything. The app now checks whether wrist flexion and extension are actually trained, and when one is missing it names the movement that closes the gap instead of quietly adding a set that does nothing. Same for side and rear delts, which get nothing from pressing."],
            [HelpCircle, "The effort shown beside a weight is one that weight can deliver", "On the styles that hold the load and build reps, the weight came from your progression and the target RIR came from the block plan \u2014 and the two were never checked against each other. If you did 150\u00d79 with one rep left, the app could still print \u201c3 RIR\u201d next to the same 150, which is not a set you can do. Sets now show the reserve the weight actually leaves, marked with \u2248 so you can tell it apart from the plan\u2019s number. The weights themselves are unchanged."],
            [Activity, "The after-workout feedback tells you what will actually happen", "The \u201c+ set\u201d and \u201c\u2212 set\u201d badges printed your rating back at you rather than what the app was going to do. Sometimes there was no room \u2014 the muscle was already at the top of what you can recover from, or every exercise for it was at its set ceiling \u2014 and nothing changed. And your rating was never the only input: your logged volume adjusts sets on its own, which is why sets were being trimmed on weeks you had marked as feeling fine. The badge now shows the real change, says \u201cno room\u201d when there isn\u2019t any, and tells you when the change came from your logged volume rather than from your rating."],
            [HelpCircle, "\u201cWhy this?\u201d no longer shows undefined for past sets", "The effort breakdown from your last session was reading the wrong field for weight and reps, so every row printed \u201cundefined \u00d7 undefined\u201d beside an otherwise correct RIR."],
        ] },
    { version: "3.45.0", build: "585", items: [
            [Activity, "The self-test now checks whether the week itself makes sense", "Checking each set individually can't see a week that trains no back at all. A second layer now looks at the whole week: whether any major movement pattern has been left out entirely, whether a muscle you asked the app to emphasise actually gets enough work, and whether anything exceeds the volume ceiling the generator enforces. It found a real problem \u2014 some short-session and low-day-count programs contain no pulling work whatsoever, which is now recorded and tracked so it can't spread while it's being fixed. Findings are split into problems and advisories, because a set that asks for an impossible weight is a bug, while a week sitting slightly under a volume guideline is a judgement call \u2014 those guidelines are population averages, not facts about you."],
        ] },
    { version: "3.44.0", build: "584", items: [
            [Activity, "Older workouts are properly attached to your program again", "Workouts logged before day markers became stable were reconnected in some places but not others. The parts that decide whether a lift has stalled or plateaued were among the ones still looking at the old markers, so for anyone with older history they saw nothing at all \u2014 a lift stuck at the same weight for four sessions looked brand new, and the app never stepped in to adjust it. Reconnection now happens once, when your data loads, so every part of the app sees the same thing. Nothing is rewritten on your device; if a workout can't be matched with certainty it's left exactly as it is rather than guessed at."],
        ] },
    { version: "3.43.0", build: "583", items: [
            [Activity, "The self-test now actually checks your sets", "It was only ever checking the shape of a program \u2014 that days had exercises and exercises had a number of sets \u2014 with a fully-stocked gym and no training history at all. That meant it never looked at a single prescribed weight, and none of the progression machinery ever ran, which is why it kept saying \u201call clear\u201d while real problems went unnoticed. It now simulates a lifter training week after week across four different gym setups \u2014 hitting targets, missing them, and stalling \u2014 and checks over a hundred thousand individual prescribed sets against rules about whether a set makes sense to a human: a weight you can actually load on that machine, a warm-up that climbs and stays lighter than your work set, a rep target inside the range shown next to it, a drop set no heavier than the set it came from. It then runs the same checks over your own programs and your real logged history."],
        ] },
    { version: "3.42.0", build: "582", items: [
            [Trash2, "You can delete a logged workout \u2014 and redo that day", "Every workout in your history now has a delete button beside Repeat. It takes two taps to confirm, and you get an Undo afterwards if you change your mind. Deleting properly undoes everything that session caused: your rotation goes back so the app asks for that day again, the muscles it trained stop counting as fatigued, and the loads it suggests roll back to the session before it. If a lift has no earlier session to fall back on, the app forgets it rather than quietly keeping numbers from a workout you deleted."],
        ] },
    { version: "3.41.0", build: "581", items: [
            [Repeat, "Swap alternatives now come from the gym you're actually in", "If you added a machine to your gym after building a program, that program never offered it \u2014 the swap list was still reading the equipment you had when the program was created. It now uses your active gym. Two related fixes came with it: equipment that implies other equipment (an incline bench implies a bench) was being dropped entirely, hiding every alternative behind it, and the same problem existed in three separate places \u2014 the plan tab, the swap list during a workout, and the \u201cban this exercise\u201d replacement, which picks a substitute for you rather than showing a list. Your program still generates against the equipment it was built for, so opening a plan somewhere else won't rewrite your training."],
        ] },
    { version: "3.40.0", build: "580", items: [
            [HelpCircle, "Why this lift now explains the choice in training language", "Tap the question mark on any exercise in your plan to see the role it plays in that day: whether it anchors the session or adds targeted accessory work, what else it trains, and how it fits the current goal. Internal selection scores and build diagnostics stay out of the training UI."],
        ] },
    { version: "3.39.0", build: "579", items: [
            [HelpCircle, "Every exercise can now tell you why it asked for that", "New \u201cWhy this?\u201d button on any exercise in a workout. It lays out the whole decision: the weight and the reason behind it, the rep range, sets and target RIR, which progression style is running and what made the app pick it, any plateau or fatigue override and what will clear it, and everything it read about you \u2014 last session, estimated 1RM, stalled sessions, recovery. It also shows, set by set, whether the effort it used was one you rated yourself, the one the plan asked for that day, or an assumption because neither was recorded. The panel reads the same engine that built your sets rather than working anything out on its own, so it cannot drift away from what you are actually being told to lift."],
        ] },
    { version: "3.38.0", build: "578", items: [
            [Calendar, "Your logged workouts stay attached to the day you did them", "Every workout you log records which day of your program it was. Those day markers were being generated randomly, so any time a program was rebuilt \u2014 shuffled, updated, moved to a newer engine, or changed to a different number of days \u2014 all of them stopped matching and your history came unstuck from the program in one go. That is why the app served up a day you had just trained, and why finished workouts stopped showing as finished on the plan tab. Day markers are now derived from what the day actually is, so they survive a rebuild, a reshuffle and even reordering your days by hand. Workouts you logged before this update are reattached automatically by their day name \u2014 nothing to restore, and no need to log them again."],
            [Repeat, "Swap suggestions were missing equipment you have", "When a program's kit listed something that implies another piece \u2014 an incline bench implies a bench \u2014 the swap list ignored the implied one, hiding every alternative that needed it. On a dumbbell-and-incline-bench setup that was four missing chest options alone."],
        ] },
    { version: "3.37.1", build: "577", items: [
            [Dumbbell, "Two forearm slots go to the front and back of the wrist, not the side", "Radial and ulnar deviation is a small assistance role through a short range, so when a week only has room for two wrist movements they should be the palm-side and back-of-hand ones. That is what happened already, but only by accident of where the new movements sat in the exercise list \u2014 nothing was actually enforcing it, and reordering the library would have quietly changed it. The side is now explicitly the third slot's direction: it is picked once flexion and extension are both covered, and not before."],
        ] },
    { version: "3.37.0", build: "576", items: [
            [Dumbbell, "Side-of-wrist work exists now \u2014 and programs actually use it", "The last release could spread forearm work between the front and back of the wrist but not the side, because the library had no radial or ulnar deviation movement in it at all. Four are added: hammer radial and ulnar deviation, which need nothing but a hammer, plus cable and band versions. Adding them was not enough on its own \u2014 measured across 42 forearm-focused programs, the new movements were picked zero times, losing every slot to the older staples and to carries. A program that buys a third forearm slot now trains all three directions, and grip work keeps its place."],
            [Dumbbell, "Wrist spread was being applied for the wrong reason", "The rule that spreads forearm work recorded which wrist direction it had trained in only one of the two places it picks exercises \u2014 so for almost every program it recorded nothing, and grip holds were being pushed out of every slot unconditionally rather than making way for whatever was actually missing. The spread you saw was right; the reason behind it was not. It now tracks what the week has covered, which is what lets the third direction be found at all."],
        ] },
    { version: "3.36.1", build: "575", items: [
            [Flame, "Myo-reps grow past three on every lift, not just loaded ones", "The 3-to-5 rule shipped yesterday only ran once a weight was on the row. On a bodyweight or assisted movement \u2014 and on any lift the first time you do it, before there is a suggestion to fill in \u2014 the row opens blank, so logging the third mini added nothing and the set ended early. A blank load means you haven\u2019t typed a weight yet, not that the extension is over."],
        ] },
    { version: "3.36.0", build: "574", items: [
            [TrendingUp, "Myo-reps and drop sets no longer cost you weight", "An extension of a set is short by design and always comes last, and four separate places read \u201cthe last set\u201d straight off the list \u2014 so a mini counted as the set that decides next session\u2019s load. Taking a 50 lb lateral raise to 20/20/20 and then adding three 4-rep minis had earned an increase to 60; the app prescribed 45 and told you to ease back. Using the technique the block asked for was costing you load every session, and the harder you extended the set the more it took away. Extensions are now invisible to progression \u2014 the same session with and without them gives the same answer."],
            [TrendingUp, "Working up in weight is no longer read as a missed set", "180\u00d76 and then 210\u00d74 came back as \u201cease back to 180\u201d \u2014 a weight you had already beaten for more reps that day. At a fixed load the last set is the right thing to judge; when the load itself moves, the last set is the TOP set, and being at the bottom of the rep range is what a top set is for. A session with varying loads is now judged on what it averaged, which is the same basis the \u201cLast\u201d reference already used. Straight sets are unchanged."],
            [Flame, "Myo-reps run 3 to 5 mini-sets, and stop when you do", "It always asked for exactly three. Three are still laid out up front, and a fourth and a fifth are added only when you actually hit the mini rep range \u2014 come in under it and the extension is over. Whichever comes first, which is how the technique is meant to run."],
            [Dumbbell, "Wrist work now covers both directions, not just one", "Every forearm movement \u2014 wrist curls, reverse wrist curls, carries, hangs, pinches, a gripper \u2014 read as the same movement internally, so the app could not tell a palm-side curl from a back-of-hand one, or wrist work from a static grip hold. Measured across 252 forearm-focused programs: 325 grip slots against 48 wrist, and not one program trained both wrist directions. A program with more than one forearm slot now trains flexion and extension, and grip work keeps its place once both are covered. Side-of-wrist work (radial and ulnar deviation) still has no movement in the library, so that direction is not yet coverable."],
        ] },
    { version: "3.35.0", build: "573", items: [
            [Library, "Five splits finally have a ready-made program", "Full Body \u00b7 Pattern Rotation, Torso / Limbs, Push / Pull / Legs / Arms, Upper / Lower / Arms and Powerlifting \u00b7 SBD Wave were all in the app, and none of them appeared anywhere in Templates \u2014 the only way to reach one was to build a custom split, which is the route you take when you already know what you want. There are now nine templates covering them, so the browse list runs to 74. Nothing that already existed has changed: no template\u2019s configuration was touched, and a release check now fails the build if a split is ever left with no way in again."],
        ] },
    { version: "3.34.1", build: "572", items: [
            [Layers, "Fixed: the hamstring template was the same program as the plain PPL", "\u201cPPL \u2014 hamstring emphasis\u201d in the shared programs list promised swaps for more direct hamstring work, and was in fact an identical copy of the standard six-day Push / Pull / Legs \u2014 same exercises, same volume, different name. It is now a real hamstring build: leg curls and Nordic curls in place of hip thrusts and walking lunges, with about a quarter more hamstring volume a week. Every shared program is now checked before release, so a template cannot claim something it does not do."],
        ] },
    { version: "3.34.0", build: "571", items: [
            [Palette, "Four new themes", "Emerald and Gold join the dark themes, Sage and Ochre the light ones. They fill gaps rather than repeat what was there \u2014 a true green, a warm gold, a muted sage and a deep ochre \u2014 so every theme still gives you a different app to look at. All eighteen are now checked for readable text on buttons before they ship."],
        ] },
    { version: "3.33.1", build: "570", items: [
            [Award, "Your Profile score now says what it rests on, and what is next", "The Strength Score on your Profile is the one people screenshot, and it was the only place still presenting the number flat. If your score comes entirely from dumbbell or bodyweight lifts it is now marked as an estimate here too, exactly as it is on your home screen. Both cards also name the next target on your weakest pattern \u2014 in the weight you actually load, so a dumbbell target reads per hand."],
        ] },
    { version: "3.33.0", build: "569", items: [
            [BarChart3, "The Lifts tab is split into four views", "It had grown into one long scroll of ten sections, and several of them were not about individual lifts at all \u2014 volume against targets, next block\u2019s volume, fatigue and recovery had all collected there. It now works like the Plan tab: Exercises for your per-lift charts and search, which is where it opens; Records for personal bests, strength standards and goals; Load for intensity and volume; Recovery for fatigue. Nothing was removed, and tapping the Strength Score card on your home screen still takes you straight to the standards."],
        ] },
    { version: "3.32.1", build: "568", items: [
            [Calendar, "Fixed: \u201c+3 more exercises\u201d on Up Next now shows them", "The Up Next card lists the first five exercises of the session and counted the rest underneath. That count looked like something you could tap, and was not. Tap it now and the rest of the session opens in place, with the sets and reps for each; tap again to fold it back to a summary."],
        ] },
    { version: "3.32.0", build: "567", items: [
            [Search, "Search your lifts on the Progress screen", "The Lifts tab keeps one chart for every exercise you have ever logged, so the longer you train the further you scroll to reach any one of them. There is now a search box above the list. It matches muscles and shorthand as well as names \u2014 typing \u201cchest\u201d finds your presses, \u201crdl\u201d finds Romanian deadlifts \u2014 using the same matching as the exercise picker, so the same words find the same lifts wherever you search from."],
        ] },
    { version: "3.31.1", build: "566", items: [
            [GripVertical, "Drag to reorder today's exercises", "The day list now has a handle on each row \u2014 press and drag to move a lift up or down the session, past as many positions as you like in one go. The arrows are still there for a quick single step, and remain the way to do it with a keyboard or screen reader. Undo covers the whole drag rather than each step of it."],
            [AlertTriangle, "Fixed: rearranging a later exercise moved you onto it", "Moving a lift from the day list jumped the workout to that lift, so reorganising what was still to come lost your place. You now stay on the exercise you were actually doing."],
        ] },
    { version: "3.31.0", build: "565", items: [
            [Layers, "See the whole day, and rearrange it, from one list", "Tap the exercise counter at the top of a workout to pull up everything you are doing today. Each lift shows how many sets you have left, the one you are on is marked, and tapping any of them jumps straight there. You can move lifts up and down to change the order \u2014 useful when a rack or machine is taken \u2014 skip one for today, or add another, all without leaving the list. Reordering, skipping and adding were already possible, but only from the card of the lift you happened to be standing on, so changing the order meant walking to each one in turn."],
        ] },
    { version: "3.30.0", build: "564", items: [
            [Layers, "Supersets show the whole group, with everyone's progress", "A linked pair or trio only ever named the exercise either side of the one you were on \u2014 so standing on the middle movement of three, you were told about two neighbours without being told they were one round, and nothing said how many sets each still had left. Now every movement in the group sits in a row: its position (A1, A2, A3), its name, how far through it is, and which one you are on. Tap any of them to go straight there instead of swiping back and forth between machines. It shows in focused mode too, which is exactly when you are moving between stations."],
        ] },
    { version: "3.29.1", build: "563", items: [
            [Maximize2, "Focused mode stops hiding things you need", "The row of actions under a lift \u2014 Info, Warm-up, Superset, History, Swap, Pin a note, Plates \u2014 was hidden in focused mode, so using it meant dropping out of the mode and back again. The warm-up button was the one that hurt: a ramp is only built when the app already knows your working weight, so the first session of a brand-new program has none, and that button is the only way to add them. In focused mode there was no way to reach it. The last-set technique \u2014 partials, myo-reps, a loaded stretch \u2014 now also shows on the set it actually applies to, which matters more here than anywhere, because focused mode shows you one set at a time."],
        ] },
    { version: "3.29.0", build: "562", items: [
            [Award, "Dumbbells and bodyweight lifts now count toward your Strength Score", "Every strength standard in the app was a barbell one, so anyone training with dumbbells got a permanently empty panel telling them to log a squat, bench, deadlift or press \u2014 lifts their own program never prescribed and their gym might not contain. Four of the twelve programs the app itself offers could never produce a score. Dumbbell presses, rows and RDLs, and weighted pull-ups, chin-ups and dips, are now measured against their closest barbell equivalent and marked \u201cEst.\u201d so it is clear which numbers came off a bar. Push-ups, goblet squats and split squats are deliberately left out: a rep count is not a load, and a made-up level is worse than none. If you already train with a barbell, your score has not moved by a single point."],
            [Award, "Your score now says why it moved, and what to lift next", "Strength standards are relative to bodyweight, so gaining weight lowers the score even when every lift holds \u2014 correct arithmetic, and baffling to read. The card now separates the two: how much came from your training and how much from the scale. It also names the next target on your weakest pattern, taken from the same table that set your level, so the goal can never disagree with the rank beside it."],
            [AlertTriangle, "Fixed: one unknown exercise could stop the app from opening", "A saved program can name an exercise a given version does not have \u2014 after restoring a backup from a newer build, or on an older install. That single unknown movement stopped the whole app from starting, and because the program is stored on the device, reloading hit the same wall every time. The exercise now shows as unavailable in that one slot and everything else carries on. Your program is left untouched, so the lift returns intact once the app knows it again."],
            [Shield, "Fixed: the backup reminder could go quiet without a backup existing", "Opening the backup screen was enough to mark you as backed up, so tapping the reminder, glancing at it and going back silenced it for another two weeks with nothing saved anywhere. Only actually sharing, downloading or copying the file counts now. The error screen can also save a backup before you do anything else, since reloading cannot help when the problem is the stored data itself."],
            [AlertTriangle, "Fixed: personal records could show the wrong unit", "A workout entry that arrived without a unit recorded on it \u2014 from an imported backup, or a much older version \u2014 was labelled in kilograms no matter which unit you train in. It now follows your setting, while entries that do carry their own unit keep it, because a record of what you lifted should not change because a preference did."],
            [Maximize2, "Fixed: panels showed two grab handles", "The bar you pull to close a panel was drawn twice on most of them, leaving a doubled line across the top. Toasts and the resume banner were also being treated as draggable panels, which put a stray handle on them and pushed their text sideways."],
        ] },
    { version: "3.28.1", build: "561", items: [
            [AlertTriangle, "Fixed: pulling a sheet down did nothing", "Dragging a panel down by its top was released last version and did not actually work on a device. Panels open with a slide-up animation, and a browser gives an animation priority over the position the drag was setting \u2014 so the sheet was being told to move and the animation kept overruling it. The drag now takes that animation off before it starts moving anything."],
        ] },
    { version: "3.28.0", build: "560", items: [
            [Maximize2, "Pull a sheet down to close it", "Every panel that slides up from the bottom \u2014 exercise pickers, plan info, settings, the lot \u2014 can now be dragged down by its top to dismiss, with a grab bar showing where. Closing one previously meant reaching for a small X or tapping the strip above it, which on a large phone is exactly where a thumb does not reach. A short pull springs back, so a scroll that overshoots will not throw the panel away."],
        ] },
    { version: "3.27.3", build: "559", items: [
            [Settings2, "Internal: every program the app can build is now measured", "The release sweep that checks generated programs against volume landmarks was walking a hand-written list of splits, session lengths and training days \u2014 and that list had fallen behind. Ten of the twenty-three splits, both two-hour session lengths, and every two-day program were never checked. The sweep now covers all of them, and a new check fails the build if anything the app offers is ever left out again."],
        ] },
    { version: "3.27.2", build: "558", items: [
            [Settings2, "Internal: the set shortcuts are now tested by using them", "The buttons that restore a suggested load or fill in last time\u2019s numbers were checked only by inspecting the code that draws them. A release check now builds a training history, walks into a real session and taps them, confirming each fills the row with exactly the numbers it names \u2014 and that it withdraws once taken."],
        ] },
    { version: "3.27.1", build: "557", items: [
            [Maximize2, "The two shortcuts under a set are readable now", "Restoring the suggested load, or filling in what you lifted last time, were the smallest text in the app \u2014 a pair of nine-pixel numbers squeezed under the target, distinguishable only by a tiny arrow, with nothing on screen saying what tapping one would do. They are now proper buttons under the row, each labelled: \u201CSuggested 185\u00D78\u201D and \u201CLast time 180\u00D77\u201D."],
        ] },
    { version: "3.27.0", build: "556", items: [
            [Info, "Programs now say what they cannot fit", "At 20 to 40 minutes a session holds three or four exercises, so a week is about a dozen movements for the whole body \u2014 and something has to give, usually side and rear delts. That prioritising is right, but it was happening silently: you could train a program for months without knowing it contained no lateral raise. A short program now states which muscles get no direct work, so you can lengthen the session, add the movement yourself, or accept it knowingly. It only appears when a muscle gets nothing at all, and never on programs of 90 minutes or more."],
        ] },
    { version: "3.26.1", build: "555", items: [
            [AlertTriangle, "Fixed: two bench options that read as the same thing", "Your gym\u2019s equipment list offered \u201CAdjustable Bench\u201D and \u201CAdjustable / Incline Bench\u201D side by side, so it was natural to tick one and move on \u2014 and whichever you skipped quietly removed a whole class of pressing from your programs. Ticking only the incline one is what made an incline day open on a flat barbell bench, because no incline press was available to choose. The first is now labelled \u201CFlat Bench\u201D, and selecting an adjustable or decline bench now implies you can also bench flat, since those benches do. Worth re-checking your gym: if you only ticked one, you should now see both flat and incline work appear."],
        ] },
    { version: "3.26.0", build: "554", items: [
            [Clock, "Session times now include the gym, not just the lifting", "The estimate counted your sets, your rest and your warm-up ramp \u2014 and nothing for walking to the next station, waiting for it, or loading the first working weight. It read about a quarter short of a real session. Changing exercise is now costed, more for a barbell than a cable and almost nothing for a superset, so the time on the card is the time on the clock. Your programs are unchanged: this corrects what is shown, not how sessions are built."],
        ] },
    { version: "3.25.1", build: "553", items: [
            [AlertTriangle, "Fixed: exercises that did not match the day they were on", "In Full Body \u00B7 Pattern Rotation the squat day could open on a leg press and the unilateral day on a bilateral squat \u2014 the pattern was in the day\u2019s name and nowhere in how exercises were chosen. Each day now states the movement it wants, so the squat day opens on a squat, the hinge day on a hinge, the unilateral day on a lunge or split squat, and the deadlift day on a deadlift. Later exercises in the day are still free to vary. A floor press could also open an incline day, because the app did not recognize it as a flat press and so never scored it against the day\u2019s angle."],
        ] },
    { version: "3.25.0", build: "552", items: [
            [AlertTriangle, "Fixed: Full Body \u00B7 Pattern Rotation never programmed a deadlift, and pressed with dumbbells", "Every day in that split was led by a leg movement, and only a day\u2019s main lift draws the heavy barbell variant \u2014 so pressing stayed an accessory even in strength and peak blocks, and picked a dumbbell version. No day asked for lower back work either, so a conventional deadlift could never be chosen. The rotation now leads with squat, hinge, incline press, deadlift, then the pump day, so each of the big lifts anchors a session and waves down into low reps like the original Full Body does. Existing programs are unchanged."],
            [Clock, "Session times now learn how long you actually take", "The estimate priced your sets and rest but not the gym around them \u2014 walking to the next rack, waiting for one, loading plates. It now compares what past sessions were estimated at against the clock they actually took and adjusts what it shows you. It needs four completed sessions before it changes anything, ignores one left running by accident, and does not alter how programs are built."],
        ] },
    { version: "3.24.0", build: "551", items: [
            [Clock, "The session length picker tells the truth now", "It said \u201C~6 exercises\u201D next to \u201C90 to 120 minutes\u201D \u2014 six exercises is about an hour. The count shown is now measured from what the app actually builds, and it accounts for your goal, because rest length decides how much fits: the same time holds more hypertrophy work than strength work. An automated check regenerates programs before each release and fails if any of these numbers drifts from reality."],
            [AlertTriangle, "Known: long sessions still come up short", "Choosing 90-120 minutes or longer currently produces days of around 80 minutes. The picker no longer overstates what you will get, but the underlying shortfall is not fixed yet \u2014 it is now measured on every release rather than going unnoticed."],
        ] },
    { version: "3.23.2", build: "550", items: [
            [Settings2, "Internal: two blind spots closed in the program checks", "The measurement sweep only ever built 40, 60 and 90 minute sessions, so the two longest lengths the app offers \u2014 where it struggles most to fill a day \u2014 were never checked. It now covers every length. The check harness that deliberately breaks the app to prove the tests still work also no longer writes to the source it is testing."],
        ] },
    { version: "3.23.1", build: "549", items: [
            [Settings2, "Internal: the release checks now prove they can fail", "A suite of automated checks is only evidence if it is capable of going red. Eight known past defects are now deliberately reintroduced before each release and every one must be caught, with a harmless control change that must NOT be flagged \u2014 so a check that has quietly stopped testing anything is detected rather than trusted. The program measurement sweep also refuses to compare a run that generated nothing, and now reads volume at the first week of a block as well as the peak."],
        ] },
    { version: "3.23.0", build: "548", items: [
            [Calendar, "The Plan tab now has four views", "Schedule, Volume, Progression and Blueprint. Schedule is what it always was, with a week strip across the top carrying each week\u2019s sets and running time. Volume shows the week against the landmarks, and tapping a muscle lists the lifts that fed it \u2014 including compounds feeding it indirectly, and at what rate. Progression is every lift week by week with its sets, rep target and effort, searchable and filterable. Blueprint charts the block\u2019s planned sets per week alongside its phases. The header also states the week, your session frequency, the sets that week prescribes and the phase it belongs to, over a bar of workouts completed."],
            [Zap, "Home is more compact", "Browse templates, build your own and training cycles were three full-width buttons stacked down the page. They are now one block of four tiles alongside a quick unguided session, each showing its own count. A new program can also be started straight from the header of your program list."],
        ] },
    { version: "3.22.0", build: "547", items: [
            [Layers, "See the session before you start it", "The card on Home now lists the first lifts in today's workout with their sets and reps, and says how many more are in the session \u2014 so you can tell what you are walking into without starting it first."],
            [TrendingUp, "New: lift progression", "A table in Plan info showing every lift week by week \u2014 sets, rep target and effort \u2014 so you can see where the block steps up and what the deload actually removes, instead of paging through one week at a time. Searchable, and filterable to primary lifts, upper or lower."],
            [BarChart3, "New: volume load wave", "The block\u2019s planned sets per week as a chart, so an accumulation ramp or a deload trough is visible at a glance."],
            [BarChart3, "Weekly volume now shows what fed each muscle", "Tap a muscle to see which lifts contributed to its weekly total, including compounds that feed it indirectly and at what rate \u2014 the reason a total can read higher than the direct work you remember doing."],
            [AlertTriangle, "Fixed: muscles at the top of their healthy range read as out of range", "Splitting the volume bands last release left three places still treating only the lower half of the MEV\u2013MRV range as productive, so a well-trained muscle could be counted as outside its range on the progress and volume screens."],
        ] },
    { version: "3.21.0", build: "546", items: [
            [Layers, "Four more splits", "Torso / Limbs (4-5 days) alternates chest-back-shoulder days with leg-and-arm days, so arms are trained in a session where they are not already spent. Push / Pull / Legs / Arms adds a dedicated shoulders-and-arms day to PPL. Upper / Lower / Arms does the same for a 5-day upper-lower. Powerlifting \u00B7 SBD Wave builds the week around squat, bench and deadlift with hypertrophy accessories behind them. All four are additions \u2014 no existing program changes."],
            [TrendingUp, "Weekly volume now reads in four bands, not three", "A muscle between its minimum and its ceiling used to read simply as \u201Cproductive\u201D, whether it sat in the middle of the range or right at the top. The band now splits at the point the app itself uses when deciding whether to trim a session, so \u201Chigh\u201D is distinguishable from \u201Cproductive\u201D, and each band explains what it means."],
        ] },
    { version: "3.20.0", build: "545", items: [
            [Layers, "New split: Full Body \u00B7 Pattern Rotation", "A second way to run full body, alongside the existing one \u2014 each day pairs a leg pattern with an upper push or pull rather than hanging everything off one anchor lift: squat with horizontal push/pull, hinge with vertical, then unilateral, posterior chain, and a pump day. Spreading the pressing across the week means the front delt takes much less of it. In exchange, side and rear delts get slightly less coverage than the original full body, so it suits you better if you already do your own lateral and rear work. The original Full Body is unchanged and still the default."],
        ] },
    { version: "3.19.0", build: "544", items: [
            /* ONE ENTRY FOR FOCUSED MODE, NOT NINE. Builds 536-543 were the feature being BUILT — crash
               fixed, arrows added, tiles split, digits un-clipped, warm-ups skipped, the bar rearranged.
               None of it shipped to anyone. A reader opening What's New does not want the construction
               diary of something they have never seen; they want to know the feature exists and what it
               does. The intermediate releases are gone with their entries, since a version nobody ran is
               not a release. Haiden: "we don't need a bunch of change logs for a feature I never published
               yet." Real fixes from those builds that were NOT about focused mode keep their own entries. */
            [Maximize2, "New: focused mode for the workout screen", "A button in the workout header strips the screen back to one large card for the set you are on \u2014 load and reps as big numbers in their own labelled tiles, each with full-size hold-to-repeat steppers, the target and what you lifted at that set position last time on one quiet line above, and a row of pips showing every set in the exercise. Everything you set up before a lift steps out of the way: the exercise strip, coach note, pinned cues, the suggestion banner, warm-up and superset controls, notes. It starts at your first working set rather than walking you through the warm-up ramp, the arrows move between sets so you can go back and correct one, and the rest clock is much larger. Logging is the one wide button in the bar at the bottom, with the effort question offered beside it rather than demanded. Your choice is remembered if you reload mid-workout."],
            [Palette, "Fixed: unreadable text on light themes", "A few buttons and labels referred to a color that does not exist, so they fell back to the page text color and became near-invisible on Mint, Clay, Stone, Slate, Lilac and Rosewater. All of them now use the correct color."],
            [Maximize2, "Tighter set list", "The effort tag under each logged set was taking a full line of padding, which made a finished exercise read as loose."],
        ] },
    { version: "3.18.1", build: "536", items: [
            [AlertTriangle, "Fixed: the rest timer never started on myo-reps in the last exercise", "Once the final working set of a session was logged, the app treated the workout as over and stopped starting rest timers — so any myo-rep or drop set still waiting got no timer at all. Because it triggered on the last working set rather than a position in the list, it hit whichever exercise you happened to finish last. Rest now runs whenever anything is still unlogged."],
        ] },
    { version: "3.18.0", build: "535", items: [
            [TrendingUp, "Rope exercises now show you holding the ends, not the middle", "Every rope movement drew the rope splitting at your hands, so it looked like you were pinching the middle of it. A rope hangs from a carabiner and each hand takes an end, and the strands pull in a straight line toward the machine — face pulls, rope pushdowns, rope hammer curls and rope rows all show that now."],
        ] },
    { version: "3.17.9", build: "534", items: [
            [TrendingUp, "Front raises and face pulls now show the right movement", "Both were drawn as a lateral raise — arms sweeping out to the sides. A front raise is the arm travelling forward to shoulder height, and a face pull is a high pull toward the head with the elbows above the wrists, so both now animate the movement you are actually doing. Every other shoulder raise is unchanged."],
        ] },
    { version: "3.17.8", build: "533", items: [
            [AlertTriangle, "Fixed: dynamic double progression could prescribe less than you just lifted", "A lift on Dynamic double could open with weights BELOW the ones in its own Last Time column, and announce a set advancing when nothing in that column had topped the rep range. The app was progressing it from a different workout than the one you were looking at: it normally anchors on your best of the last three sessions of that day, so one off day can't drag your loads down, and it ranks those sessions by the single best set in each. On per-set progression that's the wrong question — an older session can win on set 1 alone while every other set in it was lighter, and then sets 2, 3 and 4 get prescribed from those lighter numbers. Dynamic double now advances each set from your most recent session, so every set progresses from what you actually did last time and the Last Time column is what the prescription is built on. Every other progression style keeps the best-of-three anchor and its protection against a single bad day."],
        ] },
    { version: "3.17.7", build: "532", items: [
            [Medal, "Saved program cards are readable by screen readers", "The card that opens a program had no label of its own, so a screen reader read out everything printed on it run together — the name, the Active badge, the split, the day count — as one long string. It now announces itself as \"Open <program name>\"."],
        ] },
    { version: "3.17.6", build: "531", items: [
            [AlertTriangle, "Fixed: correcting an old workout didn't update your training insights", "If you went back and fixed a weight or rep count in a session from a while ago, the app kept using its previous read of your training — plateau detection, effort calibration, recovery and every coach note carried on from the numbers you'd just corrected. It only noticed changes to how MANY workouts you had and which was newest, so an edit in the middle was invisible to it. It now notices any change to what's actually in them."],
        ] },
    { version: "3.17.5", build: "530", items: [
            [AlertTriangle, "Fixed: a lift stuck at the same numbers wasn't reported as stalled", "Plateau detection could only see a lift that was getting WEAKER. If your estimated max simply stopped moving — which is what a plateau nearly always looks like — every session tied for \"best\" and the newest one was read as a fresh record, so the count reset to zero every time. The result was the app switching a stuck lift to recalibrated loading and telling you why in the session, while the coach card said nothing at all. Both now measure it the same way, and adding reps or sets at the same weight still correctly counts as progress rather than a stall."],
        ] },
    { version: "3.17.4", build: "529", items: [
            [AlertTriangle, "Fixed: the 1RM calculator's percentage table could ask for more than your max", "Training percentages were rounded to the nearest plate increment, which rounds up as often as down — so an estimated max of 263 lb printed \"100% = 265\", four pounds heavier than the number directly above it. Every row leaned the same way. They now round down, so no percentage ever asks for more load than the estimate it came from, and 100% stops contradicting the max it's derived from."],
        ] },
    { version: "3.17.3", build: "528", items: [
            [AlertTriangle, "Fixed: a workout with a missing date could poison a lift's stats", "A backup restored from another device can contain a workout entry with no date on it — the app never drops those, because losing a logged session is worse than carrying an odd one. But the training model measured \"days since you last trained this\" straight off that date and produced a nonsense value for the whole lift. Nothing displayed it yet, so nobody saw it; it would have surfaced the first time something did."],
        ] },
    { version: "3.17.2", build: "527", items: [
            [Medal, "The bottom navigation is now readable by screen readers", "The five tabs along the bottom were unlabelled buttons — a screen reader announced them without saying which was which, and nothing marked the one you were on beyond its color. Each tab now carries its name and reports itself as the current page."],
        ] },
    { version: "3.17.1", build: "526", items: [
            [Zap, "What's new on the home screen is a summary again", "Each entry was printing its full write-up — some of them over a hundred words — three deep on the screen you open to start training. They're now trimmed to a line or two each, and the complete text is still there under Full changelog."],
        ] },
    { version: "3.17.0", build: "525", items: [
            [Layers, "Program cards: one button to switch, everything else in a menu", "A saved program carried four icon buttons in a row — switch, next block, duplicate and delete — all the same size and shape, sitting side by side on a screen you scroll past. Delete looked exactly like the one next to it. Switching is the only one you reach for on purpose, so it keeps its tick; the rest moved behind a three-dot menu that names each action in words. The program name gets the space back, and the row stops growing every time a new action is added."],
        ] },
    { version: "3.16.2", build: "524", items: [
            [AlertTriangle, "Fixed: unsaved program edits could disappear when opened from the Plan tab", "Editing a saved program holds your changes until you hit Save, so a half-finished edit survives leaving the screen. Opening that program from the Plan tab's \"Open full program\" loaded the last SAVED version instead of your pending edit — and because the app then saw nothing pending, it discarded the edit entirely. No prompt, no undo. That route now resumes your in-progress changes like every other way into a program."],
        ] },
    { version: "3.16.1", build: "523", items: [
            [AlertTriangle, "Fixed: updating a cycle block's engine could scramble other blocks in the cycle", "The block you updated always updated correctly — the damage landed on the OTHER phases of the same cycle. Saving any change to a cycle block was treated as \"carry this block's exercises to every phase,\" with no check for whether anything had actually changed. An engine update regenerates a block from its own settings and usually doesn't touch which exercises it uses at all — but every other phase in the cycle got overwritten with that block's list anyway. The same flaw meant swapping a single exercise on one day could silently overwrite unrelated days on other phases too. Only what actually changed is carried across the cycle now; everything else — including a lift you're mid-block on — is left exactly as it was."],
        ] },
    { version: "3.16.0", build: "522", items: [
            [Layers, "Your plan stops losing a set to autoregulation every session", "If you train a muscle again before it's had time to recover — a five- or six-day full body, most often — the app was trimming an accessory set at the start of most sessions. It was only ever removing volume it already considered spare, but it made that decision fresh every workout, so the volume your program said it would train was never the volume you actually trained. That decision now happens once, when the program is built. You get a plan that's honest about what it's asking for, and autoregulation goes back to responding to a bad day rather than to your schedule."],
            [Target, "What it will and won't take", "It only removes volume above the point where extra sets stop paying for themselves, never below what a muscle needs to grow, never from your main lift, and never from a muscle you asked for more of. A muscle whose schedule already leaves it time to recover is left completely alone — measured across 864 program configurations, four- and two-day-a-week splits come out identical."],
            [TrendingUp, "Existing programs are offered the update, not given it", "Programs keep running the engine they were built on, so nothing changes mid-block. The Plan screen offers the update and says what it changes; you can take it or keep the program as it is."],
        ] },
    { version: "3.15.1", build: "521", items: [
            [AlertTriangle, "Fixed: an effort reading of \"0.050000000000000044 RIR\"", "The app measures how far your own effort ratings sit from what your performance implies, and quietly corrects for it — so a logged 1 RIR might be read as 0.05. That correction is right and worth keeping, but the number was being printed exactly as computed, floating-point noise and all. Effort now displays to the nearest half rep everywhere it appears. The correction itself keeps its full precision where the load maths uses it."],
            [AlertTriangle, "Fixed: un-ticking a set left its numbers behind", "Completing a set retunes the next one from what you just lifted. Un-ticking it put the tick back but left the retune in place — so weights and reps written by a set you had un-logged stayed on screen with nothing to explain them, and a few mis-taps while setting up filled an exercise with numbers you never asked for. Un-ticking now puts the affected set back exactly as the program wrote it. Anything you typed yourself is left alone."],
            [Dumbbell, "The plate breakdown follows the set you're about to do", "The loading strip under an exercise was pinned to the first working set and stayed there. On a ramp it told you to load the bar for set 1 while you were standing at it for set 3. It now reads the next set you haven't logged."],
        ] },
    { version: "3.15.0", build: "520", items: [
            [AlertTriangle, "Fixed: doing exactly what the app asked could take weight off the bar", "Every set is prefilled at the bottom of its rep range — that is what the range means: start there and build up. But after you logged one, the app predicted you would get one or two fewer reps on the next set from fatigue, treated that prediction as a failed set, and stripped an increment. Log the 40x10 it asked for and the next set became 35; log 95x10 and the next became 90. The weight now only changes when a set you actually PERFORMED lands outside the range — too many reps and it goes up, a real miss and it comes down. Reps drifting down across your sets is normal and no longer costs you load."],
            [AlertTriangle, "Fixed: tightening your RIR did nothing at all", "A block that moves from 2 reps-in-reserve to 1 is asking for more effort at the same reps, so the load should step up. It never did. Unless you had rated every set by hand, the strength estimate quietly used THIS week's target as the effort for LAST week's sets, which cancels out exactly — so 2 RIR, 1 RIR and 0 RIR produced identical suggestions forever. Your logged sets already record the RIR they were prescribed at, and that is what gets read now."],
            [AlertTriangle, "Fixed: one lift, three different answers about how it progresses", "The style badge, the advice line under it and the set weights themselves each worked out the progression style separately, and could each get a different answer, because one of them was not told which day it was looking at. That is how a lift could be labelled \"e1RM autoregulation\" while the advice underneath said \"same load, build toward 15 reps\" and the sets below were laid out with per-set weights. They all ask one function now."],
            [TrendingUp, "e1RM autoregulation is temporary, and says so", "When a lift stalls, the app switches it to e1RM autoregulation to recalibrate the load. It had no way back: it checked whether you were still stalled by looking at your recent sessions, but autoregulation holds you steady on purpose, so the check could only ever see more flat sessions. The switch is now time-boxed — it hands the lift back to your program's own progression on a new best or after a few sessions either way — and the badge says why it engaged and what ends it."],
            [Zap, "Myo-reps rest for 15 seconds, not two minutes", "The short pause is the whole technique, and the first one never happened: the set that takes you to failure is an ordinary working set, so finishing it started the full working rest. The timer now looks at the set you are about to do rather than the one you just finished, so the pause before the first mini-set is short — and the first drop of a drop set is immediate."],
            [Zap, "Myo-reps and drop sets follow your actual working weight", "The mini-sets copied the weight once, when the exercise was first laid out, and then ignored it. Change the working weight afterwards — by hand, with the steppers, or because the app retuned it mid-exercise — and the extensions were left showing the old number. They are worked out from the set they extend now, every time, so a myo-rep always matches the set it came from and a drop set stays the right fraction of it."],
            [Zap, "No delete button on a myo-rep the program asked for", "Skipping a prescribed mini-set costs you nothing, so a delete control sitting at the end of the row was all risk and no benefit. Extensions you added yourself keep theirs, and the Myo button still removes a prescribed set deliberately."],
            [AlertTriangle, "Fixed: the target column could disagree with the weight box", "When the app retuned a set from the one you just logged, it changed the weight but left the target beside it reading the old prescription — so the row showed a target of 40 and a weight of 35 with nothing explaining the difference. The target follows the retune now."],
            [Target, "The suggestion names the set it came from", "The line above your sets showed your BEST set from last time while the advice beside it was worked out from your LAST one. If your reps fell across the exercise you would read \"last 40x15 — build toward 15 reps\", which looks like the app failing to notice a set it had just shown you. It now shows the set the suggestion was actually built from."],
        ] },
    { version: "3.14.9", build: "519", items: [
            [Layers, "Program cards are roomier again", "The Switch button added last build was a word taking up card width, which squeezed program names down to a few letters — worst inside training cycles, where the cards are already narrow. It is back to a compact tick; hold it for a moment and it tells you what it does. Long names now wrap onto a second line instead of being cut off, and cycle blocks got a little of their width back."],
            [Layers, "Pick a program from a list instead of hunting for its card", "There is a Switch program button on your Up Next card now. It opens a list of everything you have saved, showing how long each program is, how many days a week it runs, how much of it you have finished and which block of a cycle it belongs to — the things you would actually compare. Your current program is marked and the switch still announces itself with an Undo."],
            [Layers, "Switching programs now tells you it happened", "Changing your active program used to do it silently — the card jumped to the top of the list and nothing else. It now says which program you have switched to and offers Undo, which also puts a training cycle back to the block it was on. The control is a labelled Switch button rather than a tick sitting next to Delete."],
            [AlertTriangle, "Fixed: six side-scrolling rows could block the page from scrolling", "Rows that scroll sideways — the gym chips on Home, the equipment lists in Gyms, the chart ranges in an exercise, the gallery filters — could swallow an up-and-down swipe that started on them, so the page underneath stayed put. Same fault as the Plan tab last build, in six other places."],
            [Palette, "Plan phase colors now come from your theme", "The phase colors added in the last build were fixed values that fought most of the themes. Each phase now takes its color from your accent, shifted just enough to tell them apart, so the Plan belongs to whichever theme you are using. Deloads still sit apart on purpose."],
            [Layers, "Plan header rows line up", "The phase strip used fixed-width chips while the stat boxes above divided the width evenly, so the two rows did not share a grid. They now line up edge to edge."],
            [AlertTriangle, "Fixed: tapping a day in the Plan sent you to Home", "Opening the Plan tab straight after launching the app and tapping any day bounced you back to the Home tab instead of showing the workout. The Plan works out its own program, but the preview screen was still checking for one you had explicitly opened."],
            [Layers, "Training phases now look like what they ask of you", "Each phase carries its own color and icon — building volume, raising intensity, sharpening, and a cooler quieter one for deloads — in the strip at the top and again on the block it heads, so a phase is one recognisable thing wherever it appears rather than four identical chips."],
            [Calendar, "Plan days now say what the session actually is", "Each day in the Plan listed only its name, set count and length. It now also shows the lift it is built around, how many exercises it holds and the muscles it works, so you can tell two days apart without opening either. The phase box no longer cuts long names off half way through."],
            [Calendar, "The Plan opens on what's next, and days preview before they start", "The plan now leads with the next workout you owe, and the week you are in is already open when you arrive. Days you have logged are ticked off and the next one is marked. Tapping a day opens a preview of it — the lifts, sets and target loads — with Start as a separate step, instead of dropping you straight into a session."],
            [AlertTriangle, "Fixed the phase weeks shown for a cycle", "When a program was one block of a training cycle, the phase strip worked out the later blocks' week ranges from the current block's length, showing impossible spans like \"W6-6\" and \"W10-6\". Each block's weeks now add up across the cycle."],
            [Calendar, "The Plan tab is now a scrollable week list", "The first version laid the weeks out as a wide grid that had to scroll sideways, which on a phone stopped the page underneath from scrolling at all. It is a straight list now: one row per week showing what it holds and how many of its sessions you have done, grouped under the phase it belongs to, and each week opens to its training days. The nav bar also no longer disappears when you open the tab."],
            [Calendar, "New Plan tab — your whole program at a glance", "Until now you could only see one week at a time. The Plan tab lays the entire block out: which phase you are in, a grid of every week against every training day with the sets and time each holds, and an expandable table showing how each lift builds week by week. The deload is marked everywhere it appears. Tap any cell to jump straight into that day at that week."],
            [Layers, "The history grouping switch now always appears", "The By cycle / By month switch added in the last build only showed up if you had built a training cycle, so most people never saw it. It is now always above the session list, and it reads By program when you have not run a cycle, since that is what it groups by."],
            [Layers, "History can group by training cycle", "Your workout list can now be grouped by the cycle and block you were running instead of by calendar month, so a block that ran across the end of a month reads as one block rather than two. Switch between By cycle and By month above the list. Sessions from standalone programs keep their own group."],
            [Trophy, "Switch the Strength Club between what you lifted and your estimated max", "The club total is now yours to define. Tap Lifted for the heaviest weight you have actually put on the bar across squat, bench and deadlift — the way the 1000 lb club is traditionally counted — or Est. 1RM for what your best sets project to. The card says which one it is showing, and all three lifts always use the same measure."],
            [AlertTriangle, "History no longer blanks out on an incomplete entry", "A workout entry missing its volume figure — which can happen with imported backups or sessions saved by much older versions — took the entire History tab down instead of just showing zero for that one line."],
            [Award, "Strength score over time now tracks strength, not bookkeeping", "The score-over-time chart could show a long decline while every one of your lifts was getting stronger. Lifts you train less often were counted less at first and more later, so the line drifted downward as the weighting caught up, and the card would report something like a 16-point drop and a lower level. Every point on the chart is now weighted the same way, so the line moves when your lifts move and stays put when they don't."],
            [AlertTriangle, "Strength standards no longer crashes the Progress tab", "Tapping the edit button on the Strength standards card took the whole Progress tab down with a blank error. The card was doing a piece of its calculation in a place that only ran some of the time, which is something React refuses to allow. It runs every time now. The earlier attempt at this fix in build 501 changed the wrong thing and the crash survived it."],
            [Calendar, "Up Next shows the workout, not the gym notes", "The Up Next screen was listing your pinned notes and machine setup under every lift. That is information you need standing at the machine, not deciding whether to train, and it pushed the actual prescription down the screen. Notes and setup still appear in the session itself, where you use them."],
            [Layers, "Myo-reps show correctly in history", "When you view a past session, myo-reps and drop sets are now labeled as M/D instead of numbered like working sets, so you can tell at a glance which sets were extensions. Records (PRs, best e1RM, top volume) now exclude extensions correctly."],
            [AlertTriangle, "Strength standards edit fixed", "Clicking the edit button to update your profile on the Strength standards card now works correctly."],
            [Search, "Search for exercises when swapping", "When replacing an exercise in a workout or program, tap the exercise list to filter it by name instead of scrolling through all available options."],
            [Zap, "Unweighted exercises count in recovery trends", "Pull-ups and dips logged without weight now include set count in exerciseTrends and underRecoveredWeekly, giving an honest recovery cost to bodyweight work."],
            [Layers, "\"Sets you've actually logged\" means working sets", "Myo mini-sets and drop sets are extensions of the set above, and every other screen already treats them that way — but the weekly logged-volume counter added them in as full sets. Three minis on an overhead press showed as six sets of shoulders instead of three, and then got compared against volume landmarks that are defined in working sets. There were also two copies of that counter, and the weekly volume advice used one of each."],
            [Repeat, "Editing one block of a cycle keeps the others intact", "Saving an edited block carries the change to its sibling blocks. The rule that does the carrying existed twice — once for real, once in a simplified copy that the tests were checking — and the copy could not remap a day's main lift or its supersets. Reordering a day in one block could quietly point another block's primary at the wrong exercise."],
        ] },
    { version: "3.12.0", build: "498", items: [
            [Activity, "Tap a muscle to see what trains it", "\"This day hits\" showed numbers like Glutes 7.7 with no way to ask where 7.7 came from — and on a day with no glute exercise on it, that reads like a bug rather than three lifts each paying a share. Tap any muscle now and it opens the exercises behind it, with the arithmetic shown: direct work counts its full sets, secondary work shows the sets and the share it contributes."],
            [Layers, "The breakdown is the number", "It is built from the same pass that produces the chip rather than a second walk over the day, so what you open always adds up to what you tapped."],
        ] },
    { version: "3.11.2", build: "497", items: [
            [Target, "One strength curve, not eight", "The formula behind every estimated max in the app was written out by hand in eight different places, in four slightly different variants. That is why the same lift could read 291 in one screen and 300 in another: a fix applied to one copy never reached the rest. There is one now, and everything else asks it."],
            [Award, "The rep-target table agreed with nothing", "Its one-rep row divided your 1RM by an extra factor, so a 300 lb max was listed as a 291 lb single — while the strength charts, correctly, said 300. Same cause: a second copy of the maths. Fixed, and the whole table now matches the charts."],
            [Layers, "Warm-ups and drop sets counted consistently", "The rule for what counts as a working set was re-typed dozens of times and some copies had drifted, so a few older screens still counted a drop set or a myo mini as a full set. They all ask the same question now."],
        ] },
    { version: "3.11.1", build: "496", items: [
            [Award, "\"Last 225×5\" when you did 225×6", "Two screens were printing the wrong number for the same reason. The weight and reps stored against a lift are deliberately the fewest reps you held at the top weight — the cautious figure the app uses to pick your next load. Printed as \"last 225×5\" on the program view, it reported a set you had already beaten. Personal records had a second version of the same problem: among sets at the same weight it kept whichever it saw first, so the first time you ever touched 225 owned the record no matter what you did on it later. Both now read your best actual set."],
            [Target, "Drop sets stay drop sets in your history", "Myo mini-sets and drop sets are marked as extensions while you train, but that mark was thrown away when the session was saved — so anything reading your history later counted them as full working sets again, including the new volume-per-set chart. The mark is saved with them now."],
        ] },
    { version: "3.11.0", build: "495", items: [
            [Layers, "The cycles tab tells you where you are", "It listed the plan and nothing else — no progress, no dates, no sense of what you had actually done. Every cycle now carries a progress bar, the week you are on out of the total, how many weeks are left, how many sessions you have logged against it, and the calendar window it runs in. All of that already existed one screen deeper; the list just could not reach it."],
            [Milestone, "Finished blocks can be reviewed", "A completed block used to be a checkmark. Tap Review and you get what actually happened in it: which lifts moved and by how much, each muscle's weekly volume set against whether it progressed, and a concrete change to carry into the next block. It is offered when you complete a block too — the moment it is most worth reading."],
            [Calendar, "One note at a time, not four", "Every block printed its full intent, so a four-block cycle was four paragraphs you read once months ago. Only the block you are in shows its note now. Finished blocks show what you logged, upcoming ones show which weeks they land in, and the detail page still has every word."],
        ] },
    { version: "3.10.0", build: "494", items: [
            [BarChart3, "Six ways to read a lift, over any range", "The exercise library charted one thing — estimated 1RM, every session you have ever logged. It now charts estimated 1-RM, 3-RM and 10-RM, your heaviest actual weight, total volume, and volume per set, across 1W, 1M, 3M, 6M, 1Y or all time. The rep maxes come from inverting the same formula the rest of the app uses, so the 1-RM you see here is the same number your records tab calls your best."],
            [Maximize2, "The exercise page is a full screen now", "It was a sheet sliding up over the list, capped at most of the screen height, with the library still showing behind it. What is in there — the demo, every session you have logged, the charts, your PRs and rep maxes — is a destination, not an aside. It gets the whole screen and its own back button."],
            [Calendar, "The charts are spaced by date, not by session", "The old chart put every session an equal step apart, so a fortnight off looked identical to training twice in a week. Points now sit where they actually happened, which is what makes the range buttons mean anything."],
        ] },
    { version: "3.9.3", build: "493", items: [
            [Layers, "Myo-rep minis stopped counting as full sets", "When the app adds myo-reps to a lift, the three short mini-sets were being treated as three more working sets — so a five-set exercise showed eight numbered sets, the session's set total was inflated, and each mini claimed a last-session set that never existed. They're extensions of the set above and now read that way: indented, marked M, and out of the count."],
            [Target, "A 4-rep myo mini no longer rewrote your set of twelve", "The same problem reached your logs. The summary each lift is remembered by takes the lowest reps you held at the top weight — and it was counting the mini-sets, so twelve reps of lateral raises were recorded as four, and the next session's target was cut to match. Drop sets did the same through their stripped load. Extensions are now excluded from that summary, which is also what your next opening weight is built from."],
            [Activity, "A carried-over weight says it's carried over", "When a lift only has one recorded weight rather than a set-by-set record, that figure stands in for every set — but it looked exactly like a real per-set record, so set five appeared to report a set you may never have done. It's now tagged LIFT."],
        ] },
    { version: "3.9.2", build: "492", items: [
            [Target, "The set you just finished waits for you", "Ticking a set sent the workout straight on to the next one — and asked how hard the last one was inside the row it had just dimmed and moved past. The set you've finished now stays lit until you've said what it felt like, and says plainly that it's optional. The next set goes live at the same moment, so ignoring the question costs you nothing but reaching for the steppers."],
            [Activity, "The effort a set was asked for stays on the set", "The target — 2 RIR, 85%, to failure — vanished the instant you logged the set, which is the exact moment you're asked what it actually felt like. It stays put now, so the number you're comparing against is still on screen. Logged efforts on earlier sets collapse to a tag you can tap to change."],
        ] },
    { version: "3.9.1", build: "491", items: [
            [Brain, "One coach on the workout screen, not two", "The session had two coach panels stacked at the top saying different things in the same voice — a strip explaining what the block is asking of you this week, and a card explaining what the app changed about today's numbers for you specifically. They're one card now. The block's note is still there, at the end of the coach note, and it's the first thing you read when there's nothing personal to say yet."],
            [Info, "Plan info reads as one screen", "\"How this was built\", \"Weekly volume\" and \"Block plan\" had each been built with their own card style — different corners, different backgrounds, different heading sizes — which made three sections of the same reference look like three unrelated things. They share one card now."],
        ] },
    { version: "3.9.0", build: "490", items: [
            [Plus, "Hold the + or − to run the weight up", "Getting from an empty bar to a working weight was around eighteen taps. Press and hold either stepper — weight or reps — and it repeats, starting slow enough to stop on the number you want and speeding up the longer you hold. A single tap still moves exactly one increment."],
        ] },
    { version: "3.8.1", build: "489", items: [
            [Trophy, "Your record is your best set, not your worst", "Bench 225×6 and then 225×5, and the record read 225×5. The app keeps a cautious summary of each lift — the reps you held across every set — because that's the right number for deciding your next load. It was also being used as the set you're remembered by, where it reports a set you already beat. Records and PR estimates now both come from your best logged set."],
        ] },
    { version: "3.8.0", build: "488", items: [
            [Save, "Editing a program waits for you to save it", "Swapping an exercise used to commit straight to your saved program — no button press, no warning on the way out. Changes are now held as a draft: the Save button tells you when something's pending, going back asks whether to keep or discard, and the version in your library doesn't change until you say so. The draft is written to your device as you edit, so it survives closing the app or a crash mid-edit — reopen and it's still there, still asking."],
        ] },
    { version: "3.7.0", build: "487", items: [
            [Layers, "The set you're on reads the way it used to", "The target, the effort it's asked at and the set you're beating are stacked in one column again, and the plate breakdown is back under the weight it describes. Both still appear only on the set you're working. The highlight now runs the full width of the screen instead of floating as an inset card, and the set number has room to breathe."],
            [Target, "A lift with one recorded weight uses it for every set", "If the app only had a summary of a lift — one weight and rep count, which is what older saves and carried-over lifts store — only your first set showed it. Set two onward read \"new\", as if the same lift in the same session had no history. That summary now stands as the reference for every working set."],
        ] },
    { version: "3.6.3", build: "486", items: [
            [Settings2, "Day menu fix, without the extra dependency", "The previous fix worked but pulled in a library the single-file build can't load. Same result, no new dependency: the menu is now rendered above the day list instead of inside a day card."],
        ] },
    { version: "3.6.2", build: "485", items: [
            [Layers, "The set you're on reads as one line again", "The last update put the effort target, technique cue, where the weight came from and last session's set on separate lines — but only on the set you're working, which made that row the tallest on screen and shifted every row below it each time you logged a set. Same information, now a single strip under the row. The plate breakdown moved into it too, so it's back and it's with the rest of what that set needs."],
        ] },
    { version: "3.6.1", build: "484", items: [
            [Settings2, "The day menu opens where you tapped", "The last fix wasn't enough: the menu could still vanish on a collapsed day, or open far down the screen on an open one. A performance optimisation on the day card was quietly redefining what \"anchored to the screen\" meant, so the menu was being placed relative to the card instead of the window. It now renders outside the card entirely."],
        ] },
    { version: "3.6.0", build: "483", items: [
            [Play, "Tapping your next workout shows just that workout", "It used to open your whole program — every day of the split, every week — and leave you to find the session you were already being pointed at. Now it opens the day itself: what's in it, what each lift asks for, your pinned notes, and Start. The full program is one tap away under \"View full program\", and Back brings you straight back here."],
        ] },
    { version: "3.5.1", build: "482", items: [
            [Settings2, "The day menu no longer gets cut off", "On a collapsed day, the 3-dot menu was clipped by the day's own card. It now opens against the screen, and flips above the button when it would run off the bottom."],
            [Zap, "You can decline an engine update", "The offer to rebuild a program on a newer engine had no \"no\". It does now — \"Keep it as it is\" dismisses it for good on that program. A future engine will ask again, since a new correction is a new question, and Plan info keeps a way to change your mind."],
        ] },
    { version: "3.5.0", build: "481", items: [
            [Layers, "The workout screen shows the set you're on", "Every set row looked the same, so finding your place mid-workout meant reading the table. The set you're on now keeps full contrast and an accent rule; the rest dim. The plate breakdown, the effort target, the technique cue and last session's set follow that row instead of appearing under all six at once — same information, arriving as you reach it."],
            [Flame, "Warm-ups get out of the way once they're done", "A ramp set carried the same full-size row as a top set, four of them above the work. Once they're all logged they collapse to one line. Tap it to bring them back — a mis-logged ramp is still fixable."],
            [Brain, "The coach note shrinks once you start lifting", "It's the card you want before the first set and a banner you're reading past by the third. After your first logged set it becomes a one-line pill, still a tap from the full note."],
            [Info, "Plan info moved off the top of your program", "\"How this was built\", \"Weekly volume\" and \"Block plan\" now live behind a Plan button next to the day selector. All three are unchanged — they're reference you consult, not something you read on the way to training."],
            [Settings2, "A saved program stops looking like a construction site", "While you're building, the day controls stay out as buttons. Once saved, rename and duplicate collapse into a 3-dot menu — which also gives Delete a home it never had here. The exercise rows lost their up/down arrows (the drag handle already did that job), the RIR tooltip, and the pinned-note readout; notes still show during the session, where you act on them."],
            [Save, "Leaving an unsaved program asks first", "Back used to discard a freshly built program silently. It now offers to save it."],
        ] },
    { version: "3.4.0", build: "480", items: [
            [Zap, "Update an older program", "Programs stay stable once built so prescriptions do not change mid-block. When a saved plan is using older program logic, you can now rebuild it with the latest quality fixes while keeping the same setup and seed. Logged workouts stay untouched, and the previous version remains available under Earlier shuffles."],
            [Activity, "What the volume ceiling actually means", "Weekly sets above the ceiling were labelled junk volume. The best current evidence — a 2026 analysis of 67 studies — finds size and strength still improving as weekly sets rise, with diminishing returns rather than a point where more starts to hurt. The ceiling is a recovery budget worth watching when progress or readiness slides, not a line past which your sets stopped counting, and it now says so. Same numbers, same colors, honest claim. The same analysis confirmed that counting an indirect set as half a set predicts growth best, which is what this app already does."],
        ] },
    { version: "3.3.4", build: "479", items: [
            [Trophy, "Strength and peak blocks lift the barbell", "A strength or peak block was given its heavy sets and reps on whichever lift suited muscle growth best — so a full-gym strength program could be built on a dumbbell bench and a hack squat, with no barbell bench, squat or deadlift anywhere in it. The main lift of a strength-focused day is now the barbell you can add weight to and test. Hypertrophy blocks are unchanged, and every block in a cycle shares the same main lift so your logged weights still carry forward."],
            [Ban, "Ban an exercise from a saved program", "Banning a lift from the exercise menu was only offered while a program was still unsaved — which meant it never appeared for a training cycle at all, since a cycle saves its blocks the moment it's created. It's now available wherever the menu is."],
            [Activity, "The clock stops cutting your side delts", "When a session ran long, the exercise it dropped to fit the time was chosen by looking at the whole shoulder total — a number your pressing already fills out. So the last lateral raise in the day looked free to cut, and side or rear delt work could disappear from a program entirely even though it had just been added on purpose. Trimming for time now knows the difference between the three heads. Across a 1,458-program sweep, programs training no side delts at all fell from 33 to 18, and side and rear delt work below the minimum effective dose fell by about a fifth."],
        ] },
    { version: "3.3.3", build: "478", items: [
            [Activity, "Bench angles match the day", "A day called \"Push · Chest\" could be built around an incline press while the flat bench landed on the delt day, and \"Incline + Pull\" could get a flat bench. Days that name an angle now anchor on the right variant."],
            [Repeat, "Myo-reps you can actually log", "When a block prescribes myo-reps, the mini-sets now appear in your set list instead of only being mentioned in a note — so those reps count toward your volume and estimates."],
            [AlertTriangle, "Report a bug", "Settings has a Report a bug section that emails pursuitiron@gmail.com with your version and build already filled in."],
        ] },
    { version: "3.3.2", build: "477", items: [
            [AlertTriangle, "No more empty training days", "With a very limited equipment list and bodyweight excluded, a program could generate a day with no exercises in it at all. The fallback that fills a day only ever considered the first muscle it wanted; it now tries everything the day was meant to cover."],
        ] },
    { version: "3.3.1", build: "476", items: [
            [Activity, "\"Train this less\" no longer means \"barely at all\"", "De-emphasising a muscle was cutting it by around 90% — chest went from about 11 sets a week to 1, which is below the level needed to hold what you've built. It now keeps a maintenance dose and gives the rest of the room to what you actually asked for."],
        ] },
    { version: "3.3.0", build: "475", items: [
            [Timer, "Session estimates count your warm-ups", "Longer warm-ups for heavy lifts weren't being counted in the session time estimate, so a session budgeted at 90 minutes could really take 100 or more — and because the app fills sessions up to that estimate, it was overfilling them. Warm-up time is now costed from the actual ramp."],
        ] },
    { version: "3.2.9", build: "474", items: [
            [Activity, "Two muscles were being counted twice", "Reverse Curl and Curtsy Lunge each credited their own main muscle a second time as a supporting one, inflating that muscle's weekly volume by half. That made a muscle look like it had met its target when it hadn't, or trip a ceiling it shouldn't have."],
        ] },
    { version: "3.2.8", build: "473", items: [
            [Layers, "Full Body described accurately", "The Full Body split said it trains everything each session. It doesn't — it rotates, covering several movement patterns a day so every muscle gets trained two or more times a week. That's the better design, and now it's what the description says."],
        ] },
    { version: "3.2.7", build: "472", items: [
            [Layers, "Template labels match what they build", "Two templates were labelled as pure strength programs while being configured for strength and size. Every template's day count, goal and structure is now checked against what it actually generates."],
        ] },
    { version: "3.2.6", build: "470", items: [
            [Flame, "Warm-ups that match the weight", "How many warm-up sets a lift got depended on where it sat in the session, not on how heavy it was — so a 495 lb squat in the second slot ramped straight from 345 to 495 in one jump, and the same lift at 135 got the identical ramp. Warm-ups now scale with the actual load, so heavy work is approached properly and light work isn't padded."],
            [Shield, "Bad data can't become a prescription", "A damaged or hand-edited backup could put an impossible weight into your history — negative, or absurdly large — and the app would hand it straight back as the weight to load next session. Those rows are now ignored the same way a missing one is."],
        ] },
    { version: "3.2.5", build: "469", items: [
            [Activity, "Delt coverage across every split", "The side and rear delt work added recently was only ever verified on a few splits. Checking all eighteen found programs that trained neither head at all — mostly on shorter sessions, where there's no room to add anything. Those now convert one front-delt press, which the rest of your pressing already covers, into the work that's actually missing."],
        ] },
    { version: "3.2.4", build: "468", items: [
            [Activity, "Side and rear delts now hit their target", "Lateral and rear-delt work is spread across two days instead of stacked onto one. Stacking meant a later step that merges duplicate isolations quietly folded them back together and lost sets — so side delts fell short in nearly every program even though the app thought it had fixed them. They now clear their target, and splitting the work across days suits delts better anyway."],
        ] },
    { version: "3.2.3", build: "467", items: [
            [Activity, "Side and rear delts survive a strength block", "The check that guarantees side and rear delt work only ran on hypertrophy goals — and on a strength goal every shoulder slot fills with presses, so a powerbuilding peak block could end up with three pressing movements and no lateral or rear work at all. It now runs whatever your goal is."],
            [Timer, "Sessions closer to the length you picked", "Choosing \"90 to 120 minutes\" was producing 65-minute sessions, because session length set an exercise count that was never checked against the actual duration. Days now fill toward the bottom of the range you chose, spending the extra time on whichever muscle is furthest below its target."],
            [Repeat, "Swaps offer what your program is missing", "Swapping an exercise now floats options that fill a gap in your current program to the top — so replacing an overhead press suggests a lateral raise when your side delts are short, instead of listing every other press first."],
            [Settings2, "Barbell limit label fixed", "The program summary said \"Barbell cap 1 lb\". It's a limit on barbell movements per session, not a weight, and now says so."],
        ] },
    { version: "3.2.2", build: "466", items: [
            [Settings2, "See how a program was built", "The choices you made when you created a program — what to emphasise, what to cut back, session length, block length, deload — are now shown on the program screen under \"How this was built\", and the emphasis and reduction choices appear on each card in your library. Those two in particular change your set counts without changing the exercise list, so there was previously no way to confirm they'd been applied."],
            [AlertTriangle, "Strength standards render fix", "The strength standards section could fail to load for some histories. Fixed, and when a section does fail it now names which part of the app it happened in."],
        ] },
    { version: "3.2.1", build: "465", items: [
            [Activity, "Side and rear delts stop getting skipped", "Shoulder volume was being judged as one number, and that number looked healthy while the three heads underneath it were badly out of balance — front delts well past their useful ceiling from all the pressing, side and rear delts below the minimum to grow in almost every program. Each head is now checked against its own targets, so the ones that only grow from deliberate work actually get it."],
        ] },
    { version: "3.2.0", build: "464", items: [
            [Activity, "Volume that stays inside the lines", "High-frequency plans were pushing delts and triceps past the point where extra sets cost recovery without buying growth — worst case a third over the ceiling, and it got worse the more days you trained. Every press was quietly adding shoulder volume the plan wasn't counting. Programs now check both ends: enough work to grow, not so much that you're training your own fatigue."],
        ] },
    { version: "3.1.10", build: "464", items: [
            [BarChart3, "Every muscle gets enough work", "Generated programs now guarantee each muscle clears its minimum effective volume for the week. Calves were the worst offender — they came in under the minimum in about four of every five programs, at any training frequency. The fix respects your time limit and any muscle you've asked for less of, and it won't push another muscle past its recoverable ceiling to get there."],
        ] },
    { version: "3.1.9", build: "462", items: [
            [Layers, "The plan's volume is the volume you train", "Recovery used to compare your session against the AVERAGE gap between times a muscle is trained — a spacing your split may never actually schedule. On any uneven rotation that made the plan's own session look early, and a set got trimmed from a day the program deliberately chose. It now uses the tightest gap the rotation really produces, so following the plan means training the volume it designed. Train sooner than that and it still adjusts."],
        ] },
    { version: "3.1.8", build: "461", items: [
            [Activity, "It knows its own programming", "A block that programs near-failure work no longer reports it as you overreaching. It still trims an accessory set when you train hard on one day's rest — that's the point of autoregulation — but it names the block instead of telling you that you pushed too hard, because on an intensification week you did exactly what was asked."],
        ] },
    { version: "3.1.7", build: "459", items: [
            [Calendar, "History grouped by month", "Your session list now breaks into months with a sticky heading that carries that month's session count and total volume — so scrolling back through a year tells you something instead of just going on forever."],
            [AlertTriangle, "Fixes", "Programs failed to open once you had a few sessions logged — that's fixed. The unit you pick in Settings is no longer asked for again when you build a program, gym equipment is sorted alphabetically so the two hip machines sit together, and the Back and Done buttons no longer collide with the text beside them."],
        ] },
    { version: "3.1.6", build: "454", items: [
            [Settings2, "Find things in Settings", "Settings jumps straight to a section now instead of making you scroll past everything — Training, Appearance, Workout, Profile, Data, Backup, About. And an empty Progress tab offers your next workout by name rather than just telling you it's empty."],
        ] },
    { version: "3.1.5", build: "453", items: [
            [Wand2, "Program setup you can cut short", "The builder now shows which question you're on out of how many, and once you've set your equipment you can generate straight away — the remaining questions all have sensible defaults and are there to refine, not to finish."],
        ] },
    { version: "3.1.4", build: "452", items: [
            [Flame, "The warm-up card remembers you", "If you have your own warm-up, tap Hide once and the checklist stays gone — it used to come back at the top of every single session. Settings can bring it back. Browsing templates also puts the recommended ones first now."],
        ] },
    { version: "3.1.3", build: "450", items: [
            [TrendingUp, "Plateaus counted per day", "If a lift appears on two days of your program — heavy on one, higher reps on the other — the lighter day's sets were being counted as sessions without a PR, so the app called a plateau on a lift that was progressing fine. Stalls are now tracked per training day."],
            [Share2, "Better share cards", "Your top set now breaks ties on reps, so logging 195×4 and then 195×6 shares the 195×6. Shared images also carry the Pursuit Iron name."],
        ] },
    { version: "3.1.2", build: "449", items: [
            [Settings2, "Machine settings are back", "Pin the seat, back pad, thigh pad, ankle pad and start position for a machine and the app remembers them for next time. This had quietly stopped working on most machines — leg curls, leg extensions, pec decks, chest presses and more offered no settings at all. All 116 machine exercises have them again, and only the ones each machine actually has."],
        ] },
    { version: "3.1.1", build: "448", items: [
            [Undo2, "Back always gets you out", "Opening a cycle block, jumping to its cycle, then opening a block from there could trap the back button bouncing between the two screens with no way home. Navigation now remembers the whole path you took instead of just the last step."],
        ] },
    { version: "3.1.0", build: "447", items: [
            [HomeIcon, "A home screen that answers the question", "Today's workout now sits at the top, above the streak and totals — the thing you opened the app for is the first thing you see. The template carousel retires itself once you're a few sessions into a program, so your own library isn't buried under suggestions you've already passed on."],
            [Accessibility, "Easier to hit, easier to see", "Small controls — the +/− steppers, reorder arrows, sheet close buttons — now have a full-size touch area even though they still look the same, so you miss them less with a thumb mid-set. Sheets close with Escape, announce themselves properly, and there's a visible focus outline if you're using a keyboard."],
            [Layers, "Templates named for what they do", "Program templates now carry descriptive names — Main-Lift Waves, Tiered Linear Progression, Ramping 5×5, Straight 5×5 — instead of borrowing coaches' and brands' names. The programming is unchanged: same percentages, same progression, same saved programs and share codes. Only the labels moved."],
            [Palette, "Text you can actually read", "Every color the app uses as text was measured against the surface behind it, and the ones that fell short were corrected — in all fourteen themes. Secondary labels, the amber warnings and the accent links are all legible now, including on the light themes where they were faintest. The themes still look like themselves."],
            [Calendar, "Your birthday, not your age", "Strength standards scale by age, and a typed-in age quietly went stale — a lifter who entered 39 kept being scored against 39-year-olds for years. Enter a birthday once and it stays right. If you'd set an age before, it's been carried over as an estimate; set the real date and it'll sharpen."],
            [TrendingUp, "Bodyweight tracking that keeps up", "Weigh-ins now hold about five and a half years instead of six months, and each one remembers the unit it was taken in — so switching between lb and kg, or merging two devices, no longer shows a phantom gain or loss. Body measurements convert properly between inches and centimeters too."],
        ] },
    { version: "3.0", build: "441", items: [
            [Smartphone, "Fits smaller screens properly", "The workout screen now rearranges itself on compact and folded phones — the weight and rep steppers drop to their own line instead of getting squeezed, the elapsed timer keeps its full readout, and Finish shrinks to a check so nothing runs off the edge. Every bottom button clears the gesture bar too."],
            [HomeIcon, "Set up each gym you train in", "Your commercial gym, your garage, the hotel rack — each one keeps its own equipment list, and switching gyms rebuilds what you're offered. Programs are built for the place you're actually standing in."],
            [Dumbbell, "Tell it the weights you own", "Enter your real dumbbell rack — 5, 10, 15 or up to 100 — and it stops asking for loads that don't exist. At the heaviest bell it holds the weight and builds reps instead of inventing a 62.5."],
            [Activity, "Plateau warnings that mean it", "A stall is now judged per training day, so the same lift on push day and leg day is never mixed into one misleading line. And working through a rep range set by set counts as progress, because it is."],
            [Share2, "Share a session", "Any workout in Progress becomes a clean card — your lifts, top sets, volume and time."],
            [BarChart3, "History where you need it", "Open any exercise in a program to see every session you've logged for it on that day, with your best marked."],
        ] },
];

// Editorial highlights for the rewritten About screen. The full historical
// catalog above stays intact for troubleshooting and the original app. Do
// not add implementation-only commits here; each entry describes a durable
// user-facing outcome and references its historical source builds.
export const CHANGELOG_HIGHLIGHTS = [
    {
        "title": "Navigation and workout logging",
        "text": "Five main tabs, a weekly overview, global search, compact workout controls and clearer rest timing.",
        "builds": [
            "1092",
            "1027",
            "953"
        ]
    },
    {
        "title": "Freestyle and sharing",
        "text": "Saved routines for repeat Freestyle workouts, workout and weekly recap images, and editable shared programs.",
        "builds": [
            "1026",
            "441",
            "930"
        ]
    },
    {
        "title": "Training cycles and program quality",
        "text": "Connected Hypertrophy, Strength and Peak phases, reviewed recovery blocks, muscle-volume priorities, and corrected named strength-program prescriptions.",
        "builds": [
            "663",
            "650",
            "623",
            "905"
        ]
    },
    {
        "title": "Progression and coaching",
        "text": "More consistent load and rep progression, explanations for target changes, and protection for logged sets and manual edits. Myo-reps and drop sets no longer distort ordinary load progression.",
        "builds": [
            "936",
            "824",
            "943",
            "574"
        ]
    },
    {
        "title": "Gyms and loading tools",
        "text": "Separate gym equipment profiles, real available weights and plate counts, safer unit conversion and plate, 1RM and RIR calculators.",
        "builds": [
            "441",
            "941",
            "942",
            "1092"
        ]
    },
    {
        "title": "History and training insights",
        "text": "Correct recorded sets, inspect exercise history, and see recent activity, strength trends and personal records. Muscle-volume views show direct and indirect contributors.",
        "builds": [
            "770",
            "935",
            "1092",
            "547"
        ]
    },
    {
        "title": "Recovery and exercise setup",
        "text": "Injury and readiness reviews before changes, better recovery estimates, and saved exercise notes and equipment setup cues.",
        "builds": [
            "1026",
            "944",
            "941",
            "932"
        ]
    },
    {
        "title": "Data protection and accessibility",
        "text": "Workouts remain recoverable if saving fails; backup and restore previews protect drafts. Larger text, clearer contrast and accessible controls make training easier to log.",
        "builds": [
            "807",
            "742",
            "447",
            "935"
        ]
    }
];
