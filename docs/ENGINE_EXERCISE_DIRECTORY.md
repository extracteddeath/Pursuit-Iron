# Exercise naming and attachment review

The [exercise directory](../rewrite-engine/exercise-directory.mjs) maps 384 source IDs to 491 choices. These include 415 base and attachment choices plus 76 explicit grip, side, stance and position variants. Of the 491 choices, 138 use cable attachments. A choice can have several source IDs. The raw exercise database remains available for existing plans, prescriptions and history. App pickers must adopt the directory to expose the full list.

## Redundant entries and unresolved names

Nineteen base display choices collect multiple source IDs. The directory groups overlapping choices for dumbbell Romanian deadlifts, barbell overhead presses, incline Smith presses, bodyweight crunches, dumbbell rear-delt raises, dumbbell overhead triceps extensions and single-arm cable lateral raises. It also groups equivalent attachment-specific entries for cable curls, rows, pulldowns and triceps work. Keep original names searchable. Excluding a contributing source hides its shared choice. Never transfer strength records, equipment or reps between source IDs automatically.

| Remaining ambiguity | Required decision before any merge |
|---|---|
| Hip Thrust versus Barbell Hip Thrust | Resolve the generic entry's machine and Smith alternatives before combining. |
| Chest-Supported Row versus Chest-Supported Dumbbell Row | Support and station must match. The general entry can use a machine. |
| Bayesian curl versus behind-the-back curl | Verify shoulder position, support and execution. |
| Cable pullover versus straight-arm pulldown | Verify range and arm path. Avoid redundant slots in one session. |
| Generic paused versus three-second bench | Preserve the hold duration and method. |
| Generic and standing hip abduction | Confirm posture and side convention. |

## Confirmed names and attachment requirements

- Deadlift and Conventional Deadlift have one discovery choice. Retain source IDs deadlift and conventional_deadlift for old plans and logs. The two source records still need a common credit policy. Keep paused, deficit, stiff-leg, sumo, trap-bar and Romanian deadlifts distinct.
- Anterior Deltoid Press is a more reclined overhead press. Keep the barbell and Smith versions separate, preserve AD Press as a search term and record the actual backrest setting. Do not assume a fixed angle or interchange it with a standard overhead press.
- Pinwheel Curl maps to Cross-Body Dumbbell Hammer Curl. Incline Dumbbell Shrug and Incline Bench Dumbbell Shrug share a display choice, as do Glute Bridge and Bodyweight Floor Glute Bridge. These mappings assume identical support and execution. Preserve the underlying source if a past setup differs.
- Rope and Double Rope are independent selections. Double Rope confirms two usable ropes at the station. One rope never qualifies. Select both for a station that supports both arrangements.
- Wrist cuff and ankle cuff are independent. Universal cuffs are entered by selecting both. Retain ankle_strap for ankle equipment. A legacy ankle flag supplies no evidence for a wrist setup. Reconfirm older generic cuff entries before new use. Two compatibility flags do not prove two independent pieces are available for a pair.

## New explicit configurations

- EZ bar for cable shrug, wrist curl, Romanian deadlift, straight-arm pulldown, pullover, front raise, rear-delt row, underhand seated row, seated row and underhand pulldown.
- Straight bar for seated cable row.
- V-bar for overhead cable triceps extension.

- Double Rope for overhead triceps extension, face pull, straight-arm pulldown and cable pullover.
- Wrist cuff for single-arm cable rear fly, cross-body extension, single-arm pushdown and triceps kickback.

These twenty additions are attachment choices on an existing movement. An attachment change alone adds no independent muscle function. Match the exact registered station and attachment. The directory can describe a configuration even when that station is absent. A missing match cannot authorize load issuance. Optional station attachments require a compatible registered default setup in the host draft. A station with only an optional attachment can remain unbound. Preserve explicit review in that case.

## Coverage gates

Chest Dip and Triceps Dip require explicit parallel dip bars (dip) and permission for bodyweight training. Assisted dips, bench dips and seated dip machines have separate setups. No machine preset implies parallel bars. A positive gear match checks listed tokens only. Confirm neutral handle availability, adjustable angles, supported positions, load basis and station geometry before using a manual execution.


For every ID, require at least one display choice, original-name search, stable identity, an unambiguous setup where relevant and a confirmed loading basis before issuing a prescription. Test old favorites, exclusions, swaps, import, templates, restored drafts and saved workouts. Show attachment and movement distinctions in search, live Add, swaps and history. A family can have multiple legitimate grip, side, stance, angle, hold, assistance, support, range and equipment variants. Do not generate their Cartesian product. Add variants only where the setup is valid and useful. No finite list establishes exhaustive coverage of all possible exercises.

## All original exercise IDs and their display choices

The source ID remains the history key. Multiple source rows can lead to the same display choice. A shared display name does not authorize transferring records or load. An asterisk marks an explicit configuration or execution requiring setup review.

The action and position columns show the [swap comparison](../rewrite-engine/substitution-purpose.mjs) for each source. A dash means no position discriminator is encoded. Direct muscles are the current primary ledger entries, including unresolved discrepancies under §1H. The range is the catalog's practical envelope in reps, separate from the block prescription. Hold and carry slots need their own duration or distance. These source-level values cannot establish a variation's resistance curve or guarantee equivalence.

### Source rows 1 through 48 

| Source ID | Original name | Directory names | Action | Position or grip | Direct | Dose |
|---|---|---|---|---|---|---|
| barbell_bench | Barbell Bench Press | Barbell Bench Press · Barbell Bench Press — Wide Grip \* · Barbell Bench Press — Reverse Grip \* | horizontal press | flat | chest | 1–15 |
| paused_bench | Paused Bench Press | Paused Bench Press | horizontal press | — | chest | 2–12 |
| incline_smith | Incline Smith Press | Incline Smith Machine Press | horizontal press | incline | chest | 5–20 |
| machine_press | Machine Chest Press | Machine Chest Press | horizontal press | — | chest | 5–25 |
| cable_fly | Cable Fly | Cable Fly — Two D-Handles | chest adduction | — | chest | 8–30 |
| chest_supported_row | Chest-Supported Row | Chest-Supported Row | horizontal pull | supported | back | 5–20 |
| barbell_row | Barbell Row | Barbell Row · Barbell Row — Wide Overhand Grip \* · Barbell Row — Close Overhand Grip \* | horizontal pull | hinged | back | 3–15 |
| neutral_pulldown | Neutral-Grip Pulldown | Neutral-Grip Pulldown — Neutral-Grip Bar · Neutral-Grip Pulldown — Neutral-Grip Bar — Wide Grip \* · Close-Grip Pulldown — V-Bar | vertical pull | — | back | 5–20 |
| pullup | Pull-Up | Pull-Up · Pull-Up — Neutral Grip \* · Pull-Up — Wide Grip \* · Pull-Up — Close Grip \* | vertical pull | — | back | 3–20 |
| rear_delt_fly | Reverse Pec Deck | Reverse Pec Deck | rear delt | — | rear delts | 8–30 |
| cable_lateral_raise | Cable Lateral Raise | Single-Arm Cable Lateral Raise — D-Handle · Single-Arm Cable Lateral Raise — D-Handle — Low Pulley \* · Single-Arm Cable Lateral Raise — D-Handle — Wrist-Height Pulley \* | lateral raise | — | side delts | 8–35 |
| band_lateral_raise | Band Lateral Raise | Band Lateral Raise | lateral raise | — | side delts | 10–40 |
| machine_ohp | Machine Shoulder Press | Machine Shoulder Press | vertical press | — | front delts | 5–20 |
| preacher_curl | Preacher Curl | Preacher Curl | elbow flexion | arm forward | biceps | 6–25 |
| cable_curl | Cable Curl | Cable Curl — Straight Bar · Cable Curl — Straight Bar — Reverse Grip \* · Cable Curl — Straight Bar — Close Grip \* · Cable Curl — Straight Bar — Wide Grip \* · Cable Curl — EZ Bar · Cable Curl — EZ Bar — Reverse Grip \* · Cable Curl — EZ Bar — Close Grip \* · Cable Curl — EZ Bar — Wide Grip \* | elbow flexion | — | biceps | 8–30 |
| cable_triceps | Cable Triceps Extension | Cable Triceps Pushdown — Rope · Cable Triceps Pushdown — Straight Bar · Cable Triceps Pushdown — EZ Bar · Cable Triceps Pushdown — V-Bar | elbow extension | arm at side | triceps | 8–30 |
| overhead_cable_triceps | Overhead Cable Triceps Extension | Overhead Cable Triceps Extension — Rope · Overhead Cable Triceps Extension — EZ Bar · Overhead Cable Triceps Extension — Straight Bar · Overhead Cable Triceps Extension — V-Bar \* · Overhead Cable Triceps Extension — Double Rope \* | elbow extension | overhead | triceps | 8–30 |
| back_squat | Back Squat | Back Squat | squat | — | quads | 1–12 |
| hack_squat | Hack Squat | Hack Squat | squat | — | quads | 5–20 |
| leg_press | Leg Press | Leg Press · Leg Press — High Foot Placement \* · Leg Press — Low Foot Placement \* · Leg Press — Wide Stance \* | leg press | — | quads | 6–25 |
| leg_extension | Leg Extension | Leg Extension · Leg Extension — Single Leg \* | knee extension | — | quads | 8–30 |
| rdl | Romanian Deadlift | Romanian Deadlift · Romanian Deadlift — B-Stance \* | hip hinge | — | hamstrings | 3–15 |
| seated_leg_curl | Seated Leg Curl | Seated Leg Curl · Seated Leg Curl — Single Leg \* | knee flexion | hip flexed | hamstrings | 6–25 |
| hip_thrust | Hip Thrust | Hip Thrust | hip extension | — | glutes | 5–20 |
| standing_calf | Standing Calf Raise | Standing Calf Raise · Standing Calf Raise — Single Leg \* | calf | knee extended | calves | 6–25 |
| cable_crunch | Cable Crunch | Cable Crunch — Rope | trunk flexion | — | core | 8–30 |
| incline_db_press | Incline Dumbbell Press | Incline Dumbbell Press · Incline Dumbbell Press — Neutral Grip \* · Incline Dumbbell Press — Semi-Neutral Grip \* | horizontal press | incline | chest | 5–20 |
| one_arm_db_row | One-Arm Dumbbell Row | One-Arm Dumbbell Row · One-Arm Dumbbell Row — Elbow Out \* · One-Arm Dumbbell Row — Elbow Tucked \* | horizontal pull | — | back | 6–20 |
| db_lateral_raise | Dumbbell Lateral Raise | Dumbbell Lateral Raise · Dumbbell Lateral Raise — Leaning Single Arm \* | lateral raise | — | side delts | 8–35 |
| db_rear_delt_raise | Dumbbell Rear-Delt Raise | Dumbbell Rear-Delt Raise | rear delt | — | rear delts | 10–30 |
| db_curl | Dumbbell Curl | Dumbbell Curl · Dumbbell Curl — Seated Supinated \* · Dumbbell Curl — Standing Alternating \* | elbow flexion | — | biceps | 6–25 |
| db_overhead_triceps | Dumbbell Overhead Triceps Extension | Dumbbell Overhead Triceps Extension | elbow extension | overhead | triceps | 8–25 |
| db_split_squat | Dumbbell Split Squat | Dumbbell Split Squat | split squat | — | quads | 6–20 |
| db_rdl | Dumbbell Romanian Deadlift | Dumbbell Romanian Deadlift · Dumbbell Romanian Deadlift — B-Stance \* | hip hinge | — | hamstrings | 5–20 |
| db_calf_raise | Dumbbell Calf Raise | Dumbbell Calf Raise | calf | — | calves | 8–30 |
| dumbbell_crunch | Dumbbell Crunch | Dumbbell Crunch | trunk flexion | — | core | 8–30 |
| bodyweight_crunch | Bodyweight Crunch | Bodyweight Crunch | trunk flexion | — | core | 10–40 |
| conventional_deadlift | Conventional Deadlift | Conventional Deadlift · Conventional Deadlift — Double Overhand Grip \* · Conventional Deadlift — Mixed Grip \* · Conventional Deadlift — Hook Grip \* | floor pull | — | hamstrings, glutes | 1–8 |
| barbell_ohp | Barbell Overhead Press | Barbell Overhead Press · Barbell Overhead Press — Close Grip \* · Barbell Overhead Press — Wide Grip \* | vertical press | upright | front delts | 1–12 |
| inc-bb-bench | Incline Barbell Press | Incline Barbell Bench Press · Incline Barbell Bench Press — Close Grip \* · Incline Barbell Bench Press — Wide Grip \* | horizontal press | incline | chest | 6–10 |
| low-inc-bb-bench | Low-Incline Barbell Press | Low-Incline Barbell Press | horizontal press | incline | chest | 6–10 |
| high-inc-bb-bench | High-Incline Barbell Press | High-Incline Barbell Press | horizontal press | incline | chest | 6–10 |
| db-bench | Dumbbell Bench Press | Dumbbell Bench Press · Dumbbell Bench Press — Semi-Neutral Grip \* · Dumbbell Bench Press — Single Arm \* | horizontal press | flat | chest | 8–12 |
| dips-chest | Chest Dip | Chest Dip | dip | — | chest | 6–12 |
| assisted-dip | Assisted Dip | Assisted Dip | dip | — | chest | 8–12 |
| inc-cable-fly | Low-to-High Cable Fly | Low-to-High Cable Fly — Two D-Handles | chest adduction | — | chest | 12–20 |
| pec-deck | Pec Deck | Pec Deck | chest adduction | — | chest | 12–20 |
| smith-bench | Smith Machine Bench Press | Smith Machine Bench Press · Smith Machine Bench Press — Close Grip \* · Smith Machine Bench Press — Reverse Grip \* | horizontal press | flat | chest | 6–10 |

### Source rows 49 through 96 

| Source ID | Original name | Directory names | Action | Position or grip | Direct | Dose |
|---|---|---|---|---|---|---|
| db-fly | Dumbbell Fly | Dumbbell Fly | chest adduction | — | chest | 12–18 |
| pushup | Push-Up | Push-Up | horizontal press | — | chest | 10–20 |
| lat-pulldown | Lat Pulldown | Lat Pulldown — Lat Bar · Lat Pulldown — Lat Bar — Close Overhand Grip \* | vertical pull | — | back | 8–12 |
| seated-row | Seated Cable Row | Close-Grip Seated Cable Row — V-Bar · Seated Cable Row — Neutral-Grip Bar · Seated Cable Row — Neutral-Grip Bar — Wide Grip \* · Seated Cable Row — D-Handle · Seated Cable Row — Straight Bar \* · Seated Cable Row — EZ Bar \* | horizontal pull | — | back | 8–12 |
| tbar-row | T-Bar Row | T-Bar Row | horizontal pull | — | back | 8–12 |
| machine-row | Machine Row | Machine Row | horizontal pull | — | back | 8–12 |
| deadlift | Deadlift | Conventional Deadlift · Conventional Deadlift — Double Overhand Grip \* · Conventional Deadlift — Mixed Grip \* · Conventional Deadlift — Hook Grip \* | floor pull | — | lower back | 4–6 |
| straight-pulldown | Straight-Arm Pulldown | Straight-Arm Pulldown — Straight Bar · Straight-Arm Pulldown — Rope · Straight-Arm Pulldown — Lat Bar · Straight-Arm Pulldown — EZ Bar \* · Straight-Arm Pulldown — Double Rope \* | shoulder extension | — | back | 12–20 |
| inv-row | Inverted Row | Inverted Row | horizontal pull | — | back | 8–15 |
| superman | Superman Hold | Superman Hold | back extension | — | lower back | 12–20 |
| ohp | Overhead Press | Barbell Overhead Press · Barbell Overhead Press — Close Grip \* · Barbell Overhead Press — Wide Grip \* | vertical press | upright | front delts | 5–10 |
| db-shoulder | Dumbbell Shoulder Press | Dumbbell Shoulder Press · Dumbbell Shoulder Press — Standing Neutral Grip \* · Dumbbell Shoulder Press — Standing Single Arm \* | vertical press | — | front delts | 8–12 |
| rear-fly | Rear Delt Fly | Dumbbell Rear-Delt Raise | rear delt | — | rear delts | 12–20 |
| face-pull | Face Pull | Face Pull — Rope · Face Pull — Double Rope \* | face pull | — | rear delts | 12–20 |
| arnold | Arnold Press | Arnold Press | vertical press | — | front delts | 8–12 |
| front-raise | Front Raise | Dumbbell Front Raise | shoulder flexion | — | front delts | 10–15 |
| pike-pushup | Pike Push-Up | Pike Push-Up | vertical press | — | front delts | 8–15 |
| inc-curl | Incline Dumbbell Curl | Incline Dumbbell Curl | elbow flexion | arm behind | biceps | 8–12 |
| bayesian-curl | Bayesian Cable Curl | Bayesian Cable Curl — D-Handle | elbow flexion | arm behind | biceps | 10–15 |
| ez-curl | EZ-Bar Curl | EZ-Bar Curl · EZ-Bar Curl — Inner Grip \* · EZ-Bar Curl — Outer Grip \* | elbow flexion | — | biceps | 8–12 |
| hammer | Hammer Curl | Dumbbell Hammer Curl · Dumbbell Hammer Curl — Seated \* · Dumbbell Hammer Curl — Standing Alternating \* | elbow flexion | neutral curl | biceps | 10–15 |
| bb-curl | Barbell Curl | Barbell Curl · Barbell Curl — Close Grip \* · Barbell Curl — Wide Grip \* | elbow flexion | — | biceps | 8–12 |
| chinup | Chin-Up | Chin-Up · Chin-Up — Close Grip \* | vertical pull | — | back | 6–12 |
| assisted-chinup | Assisted Chin-Up | Assisted Chin-Up | vertical pull | — | back | 8–12 |
| band-curl | Band Curl | Band Curl | elbow flexion | — | biceps | 12–20 |
| oh-cable-ext | Overhead Cable Extension | Overhead Cable Triceps Extension — Rope | elbow extension | overhead | triceps | 10–15 |
| pushdown | Tricep Pushdown (Bar) | Cable Triceps Pushdown — Straight Bar | elbow extension | arm at side | triceps | 10–15 |
| rope-pushdown | Rope Pushdown | Cable Triceps Pushdown — Rope | elbow extension | arm at side | triceps | 10–15 |
| ez-pushdown | EZ-Bar Pushdown | Cable Triceps Pushdown — EZ Bar | elbow extension | arm at side | triceps | 10–15 |
| cgbp | Close-Grip Bench Press | Close-Grip Bench Press | triceps press | — | triceps | 6–10 |
| skullcrusher | Skull Crusher | Skull Crusher | elbow extension | lying extension | triceps | 8–12 |
| db-oh-ext | DB Overhead Extension | Dumbbell Overhead Triceps Extension | elbow extension | overhead | triceps | 10–15 |
| dips-tri | Triceps Dip | Triceps Dip | dip | — | triceps | 8–12 |
| diamond-pushup | Diamond Push-Up | Diamond Push-Up | triceps press | — | triceps | 10–20 |
| bench-dip | Bench Dip | Bench Dip | dip | — | triceps | 10–20 |
| front-squat | Front Squat | Front Squat | squat | — | quads | 5–8 |
| bulgarian | Bulgarian Split Squat | Bulgarian Split Squat | split squat | — | quads | 8–12 |
| smith-squat | Smith Machine Squat | Smith Machine Squat · Smith Machine Squat — Heels Elevated \* | squat | — | quads | 8–12 |
| goblet | Goblet Squat | Goblet Squat | squat | — | quads | 8–15 |
| walking-lunge | Walking Lunge | Walking Lunge | lunge | — | quads | 10–15 |
| bw-squat | Bodyweight Squat | Bodyweight Squat | squat | — | quads | 15–25 |
| bw-lunge | Bodyweight Lunge | Bodyweight Lunge | lunge | — | quads | 12–20 |
| bw-bulgarian | BW Bulgarian Split Squat | Bodyweight Bulgarian Split Squat | split squat | — | quads | 10–20 |
| lying-curl | Lying Leg Curl | Lying Leg Curl | knee flexion | prone | hamstrings | 10–15 |
| db-rdl | Dumbbell RDL | Dumbbell Romanian Deadlift · Dumbbell Romanian Deadlift — B-Stance \* | hip hinge | — | hamstrings | 8–12 |
| good-morning | Good Morning | Good Morning | hip hinge | — | hamstrings | 8–12 |
| slrdl | Single-Leg RDL | Single-Leg RDL | hip hinge | — | hamstrings | 10–15 |
| nordic | Nordic Curl | Nordic Curl | knee flexion | — | hamstrings | 5–10 |

### Source rows 97 through 144 

| Source ID | Original name | Directory names | Action | Position or grip | Direct | Dose |
|---|---|---|---|---|---|---|
| hip-thrust | Barbell Hip Thrust | Barbell Hip Thrust | hip extension | — | glutes | 8–12 |
| db-hip-thrust | Dumbbell Hip Thrust | Dumbbell Hip Thrust | hip extension | — | glutes | 10–15 |
| cable-kickback | Cable Kickback | Cable Glute Kickback — Ankle Cuff | hip kickback | — | glutes | 12–20 |
| sl-hip-thrust | Single-Leg Hip Thrust | Single-Leg Hip Thrust | hip extension | — | glutes | 10–15 |
| glute-bridge | Glute Bridge | Bodyweight Floor Glute Bridge | hip extension | — | glutes | 12–20 |
| sumo-dl | Sumo Deadlift | Sumo Deadlift | floor pull | — | glutes | 4–8 |
| seated-calf | Seated Calf Raise | Seated Calf Raise | calf | knee bent | calves | 12–20 |
| smith-calf | Smith Calf Raise | Smith Calf Raise | calf | knee extended | calves | 10–15 |
| bw-calf | Bodyweight Calf Raise | Bodyweight Calf Raise | calf | knee extended | calves | 15–25 |
| hanging-raise | Hanging Leg Raise | Hanging Leg Raise | leg raise | — | core | 8–15 |
| leg-raise | Lying Leg Raise | Lying Leg Raise | leg raise | — | core | 10–20 |
| crunch | Crunch | Bodyweight Crunch | trunk flexion | — | core | 12–25 |
| bicycle | Bicycle Crunch | Bicycle Crunch | rotation | — | core | 15–25 |
| russian-twist | Russian Twist | Russian Twist | rotation | — | core | 15–25 |
| plank | Plank | Plank | anti extension | — | core | hold |
| cable-woodchop | Cable Woodchopper | Cable Woodchopper — D-Handle · Cable Woodchopper — D-Handle — High to Low \* · Cable Woodchopper — Rope · Cable Woodchopper — Rope — High to Low \* | rotation | — | core | 12–20 |
| oblique-crunch | Oblique Crunch | Oblique Crunch | lateral flexion | — | core | 15–25 |
| hanging-oblique | Hanging Oblique Raise | Hanging Oblique Raise | lateral flexion | — | core | 10–15 |
| serratus-pushup | Serratus Push-Up | Serratus Push-Up | straight arm protraction | — | core | 12–20 |
| cable-serratus | Cable Serratus Pull | Cable Serratus Pull — Straight Bar · Cable Serratus Pull — Rope · Cable Serratus Pull — D-Handle | straight arm protraction | — | core | 12–20 |
| banded-tib-raise | Banded Tibialis Raise | Banded Tibialis Raise | dorsiflexion | — | calves | 15–25 |
| bb-shrug | Barbell Shrug | Barbell Shrug | shrug | — | traps | 10–15 |
| db-shrug | Dumbbell Shrug | Dumbbell Shrug | shrug | — | traps | 12–20 |
| cable-shrug | Cable Shrug | Cable Shrug — Straight Bar · Cable Shrug — D-Handle · Cable Shrug — EZ Bar \* | shrug | — | traps | 12–20 |
| wrist-curl | Wrist Curl | Dumbbell Wrist Curl | wrist flexion | — | forearms | 12–20 |
| reverse-curl | Reverse EZ-Bar Curl | Reverse EZ-Bar Curl | elbow flexion | pronated curl | biceps | 10–15 |
| farmers | Farmer's Carry | Farmer's Carry | carry | — | forearms | carry |
| decline-bench | Decline Barbell Press | Decline Barbell Press | horizontal press | decline | chest | 6–10 |
| decline-db-press | Decline Dumbbell Press | Decline Dumbbell Press | horizontal press | decline | chest | 8–12 |
| incline-machine-press | Incline Machine Press | Incline Machine Press | horizontal press | incline | chest | 8–12 |
| floor-press | Floor Press | Barbell Floor Press | horizontal press | floor | chest | 6–10 |
| machine-dip | Machine Chest Dip | Machine Chest Dip | dip | — | chest | 8–12 |
| high-cable-fly | High-to-Low Cable Fly | High-to-Low Cable Fly — Two D-Handles | chest adduction | — | chest | 12–20 |
| incline-pushup | Incline Push-Up | Incline Push-Up | horizontal press | — | chest | 12–20 |
| decline-pushup | Decline Push-Up | Decline Push-Up | horizontal press | — | chest | 10–20 |
| cable-press | Standing Cable Press | Standing Cable Press — Two D-Handles | horizontal press | — | chest | 10–15 |
| pendlay-row | Pendlay Row | Pendlay Row | horizontal pull | hinged | back | 5–8 |
| meadows-row | Meadows Row | Meadows Row | horizontal pull | — | back | 8–12 |
| seal-row | Seal Row | Seal Row | horizontal pull | supported | back | 8–12 |
| inc-db-row | Incline Dumbbell Row | Incline Dumbbell Row | horizontal pull | supported | back | 8–12 |
| wide-pulldown | Wide-Grip Lat Pulldown | Wide-Grip Lat Pulldown — Lat Bar | vertical pull | — | back | 8–12 |
| close-pulldown | Close-Grip Pulldown | Close-Grip Pulldown — V-Bar · Close-Grip Pulldown — Neutral-Grip Bar | vertical pull | — | back | 8–12 |
| one-arm-pulldown | Single-Arm Lat Pulldown | Single-Arm Lat Pulldown — D-Handle · Single-Arm Lat Pulldown — D-Handle — Half Kneeling \* · Single-Arm Lat Pulldown — D-Handle — Seated Underhand Grip \* · Single-Arm Lat Pulldown — D-Handle — Seated Neutral Grip \* | vertical pull | — | back | 10–15 |
| assisted-pullup | Assisted Pull-Up | Assisted Pull-Up · Assisted Pull-Up — Neutral Grip \* · Assisted Pull-Up — Wide Grip \* | vertical pull | — | back | 8–12 |
| rack-pull | Rack Pull | Rack Pull | partial pull | — | lower back | 4–8 |
| kroc-row | Kroc Row | Kroc Row | horizontal pull | — | back | 10–20 |
| db-pullover | Dumbbell Pullover | Dumbbell Pullover | shoulder extension | — | back | 10–15 |
| floor-db-pullover | Floor Dumbbell Pullover | Floor Dumbbell Pullover | shoulder extension | — | back | 10–15 |

### Source rows 145 through 192 

| Source ID | Original name | Directory names | Action | Position or grip | Direct | Dose |
|---|---|---|---|---|---|---|
| bent-db-pullover | Bent-Over Dumbbell Pullover | Bent-Over Dumbbell Pullover | shoulder extension | — | back | 12–15 |
| seated-ohp | Seated Barbell Press | Seated Barbell Press | vertical press | upright | front delts | 6–10 |
| seated-db-press | Seated Dumbbell Press | Seated Dumbbell Press · Seated Dumbbell Press — Neutral Grip \* · Seated Dumbbell Press — Single Arm \* | vertical press | upright | front delts | 8–12 |
| smith-ohp | Smith Machine Shoulder Press | Smith Machine Shoulder Press | vertical press | upright | front delts | 8–12 |
| landmine-press | Landmine Press | Landmine Press | vertical press | — | front delts | 8–12 |
| machine-lat-raise | Machine Lateral Raise | Machine Lateral Raise | lateral raise | — | side delts | 12–20 |
| leaning-lat-raise | Leaning Cable Lateral Raise | Leaning Cable Lateral Raise — D-Handle | lateral raise | — | side delts | 12–20 |
| cable-rear-fly | Cable Rear Delt Fly | Cable Rear Delt Fly — Two D-Handles | rear delt | — | rear delts | 12–20 |
| cable-front-raise | Cable Front Raise | Cable Front Raise — D-Handle · Cable Front Raise — Straight Bar · Cable Front Raise — Rope · Cable Front Raise — EZ Bar \* | shoulder flexion | — | front delts | 10–15 |
| upright-row | Upright Row | Barbell Upright Row | upright row | — | side delts | 8–12 |
| db-upright-row | Dumbbell Upright Row | Dumbbell Upright Row | upright row | — | side delts | 10–15 |
| concentration-curl | Concentration Curl | Concentration Curl | elbow flexion | arm forward | biceps | 10–15 |
| spider-curl | Spider Curl | Spider Curl | elbow flexion | arm forward | biceps | 10–15 |
| machine-curl | Machine Curl | Machine Curl | elbow flexion | — | biceps | 10–15 |
| rope-hammer-curl | Cable Rope Hammer Curl | Cable Rope Hammer Curl | elbow flexion | neutral curl | biceps | 10–15 |
| cross-hammer | Cross-Body Hammer Curl | Cross-Body Dumbbell Hammer Curl | elbow flexion | neutral curl | biceps | 10–15 |
| zottman-curl | Zottman Curl | Zottman Curl | elbow flexion | — | biceps | 10–15 |
| drag-curl | Drag Curl | Drag Curl | elbow flexion | — | biceps | 10–15 |
| v-bar-pushdown | V-Bar Pushdown | Cable Triceps Pushdown — V-Bar | elbow extension | arm at side | triceps | 10–15 |
| straight-bar-pushdown | Straight-Bar Pushdown | Cable Triceps Pushdown — Straight Bar | elbow extension | arm at side | triceps | 10–15 |
| dual-rope-pushdown | Dual-Rope Pushdown | Cable Triceps Pushdown — Double Rope | elbow extension | arm at side | triceps | 10–15 |
| single-pushdown | Single-Arm Pushdown | Single-Arm Cable Triceps Pushdown — D-Handle · Single-Arm Cable Triceps Pushdown — D-Handle — Underhand Grip \* · Single-Arm Cable Triceps Pushdown — Wrist Cuff \* | elbow extension | arm at side | triceps | 12–20 |
| jm-press | JM Press | JM Press | triceps press | — | triceps | 6–10 |
| tricep-kickback | Tricep Kickback | Dumbbell Triceps Kickback | elbow extension | arm behind | triceps | 12–20 |
| machine-ext | Machine Triceps Extension | Machine Triceps Extension | elbow extension | — | triceps | 10–15 |
| ez-oh-ext | EZ-Bar Overhead Extension | EZ-Bar Overhead Extension | elbow extension | overhead | triceps | 10–15 |
| pendulum-squat | Pendulum Squat | Pendulum Squat | squat | — | quads | 8–12 |
| belt-squat | Belt Squat | Belt Squat | squat | — | quads | 10–15 |
| box-squat | Box Squat | Box Squat | squat | — | quads | 5–8 |
| split-squat | Split Squat | Split Squat | split squat | — | quads | 8–12 |
| step-up | Dumbbell Step-Up | Dumbbell Step-Up | step up | — | quads | 10–15 |
| reverse-lunge | Reverse Lunge | Reverse Lunge | lunge | — | quads | 10–15 |
| single-leg-press | Single-Leg Press | Single-Leg Press | leg press | — | quads | 10–15 |
| sissy-squat | Sissy Squat | Sissy Squat | knee extension | — | quads | 10–20 |
| stiff-deadlift | Stiff-Leg Deadlift | Stiff-Leg Deadlift | hip hinge | — | hamstrings | 6–10 |
| standing-curl | Standing Leg Curl | Standing Leg Curl | knee flexion | standing | hamstrings | 10–15 |
| ghr | Glute-Ham Raise | Glute-Ham Raise | knee flexion hip extension | — | hamstrings | 6–12 |
| pull-through | Cable Pull-Through | Cable Pull-Through — Rope | hip hinge | — | hamstrings | 12–20 |
| kb-swing | Kettlebell Swing | Kettlebell Swing | ballistic hinge | — | hamstrings | 12–20 |
| machine-hip-thrust | Machine Hip Thrust | Machine Hip Thrust | hip extension | — | glutes | 8–12 |
| smith-hip-thrust | Smith Machine Hip Thrust | Smith Machine Hip Thrust | hip extension | — | glutes | 8–12 |
| hip-abduction | Hip Abduction Machine | Hip Abduction Machine | hip abduction | — | abductors | 12–20 |
| cable-abduction | Cable Hip Abduction | Cable Hip Abduction — Ankle Cuff | hip abduction | — | abductors | 12–20 |
| reverse-hyper | Reverse Hyperextension | Reverse Hyperextension | reverse hyper | — | glutes | 10–15 |
| frog-pump | Frog Pump | Frog Pump | hip extension | — | glutes | 15–25 |
| leg-press-calf | Leg Press Calf Raise | Leg Press Calf Raise | calf | knee extended | calves | 10–15 |
| donkey-calf | Donkey Calf Raise | Donkey Calf Raise | calf | knee extended | calves | 12–20 |
| single-calf | Single-Leg Calf Raise | Single-Leg Calf Raise | calf | — | calves | 12–20 |

### Source rows 193 through 240 

| Source ID | Original name | Directory names | Action | Position or grip | Direct | Dose |
|---|---|---|---|---|---|---|
| ab-wheel | Ab Wheel Rollout | Ab Wheel Rollout | anti extension | — | core | 8–15 |
| hanging-knee | Hanging Knee Raise | Hanging Knee Raise | leg raise | — | core | 10–20 |
| machine-crunch | Machine Crunch | Machine Crunch | trunk flexion | — | core | 12–20 |
| decline-situp | Decline Sit-Up | Decline Sit-Up | trunk flexion | — | core | 12–20 |
| toes-to-bar | Toes to Bar | Toes to Bar | leg raise | — | core | 8–15 |
| side-plank | Side Plank | Side Plank | lateral hold | — | core | hold |
| pallof | Pallof Press | Pallof Press — D-Handle · Pallof Press — Rope | anti rotation | — | core | 12–20 |
| woodchopper | Low-to-High Cable Chop | Low-to-High Cable Chop — D-Handle · Low-to-High Cable Chop — Rope | rotation | — | core | 12–20 |
| v-up | V-Up | V-Up | leg raise | — | core | 12–20 |
| mountain-climber | Mountain Climber | Mountain Climber | alternating knee drive | — | core | 20–40 |
| smith-shrug | Smith Machine Shrug | Smith Machine Shrug | shrug | — | traps | 12–20 |
| machine-shrug | Machine Shrug | Machine Shrug | shrug | — | traps | 12–20 |
| behind-shrug | Behind-the-Back Shrug | Behind-the-Back Barbell Shrug | shrug | — | traps | 12–20 |
| reverse-wrist-curl | Reverse Wrist Curl | Dumbbell Reverse Wrist Curl | wrist extension | — | forearms | 12–20 |
| behind-wrist-curl | Behind-Back Wrist Curl | Behind-Back Wrist Curl | wrist flexion | — | forearms | 15–20 |
| wrist-roller | Wrist Roller | Wrist Roller | wrist roll | — | forearms | 10–15 |
| hammer-radial-dev | Hammer Radial Wrist Deviation | Hammer Radial Wrist Deviation | radial deviation | — | forearms | 12–20 |
| hammer-ulnar-dev | Hammer Ulnar Wrist Deviation | Hammer Ulnar Wrist Deviation | ulnar deviation | — | forearms | 12–20 |
| cable-radial-dev | Cable Radial Wrist Deviation | Cable Radial Wrist Deviation — D-Handle | radial deviation | — | forearms | 12–20 |
| band-ulnar-dev | Band Ulnar Wrist Deviation | Band Ulnar Wrist Deviation | ulnar deviation | — | forearms | 15–25 |
| plate-pinch | Plate Pinch Hold | Plate Pinch Hold | pinch | — | forearms | hold |
| push-press | Barbell Push Press | Barbell Push Press | explosive press | — | front delts | 4–8 |
| side-lying-raise | Side-Lying Lateral Raise | Side-Lying Lateral Raise | lateral raise | — | side delts | 12–20 |
| single-cable-raise | Single-Arm Cable Lateral Raise | Single-Arm Cable Lateral Raise — D-Handle · Single-Arm Cable Lateral Raise — D-Handle — Low Pulley \* · Single-Arm Cable Lateral Raise — D-Handle — Wrist-Height Pulley \* | lateral raise | — | side delts | 12–20 |
| underhand-row | Underhand-Grip Barbell Row | Underhand-Grip Barbell Row | horizontal pull | hinged | back | 8–12 |
| underhand-pulldown | Underhand-Grip Lat Pulldown | Underhand-Grip Lat Pulldown — Lat Bar · Underhand-Grip Lat Pulldown — Straight Bar · Underhand-Grip Lat Pulldown — EZ Bar \* | vertical pull | — | back | 8–12 |
| single-cable-row | Single-Arm Cable Row | Single-Arm Cable Row — D-Handle · Single-Arm Cable Row — D-Handle — Overhand Grip \* · Single-Arm Cable Row — D-Handle — Underhand Grip \* | horizontal pull | — | back | 10–15 |
| close-cable-row | Close-Grip Seated Cable Row | Close-Grip Seated Cable Row — V-Bar | horizontal pull | — | back | 8–12 |
| wide-cable-row | Wide-Grip Seated Cable Row | Wide-Grip Seated Cable Row — Lat Bar | horizontal pull | — | back | 10–15 |
| underhand-cable-row | Underhand Seated Cable Row | Underhand Seated Cable Row — Straight Bar · Underhand Seated Cable Row — Lat Bar · Underhand Seated Cable Row — EZ Bar \* | horizontal pull | — | back | 8–12 |
| rope-cable-row | Rope Seated Cable Row | Rope Seated Cable Row | horizontal pull | — | back | 10–15 |
| dual-cable-row | Dual-Handle Seated Cable Row | Dual-Handle Seated Cable Row — Two D-Handles | horizontal pull | — | back | 8–12 |
| wide-machine-row | Wide-Grip Machine Row | Wide-Grip Machine Row | horizontal pull | — | back | 10–15 |
| neutral-machine-row | Neutral-Grip Machine Row | Neutral-Grip Machine Row | horizontal pull | — | back | 8–12 |
| wide-tbar-row | Wide-Grip T-Bar Row | Wide-Grip T-Bar Row | horizontal pull | — | back | 8–12 |
| kelso-shrug | Kelso Shrug | Kelso Shrug | scapular retraction | — | traps | 12–20 |
| single-cable-curl | Single-Arm Cable Curl | Single-Arm Cable Curl — D-Handle | elbow flexion | — | biceps | 10–15 |
| incline-hammer | Incline Hammer Curl | Incline Dumbbell Hammer Curl | elbow flexion | incline neutral | biceps | 10–15 |
| neck-extension | Weighted Neck Extension | Weighted Neck Extension | neck extension | — | neck | 12–20 |
| neck-curl | Weighted Neck Curl | Weighted Neck Curl | neck flexion | — | neck | 12–20 |
| neck-harness | Neck Harness Raise | Neck Harness Raise | neck | — | neck | 12–20 |
| neck-lateral | Lateral Neck Raise | Lateral Neck Raise | neck lateral | — | neck | 12–20 |
| cable-crossover | Cable Crossover | Cable Crossover — Two D-Handles | chest adduction | — | chest | 12–20 |
| squeeze-press | Dumbbell Squeeze Press | Dumbbell Squeeze Press | squeeze press | — | chest | 10–15 |
| tate-press | Tate Press | Tate Press | elbow extension | lying extension | triceps | 10–15 |
| z-press | Z Press | Z Press | vertical press | — | front delts | 5–10 |
| cable-y-raise | Cable Y-Raise | Cable Y-Raise — Two D-Handles | y raise | — | side delts | 12–20 |
| bstance-hip-thrust | B-Stance Hip Thrust | B-Stance Hip Thrust | hip extension | — | glutes | 10–15 |

### Source rows 241 through 288 

| Source ID | Original name | Directory names | Action | Position or grip | Direct | Dose |
|---|---|---|---|---|---|---|
| curtsy-lunge | Curtsy Lunge | Curtsy Lunge | lunge | — | glutes | 10–15 |
| lateral-walk | Banded Lateral Walk | Banded Lateral Walk | hip abduction | — | abductors | 15–25 |
| band-leg-curl | Banded Leg Curl | Banded Leg Curl | knee flexion | — | hamstrings | 12–20 |
| jefferson-curl | Jefferson Curl | Jefferson Curl | spine roll | — | hamstrings | 8–12 |
| bw-single-calf | Single-Leg BW Calf Raise | Single-Leg Bodyweight Calf Raise | calf | knee extended | calves | 15–25 |
| trap-bar-shrug | Trap Bar Shrug | Trap Bar Shrug | shrug | — | traps | 10–15 |
| power-shrug | Power Shrug | Power Shrug | explosive shrug | — | traps | 6–10 |
| dead-hang | Dead Hang | Dead Hang | hang | — | forearms | hold |
| suitcase-carry | Suitcase Carry | Suitcase Carry | carry | — | forearms | carry |
| dead-bug | Dead Bug | Dead Bug | anti extension | — | core | 10–20 |
| hollow-hold | Hollow Body Hold | Hollow Body Hold | anti extension | — | core | hold |
| dragon-flag | Dragon Flag | Dragon Flag | anti extension | — | core | 5–12 |
| cable-side-bend | Cable Side Bend | Cable Side Bend — D-Handle | lateral flexion | — | core | 12–20 |
| copenhagen | Copenhagen Plank | Copenhagen Plank | isometric adduction | — | adductors | hold |
| cyclist-squat | Cyclist Squat | Cyclist Squat | knee extension | — | quads | 8–12 |
| spanish-squat | Spanish Squat | Spanish Squat | squat | — | quads | 12–20 |
| incline-cable-press | Incline Cable Press | Incline Cable Press — Two D-Handles | horizontal press | incline | chest | 10–15 |
| smith-incline | Smith Machine Incline Press | Incline Smith Machine Press | horizontal press | incline | chest | 6–10 |
| low-incline-db | Low-Incline Dumbbell Press | Low-Incline Dumbbell Press | horizontal press | incline | chest | 8–12 |
| band-pushup | Banded Push-Up | Banded Push-Up | horizontal press | — | chest | 10–20 |
| svend-press | Svend Press | Svend Press | squeeze press | — | chest | 12–20 |
| yates-row | Yates Row | Yates Row | horizontal pull | hinged | back | 8–12 |
| cs-db-row | Chest-Supported Dumbbell Row | Chest-Supported Dumbbell Row · Chest-Supported Dumbbell Row — Incline Neutral Grip \* · Chest-Supported Dumbbell Row — Incline Overhand Grip \* · Chest-Supported Dumbbell Row — Incline Underhand Grip \* | horizontal pull | supported | back | 8–12 |
| cable-pullover | Cable Lat Pullover | Cable Lat Pullover — Rope · Cable Lat Pullover — Straight Bar · Cable Lat Pullover — Lat Bar · Cable Lat Pullover — EZ Bar \* · Cable Lat Pullover — Double Rope \* | shoulder extension | — | back | 12–20 |
| machine-pullover | Machine Pullover | Machine Pullover | shoulder extension | — | back | 10–15 |
| trap-bar-deadlift | Trap Bar Deadlift | Trap Bar Deadlift | floor pull | — | lower back | 4–8 |
| snatch-deadlift | Snatch-Grip Deadlift | Snatch-Grip Deadlift | floor pull | — | lower back | 4–6 |
| renegade-row | Renegade Row | Renegade Row | trunk resisted row | — | back | 8–12 |
| band-pulldown | Banded Lat Pulldown | Banded Lat Pulldown | vertical pull | — | back | 12–20 |
| cable-upright-row | Cable Upright Row | Cable Upright Row — Straight Bar · Cable Upright Row — EZ Bar · Cable Upright Row — Rope | upright row | — | side delts | 10–15 |
| bradford-press | Bradford Press | Bradford Press | vertical press | — | front delts | 8–12 |
| viking-press | Viking Press | Viking Press | vertical press | — | front delts | 8–12 |
| rear-band-pull-apart | Band Pull-Apart | Band Pull-Apart | rear delt | — | rear delts | 15–25 |
| plate-front-raise | Plate Front Raise | Plate Front Raise | shoulder flexion | — | front delts | 12–20 |
| prone-y-raise | Prone Y-Raise | Prone Y-Raise | y raise | — | side delts | 12–20 |
| ez-cable-curl | EZ-Bar Cable Curl | Cable Curl — EZ Bar · Cable Curl — EZ Bar — Reverse Grip \* · Cable Curl — EZ Bar — Close Grip \* · Cable Curl — EZ Bar — Wide Grip \* | elbow flexion | — | biceps | 10–15 |
| waiter-curl | Waiter Curl | Waiter Curl | elbow flexion | — | biceps | 10–15 |
| seated-incline-curl | Seated Incline Cable Curl | Seated Incline Cable Curl — Two D-Handles | elbow flexion | — | biceps | 10–15 |
| rev-grip-curl | Reverse-Grip Barbell Curl | Reverse-Grip Barbell Curl | elbow flexion | pronated curl | biceps | 10–15 |
| pinwheel-curl | Pinwheel Curl | Cross-Body Dumbbell Hammer Curl | elbow flexion | neutral curl | biceps | 10–15 |
| underhand-pushdown | Reverse-Grip Pushdown | Reverse-Grip Cable Triceps Pushdown — Straight Bar · Reverse-Grip Cable Triceps Pushdown — EZ Bar | elbow extension | arm at side | triceps | 12–20 |
| pjr-pullover | PJR Pullover | PJR Pullover | elbow extension | — | triceps | 8–12 |
| lying-db-ext | Lying Dumbbell Extension | Lying Dumbbell Extension | elbow extension | lying extension | triceps | 10–15 |
| cable-tri-kickback | Cable Triceps Kickback | Cable Triceps Kickback — D-Handle · Cable Triceps Kickback — Wrist Cuff \* | elbow extension | arm behind | triceps | 12–20 |
| california-press | California Press | California Press | triceps press | — | triceps | 8–12 |
| zercher-squat | Zercher Squat | Zercher Squat | squat | — | quads | 6–10 |
| lm-squat | Landmine Squat | Landmine Squat | squat | — | quads | 8–12 |
| heels-up-goblet | Heels-Elevated Goblet Squat | Heels-Elevated Goblet Squat | squat | — | quads | 10–15 |

### Source rows 289 through 336 

| Source ID | Original name | Directory names | Action | Position or grip | Direct | Dose |
|---|---|---|---|---|---|---|
| wall-sit | Wall Sit | Wall Sit | isometric squat | — | quads | hold |
| pistol-squat | Pistol Squat | Pistol Squat | squat | — | quads | 5–12 |
| v-squat | V-Squat Machine | V-Squat Machine | squat | — | quads | 8–12 |
| cable-rdl | Cable Romanian Deadlift | Cable Romanian Deadlift — Straight Bar · Cable Romanian Deadlift — Rope · Cable Romanian Deadlift — V-Bar · Cable Romanian Deadlift — EZ Bar \* | hip hinge | — | hamstrings | 10–15 |
| slider-curl | Slider Leg Curl | Slider Leg Curl | knee flexion | — | hamstrings | 8–15 |
| band-good-morning | Banded Good Morning | Banded Good Morning | hip hinge | — | hamstrings | 12–20 |
| single-lying-curl | Single-Leg Lying Curl | Single-Leg Lying Curl | knee flexion | prone | hamstrings | 10–15 |
| kas-glute-bridge | Kas Glute Bridge | Kas Glute Bridge | hip extension | — | glutes | 10–15 |
| band-hip-thrust | Banded Hip Thrust | Banded Hip Thrust | hip extension | — | glutes | 15–25 |
| glute-kickback-machine | Glute Kickback Machine | Glute Kickback Machine | hip kickback | — | glutes | 12–20 |
| sumo-squat | Sumo Squat | Sumo Squat | squat | — | glutes | 10–15 |
| step-through-lunge | Step-Through Lunge | Step-Through Lunge | lunge | — | glutes | 10–15 |
| hack-calf | Hack Squat Calf Raise | Hack Squat Calf Raise | calf | knee extended | calves | 10–15 |
| tibialis-raise | Tibialis Raise | Tibialis Raise | dorsiflexion | — | calves | 15–25 |
| single-leg-press-calf | Single-Leg Press Calf Raise | Single-Leg Press Calf Raise | calf | knee extended | calves | 12–20 |
| reverse-crunch | Reverse Crunch | Reverse Crunch | pelvic curl | — | core | 12–20 |
| cable-reverse-crunch | Cable Reverse Crunch | Cable Reverse Crunch — Ankle Cuff | pelvic curl | — | core | 12–20 |
| l-sit | L-Sit Hold | L-Sit Hold | compression hold | — | core | hold |
| weighted-plank | Weighted Plank | Weighted Plank | anti extension | — | core | hold |
| windshield-wiper | Hanging Windshield Wiper | Hanging Windshield Wiper | rotation | — | core | 8–15 |
| stir-pot | Stir the Pot | Stir the Pot | anti extension | — | core | 10–20 |
| incline-shrug | Incline Dumbbell Shrug | Incline Bench Dumbbell Shrug | shrug | — | traps | 12–20 |
| cable-face-shrug | Cable Face Shrug | Cable Face Shrug — Rope | shrug | — | traps | 12–20 |
| cable-wrist-curl | Cable Wrist Curl | Cable Wrist Curl — Straight Bar · Cable Wrist Curl — EZ Bar \* | wrist flexion | — | forearms | 12–20 |
| gripper | Hand Gripper | Hand Gripper | crush | — | forearms | 10–20 |
| towel-hang | Towel Dead Hang | Towel Dead Hang | hang | — | forearms | hold |
| back-ext-45 | 45° Back Extension | 45° Back Extension | back extension | — | lower back | 12–20 |
| situp | Sit-Up | Sit-Up | trunk flexion | — | core | 15–25 |
| adduction-machine | Hip Adduction Machine | Hip Adduction Machine | hip adduction | — | adductors | 12–20 |
| cable-adduction | Cable Hip Adduction | Cable Hip Adduction — Ankle Cuff | hip adduction | — | adductors | 12–20 |
| band-adduction | Banded Hip Adduction | Banded Hip Adduction | hip adduction | — | adductors | 15–25 |
| cossack-squat | Cossack Squat | Cossack Squat | squat adduction | — | adductors | 10–15 |
| adductor-sumo | Wide-Stance Sumo Squat | Wide-Stance Sumo Squat | squat adduction | — | adductors | 10–15 |
| standing-cable-abduction | Standing Cable Hip Abduction | Standing Cable Hip Abduction — Ankle Cuff | hip abduction | — | abductors | 12–20 |
| side-lying-abduction | Side-Lying Hip Abduction | Side-Lying Hip Abduction | hip abduction | — | abductors | 15–25 |
| band-abduction | Seated Banded Abduction | Seated Banded Abduction | hip abduction | — | abductors | 15–25 |
| db-floor-press | Dumbbell Floor Press | Dumbbell Floor Press · Dumbbell Floor Press — Neutral Grip \* · Dumbbell Floor Press — Single Arm \* | horizontal press | floor | chest | 8–12 |
| db-neutral-press | Neutral-Grip Dumbbell Bench Press | Neutral-Grip Dumbbell Bench Press | horizontal press | flat | chest | 8–12 |
| db-incline-fly | Incline Dumbbell Fly | Incline Dumbbell Fly | chest adduction | — | chest | 10–15 |
| bodyweight-deficit-pushup | Deficit Push-Up | Deficit Push-Up | horizontal press | — | chest | 10–20 |
| helms-row | Helms Dumbbell Row | Helms Dumbbell Row | horizontal pull | supported | back | 8–12 |
| kb-gorilla-row | Kettlebell Gorilla Row | Kettlebell Gorilla Row | horizontal pull | — | back | 8–12 |
| t-bar-chest-supported | Chest-Supported T-Bar Row | Chest-Supported T-Bar Row | horizontal pull | supported | back | 8–12 |
| bodyweight-doorway-row | Bodyweight Doorway Row | Bodyweight Doorway Row | horizontal pull | — | back | 12–20 |
| doorway-biceps-curl | Doorway Biceps Curl | Doorway Biceps Curl | elbow flexion | — | biceps | 10–20 |
| prone-rear-delt-raise | Prone Rear Delt Raise | Prone Rear Delt Raise | rear delt | — | rear delts | 12–25 |
| db-lu-raise | Lu Lateral Raise | Lu Lateral Raise | multiplanar raise | — | side delts | 12–15 |
| prone-db-rear-fly | Prone Incline Bench Rear Delt Fly | Prone Incline Bench Rear Delt Fly | rear delt | — | rear delts | 12–20 |

### Source rows 337 through 384 

| Source ID | Original name | Directory names | Action | Position or grip | Direct | Dose |
|---|---|---|---|---|---|---|
| cable-behind-back-lateral | Behind-the-Back Cable Lateral Raise | Behind-the-Back Cable Lateral Raise — D-Handle | lateral raise | — | side delts | 12–15 |
| db-6-way-raise | Dumbbell 6-Way Lateral Raise | Dumbbell 6-Way Lateral Raise | multiplanar raise | — | side delts | 10–12 |
| cable-rear-delt-row | Standing Cable Rear Delt Row | Standing Cable Rear Delt Row — D-Handle · Standing Cable Rear Delt Row — Rope · Standing Cable Rear Delt Row — Straight Bar · Standing Cable Rear Delt Row — EZ Bar \* | rear row | — | rear delts | 12–15 |
| bands-face-pull | Banded Face Pull | Banded Face Pull | face pull | — | rear delts | 15–20 |
| db-deficit-lunge | Deficit Dumbbell Reverse Lunge | Deficit Dumbbell Reverse Lunge | lunge | — | quads | 8–12 |
| smith-reverse-lunge | Smith Machine Reverse Lunge | Smith Machine Reverse Lunge | lunge | — | quads | 8–12 |
| db-deficit-step-up | Deficit Dumbbell Step-Up | Deficit Dumbbell Step-Up | step up | — | quads | 10–12 |
| jefferson-squat | Barbell Jefferson Squat | Barbell Jefferson Squat | squat | — | quads | 6–10 |
| bodyweight-reverse-nordic | Bodyweight Reverse Nordic Curl | Bodyweight Reverse Nordic Curl | knee extension | — | quads | 8–12 |
| bands-squat | Banded Resistance Squat | Banded Resistance Squat | squat | — | quads | 15–25 |
| deficit-db-rdl | Deficit Dumbbell Romanian Deadlift | Deficit Dumbbell Romanian Deadlift | hip hinge | — | hamstrings | 8–12 |
| db-good-morning | Dumbbell Good Morning | Dumbbell Good Morning | hip hinge | — | hamstrings | 10–15 |
| deficit-barbell-deadlift | Deficit Barbell Deadlift | Deficit Barbell Deadlift | floor pull | — | hamstrings | 4–6 |
| cable-behind-back-curl | Behind-the-Back Cable Bicep Curl | Behind-the-Back Cable Biceps Curl — D-Handle | elbow flexion | arm behind | biceps | 12–15 |
| cable-cross-body-extension | Cross-Body Cable Tricep Extension | Cross-Body Cable Triceps Extension — D-Handle · Cross-Body Cable Triceps Extension — Wrist Cuff \* | elbow extension | — | triceps | 12–15 |
| bands-tricep-ext | Banded Overhead Tricep Extension | Banded Overhead Triceps Extension | elbow extension | overhead | triceps | 15–20 |
| db-weighted-crunch | Incline Dumbbell Weighted Crunch | Incline Dumbbell Weighted Crunch | trunk flexion | — | core | 10–15 |
| bands-chest-press | Banded Horizontal Chest Press | Banded Horizontal Chest Press | horizontal press | — | chest | 12–15 |
| db-incline-shrug | Incline Bench Dumbbell Shrug | Incline Bench Dumbbell Shrug | shrug | — | traps | 12–15 |
| high-bar-squat | High-Bar Back Squat | High-Bar Back Squat | squat | — | quads | 5–8 |
| low-bar-squat | Low-Bar Back Squat | Low-Bar Back Squat | squat | — | quads | 4–8 |
| paused-squat | Paused Squat | Paused Squat | squat | — | quads | 3–6 |
| pin-squat | Pin Squat | Pin Squat | squat | — | quads | 3–6 |
| tempo-squat | Tempo Squat | Tempo Squat | squat | — | quads | 4–8 |
| spoto-press | Spoto Press | Spoto Press | horizontal press | — | chest | 3–6 |
| larsen-press | Larsen Press | Larsen Press | horizontal press | — | chest | 4–8 |
| board-press | Board Press | Board Press | horizontal press | — | chest | 3–6 |
| pin-bench | Pin Press (Bench) | Barbell Pin Bench Press | horizontal press | — | chest | 3–6 |
| pause-bench | 3s Paused Bench Press | Barbell Bench Press (3-Second Pause) | horizontal press | — | chest | 3–6 |
| paused-deadlift | Paused Deadlift | Paused Deadlift | floor pull | — | lower back | 3–6 |
| pin-press-ohp | Pin Press (Overhead) | Barbell Overhead Pin Press | vertical press | — | front delts | 4–8 |
| barbell-skullover | Barbell Skullover | Barbell Skullover | elbow extension | — | triceps | 8–12 |
| seated-db-lat-raise | Seated Dumbbell Lateral Raise | Seated Dumbbell Lateral Raise | lateral raise | — | side delts | 12–20 |
| single-db-lat-raise | Single-Arm Dumbbell Lateral Raise | Single-Arm Dumbbell Lateral Raise | lateral raise | — | side delts | 12–20 |
| chest-supported-lat-raise | Chest-Supported Dumbbell Lateral Raise | Chest-Supported Dumbbell Lateral Raise | lateral raise | — | side delts | 12–20 |
| seated-cable-lat-raise | Seated Cable Lateral Raise | Seated Cable Lateral Raise — D-Handle | lateral raise | — | side delts | 12–20 |
| cuff-cable-lat-raise | Cuff Cable Lateral Raise | Cable Lateral Raise — Wrist Cuff · Cable Lateral Raise — Wrist Cuff — Behind the Back \* · Cable Lateral Raise — Wrist Cuff — Leaning \* · Cable Lateral Raise — Wrist Cuff — Seated \* · Cable Lateral Raise — Wrist Cuff — Low Pulley \* · Cable Lateral Raise — Wrist Cuff — Wrist-Height Pulley \* | lateral raise | — | side delts | 12–20 |
| seated-rear-fly | Seated Dumbbell Rear Delt Fly | Seated Dumbbell Rear Delt Fly | rear delt | — | rear delts | 12–20 |
| single-cable-rear-fly | Single-Arm Cable Rear Delt Fly | Single-Arm Cable Rear Delt Fly — D-Handle · Single-Arm Cable Rear Delt Fly — Wrist Cuff \* | rear delt | — | rear delts | 12–20 |
| chest-supported-rear-fly | Chest-Supported Dumbbell Rear Delt Fly | Chest-Supported Dumbbell Rear Delt Fly | rear delt | — | rear delts | 12–20 |
| high-inc-db-press | High-Incline Dumbbell Press | High-Incline Dumbbell Press | horizontal press | incline | chest | 8–12 |
| bottom-half-db-fly | Bottom-Half Dumbbell Fly | Bottom-Half Dumbbell Fly | chest adduction | — | chest | 12–18 |
| deficit-pendlay-row | Deficit Pendlay Row | Deficit Pendlay Row | horizontal pull | hinged | back | 5–8 |
| low-to-high-face-pull | Low-to-High Face Pull | Low-to-High Face Pull — Rope | face pull | — | rear delts | 12–20 |
| leaning-cable-ohext | Leaning Cable Overhead Triceps Extension | Leaning Cable Overhead Triceps Extension — Rope | elbow extension | overhead | triceps | 10–15 |
| ad-press-barbell | AD Press (Barbell) | Anterior Deltoid Press (Barbell, Reclined) | vertical press | reclined | front delts | 6–12 |
| ad-press-smith | AD Press (Smith Machine) | Anterior Deltoid Press (Smith Machine, Reclined) | vertical press | reclined | front delts | 6–12 |
| bodyweight-floor-glute-bridge | Bodyweight Floor Glute Bridge | Bodyweight Floor Glute Bridge | hip extension | — | glutes | 8–30 |

