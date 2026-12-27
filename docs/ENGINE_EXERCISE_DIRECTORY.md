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

These twenty additions are attachment choices on an existing movement. They do not provide twelve new independent muscle functions. Match the exact registered station and attachment. The directory can describe a configuration even when that station is absent. A missing match cannot authorize load issuance. Optional station attachments require a compatible registered default setup in the host draft. A station with only an optional attachment can remain unbound. Preserve explicit review in that case.

## Coverage gates

The full detailed inventory still returns unknown for Chest Dip and Triceps Dip. Add a dedicated dip station capability before treating either as available. Assisted dips have their own setup. A positive gear match checks listed tokens only. Confirm neutral handle availability, adjustable angles, supported positions, load basis and station geometry before using a manual execution.


For every ID, require at least one display choice, original-name search, stable identity, an unambiguous setup where relevant and a confirmed loading basis before issuing a prescription. Test old favorites, exclusions, swaps, import, templates, restored drafts and saved workouts. Show attachment and movement distinctions in search, live Add, swaps and history. A family can have multiple legitimate grip, side, stance, angle, hold, assistance, support, range and equipment variants. Do not generate their Cartesian product. Add variants only where the setup is valid and useful. No finite list establishes exhaustive coverage of all possible exercises.

## All original exercise IDs and their display choices

The source ID remains the history key. Multiple source rows can lead to the same display choice. A shared display name does not authorize transferring records or load. An asterisk marks an explicit configuration or execution requiring setup review.

### Source rows 1 through 48 

| Source ID | Original name | Directory names |
|---|---|---|
| barbell_bench | Barbell Bench Press | Barbell Bench Press · Barbell Bench Press — Wide Grip \* · Barbell Bench Press — Reverse Grip \* |
| paused_bench | Paused Bench Press | Paused Bench Press |
| incline_smith | Incline Smith Press | Incline Smith Machine Press |
| machine_press | Machine Chest Press | Machine Chest Press |
| cable_fly | Cable Fly | Cable Fly — Two D-Handles |
| chest_supported_row | Chest-Supported Row | Chest-Supported Row |
| barbell_row | Barbell Row | Barbell Row · Barbell Row — Wide Overhand Grip \* · Barbell Row — Close Overhand Grip \* |
| neutral_pulldown | Neutral-Grip Pulldown | Neutral-Grip Pulldown — Neutral-Grip Bar · Neutral-Grip Pulldown — Neutral-Grip Bar — Wide Grip \* · Close-Grip Pulldown — V-Bar |
| pullup | Pull-Up | Pull-Up · Pull-Up — Neutral Grip \* · Pull-Up — Wide Grip \* · Pull-Up — Close Grip \* |
| rear_delt_fly | Reverse Pec Deck | Reverse Pec Deck |
| cable_lateral_raise | Cable Lateral Raise | Single-Arm Cable Lateral Raise — D-Handle · Single-Arm Cable Lateral Raise — D-Handle — Low Pulley \* · Single-Arm Cable Lateral Raise — D-Handle — Wrist-Height Pulley \* |
| band_lateral_raise | Band Lateral Raise | Band Lateral Raise |
| machine_ohp | Machine Shoulder Press | Machine Shoulder Press |
| preacher_curl | Preacher Curl | Preacher Curl |
| cable_curl | Cable Curl | Cable Curl — Straight Bar · Cable Curl — Straight Bar — Reverse Grip \* · Cable Curl — Straight Bar — Close Grip \* · Cable Curl — Straight Bar — Wide Grip \* · Cable Curl — EZ Bar · Cable Curl — EZ Bar — Reverse Grip \* · Cable Curl — EZ Bar — Close Grip \* · Cable Curl — EZ Bar — Wide Grip \* |
| cable_triceps | Cable Triceps Extension | Cable Triceps Pushdown — Rope · Cable Triceps Pushdown — Straight Bar · Cable Triceps Pushdown — EZ Bar · Cable Triceps Pushdown — V-Bar |
| overhead_cable_triceps | Overhead Cable Triceps Extension | Overhead Cable Triceps Extension — Rope · Overhead Cable Triceps Extension — EZ Bar · Overhead Cable Triceps Extension — Straight Bar · Overhead Cable Triceps Extension — V-Bar \* · Overhead Cable Triceps Extension — Double Rope \* |
| back_squat | Back Squat | Back Squat |
| hack_squat | Hack Squat | Hack Squat |
| leg_press | Leg Press | Leg Press · Leg Press — High Foot Placement \* · Leg Press — Low Foot Placement \* · Leg Press — Wide Stance \* |
| leg_extension | Leg Extension | Leg Extension · Leg Extension — Single Leg \* |
| rdl | Romanian Deadlift | Romanian Deadlift · Romanian Deadlift — B-Stance \* |
| seated_leg_curl | Seated Leg Curl | Seated Leg Curl · Seated Leg Curl — Single Leg \* |
| hip_thrust | Hip Thrust | Hip Thrust |
| standing_calf | Standing Calf Raise | Standing Calf Raise · Standing Calf Raise — Single Leg \* |
| cable_crunch | Cable Crunch | Cable Crunch — Rope |
| incline_db_press | Incline Dumbbell Press | Incline Dumbbell Press · Incline Dumbbell Press — Neutral Grip \* · Incline Dumbbell Press — Semi-Neutral Grip \* |
| one_arm_db_row | One-Arm Dumbbell Row | One-Arm Dumbbell Row · One-Arm Dumbbell Row — Elbow Out \* · One-Arm Dumbbell Row — Elbow Tucked \* |
| db_lateral_raise | Dumbbell Lateral Raise | Dumbbell Lateral Raise · Dumbbell Lateral Raise — Leaning Single Arm \* |
| db_rear_delt_raise | Dumbbell Rear-Delt Raise | Dumbbell Rear-Delt Raise |
| db_curl | Dumbbell Curl | Dumbbell Curl · Dumbbell Curl — Seated Supinated \* · Dumbbell Curl — Standing Alternating \* |
| db_overhead_triceps | Dumbbell Overhead Triceps Extension | Dumbbell Overhead Triceps Extension |
| db_split_squat | Dumbbell Split Squat | Dumbbell Split Squat |
| db_rdl | Dumbbell Romanian Deadlift | Dumbbell Romanian Deadlift · Dumbbell Romanian Deadlift — B-Stance \* |
| db_calf_raise | Dumbbell Calf Raise | Dumbbell Calf Raise |
| dumbbell_crunch | Dumbbell Crunch | Dumbbell Crunch |
| bodyweight_crunch | Bodyweight Crunch | Bodyweight Crunch |
| conventional_deadlift | Conventional Deadlift | Conventional Deadlift · Conventional Deadlift — Double Overhand Grip \* · Conventional Deadlift — Mixed Grip \* · Conventional Deadlift — Hook Grip \* |
| barbell_ohp | Barbell Overhead Press | Barbell Overhead Press · Barbell Overhead Press — Close Grip \* · Barbell Overhead Press — Wide Grip \* |
| inc-bb-bench | Incline Barbell Press | Incline Barbell Bench Press · Incline Barbell Bench Press — Close Grip \* · Incline Barbell Bench Press — Wide Grip \* |
| low-inc-bb-bench | Low-Incline Barbell Press | Low-Incline Barbell Press |
| high-inc-bb-bench | High-Incline Barbell Press | High-Incline Barbell Press |
| db-bench | Dumbbell Bench Press | Dumbbell Bench Press · Dumbbell Bench Press — Semi-Neutral Grip \* · Dumbbell Bench Press — Single Arm \* |
| dips-chest | Chest Dip | Chest Dip |
| assisted-dip | Assisted Dip | Assisted Dip |
| inc-cable-fly | Low-to-High Cable Fly | Low-to-High Cable Fly — Two D-Handles |
| pec-deck | Pec Deck | Pec Deck |
| smith-bench | Smith Machine Bench Press | Smith Machine Bench Press · Smith Machine Bench Press — Close Grip \* · Smith Machine Bench Press — Reverse Grip \* |

### Source rows 49 through 96 

| Source ID | Original name | Directory names |
|---|---|---|
| db-fly | Dumbbell Fly | Dumbbell Fly |
| pushup | Push-Up | Push-Up |
| lat-pulldown | Lat Pulldown | Lat Pulldown — Lat Bar · Lat Pulldown — Lat Bar — Close Overhand Grip \* |
| seated-row | Seated Cable Row | Close-Grip Seated Cable Row — V-Bar · Seated Cable Row — Neutral-Grip Bar · Seated Cable Row — Neutral-Grip Bar — Wide Grip \* · Seated Cable Row — D-Handle · Seated Cable Row — Straight Bar \* · Seated Cable Row — EZ Bar \* |
| tbar-row | T-Bar Row | T-Bar Row |
| machine-row | Machine Row | Machine Row |
| deadlift | Deadlift | Conventional Deadlift · Conventional Deadlift — Double Overhand Grip \* · Conventional Deadlift — Mixed Grip \* · Conventional Deadlift — Hook Grip \* |
| straight-pulldown | Straight-Arm Pulldown | Straight-Arm Pulldown — Straight Bar · Straight-Arm Pulldown — Rope · Straight-Arm Pulldown — Lat Bar · Straight-Arm Pulldown — EZ Bar \* · Straight-Arm Pulldown — Double Rope \* |
| inv-row | Inverted Row | Inverted Row |
| superman | Superman Hold | Superman Hold |
| ohp | Overhead Press | Barbell Overhead Press · Barbell Overhead Press — Close Grip \* · Barbell Overhead Press — Wide Grip \* |
| db-shoulder | Dumbbell Shoulder Press | Dumbbell Shoulder Press · Dumbbell Shoulder Press — Standing Neutral Grip \* · Dumbbell Shoulder Press — Standing Single Arm \* |
| rear-fly | Rear Delt Fly | Dumbbell Rear-Delt Raise |
| face-pull | Face Pull | Face Pull — Rope · Face Pull — Double Rope \* |
| arnold | Arnold Press | Arnold Press |
| front-raise | Front Raise | Dumbbell Front Raise |
| pike-pushup | Pike Push-Up | Pike Push-Up |
| inc-curl | Incline Dumbbell Curl | Incline Dumbbell Curl |
| bayesian-curl | Bayesian Cable Curl | Bayesian Cable Curl — D-Handle |
| ez-curl | EZ-Bar Curl | EZ-Bar Curl · EZ-Bar Curl — Inner Grip \* · EZ-Bar Curl — Outer Grip \* |
| hammer | Hammer Curl | Dumbbell Hammer Curl · Dumbbell Hammer Curl — Seated \* · Dumbbell Hammer Curl — Standing Alternating \* |
| bb-curl | Barbell Curl | Barbell Curl · Barbell Curl — Close Grip \* · Barbell Curl — Wide Grip \* |
| chinup | Chin-Up | Chin-Up · Chin-Up — Close Grip \* |
| assisted-chinup | Assisted Chin-Up | Assisted Chin-Up |
| band-curl | Band Curl | Band Curl |
| oh-cable-ext | Overhead Cable Extension | Overhead Cable Triceps Extension — Rope |
| pushdown | Tricep Pushdown (Bar) | Cable Triceps Pushdown — Straight Bar |
| rope-pushdown | Rope Pushdown | Cable Triceps Pushdown — Rope |
| ez-pushdown | EZ-Bar Pushdown | Cable Triceps Pushdown — EZ Bar |
| cgbp | Close-Grip Bench Press | Close-Grip Bench Press |
| skullcrusher | Skull Crusher | Skull Crusher |
| db-oh-ext | DB Overhead Extension | Dumbbell Overhead Triceps Extension |
| dips-tri | Triceps Dip | Triceps Dip |
| diamond-pushup | Diamond Push-Up | Diamond Push-Up |
| bench-dip | Bench Dip | Bench Dip |
| front-squat | Front Squat | Front Squat |
| bulgarian | Bulgarian Split Squat | Bulgarian Split Squat |
| smith-squat | Smith Machine Squat | Smith Machine Squat · Smith Machine Squat — Heels Elevated \* |
| goblet | Goblet Squat | Goblet Squat |
| walking-lunge | Walking Lunge | Walking Lunge |
| bw-squat | Bodyweight Squat | Bodyweight Squat |
| bw-lunge | Bodyweight Lunge | Bodyweight Lunge |
| bw-bulgarian | BW Bulgarian Split Squat | Bodyweight Bulgarian Split Squat |
| lying-curl | Lying Leg Curl | Lying Leg Curl |
| db-rdl | Dumbbell RDL | Dumbbell Romanian Deadlift · Dumbbell Romanian Deadlift — B-Stance \* |
| good-morning | Good Morning | Good Morning |
| slrdl | Single-Leg RDL | Single-Leg RDL |
| nordic | Nordic Curl | Nordic Curl |

### Source rows 97 through 144 

| Source ID | Original name | Directory names |
|---|---|---|
| hip-thrust | Barbell Hip Thrust | Barbell Hip Thrust |
| db-hip-thrust | Dumbbell Hip Thrust | Dumbbell Hip Thrust |
| cable-kickback | Cable Kickback | Cable Glute Kickback — Ankle Cuff |
| sl-hip-thrust | Single-Leg Hip Thrust | Single-Leg Hip Thrust |
| glute-bridge | Glute Bridge | Bodyweight Floor Glute Bridge |
| sumo-dl | Sumo Deadlift | Sumo Deadlift |
| seated-calf | Seated Calf Raise | Seated Calf Raise |
| smith-calf | Smith Calf Raise | Smith Calf Raise |
| bw-calf | Bodyweight Calf Raise | Bodyweight Calf Raise |
| hanging-raise | Hanging Leg Raise | Hanging Leg Raise |
| leg-raise | Lying Leg Raise | Lying Leg Raise |
| crunch | Crunch | Bodyweight Crunch |
| bicycle | Bicycle Crunch | Bicycle Crunch |
| russian-twist | Russian Twist | Russian Twist |
| plank | Plank | Plank |
| cable-woodchop | Cable Woodchopper | Cable Woodchopper — D-Handle · Cable Woodchopper — D-Handle — High to Low \* · Cable Woodchopper — Rope · Cable Woodchopper — Rope — High to Low \* |
| oblique-crunch | Oblique Crunch | Oblique Crunch |
| hanging-oblique | Hanging Oblique Raise | Hanging Oblique Raise |
| serratus-pushup | Serratus Push-Up | Serratus Push-Up |
| cable-serratus | Cable Serratus Pull | Cable Serratus Pull — Straight Bar · Cable Serratus Pull — Rope · Cable Serratus Pull — D-Handle |
| banded-tib-raise | Banded Tibialis Raise | Banded Tibialis Raise |
| bb-shrug | Barbell Shrug | Barbell Shrug |
| db-shrug | Dumbbell Shrug | Dumbbell Shrug |
| cable-shrug | Cable Shrug | Cable Shrug — Straight Bar · Cable Shrug — D-Handle · Cable Shrug — EZ Bar \* |
| wrist-curl | Wrist Curl | Dumbbell Wrist Curl |
| reverse-curl | Reverse EZ-Bar Curl | Reverse EZ-Bar Curl |
| farmers | Farmer's Carry | Farmer's Carry |
| decline-bench | Decline Barbell Press | Decline Barbell Press |
| decline-db-press | Decline Dumbbell Press | Decline Dumbbell Press |
| incline-machine-press | Incline Machine Press | Incline Machine Press |
| floor-press | Floor Press | Barbell Floor Press |
| machine-dip | Machine Chest Dip | Machine Chest Dip |
| high-cable-fly | High-to-Low Cable Fly | High-to-Low Cable Fly — Two D-Handles |
| incline-pushup | Incline Push-Up | Incline Push-Up |
| decline-pushup | Decline Push-Up | Decline Push-Up |
| cable-press | Standing Cable Press | Standing Cable Press — Two D-Handles |
| pendlay-row | Pendlay Row | Pendlay Row |
| meadows-row | Meadows Row | Meadows Row |
| seal-row | Seal Row | Seal Row |
| inc-db-row | Incline Dumbbell Row | Incline Dumbbell Row |
| wide-pulldown | Wide-Grip Lat Pulldown | Wide-Grip Lat Pulldown — Lat Bar |
| close-pulldown | Close-Grip Pulldown | Close-Grip Pulldown — V-Bar · Close-Grip Pulldown — Neutral-Grip Bar |
| one-arm-pulldown | Single-Arm Lat Pulldown | Single-Arm Lat Pulldown — D-Handle · Single-Arm Lat Pulldown — D-Handle — Half Kneeling \* · Single-Arm Lat Pulldown — D-Handle — Seated Underhand Grip \* · Single-Arm Lat Pulldown — D-Handle — Seated Neutral Grip \* |
| assisted-pullup | Assisted Pull-Up | Assisted Pull-Up · Assisted Pull-Up — Neutral Grip \* · Assisted Pull-Up — Wide Grip \* |
| rack-pull | Rack Pull | Rack Pull |
| kroc-row | Kroc Row | Kroc Row |
| db-pullover | Dumbbell Pullover | Dumbbell Pullover |
| floor-db-pullover | Floor Dumbbell Pullover | Floor Dumbbell Pullover |

### Source rows 145 through 192 

| Source ID | Original name | Directory names |
|---|---|---|
| bent-db-pullover | Bent-Over Dumbbell Pullover | Bent-Over Dumbbell Pullover |
| seated-ohp | Seated Barbell Press | Seated Barbell Press |
| seated-db-press | Seated Dumbbell Press | Seated Dumbbell Press · Seated Dumbbell Press — Neutral Grip \* · Seated Dumbbell Press — Single Arm \* |
| smith-ohp | Smith Machine Shoulder Press | Smith Machine Shoulder Press |
| landmine-press | Landmine Press | Landmine Press |
| machine-lat-raise | Machine Lateral Raise | Machine Lateral Raise |
| leaning-lat-raise | Leaning Cable Lateral Raise | Leaning Cable Lateral Raise — D-Handle |
| cable-rear-fly | Cable Rear Delt Fly | Cable Rear Delt Fly — Two D-Handles |
| cable-front-raise | Cable Front Raise | Cable Front Raise — D-Handle · Cable Front Raise — Straight Bar · Cable Front Raise — Rope · Cable Front Raise — EZ Bar \* |
| upright-row | Upright Row | Barbell Upright Row |
| db-upright-row | Dumbbell Upright Row | Dumbbell Upright Row |
| concentration-curl | Concentration Curl | Concentration Curl |
| spider-curl | Spider Curl | Spider Curl |
| machine-curl | Machine Curl | Machine Curl |
| rope-hammer-curl | Cable Rope Hammer Curl | Cable Rope Hammer Curl |
| cross-hammer | Cross-Body Hammer Curl | Cross-Body Dumbbell Hammer Curl |
| zottman-curl | Zottman Curl | Zottman Curl |
| drag-curl | Drag Curl | Drag Curl |
| v-bar-pushdown | V-Bar Pushdown | Cable Triceps Pushdown — V-Bar |
| straight-bar-pushdown | Straight-Bar Pushdown | Cable Triceps Pushdown — Straight Bar |
| dual-rope-pushdown | Dual-Rope Pushdown | Cable Triceps Pushdown — Double Rope |
| single-pushdown | Single-Arm Pushdown | Single-Arm Cable Triceps Pushdown — D-Handle · Single-Arm Cable Triceps Pushdown — D-Handle — Underhand Grip \* · Single-Arm Cable Triceps Pushdown — Wrist Cuff \* |
| jm-press | JM Press | JM Press |
| tricep-kickback | Tricep Kickback | Dumbbell Triceps Kickback |
| machine-ext | Machine Triceps Extension | Machine Triceps Extension |
| ez-oh-ext | EZ-Bar Overhead Extension | EZ-Bar Overhead Extension |
| pendulum-squat | Pendulum Squat | Pendulum Squat |
| belt-squat | Belt Squat | Belt Squat |
| box-squat | Box Squat | Box Squat |
| split-squat | Split Squat | Split Squat |
| step-up | Dumbbell Step-Up | Dumbbell Step-Up |
| reverse-lunge | Reverse Lunge | Reverse Lunge |
| single-leg-press | Single-Leg Press | Single-Leg Press |
| sissy-squat | Sissy Squat | Sissy Squat |
| stiff-deadlift | Stiff-Leg Deadlift | Stiff-Leg Deadlift |
| standing-curl | Standing Leg Curl | Standing Leg Curl |
| ghr | Glute-Ham Raise | Glute-Ham Raise |
| pull-through | Cable Pull-Through | Cable Pull-Through — Rope |
| kb-swing | Kettlebell Swing | Kettlebell Swing |
| machine-hip-thrust | Machine Hip Thrust | Machine Hip Thrust |
| smith-hip-thrust | Smith Machine Hip Thrust | Smith Machine Hip Thrust |
| hip-abduction | Hip Abduction Machine | Hip Abduction Machine |
| cable-abduction | Cable Hip Abduction | Cable Hip Abduction — Ankle Cuff |
| reverse-hyper | Reverse Hyperextension | Reverse Hyperextension |
| frog-pump | Frog Pump | Frog Pump |
| leg-press-calf | Leg Press Calf Raise | Leg Press Calf Raise |
| donkey-calf | Donkey Calf Raise | Donkey Calf Raise |
| single-calf | Single-Leg Calf Raise | Single-Leg Calf Raise |

### Source rows 193 through 240 

| Source ID | Original name | Directory names |
|---|---|---|
| ab-wheel | Ab Wheel Rollout | Ab Wheel Rollout |
| hanging-knee | Hanging Knee Raise | Hanging Knee Raise |
| machine-crunch | Machine Crunch | Machine Crunch |
| decline-situp | Decline Sit-Up | Decline Sit-Up |
| toes-to-bar | Toes to Bar | Toes to Bar |
| side-plank | Side Plank | Side Plank |
| pallof | Pallof Press | Pallof Press — D-Handle · Pallof Press — Rope |
| woodchopper | Low-to-High Cable Chop | Low-to-High Cable Chop — D-Handle · Low-to-High Cable Chop — Rope |
| v-up | V-Up | V-Up |
| mountain-climber | Mountain Climber | Mountain Climber |
| smith-shrug | Smith Machine Shrug | Smith Machine Shrug |
| machine-shrug | Machine Shrug | Machine Shrug |
| behind-shrug | Behind-the-Back Shrug | Behind-the-Back Barbell Shrug |
| reverse-wrist-curl | Reverse Wrist Curl | Dumbbell Reverse Wrist Curl |
| behind-wrist-curl | Behind-Back Wrist Curl | Behind-Back Wrist Curl |
| wrist-roller | Wrist Roller | Wrist Roller |
| hammer-radial-dev | Hammer Radial Wrist Deviation | Hammer Radial Wrist Deviation |
| hammer-ulnar-dev | Hammer Ulnar Wrist Deviation | Hammer Ulnar Wrist Deviation |
| cable-radial-dev | Cable Radial Wrist Deviation | Cable Radial Wrist Deviation — D-Handle |
| band-ulnar-dev | Band Ulnar Wrist Deviation | Band Ulnar Wrist Deviation |
| plate-pinch | Plate Pinch Hold | Plate Pinch Hold |
| push-press | Barbell Push Press | Barbell Push Press |
| side-lying-raise | Side-Lying Lateral Raise | Side-Lying Lateral Raise |
| single-cable-raise | Single-Arm Cable Lateral Raise | Single-Arm Cable Lateral Raise — D-Handle · Single-Arm Cable Lateral Raise — D-Handle — Low Pulley \* · Single-Arm Cable Lateral Raise — D-Handle — Wrist-Height Pulley \* |
| underhand-row | Underhand-Grip Barbell Row | Underhand-Grip Barbell Row |
| underhand-pulldown | Underhand-Grip Lat Pulldown | Underhand-Grip Lat Pulldown — Lat Bar · Underhand-Grip Lat Pulldown — Straight Bar · Underhand-Grip Lat Pulldown — EZ Bar \* |
| single-cable-row | Single-Arm Cable Row | Single-Arm Cable Row — D-Handle · Single-Arm Cable Row — D-Handle — Overhand Grip \* · Single-Arm Cable Row — D-Handle — Underhand Grip \* |
| close-cable-row | Close-Grip Seated Cable Row | Close-Grip Seated Cable Row — V-Bar |
| wide-cable-row | Wide-Grip Seated Cable Row | Wide-Grip Seated Cable Row — Lat Bar |
| underhand-cable-row | Underhand Seated Cable Row | Underhand Seated Cable Row — Straight Bar · Underhand Seated Cable Row — Lat Bar · Underhand Seated Cable Row — EZ Bar \* |
| rope-cable-row | Rope Seated Cable Row | Rope Seated Cable Row |
| dual-cable-row | Dual-Handle Seated Cable Row | Dual-Handle Seated Cable Row — Two D-Handles |
| wide-machine-row | Wide-Grip Machine Row | Wide-Grip Machine Row |
| neutral-machine-row | Neutral-Grip Machine Row | Neutral-Grip Machine Row |
| wide-tbar-row | Wide-Grip T-Bar Row | Wide-Grip T-Bar Row |
| kelso-shrug | Kelso Shrug | Kelso Shrug |
| single-cable-curl | Single-Arm Cable Curl | Single-Arm Cable Curl — D-Handle |
| incline-hammer | Incline Hammer Curl | Incline Dumbbell Hammer Curl |
| neck-extension | Weighted Neck Extension | Weighted Neck Extension |
| neck-curl | Weighted Neck Curl | Weighted Neck Curl |
| neck-harness | Neck Harness Raise | Neck Harness Raise |
| neck-lateral | Lateral Neck Raise | Lateral Neck Raise |
| cable-crossover | Cable Crossover | Cable Crossover — Two D-Handles |
| squeeze-press | Dumbbell Squeeze Press | Dumbbell Squeeze Press |
| tate-press | Tate Press | Tate Press |
| z-press | Z Press | Z Press |
| cable-y-raise | Cable Y-Raise | Cable Y-Raise — Two D-Handles |
| bstance-hip-thrust | B-Stance Hip Thrust | B-Stance Hip Thrust |

### Source rows 241 through 288 

| Source ID | Original name | Directory names |
|---|---|---|
| curtsy-lunge | Curtsy Lunge | Curtsy Lunge |
| lateral-walk | Banded Lateral Walk | Banded Lateral Walk |
| band-leg-curl | Banded Leg Curl | Banded Leg Curl |
| jefferson-curl | Jefferson Curl | Jefferson Curl |
| bw-single-calf | Single-Leg BW Calf Raise | Single-Leg Bodyweight Calf Raise |
| trap-bar-shrug | Trap Bar Shrug | Trap Bar Shrug |
| power-shrug | Power Shrug | Power Shrug |
| dead-hang | Dead Hang | Dead Hang |
| suitcase-carry | Suitcase Carry | Suitcase Carry |
| dead-bug | Dead Bug | Dead Bug |
| hollow-hold | Hollow Body Hold | Hollow Body Hold |
| dragon-flag | Dragon Flag | Dragon Flag |
| cable-side-bend | Cable Side Bend | Cable Side Bend — D-Handle |
| copenhagen | Copenhagen Plank | Copenhagen Plank |
| cyclist-squat | Cyclist Squat | Cyclist Squat |
| spanish-squat | Spanish Squat | Spanish Squat |
| incline-cable-press | Incline Cable Press | Incline Cable Press — Two D-Handles |
| smith-incline | Smith Machine Incline Press | Incline Smith Machine Press |
| low-incline-db | Low-Incline Dumbbell Press | Low-Incline Dumbbell Press |
| band-pushup | Banded Push-Up | Banded Push-Up |
| svend-press | Svend Press | Svend Press |
| yates-row | Yates Row | Yates Row |
| cs-db-row | Chest-Supported Dumbbell Row | Chest-Supported Dumbbell Row · Chest-Supported Dumbbell Row — Incline Neutral Grip \* · Chest-Supported Dumbbell Row — Incline Overhand Grip \* · Chest-Supported Dumbbell Row — Incline Underhand Grip \* |
| cable-pullover | Cable Lat Pullover | Cable Lat Pullover — Rope · Cable Lat Pullover — Straight Bar · Cable Lat Pullover — Lat Bar · Cable Lat Pullover — EZ Bar \* · Cable Lat Pullover — Double Rope \* |
| machine-pullover | Machine Pullover | Machine Pullover |
| trap-bar-deadlift | Trap Bar Deadlift | Trap Bar Deadlift |
| snatch-deadlift | Snatch-Grip Deadlift | Snatch-Grip Deadlift |
| renegade-row | Renegade Row | Renegade Row |
| band-pulldown | Banded Lat Pulldown | Banded Lat Pulldown |
| cable-upright-row | Cable Upright Row | Cable Upright Row — Straight Bar · Cable Upright Row — EZ Bar · Cable Upright Row — Rope |
| bradford-press | Bradford Press | Bradford Press |
| viking-press | Viking Press | Viking Press |
| rear-band-pull-apart | Band Pull-Apart | Band Pull-Apart |
| plate-front-raise | Plate Front Raise | Plate Front Raise |
| prone-y-raise | Prone Y-Raise | Prone Y-Raise |
| ez-cable-curl | EZ-Bar Cable Curl | Cable Curl — EZ Bar · Cable Curl — EZ Bar — Reverse Grip \* · Cable Curl — EZ Bar — Close Grip \* · Cable Curl — EZ Bar — Wide Grip \* |
| waiter-curl | Waiter Curl | Waiter Curl |
| seated-incline-curl | Seated Incline Cable Curl | Seated Incline Cable Curl — Two D-Handles |
| rev-grip-curl | Reverse-Grip Barbell Curl | Reverse-Grip Barbell Curl |
| pinwheel-curl | Pinwheel Curl | Cross-Body Dumbbell Hammer Curl |
| underhand-pushdown | Reverse-Grip Pushdown | Reverse-Grip Cable Triceps Pushdown — Straight Bar · Reverse-Grip Cable Triceps Pushdown — EZ Bar |
| pjr-pullover | PJR Pullover | PJR Pullover |
| lying-db-ext | Lying Dumbbell Extension | Lying Dumbbell Extension |
| cable-tri-kickback | Cable Triceps Kickback | Cable Triceps Kickback — D-Handle · Cable Triceps Kickback — Wrist Cuff \* |
| california-press | California Press | California Press |
| zercher-squat | Zercher Squat | Zercher Squat |
| lm-squat | Landmine Squat | Landmine Squat |
| heels-up-goblet | Heels-Elevated Goblet Squat | Heels-Elevated Goblet Squat |

### Source rows 289 through 336 

| Source ID | Original name | Directory names |
|---|---|---|
| wall-sit | Wall Sit | Wall Sit |
| pistol-squat | Pistol Squat | Pistol Squat |
| v-squat | V-Squat Machine | V-Squat Machine |
| cable-rdl | Cable Romanian Deadlift | Cable Romanian Deadlift — Straight Bar · Cable Romanian Deadlift — Rope · Cable Romanian Deadlift — V-Bar · Cable Romanian Deadlift — EZ Bar \* |
| slider-curl | Slider Leg Curl | Slider Leg Curl |
| band-good-morning | Banded Good Morning | Banded Good Morning |
| single-lying-curl | Single-Leg Lying Curl | Single-Leg Lying Curl |
| kas-glute-bridge | Kas Glute Bridge | Kas Glute Bridge |
| band-hip-thrust | Banded Hip Thrust | Banded Hip Thrust |
| glute-kickback-machine | Glute Kickback Machine | Glute Kickback Machine |
| sumo-squat | Sumo Squat | Sumo Squat |
| step-through-lunge | Step-Through Lunge | Step-Through Lunge |
| hack-calf | Hack Squat Calf Raise | Hack Squat Calf Raise |
| tibialis-raise | Tibialis Raise | Tibialis Raise |
| single-leg-press-calf | Single-Leg Press Calf Raise | Single-Leg Press Calf Raise |
| reverse-crunch | Reverse Crunch | Reverse Crunch |
| cable-reverse-crunch | Cable Reverse Crunch | Cable Reverse Crunch — Ankle Cuff |
| l-sit | L-Sit Hold | L-Sit Hold |
| weighted-plank | Weighted Plank | Weighted Plank |
| windshield-wiper | Hanging Windshield Wiper | Hanging Windshield Wiper |
| stir-pot | Stir the Pot | Stir the Pot |
| incline-shrug | Incline Dumbbell Shrug | Incline Bench Dumbbell Shrug |
| cable-face-shrug | Cable Face Shrug | Cable Face Shrug — Rope |
| cable-wrist-curl | Cable Wrist Curl | Cable Wrist Curl — Straight Bar · Cable Wrist Curl — EZ Bar \* |
| gripper | Hand Gripper | Hand Gripper |
| towel-hang | Towel Dead Hang | Towel Dead Hang |
| back-ext-45 | 45° Back Extension | 45° Back Extension |
| situp | Sit-Up | Sit-Up |
| adduction-machine | Hip Adduction Machine | Hip Adduction Machine |
| cable-adduction | Cable Hip Adduction | Cable Hip Adduction — Ankle Cuff |
| band-adduction | Banded Hip Adduction | Banded Hip Adduction |
| cossack-squat | Cossack Squat | Cossack Squat |
| adductor-sumo | Wide-Stance Sumo Squat | Wide-Stance Sumo Squat |
| standing-cable-abduction | Standing Cable Hip Abduction | Standing Cable Hip Abduction — Ankle Cuff |
| side-lying-abduction | Side-Lying Hip Abduction | Side-Lying Hip Abduction |
| band-abduction | Seated Banded Abduction | Seated Banded Abduction |
| db-floor-press | Dumbbell Floor Press | Dumbbell Floor Press · Dumbbell Floor Press — Neutral Grip \* · Dumbbell Floor Press — Single Arm \* |
| db-neutral-press | Neutral-Grip Dumbbell Bench Press | Neutral-Grip Dumbbell Bench Press |
| db-incline-fly | Incline Dumbbell Fly | Incline Dumbbell Fly |
| bodyweight-deficit-pushup | Deficit Push-Up | Deficit Push-Up |
| helms-row | Helms Dumbbell Row | Helms Dumbbell Row |
| kb-gorilla-row | Kettlebell Gorilla Row | Kettlebell Gorilla Row |
| t-bar-chest-supported | Chest-Supported T-Bar Row | Chest-Supported T-Bar Row |
| bodyweight-doorway-row | Bodyweight Doorway Row | Bodyweight Doorway Row |
| doorway-biceps-curl | Doorway Biceps Curl | Doorway Biceps Curl |
| prone-rear-delt-raise | Prone Rear Delt Raise | Prone Rear Delt Raise |
| db-lu-raise | Lu Lateral Raise | Lu Lateral Raise |
| prone-db-rear-fly | Prone Incline Bench Rear Delt Fly | Prone Incline Bench Rear Delt Fly |

### Source rows 337 through 384 

| Source ID | Original name | Directory names |
|---|---|---|
| cable-behind-back-lateral | Behind-the-Back Cable Lateral Raise | Behind-the-Back Cable Lateral Raise — D-Handle |
| db-6-way-raise | Dumbbell 6-Way Lateral Raise | Dumbbell 6-Way Lateral Raise |
| cable-rear-delt-row | Standing Cable Rear Delt Row | Standing Cable Rear Delt Row — D-Handle · Standing Cable Rear Delt Row — Rope · Standing Cable Rear Delt Row — Straight Bar · Standing Cable Rear Delt Row — EZ Bar \* |
| bands-face-pull | Banded Face Pull | Banded Face Pull |
| db-deficit-lunge | Deficit Dumbbell Reverse Lunge | Deficit Dumbbell Reverse Lunge |
| smith-reverse-lunge | Smith Machine Reverse Lunge | Smith Machine Reverse Lunge |
| db-deficit-step-up | Deficit Dumbbell Step-Up | Deficit Dumbbell Step-Up |
| jefferson-squat | Barbell Jefferson Squat | Barbell Jefferson Squat |
| bodyweight-reverse-nordic | Bodyweight Reverse Nordic Curl | Bodyweight Reverse Nordic Curl |
| bands-squat | Banded Resistance Squat | Banded Resistance Squat |
| deficit-db-rdl | Deficit Dumbbell Romanian Deadlift | Deficit Dumbbell Romanian Deadlift |
| db-good-morning | Dumbbell Good Morning | Dumbbell Good Morning |
| deficit-barbell-deadlift | Deficit Barbell Deadlift | Deficit Barbell Deadlift |
| cable-behind-back-curl | Behind-the-Back Cable Bicep Curl | Behind-the-Back Cable Biceps Curl — D-Handle |
| cable-cross-body-extension | Cross-Body Cable Tricep Extension | Cross-Body Cable Triceps Extension — D-Handle · Cross-Body Cable Triceps Extension — Wrist Cuff \* |
| bands-tricep-ext | Banded Overhead Tricep Extension | Banded Overhead Triceps Extension |
| db-weighted-crunch | Incline Dumbbell Weighted Crunch | Incline Dumbbell Weighted Crunch |
| bands-chest-press | Banded Horizontal Chest Press | Banded Horizontal Chest Press |
| db-incline-shrug | Incline Bench Dumbbell Shrug | Incline Bench Dumbbell Shrug |
| high-bar-squat | High-Bar Back Squat | High-Bar Back Squat |
| low-bar-squat | Low-Bar Back Squat | Low-Bar Back Squat |
| paused-squat | Paused Squat | Paused Squat |
| pin-squat | Pin Squat | Pin Squat |
| tempo-squat | Tempo Squat | Tempo Squat |
| spoto-press | Spoto Press | Spoto Press |
| larsen-press | Larsen Press | Larsen Press |
| board-press | Board Press | Board Press |
| pin-bench | Pin Press (Bench) | Barbell Pin Bench Press |
| pause-bench | 3s Paused Bench Press | Barbell Bench Press (3-Second Pause) |
| paused-deadlift | Paused Deadlift | Paused Deadlift |
| pin-press-ohp | Pin Press (Overhead) | Barbell Overhead Pin Press |
| barbell-skullover | Barbell Skullover | Barbell Skullover |
| seated-db-lat-raise | Seated Dumbbell Lateral Raise | Seated Dumbbell Lateral Raise |
| single-db-lat-raise | Single-Arm Dumbbell Lateral Raise | Single-Arm Dumbbell Lateral Raise |
| chest-supported-lat-raise | Chest-Supported Dumbbell Lateral Raise | Chest-Supported Dumbbell Lateral Raise |
| seated-cable-lat-raise | Seated Cable Lateral Raise | Seated Cable Lateral Raise — D-Handle |
| cuff-cable-lat-raise | Cuff Cable Lateral Raise | Cable Lateral Raise — Wrist Cuff · Cable Lateral Raise — Wrist Cuff — Behind the Back \* · Cable Lateral Raise — Wrist Cuff — Leaning \* · Cable Lateral Raise — Wrist Cuff — Seated \* · Cable Lateral Raise — Wrist Cuff — Low Pulley \* · Cable Lateral Raise — Wrist Cuff — Wrist-Height Pulley \* |
| seated-rear-fly | Seated Dumbbell Rear Delt Fly | Seated Dumbbell Rear Delt Fly |
| single-cable-rear-fly | Single-Arm Cable Rear Delt Fly | Single-Arm Cable Rear Delt Fly — D-Handle · Single-Arm Cable Rear Delt Fly — Wrist Cuff \* |
| chest-supported-rear-fly | Chest-Supported Dumbbell Rear Delt Fly | Chest-Supported Dumbbell Rear Delt Fly |
| high-inc-db-press | High-Incline Dumbbell Press | High-Incline Dumbbell Press |
| bottom-half-db-fly | Bottom-Half Dumbbell Fly | Bottom-Half Dumbbell Fly |
| deficit-pendlay-row | Deficit Pendlay Row | Deficit Pendlay Row |
| low-to-high-face-pull | Low-to-High Face Pull | Low-to-High Face Pull — Rope |
| leaning-cable-ohext | Leaning Cable Overhead Triceps Extension | Leaning Cable Overhead Triceps Extension — Rope |
| ad-press-barbell | AD Press (Barbell) | Anterior Deltoid Press (Barbell, Reclined) |
| ad-press-smith | AD Press (Smith Machine) | Anterior Deltoid Press (Smith Machine, Reclined) |
| bodyweight-floor-glute-bridge | Bodyweight Floor Glute Bridge | Bodyweight Floor Glute Bridge |

