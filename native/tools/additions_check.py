"""Pursuit Iron: Preview and its swaps, Start straight into the workout, the week by muscle in Edit program, the training
terms, the automatic copies, and the bottom bar and sheets over a busy screen in dark
and light, with a screenshot per step.

Usage: additions_check.py OUT_DIR
"""
from walk import *


def words():
    return ' | '.join(t for _, t in seen())


def wait_for(what, pattern, wait=60):
    end = time.time() + wait
    while time.time() < end:
        if re.search(pattern, words()):
            return True
    expect(what, pattern)


def step(pattern):
    """Taps the first control of these words that isn't greyed out."""
    for n, text in seen():
        if re.search(pattern, text):
            box = n['bounds']
            if any(m['bounds'] == box and m.get('enabled') == 'false' for m in nodes()):
                continue
            x1, y1, x2, y2 = map(int, re.findall(r'\d+', box))
            shell('input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2)); time.sleep(1)
            return True
    return False


def today():
    """Today, from its top."""
    tap(TABS['today'])
    for _ in range(4):
        shell('input', 'swipe', '540', '900', '540', '1900', '250')
    time.sleep(1)


def open_swap():
    if not find('#preview_start_button', wait=2):
        need(tap('#today_preview_button', scroll=2, settle=4), 'no Preview on Today')
    need(settle_on('#preview_swap_.*'), 'no swap in Preview')
    boxes = [n for n, _ in seen() if re.search(r'preview_swap_(?!hint)', n.get('resource-id', ''))]
    need(boxes, 'no swap button in Preview')
    tap('#' + boxes[0]['resource-id'].split('/')[-1].split('#')[-1], settle=6)


def preview_swap():
    today()
    need(find('#today_preview_button', wait=60, scroll=2), 'no Preview on Today')
    time.sleep(8)
    shot('today')
    tap('#today_preview_button', settle=4)
    shot('preview')
    open_swap()
    shot('swap-today-only')
    expect('the choice', 'Today only', 'Also update program', r'For this workout only')
    need(press(r'new to you', settle=1), 'nothing to swap to')
    for _ in range(60):
        now = words()
        refused = re.search(r"[^|]*(would|couldn't|doesn't|isn't|can't) [^|]*", now)
        if refused or re.search(r'for this workout only$|for this workout only \|', now):
            break
    if refused:
        print('REFUSED ' + refused.group(0).strip(), flush=True)
    expect('the swap', r'for this workout only$|for this workout only \|')
    shot('preview-swapped')
    expect('Preview names the lift it is in for', r'In for .* this workout')
    need(press(r'^Undo$', settle=1), 'no Undo')
    wait_for('the undo', r' is back')
    # The same for the program.
    open_swap()
    need(press(r'^Also update program$', settle=2), 'no program choice')
    shot('swap-program')
    expect('the program choice', r'rest of (this block|your program)')
    for n in range(4):
        rows = [t for _, t in seen() if re.search(r'new to you|last ', t)]
        need(n < len(rows), 'no lift the program takes')
        press('^' + re.escape(rows[n]) + '$', settle=1)
        done = False
        for _ in range(45):
            now = words()
            done = bool(re.search(r' in your program, week', now))
            if done:
                break
            refused = re.search(r"[^|]*(wouldn't|couldn't|can't) [^|]*", now)
            if refused:
                print('REFUSED ' + refused.group(0).strip(), flush=True)
                time.sleep(4)
                break
            time.sleep(1)
        if done:
            break
        shot(f'swap-program-refused-{n}')
        open_swap()
        press(r'^Also update program$', settle=2)
    shot('program-swapped')
    need(press(r'^Undo$', settle=1), 'no Undo for the program')
    wait_for('the program undo', r' is back')
    shot('program-undone')
    back()


def start():
    """One tap on Start opens the workout, with no list in between."""
    today()
    need(find('#today_start_workout_button', wait=30, scroll=2), 'no Start')
    time.sleep(20)
    adb('logcat', '-c')
    tap('#today_start_workout_button', settle=0)
    need(find('#workout_lineup_button', wait=60), 'the workout did not open')
    print('START ' + ' / '.join(x.split('PursuitEngine', 1)[-1].strip(' :') for x in adb('logcat', '-d').splitlines() if 'workout opened in' in x), flush=True)
    time.sleep(2)
    shot('started')


def week_by_muscle():
    tap(TABS['plan'])
    need(press(r'^Edit$', settle=15), 'no Edit on Plan')
    need(find('#editor_week_muscles', wait=60), 'no week by muscle')
    shot('editor')
    # The first muscle with a lift whose sets can go up.
    for n in range(4):
        at = [x for x, _ in seen() if re.search(r'/?editor_muscle_', x.get('resource-id', ''))]
        need(n < len(at), 'no muscle to change')
        press(at[n]['resource-id'].split('/')[-1] + '$', settle=3)
        shot(f'editor-muscle-{n}')
        if step(r'^One set more of '):
            shot('editor-muscle-changed')
            tap('#muscle_save', scroll=4, settle=0)
            began = time.time()
            while time.time() - began < 90 and (time.time() - began < 3 or 'Checking the program' in words()):
                pass
            print(f'a set change took about {time.time() - began:.0f} s, as the screen shows it')
            time.sleep(3)
            shot('editor-muscle-saved')
            if re.search(r'Change sets', words()) and not re.search(r'Not changed', words()):
                break
        back()
    if find('#term_weekly_range', wait=2):
        tap('#term_weekly_range', settle=2)
        shot('term')
        back()
    back()
    if find('#editor_review', wait=3):
        need(tap('#editor_review', settle=3), 'no Review')
        need(tap('#editor_review_save', scroll=3, settle=1), 'no Save on the review')
        wait_for('the save', r'· saved$')
    back()


def terms():
    tap(TABS['you'])
    need(tap('#you_terms_row', scroll=6, settle=3), 'no Training terms')
    shot('terms')
    expect('the terms', r'Reps in reserve \(RIR\)', 'Working set')
    back()


def copies():
    tap(TABS['you'])
    time.sleep(12)  # still for a while: today's copy is written
    for _ in range(5):
        shell('input', 'swipe', '540', '700', '540', '1900', '250')
    need(tap('#you_settings_icon_button', settle=3), 'no Settings')
    need(find('#settings_copy_day.*', wait=5, scroll=12), 'no copy of today')
    shot('copies')
    need(tap('#settings_copy_day.*', settle=2), 'the copy does not open')
    shot('copy-restore')
    need(press(r'^Restore$', settle=1, last=True), 'no Restore')
    wait_for('the restore', r'Backup restored')
    shot('copy-restored')
    # A restore opens Today; the copy of what was here is in Settings with the rest.
    if not find('#settings_copy_day.*', wait=2):
        tap(TABS['you'])
        for _ in range(5):
            shell('input', 'swipe', '540', '700', '540', '1900', '250')
        need(tap('#you_settings_icon_button', settle=3), 'no Settings after the restore')
        need(find('#settings_copy_.*', wait=5, scroll=12), 'no copies after the restore')
    expect('what was here is kept', 'Before a restore')
    back()


def scrolled(name):
    """A list scrolled part way: what passes under the status bar is no control to press."""
    before = len(problems)
    shot(name)
    del problems[before:]


def glass(mode):
    tap(TABS['today'])
    shell('input', 'swipe', '540', '1700', '540', '900', '400'); time.sleep(2)
    scrolled(f'bar-{mode}')
    today()
    need(tap('#today_preview_button', settle=5), 'no Preview')
    shot(f'sheet-{mode}')
    back()
    tap(TABS['progress'])
    shell('input', 'swipe', '540', '1700', '540', '900', '400'); time.sleep(2)
    scrolled(f'progress-{mode}')


def dark():
    print('BLUR', adb('shell', 'getprop', 'ro.surface_flinger.supports_background_blur').strip(), '|', adb('shell', 'settings', 'get', 'global', 'disable_window_blurs').strip(), flush=True)
    glass('dark')


def light():
    tap(TABS['you'])
    need(tap('#you_settings_icon_button', settle=3), 'no Settings')
    need(press(r'^Light$'), 'no light mode')
    back()
    glass('light')


def frames(label='with blur'):
    """How long frames take while a list scrolls behind the bar."""
    tap(TABS['exercises'])
    shell('dumpsys', 'gfxinfo', APP, 'reset')
    for _ in range(8):
        shell('input', 'swipe', '540', '1700', '540', '700', '300')
    text = shell('dumpsys', 'gfxinfo', APP)
    print(f'FRAMES {label} ' + ' / '.join(x.strip() for x in text.splitlines() if re.search(r'Total frames|Janky frames|percentile', x)), flush=True)


def battery_saver():
    """Android turns blur off in battery saver: the bar and sheets go solid."""
    shell('cmd', 'battery', 'unplug'); shell('settings', 'put', 'global', 'low_power', '1'); time.sleep(3)
    tap(TABS['today'])
    shell('input', 'swipe', '540', '1700', '540', '900', '400'); time.sleep(2)
    scrolled('bar-battery-saver')
    frames('without')
    shell('settings', 'put', 'global', 'low_power', '0'); shell('cmd', 'battery', 'reset')


if __name__ == '__main__':
    wake(); launch()
    for walk in (program, preview_swap, week_by_muscle, terms, copies, dark, light, frames, battery_saver, start):
        part(walk)
    finish()
