"""Pursuit Iron: walks the debug app on an emulator and saves a screenshot per step.

Finds elements by test tag (exposed as resource ids) or visible text, the way a
lifter would tap them. Exits 1 if the app crashes or a step can't be done.
Usage: device_check.py OUT_DIR
"""
from walk import *

wake()
launch()
shot('onboarding')
# First launch, five times over: Skip must close setup on its first tap.
for n in range(5):
    if n:
        adb('shell', 'pm', 'clear', APP); launch()
    tap('#onboarding_skip_button')
    if find(TABS['plan'], wait=15):
        continue
    problems.append(f'Skip did nothing on fresh start {n + 1}')
    shot('skip-did-nothing'); log(); state('after a dead tap')
    print('DEVICE_CHECK FAILED', problems)
    sys.exit(1)
shot('today-empty')
for tab in ['plan', 'progress', 'exercises', 'you']:
    tap(TABS[tab])
    shot(f'{tab}-empty')
    alive(tab)

# Quick workout, from an empty app.
tap('#floating_start_fab')
shot('quick-workout-empty')
if tap('#workout_empty_add'):
    shot('add-exercise')
back(); back()
alive('quick workout')

# Templates: ready-made programs, then every split of the engine's, opened in the builder.
tap(TABS['today'])
if tap('#no_program_templates', scroll=4):
    shot('templates')
    if tap('#split_filter_named', scroll=30):
        shot('templates-named')
        expect('the named methods', 'Named method')
        # The named methods are a longer list now: look down it, then back up.
        if find('Main-Lift Waves', wait=1, scroll=6) is None:
            problems.append('the named methods: no Main-Lift Waves')
        for _ in range(6):
            adb('shell', 'input', 'swipe', '540', '900', '540', '1700', '300')
        time.sleep(1)
        tap('#split_filter_splits', scroll=8)  # back at the top, down to the filters
        if tap('#template_split_ppl', scroll=6):
            shot('template-split')
            expect('the builder for that split', 'Create Cycle')
            back()
alive('templates')

# Setup, to its first program: the way most people get one.
adb('shell', 'pm', 'clear', APP); launch()
for i in range(3):
    tap('#onboarding_continue_button')
    shot(f'setup-{i + 2}')
tap('#onboarding_open_builder_button')
shot('builder')
for i in range(12):
    if not tap('#program_builder_(next|save)_button', wait=4, settle=2):
        problems.pop()
        break
    alive(f'builder step {i + 1}')
    if find('#floating_start_fab', wait=1):
        break
    shot(f'builder-{i + 2}')
    if find('Choose your split', wait=1):
        # The engine's ranking for the days picked, and one more main lift, then back to the goal's.
        time.sleep(3)
        if tap('#builder_lifts_toggle') and tap('#lift_ohp', scroll=8):
            # The day plan sits under the lift list: scroll to it, wherever the list stopped.
            find(r'Bench press · Overhead press', wait=4, scroll=4)
            shot('builder-lifts')
            expect('the added main lift and its day', r'Bench press · Overhead press')
            tap('#builder_lifts_reset', scroll=4)
        for _ in range(4):
            adb('shell', 'input', 'swipe', '540', '900', '540', '1700', '700')
        tap('#builder_lifts_toggle')
        shot('builder-splits')
        expect('the ranked splits', r'1\. ULPPL', 'Recommended', r'Bench press 2× · Squat 1× · Deadlift 1×')
    if find('Constraints & deload', wait=1):
        # Advanced options, opened: main lifts as straight sets.
        if tap('#builder_advanced_toggle', scroll=8) and tap('#adv_loading_1', scroll=6):
            shot('builder-advanced')
    if find('#review_edit_rules', wait=1):
        expect('the advanced option on the last step', 'Advanced options')
        expect('the main lifts on the last step', r'Bench press 2× · Squat 1× · Deadlift 1×')
        # The last step: the engine's own program, before it is created.
        if find('Sets each week', wait=60, scroll=8):
            adb('shell', 'input', 'swipe', '540', '1500', '540', '1000', '700'); time.sleep(1)
            shot('builder-program')
            expect('the program before it is created', r'Week 1 · \w+', r'\d+ lifts · \d+ sets · \d+ min')
            # Build 1178: a lift in the week view is the one tapped to swap; there is no second list.
            if find('Your lifts', wait=1):
                problems.append('the review lists the lifts twice')
            tapped = tap('#builder_lift_d1_2', scroll=6, settle=3)
            # A lift the engine can't swap there has no option: the sheet says why.
            swapped = tapped and find('#builder_swap_option_.*', wait=60) is not None and tap('#builder_swap_option_.*', wait=1, settle=2)
            said = ' '.join((n.get('text') or '') for n in nodes()) if tapped and not swapped else ''
            if tapped and not swapped and re.search(r"can.t swap it", said):
                # The engine says why this lift has no swap (a lift not in every week of
                # its block): a right answer, so close the sheet and go on to Save.
                shot('builder-no-swap')
                print('-- the engine offers no swap for that lift, and says why', flush=True)
                # The sheet's own close: Back doesn't dismiss it.
                if not tap('Close sheet', wait=3, settle=2):
                    back()
            elif swapped:
                # The engine makes the swap on the program already built; the
                # swaps card sits under the cycle review, so look down, then up.
                time.sleep(15)
                shot('builder-after-swap')
                seen = None
                # Down then up, logging what each screen shows on the way.
                for step in range(24):
                    seen = find('#builder_swap_0', wait=2)
                    if seen:
                        break
                    if step % 3 == 0:
                        shot('builder-look-%d' % step)
                    down = step < 12
                    adb('shell', 'input', 'swipe', '540', '1700' if down else '900', '540', '900' if down else '1700', '300'); time.sleep(1)
                if seen:
                    shot('builder-swapped')
                    expect('the swap on the review', r'You swapped .+ for .+|Your swap')
                else:
                    problems.append('the swap did not show')
            else:
                problems.append('no lift to swap on the review')
                if not tap('Close sheet', wait=3, settle=2):
                    back()
        else:
            problems.append('no program on the last step')
shot('today-building')
time.sleep(60)  # the engine builds the program
tap(TABS['today'])
# Chosen weekdays: on another day Today is a rest day that still shows the next workout.
if find('#rest_preview_button', wait=3):
    shot('today-rest')
    expect('a rest day', r'Next: \w+', r'~\d+ min · rest', r'Coach · (Guided|Auto)')
    tap('#rest_preview_button', settle=4)
    expect('the next workout from a rest day', r'\d+ working sets')
    back()
    # The rest of the walk needs a training day.
    tap(TABS['plan'])
    tap('#plan_schedule_card', scroll=6)
    tap('#schedule_any_day', scroll=2, settle=6)
    shot('schedule')
    back()
    tap(TABS['today'])
shot('today-program')
# A rest day can show the next session without a finish time.
# The preview must still calculate a finish time for that session.
if not find('REST DAY', wait=1):
    expect('training day finish time', r'Done around')
expect('the program on Today', r'[1-9]\d* exercises · [1-9]\d* working sets · ~\d+ min', r'~\d+ min · rest', r'Coach · (Guided|Auto)')
# Today's plan (build 1182): each muscle today trains against its week; This week names the workouts (1183).
if find('#today_plan', wait=5, scroll=6):
    # Read once the whole card is in view, down to its legend and This week.
    find('Quick workout', wait=3, scroll=3)
    shot('today-plan')
    expect("today's plan", "Today's plan", r'of \d+ workouts? done this week', r'\d+(\.\d)? this week', 'Still to come', 'This week')
else:
    problems.append("no Today's plan")
    print("!! no Today's plan", flush=True)
tap(TABS['plan']); tap(TABS['today'])
tap('Beat up', scroll=3, settle=12)
shot('today-beat-up')
expect('a hard day', 'Nothing changes unless you', 'You said today is a hard day')
tap('Normal', scroll=1, settle=8)
tap(TABS['plan']); tap(TABS['today'])
tap('#today_preview_button', settle=4)
shot('preview')
expect('preview', 'TIME AVAILABLE', 'Done around', r'\d+ working sets', r'too short|\d+ sets')
# A particular isolation can legitimately have no equivalent on this
# equipment. Require an actual replacement from the displayed workout.
buttons = [n.get('content-desc') or n.get('text') or '' for n in nodes()]
swaps = list(dict.fromkeys(b for b in buttons if b.startswith('Swap ')))
swaps.sort(key=lambda b: (not any(k in b.lower() for k in ('row','raise','curl')), b))
for button in swaps:
    if not tap(button, scroll=3, settle=15):
        break
    shot('preview-swap')
    said = [n.get('text') for n in nodes() if n.get('text')]
    if any('no other lift for this slot' in t for t in said):
        back()
        continue
    expect('swaps', 'COUNTS TOWARD YOUR PROGRAM')
    heading = 'Same muscles, sets and reps. Best match first'
    offered = said[said.index(heading) + 1:] if heading in said else []
    if not offered:
        problems.append('no usable swap options')
        back()
        break
    tap(offered[0], settle=3)
    shot('preview-swapped')
    expect('the preview after the swap', re.escape(offered[0]))
    break
else:
    problems.append('no lift to swap to')
if not find('30 min', wait=3):
    tap('#today_preview_button', settle=4)
tap('30 min')
shot('preview-30')
expect('shorter preview', r'Start 30-minute workout', 'Today only')
back()
tap('#today_workout_more_button', settle=4)
shot('shorter-menu')
expect('shorter workouts in the menu', r'Start 30 min · \d+ sets')
back()
tap('#today_auto_coach_pill')
shot('coach')
expect('coach', 'Coaching mode', 'Guided', 'Auto Coach', 'Block focus note')
back()
tap(TABS['plan'])
shot('plan-program')
# Program details opens from the menu beside Plan's Edit button.
tap('#plan_edit_split_menu_button', settle=2)
tap('Program details', settle=5)  # the menu is its own window, without tags
shot('program-details')
# The web's Program detail values (shared host programDetail), in three tabs.
expect('program details', 'Overview', 'Lifts', 'Muscles', r'Block 1 of \d+ · week 1 of \d+', 'Volume load wave')
# The sheet is its own window, where test tags aren't resource ids: tap the tabs by name.
tap('Lifts')
shot('program-details-lifts')
expect('program details lifts', r'WORKING SETS / WEEK|TOP SET', 'Loads come from|Loads are worked out')
tap('Muscles')
shot('program-details-muscles')
expect('program details muscles', r'(?i)weekly sets by muscle · week 1')
back()
# You: the engine's numbers (shared host youStats), as on the web.
tap(TABS['you'], settle=4)
shot('you')
expect('you', 'workouts logged', 'working sets', 'current streak', 'all-time PRs')
tap(TABS['plan'])
tap('#floating_start_fab', settle=12)
shot('logger')
alive('start')
expect('the engine\'s tip', r'(Chase reps|Set by set|Linear|Top set|Rep ladder|Wave|Today)\.')


def next_lift():
    # Whatever the program put second.
    said = [n.get('text') or n.get('content-desc') or '' for n in nodes()]
    tap(next((t for t in said if t.startswith('Next exercise: ')), 'Next exercise'))


def change_progression(button):
    """Picks the first other method the engine offers for this lift."""
    next_lift()  # the main lift's method is the program's own
    tap('#workout_progression_badge', settle=15)
    shot('progression')
    expect('progression', 'Progression engine', r' · Active')
    said = [n.get('text') or '' for n in nodes()]
    for name in ['Double progression', 'Dynamic double progression', 'Linear progression', 'Rep ladder']:
        if name in said:
            tap(name, settle=1)
            if tap(button, scroll=6, settle=1) and find('Progression engine', wait=1) is None:
                return name  # the sheet closed: this one could be applied
    problems.append('no other progression to pick')
    back()
    return None


# Nothing logged yet: the program takes the change now, and the lift shows it.
began = time.time()
picked = change_progression('Apply')
if picked and find(picked.replace(' progression', ''), wait=240) is None:
    problems.append('the change never reached the lift')
print(f'-- the change took {time.time() - began:.0f} s', flush=True)
shot('progression-changed')
expect('the changed lift still has its targets', r'reps · \d RIR')
tap('Previous exercise')

# A workout under way stays on Today, and can be dropped.
def log_set():
    for _ in range(9):
        tap('Increase Weight · lb', settle=1)
    tap('#active_set_log_button', settle=4)
    # The first set logged asks once to send the rest timer's notification.
    press(r'^Allow$', wait=6)


log_set()
back()
tap(TABS['today'])
shot('today-in-progress')
expect('workout under way', r'\b1/\d+ done', r'[1-9]\d* exercises', 'Resume')
tap('#today_workout_more_button')
shot('today-menu')
tap('Discard workout')
shot('discard-confirm')
tap('Discard', settle=1)
expect('after discarding', 'Workout discarded')  # the message leaves by itself
shot('today-discarded')
expect('after discarding', r'[1-9]\d* exercises', r'\bStart\b')
# A shorter one, straight from the menu, is the one that gets finished. A lift
# whose progression the lifter picked keeps all its sets, so a length may now be
# too short for the day (short-session.mjs); the walk takes whichever is offered.
tap('#today_workout_more_button', settle=3)
shot('lengths-after-discard')
at = next((n for n in nodes() if re.match(r'Start \d+ min · \d+ sets', n.get('text') or '')), None)
if at is None:
    print('-- no shorter workout offered:', [n.get('text') for n in nodes() if (n.get('text') or '').startswith('Start ')], flush=True)
    back()
    tap('#today_start_workout_button', settle=12)
    expect('the whole workout', r'0/\d+ sets', 'Warm up first')
else:
    kept = re.search(r'(\d+) sets', at['text']).group(1)
    tap(at['text'], settle=12)
    expect('the shorter workout', rf'0/{kept} sets', 'Warm up first', r'reps · 3 RIR')

# Log a set, finish, and see it kept.
log_set()
shot('set-logged')
expect('one set logged', r'\b1/\d+ sets')
# The lift whose change is waiting gets its first weight.
next_lift()
log_set()
expect('both lifts logged', r'\b2/\d+ sets')
# Each set reaches the engine as it is logged, and gives the next one its weight.
time.sleep(15)
said = adb('logcat', '-d', '-s', 'PursuitEngine:I') or ''
print('-- live:', [l.split('live workout', 1)[1] for l in said.splitlines() if 'live workout' in l], flush=True)
if 'live workout: 2 logged, in step' not in said:
    problems.append('the engine is not in step with the logger')
shot('next-set')
# Closed mid-workout: the sets are still there, and the engine still has the same ones.
time.sleep(2)
adb('logcat', '-c')
adb('shell', 'am', 'force-stop', APP); launch()
if find('#workout_finish_early_button', wait=30) is None:
    tap(TABS['today']); tap('Resume', settle=6)
expect('the workout after a restart', r'\b2/\d+ sets')
time.sleep(25)
if 'live workout: 2 logged, in step' not in (adb('logcat', '-d', '-s', 'PursuitEngine:I') or ''):
    problems.append('out of step after a restart')
shot('restarted')
# With sets logged the change waits for the workout to end.
adb('logcat', '-b', 'main', '-c')
tap('Previous exercise')
if change_progression('Apply after this workout'):
    tap('#workout_progression_badge', settle=10)
    expect('a change that waits', r'Waiting for this workout to end: .* progression')
    back()
# A lift of the lifter's own, added for today.
tap('Open workout lineup', settle=3)
tap('Add exercise to today', scroll=3, settle=8)
if tap('New custom lift', wait=40):
    tap('Name'); adb('shell', 'input', 'text', 'My%scurl')
    tap('Based on'); adb('shell', 'input', 'text', 'hammer'); time.sleep(3)
    back()  # the keyboard
    shot('custom-lift')
    tap('Hammer Curl')
    tap('Create and add', settle=10)
    shot('custom-lift-added')
    expect('the new lift', 'My curl')
    log_set()
    expect('its set counts', r'\b3/\d+ sets')
tap('#workout_finish_early_button')
shot('finish-sheet')
tap('Save workout', settle=8)  # sheets are their own window, without tags
time.sleep(15)  # the engine records it
shot('recap')
print('-- finishing:', [l.split('live workout', 1)[1] for l in adb('logcat', '-d', '-s', 'PursuitEngine:I').splitlines() if 'live workout' in l], flush=True)
if 'recorded as a whole' in adb('logcat', '-d', '-s', 'PursuitEngine:I'):
    problems.append('the workout had to be recorded again')
expect('recap', 'Effort not rated', 'No new records')
expect('what comes next', 'Next workout', r'Lower · ~\d+ min')
tap('#recap_done_button', scroll=6, settle=6)
shot('today-after')
# The waiting change goes to the program now.
began, said = time.time(), None
while said is None and time.time() - began < 420:
    time.sleep(5)
    said = next((x for x in reversed(adb('logcat', '-d', '-v', 'brief', '-s', 'PursuitEngine').splitlines()) if 'progression change' in x and 'LOG_LIFT_FIRST' not in x), None)
print(f'-- after the workout ({time.time() - began:.0f} s): {said}', flush=True)
if said is None or 'done, week' not in said:
    problems.append(f'the waiting change: {said}')
alive('finish')
tap(TABS['exercises'])
shot('library')
expect('the engine\'s whole library', r'\b384\b')
tap('#exercises_search_input'); adb('shell', 'input', 'text', 'bb%sbench'); back()
shot('library-search')
tap('Barbell Bench Press', settle=6)
tap('Charts', settle=3)
began = time.time()
# 45 × 6: the engine's estimate is 54 (Epley), the phone's own rule said 52.
if find('54 lb', wait=90) is None:
    problems.append('the lift sheet never showed the engine\'s records')
print(f'-- the engine\'s records took {time.time() - began:.0f} s', flush=True)
shot('lift-charts')
expect('the lift just logged', 'Heaviest', r'\b[1-9]\d* lb\b', 'Best weight by rep count')
back()
tap(TABS['you'])
shot('you-after')
expect('history kept', r'1\D+workouts? logged')

tap(TABS['progress'])
# Strength standards card on Overview (build 1186), as on the web.
shot('progress-strength')
expect('strength standards', 'Strength standards')
tap('Body')
tap('Add measurement', scroll=4)
tap('Waist (in)', scroll=2); adb('shell', 'input', 'text', '33.5'); back()
tap('Save measurement', scroll=3, settle=8)
shot('measurements')
expect('measurements', r'33\.5 in', 'Waist · ')
# History: the tab row scrolled away with Body, so back up to it first.
for _ in range(5):
    adb('shell', 'input', 'swipe', '540', '900', '540', '1700', '300')
time.sleep(1)
tap('#progress_subtab_3', settle=3)
shot('history')
expect('consistency', 'Consistency', 'Last 10 weeks · 1 active day', '1d logged')
tap(TABS['you'])

# Next-set coaching belongs to the program, and stays as set after a restart.
def coaching():
    tap('#you_settings_icon_button', settle=3)
    # Slow, short drags: a fling runs past the switch, and the screen's bottom edge is Android's own.
    for _ in range(16):
        at = find('#settings_next_set_switch', wait=0)
        if at and at[1] < 1900:
            break
        adb('shell', 'input', 'swipe', '540', '1500', '540', '1000', '1200'); time.sleep(1)
    else:
        problems.append('no next-set coaching switch')
    return next((n.get('checked') for n in nodes() if n.get('resource-id', '').endswith('settings_next_set_switch')), None)


if coaching() != 'true':
    problems.append('next-set coaching starts on, as on the web')
tap('#settings_next_set_switch', settle=20)
shot('coaching-off')
# A workout is done, so the week has started: it changes all the same.
said = [x.split('): ', 1)[-1] for x in adb('logcat', '-d', '-v', 'brief', '-s', 'PursuitEngine:I').splitlines() if 'coaching o' in x or 'suggestions refused' in x]
print('-- next-set coaching:', said, flush=True)
if not any('coaching off' in x for x in said):
    problems.append('the engine did not turn next-set coaching off mid-week')
back(); tap(TABS['you'])

# A cold start must come back to the same place.
adb('shell', 'am', 'force-stop', APP)
launch()
shot('after-restart')
alive('restart')
time.sleep(20)
on = coaching()
print(f'-- next-set coaching after a restart: {on}', flush=True)
if on != 'false':
    problems.append(f'next-set coaching after a restart: {on}')

# Create a program holds every way to make one. One written by hand is saved as
# typed, becomes the current program, and can be deleted and brought back.
back(); tap(TABS['plan'])
tap('#plan_edit_split_menu_button')
shot('plan-menu')
tap('Create a program', settle=6)
shot('create-a-program')
if tap('#builder_by_hand', settle=5):
    shot('by-hand-empty')
    tap('#hand_save_button', settle=8)
    shot('by-hand-not-ready')
    tap('#hand_name'); adb('shell', 'input', 'text', 'SekuFit'); back()
    # Sheets and dialogs have no test tags to find, only their words.
    tap('#hand_add_lifts', settle=4)
    tap('Search exercises'); adb('shell', 'input', 'text', 'leg%sextension'); time.sleep(3)
    expect('a search says what the gym hides', "equipment your gym doesn't have")
    adb('shell', 'input', 'keyevent', *['KEYCODE_DEL'] * 14); adb('shell', 'input', 'text', 'barbell%scurl'); time.sleep(3)
    tap('Barbell Curl', settle=6)
    shot('by-hand-picker')
    tap('Done', settle=3)
    if tap('#hand_lift_.*', scroll=4, settle=3):
        tap('More Sets', settle=3)
        shot('by-hand-lift')
        tap('Done', scroll=4)
    tap('#hand_save_button', settle=30)
    shot('by-hand-saved')
    expect('the program written by hand is current', 'SekuFit', 'Barbell Curl', '4 × ')
    tap('#plan_program_switcher_card', scroll=0, settle=4)
    shot('your-programs')
    tap('Delete SekuFit', settle=3)
    shot('delete')
    tap('Delete', settle=2)
    # The sheet closes on a delete, so its Undo shows.
    tap('Undo', settle=12)
    shot('delete-undone')
    alive('programs by hand')

finish()
