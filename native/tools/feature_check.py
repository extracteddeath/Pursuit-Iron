"""Pursuit Iron: walks progress photos, the widget, the reminder, RPE, a note that
expires and the muscle map on an emulator, with a screenshot per step.

Usage: feature_check.py OUT_DIR
"""
import os
from walk import *

HERE = os.path.dirname(os.path.abspath(__file__))


def seen():
    return [(n, (n.get('text') or n.get('content-desc') or '').strip()) for n in nodes()]


def press(pattern, wait=10, settle=3):
    """Taps the first thing whose words or id match, in whatever app is in front."""
    end = time.time() + wait
    while time.time() < end:
        for n, text in seen():
            if re.search(pattern, text) or re.search(pattern, n.get('resource-id', '')):
                x1, y1, x2, y2 = map(int, re.findall(r'\d+', n['bounds']))
                print(f'-- press {text or n.get("resource-id")}', flush=True)
                adb('shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2))
                time.sleep(settle)
                return True
    return False


def in_app():
    return any(n.get('package') == APP for n in nodes())


def settle_on(tag, tries=16):
    """Scrolls slowly until the control is well above the bottom edge."""
    for _ in range(tries):
        at = find(tag, wait=0)
        if at and at[1] < 1800:
            return at
        adb('shell', 'input', 'swipe', '540', '1500', '540', '1000', '1200'); time.sleep(1)
    problems.append(f'not found: {tag}')
    return None


def shell(*args):
    return adb('shell', *args)


wake()
adb('root'); time.sleep(3); adb('wait-for-device')  # to send the reminder by hand
for name in ['check-in-1.jpg', 'check-in-2.jpg']:
    adb('push', f'{HERE}/{name}', f'/sdcard/Pictures/{name}')
shell('content', 'call', '--uri', 'content://media', '--method', 'scan_volume', '--arg', 'external_primary')

# A program, by the shortest way there.
launch()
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

# The muscle map: by the list, by the body itself, and on to a lift.
tap(TABS['progress'])
tap('Volume', settle=8)
shot('muscle-map')
expect('the muscle map', 'Muscle map', r'Planned · week 1', 'Done since Monday', 'Front of the body', 'Lats', 'Upper back')
if any(text.startswith('Back, ') for _, text in seen()):
    problems.append('a plain Back on the muscle map')
body = next((n for n, _ in seen() if n.get('resource-id', '').endswith('muscle_map_front')), None)
if body is None:
    problems.append('no figure to tap')
else:
    x1, y1, x2, y2 = map(int, re.findall(r'\d+', body['bounds']))
    # The chest, a quarter of the way down and off the midline.
    adb('shell', 'input', 'tap', str(x1 + (x2 - x1) * 42 // 100), str(y1 + (y2 - y1) * 24 // 100)); time.sleep(4)
    shot('muscle-map-chest')
    expect('the chest and its lifts', 'Chest', r'range [\d.]+–[\d.]+', r'\d+ sets?')
    if press(r'Bench Press', settle=6):
        shot('muscle-map-lift')
        back()
    else:
        back()
tap(TABS['progress'])

# Photos: two from the gallery, compared, and one deleted.
tap('Body', settle=3)
settle_on('#photo_choose')
shot('photos-empty')
expect('no photos yet', 'Take photo', 'Photos stay in this app on this phone')
for n in range(2):
    if not tap('#photo_choose', settle=6):
        break
    if n == 0:
        shot('photo-picker')
    # The picker lists the newest first; the one not picked yet is next to it.
    taken = [x for x, text in seen() if re.search(r'^(Photo|Media|Image)\b.*taken|taken on', text)]
    if len(taken) > n:
        x1, y1, x2, y2 = map(int, re.findall(r'\d+', taken[n]['bounds']))
        adb('shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2)); time.sleep(5)
    else:
        problems.append('no photo in the picker')
    if not in_app():
        press(r'^(Add|Done)\b', wait=4)
    if not in_app():
        problems.append('the picker stayed open')
        back()
time.sleep(3)
shot('photos-two')
expect('both photos', '2 check-ins', 'Oct 3, 2026', 'Dec 20, 2026', 'months apart|weeks apart')
if press('Check-in photo Oct 3, 2026', settle=3):
    shot('photo-open')
    tap('Delete', settle=2)
    shot('photo-delete')
    expect('asks first', 'Delete this photo', 'gallery stays there')
    tap('Delete', settle=3)
    expect('one left', '1 check-in ')
    shot('photo-deleted')
print('-- files:', shell('ls', f'/data/data/{APP}/files/progress_photos').split(), flush=True)
kept = [f for f in shell('ls', f'/data/data/{APP}/files/progress_photos').split() if f.endswith('.jpg')]
if len(kept) != 1:
    problems.append(f'{len(kept)} pictures kept after deleting one of two')
# The camera opens; what it does after that is its own.
if tap('#photo_take', settle=8):
    if in_app():
        problems.append('the camera did not open')
    shot('camera')
    for _ in range(4):
        if not press(r'(?i)^(while using the app|next|allow|got it)$', wait=2):
            break
    if press(r'(?i)shutter_button|^shutter$', wait=8, settle=5) and press(r'(?i)done_button|^(done|ok)$', wait=8, settle=5):
        shot('photo-taken')
        expect('the camera\'s picture', '2 check-ins')
    else:
        print('-- the camera app has no buttons to find', flush=True)
        shot('camera-stuck')
for _ in range(4):
    if in_app():
        break
    back()
if not in_app():
    launch()

# Settings: RPE, the reminder and the widget.
tap(TABS['you'])
tap('#you_settings_icon_button', settle=3)
if settle_on('#settings_effort_1'):
    tap('#settings_effort_1')
    shot('settings-effort')
if settle_on('#settings_reminder_switch'):
    shot('reminders-off')
    tap('#settings_reminder_switch', settle=4)
    shot('reminder-permission')
    press(r'^Allow$', wait=5)
    tap('#settings_reminder_18', settle=3)
    shot('reminders-on')
    expect('the reminder', '6:00 PM|18:00', "Never after you've trained")
    if find('#settings_reminder_allow', wait=1):
        problems.append('notifications still off after Allow')
    alarms = [x.strip() for x in shell('dumpsys', 'alarm').splitlines() if f'{APP}.REMIND' in x]
    print('-- alarm:', alarms[:2], flush=True)
    if not alarms:
        problems.append('no reminder alarm set')
    shell('am', 'broadcast', '-a', f'{APP}.REMIND', '-n', f'{APP}/.platform.WorkoutReminder'); time.sleep(3)
    shell('cmd', 'statusbar', 'expand-notifications'); time.sleep(3)
    shot('reminder')
    expect('the notification', 'is next', 'Tap to start')
    shell('cmd', 'statusbar', 'collapse'); time.sleep(2)
if settle_on('#settings_widget_add'):
    tap('#settings_widget_add', settle=5)
    shot('widget-ask')
    if not press(r'(?i)^add( to home screen| automatically)?$', wait=8):
        problems.append('the home screen offered no widget')
    shell('input', 'keyevent', 'HOME'); time.sleep(5)
    shot('widget')
    expect('the widget', 'NEXT WORKOUT', 'min · \\d+ lifts')
launch()
for _ in range(2):
    if find(TABS['today'], wait=3):
        break
    back()

# A workout, in RPE, with a note for the next session only.
tap(TABS['today'])
shot('today-rpe')
tap(TABS['plan'])
tap('#floating_start_fab', settle=15)
shot('logger-rpe')
expect('the logger in RPE', r'RPE \d')
if any(re.search(r'\bRIR\b', text) for _, text in seen()):
    problems.append('RIR still on the logger: ' + ' / '.join(text for _, text in seen() if re.search(r'\bRIR\b', text))[:300])
lift = next((t for _, t in seen() if re.fullmatch(r'.*(Bench Press|Squat|Deadlift)', t)), None)
print('-- first lift:', lift, flush=True)


def open_notes():
    if find('#workout_setup_edit_button', wait=1) is None:
        tap('#workout_setup_cue_expandable')
    return tap('#workout_setup_edit_button', settle=4)


if open_notes():
    shot('note-new')
    expect('a new note', 'Always', 'Until next session', 'While you have an injury')
    tap('Seat height, grip, a cue to remember', settle=2)
    shell('input', 'text', 'Seat%s4'); time.sleep(1)
    back()  # the keyboard
    tap('Until next session', settle=1)
    shot('note-lasts')
    tap('Save note', scroll=2, settle=6)
    shot('note-saved')
    expect('the saved note', 'Seat 4', '(?i)next session')
    back()
expect('the note in the logger', 'Seat 4')
for _ in range(9):
    tap('Increase Weight · lb', settle=1)
tap('#active_set_log_button', settle=5)
shot('set-logged-rpe')
tap('Open workout lineup', settle=3)
shot('lineup')
back()
shell('input', 'keyevent', 'HOME'); time.sleep(4)
shot('widget-in-progress')
expect('the widget during a workout', 'IN PROGRESS', r'1 of \d+ sets')
launch()
if find('#workout_finish_early_button', wait=5) is None:
    tap(TABS['today']); tap('Resume', settle=6)
tap('#workout_finish_early_button')
tap('Save workout', settle=20)
shot('recap')
tap('#recap_done_button', scroll=6, settle=6)
shell('input', 'keyevent', 'HOME'); time.sleep(5)
shot('widget-after')
expect('the widget after training', 'DONE FOR TODAY')
shell('am', 'broadcast', '-a', f'{APP}.REMIND', '-n', f'{APP}/.platform.WorkoutReminder'); time.sleep(3)
if 'is next' in ' '.join(x for x in shell('dumpsys', 'notification', '--noredact').splitlines() if 'android.title' in x):
    problems.append('a reminder after training')
launch()

# The map counts what was just done.
tap(TABS['progress'])
tap('Volume', settle=8)
tap('Done since Monday', settle=3)
shot('muscle-map-done')
expect('the set just logged', r'Chest, [1-9][\d.]* of [\d.]+ sets')

# The same lift again: its note was for one session, and that session is over once this one is.
tap(TABS['plan'])
tap('#floating_start_fab', settle=15)
tap('Open workout lineup', settle=3)
tap('Add exercise to today', scroll=3, settle=8)
shot('add-lift')
if lift:
    press(r'(?i)search', wait=5)
    shell('input', 'text', lift.replace(' ', '%s')); time.sleep(4)
    back()
    shot('add-lift-search')
    if press(f'^{re.escape(lift)}$', settle=8):
        shot('second-session')
        if any('Seat 4' in text for _, text in seen()):
            print('-- the note shows in its next session', flush=True)
        else:
            problems.append('the note is gone before its next session')
        for _ in range(9):
            tap('Increase Weight · lb', settle=1)
        tap('#active_set_log_button', settle=5)
        tap('#workout_finish_early_button')
        tap('Save workout', settle=20)
        tap('#recap_done_button', scroll=6, settle=6)
        tap(TABS['plan'])
        tap('#floating_start_fab', settle=15)
        tap('Open workout lineup', settle=3)
        tap('Add exercise to today', scroll=3, settle=8)
        press(r'(?i)search', wait=5)
        shell('input', 'text', lift.replace(' ', '%s')); time.sleep(4)
        back()
        if press(f'^{re.escape(lift)}$', settle=8):
            shot('third-session')
            if any('Seat 4' in text for _, text in seen()):
                problems.append('the note still shows after its session')
            else:
                print('-- the note has expired', flush=True)
            if open_notes():
                shot('note-expired')
alive('the features')
finish()
