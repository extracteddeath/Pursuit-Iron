"""Pursuit Iron: walks the rest timer in the status bar, lift goals, a lift's machines,
importing another app's file, the share card and the workout note on an emulator,
with a screenshot per step.

Usage: extras_check.py OUT_DIR
"""
import tempfile
from walk import *

HEVY = '''"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_lbs","reps","distance_miles","duration_seconds","rpe"
"Push day","3 Nov 2026, 18:02","3 Nov 2026, 19:10","","Bench Press (Barbell)","","",0,"warmup",95,10,,,
"Push day","3 Nov 2026, 18:02","3 Nov 2026, 19:10","","Bench Press (Barbell)","","",1,"normal",185,8,,,8
"Push day","3 Nov 2026, 18:02","3 Nov 2026, 19:10","","Treadmill","","",0,"normal",,,1.2,600,
"Pull day","5 Nov 2026, 7:30","5 Nov 2026, 8:10","","Pull Up","","",0,"normal",,9,,,
'''
lift = None


def close_shade():
    shell('cmd', 'statusbar', 'collapse'); time.sleep(2)


def lift_page(name):
    """The lift's page from the library."""
    tap(TABS['exercises'])
    need(tap('#exercises_search_input', wait=5, settle=2), 'no lift search')
    shell('input', 'text', name.replace(' ', '%s')); time.sleep(3)
    back()  # the keyboard
    need(press(f'^{re.escape(name)}$', settle=6, last=True), f'{name} in the library')


def close_lift():
    back()
    tap('#exercises_search_clear', wait=5)


def program():
    for _ in range(3):
        tap('#onboarding_continue_button')
    tap('#onboarding_open_builder_button')
    for _ in range(14):
        if find('#floating_start_fab', wait=1) or not tap('#program_builder_(next|save)_button', wait=60, settle=3):
            break
    time.sleep(60)  # the engine builds it
    tap(TABS['plan'])
    if tap('#plan_schedule_card', scroll=6):
        tap('#schedule_any_day', scroll=2, settle=6)
        back()


def machines():
    lift_page('Leg Extension')
    # A sheet's own ids don't reach the emulator, only its words.
    need(settle_on('Add a machine'), 'no Add a machine')
    shot('machines-before')
    expect('the goal before the lift is logged', 'Log this lift once')
    tap('Add a machine', settle=3)
    need(press(r'^Name$', settle=2), 'no name to enter')
    shell('input', 'text', 'Matrix'); time.sleep(1)
    back()  # the keyboard
    shot('machine-new')
    need(settle_on('Add machine'), 'no Add machine')
    tap('Add machine', settle=8)
    shot('machine-added')
    expect('the machine added', 'Matrix', 'IN USE', r'lb steps')
    close_lift()


def rest_and_note():
    global lift
    tap(TABS['plan'])
    need(tap('#floating_start_fab', wait=10, settle=15), 'no Start')
    words = [text for _, text in seen() if text]
    lift = need(words[words.index('Exercise info') - 1] if 'Exercise info' in words else None, "the lift's name")
    print('-- the lift is', lift, flush=True)
    for _ in range(9):
        need(tap('Increase Weight · lb', wait=5, settle=1), 'no set to log')
    need(tap('#active_set_log_button', wait=5, settle=4), 'no Log button')
    shot('rest-asks')
    press(r'^Allow$', wait=6)
    shell('input', 'keyevent', 'HOME'); time.sleep(3)
    shot('rest-status-bar')
    # Android's screen reader waits for a still screen, and a running countdown never is one:
    # it is seen in the picture and read from the notification itself.
    shell('cmd', 'statusbar', 'expand-notifications'); time.sleep(3)
    with open(f'{out}/00-rest-running.png', 'wb') as f:
        f.write(adb('exec-out', 'screencap', '-p', raw=True))
    said = shell('dumpsys', 'notification', '--noredact')
    for want in [r'android\.title=String \(Resting\)', r'"Pause"', r'"\+30 s"', r'"Skip"']:
        if not re.search(want, said):
            problems.append(f'the rest notification: no {want}')
    shell('am', 'startservice', '-a', f'{APP}.REST_PAUSE', '-n', f'{APP}/.platform.RestTimerService'); time.sleep(3)
    shot('rest-paused')
    expect('the paused rest', r'Rest paused · \d+:\d\d left', 'Resume')
    left = lambda: next((int(m[1]) * 60 + int(m[2]) for _, text in seen() if (m := re.search(r'paused · (\d+):(\d\d) left', text))), None)
    before = left()
    press(r'^\+30 s$', wait=5)
    print('-- left:', before, left(), flush=True)
    if before is None or left() != before + 30:
        problems.append('+30 s did not add 30 seconds')
    if press(r'^Skip$', wait=5) and re.search(r'android\.title=String \(Rest', shell('dumpsys', 'notification', '--noredact').split('Archive')[0]):
        problems.append('the rest stays after Skip')
    shot('rest-skipped')
    close_shade()
    launch()
    if find('#workout_finish_early_button', wait=5) is None:
        tap(TABS['today']); need(tap('Resume', wait=5, settle=6), 'Resume')
    need(tap('#workout_finish_early_button', wait=5, settle=4), 'no way to finish')
    need(press(r'^Note on this workout$', settle=2), 'no note on the Finish sheet')
    shell('input', 'text', 'Slept%sbadly'); time.sleep(1)
    back()
    shot('finish-note')
    need(tap('Save workout', wait=5, settle=20), 'no Save workout')
    shot('recap')
    need(tap('#recap_share_button', wait=5, settle=5), 'no Share')
    shot('share-story')
    expect('the share card', 'Share card', 'Story', 'Square', 'Show weights')
    tap('Square', settle=3)
    at = find('Show weights', wait=5)
    if at:
        shell('input', 'tap', '960', str(at[1])); time.sleep(3)  # the switch at the end of its row
    shot('share-square')
    need(tap('Share picture', wait=5, settle=6), 'no Share picture')
    shot('share-sheet')
    if in_app():
        problems.append('the share sheet did not open')
    back()
    if find('Share picture', wait=3):
        back()
    need(tap('#recap_done_button', wait=5, scroll=6, settle=6), 'the recap has no Done')


def goal():
    need(lift, 'the workout never got to a lift')
    lift_page(lift)
    need(settle_on('Set a goal'), 'no goal to set')
    shot('goal-before')
    expect('a first goal', 'Set a goal', 'Best so far')
    press(r'^Set a goal$', settle=3, last=True)
    need(settle_on('Save goal'), 'no Save goal')
    shot('goal-new')
    tap('Save goal', settle=6)
    shot('goal-set')
    expect('the goal', r'Goal · [\d.]+ lb', r'\d+%', 'lb to go')
    close_lift()


def import_file():
    tap(TABS['you'])
    need(tap('#you_settings_icon_button', settle=3), 'no Settings')
    need(settle_on('#settings_import_row', tries=30), 'no import in Settings')
    shot('import-row')
    tap('#settings_import_row', settle=6)
    shot('import-picker')
    if not press(r'^hevy\.csv$', wait=6, settle=8):
        need(press(r'^(Show roots|Open navigation drawer)$', wait=4), 'no folders in the picker')
        need(press(r'^Downloads?$', wait=5, last=True), 'no Downloads')
        need(press(r'^hevy\.csv$', wait=6, settle=8), 'the file is not in the picker')
    shot('import-review')
    expect('what the file holds', r'Add 2 workouts\?', 'From Hevy: 3 sets', 'left out')
    need(tap('Add', wait=5, settle=1), 'no Add')
    shot('import-done')
    expect('the notice', 'Added 2 workouts from Hevy')
    back()
    need(settle_on('#you_history_row'), 'no history')
    tap('#you_history_row', settle=6)
    shot('history')
    expect('the note and the import', 'Slept badly', '2 imported')
    need(tap('#history_imported', wait=5, scroll=4, settle=3), 'no imported workout')
    shot('history-imported')
    expect('an imported workout open', 'Imported from Hevy', r'Pull Up', '9 reps')
    back()


wake()
adb('root'); time.sleep(3); adb('wait-for-device')
with tempfile.NamedTemporaryFile('w', suffix='.csv') as f:
    f.write(HEVY); f.flush()
    adb('push', f.name, '/sdcard/Download/hevy.csv')
shell('content', 'call', '--uri', 'content://media', '--method', 'scan_volume', '--arg', 'external_primary')
launch()
for step in [program, machines, rest_and_note, goal, import_file]:
    part(step)
alive('the extras')
finish()
