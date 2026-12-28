"""Pursuit Iron: walks Edit program on an emulator: what a day trains, the equipment, new
targets, a swap, a drag, the progression sheet and Undo, the message bar in dark and
light, and the icon, with a screenshot per step.

Usage: editor_check.py OUT_DIR
"""
from walk import *


def editor():
    """Plan › Edit, on a new program."""
    tap(TABS['plan'])
    need(press(r'^Edit$', settle=15), 'no Edit on Plan')
    need(find('#editor_day_sum', wait=60), 'the editor did not open')
    shot('editor')
    expect('the page', 'This day trains', r'RIR \d', r'Auto · ')


def here():
    """At the top of the editor, opened again if a step before lost it."""
    if not find('#program_editor', wait=1):
        editor()
    for _ in range(4):
        shell('input', 'swipe', '540', '700', '540', '1900', '250'); time.sleep(1)


def rows(tag):
    """The controls of a kind that are well on the screen, from the top."""
    on = [(int(re.findall(r'\d+', n['bounds'])[1]), int(re.findall(r'\d+', n['bounds'])[3]), n.get('resource-id', '').split('/')[-1]) for n, _ in seen()]
    return ['#' + t for y1, y2, t in sorted(on) if t.startswith(tag) and y1 > 450 and y2 < 2100]


def saved(what, pattern):
    """Waits for the notice a change ends in."""
    end = time.time() + 60
    while time.time() < end:
        if any(re.search(pattern, t) for _, t in seen()):
            return True
    expect(what, pattern)


def save_draft(what='the review'):
    """Edits wait in a draft until Review and Save (build 1176): saves them, so leaving asks nothing."""
    if not find('#editor_review', wait=3):
        return
    need(tap('#editor_review', settle=3), 'no Review')
    need(tap('#editor_review_save', scroll=3, settle=1), 'no Save on the review')
    saved(what, r'· saved$')


def muscles_and_equipment():
    need(tap('#editor_hit_.*', settle=2), 'no muscle to open')
    shot('editor-muscle')
    expect('the lifts behind a number', r'\| \d+ sets? ')
    need(tap('#editor_equipment', scroll=6, settle=2), 'no equipment')
    shot('editor-equipment')
    expect('equipment in groups', 'Free weights')


def targets():
    here()
    need(tap('#editor_more_.*', settle=3), 'no menu on a row')
    shot('editor-menu')
    back()
    # An accessory's own sheet: a main lift's sets are the program's.
    shell('input', 'swipe', '540', '1700', '540', '1100', '400'); time.sleep(1)
    need(tap(rows('editor_lift_')[-1], settle=3), 'no lift to open')
    shot('editor-targets')
    need(press(r'^More Reps in reserve \(RIR\)$', settle=1), 'RIR does not move')
    shot('editor-targets-changed')
    need(tap('Save', settle=1), 'no Save')
    saved('the save', r'updated · week.* · not saved yet')
    need(press(r'^Undo$', settle=1), 'no Undo')
    saved('the undo', r'^Undone$')
    shot('editor-undone')


def done_or_refused(refusals):
    """True once the notice of a swap shows, False once one more row says why not."""
    end = time.time() + 60
    while time.time() < end:
        words = [t for _, t in seen()]
        if any(re.search(r'→ .* · week', t) for t in words):
            return True
        if sum('Not here' in t for t in words) >= refusals:
            return False
    return problems.append('the swap neither saved nor said why') or True


def swap_and_progression():
    here()
    shell('input', 'swipe', '540', '1700', '540', '1100', '400'); time.sleep(1)
    # A lift the gym has no stand-in for says so; the next one down has some.
    for row in reversed(rows('editor_swap_')):
        need(tap(row, settle=12), 'no swap on a row')
        if any(re.search('new to you', t) for _, t in seen()):
            break
        shot('editor-no-swap'); back()
    shot('editor-swap')
    # A lift the week has no room for says why on its row; the next one is tried.
    for refused in range(5):
        need(press(r'new to you', settle=1), 'nothing left to swap to')
        if done_or_refused(refused + 1):
            break
    shot('editor-swapped')
    need(tap('#editor_progression_.*', settle=10), 'no progression on a row')
    shot('editor-progression')
    expect('the progression sheet', 'Progression engine', 'Standard')
    back()


def notice(name, dark):
    """The message a change ends in has the theme's own color, and a swipe puts it away."""
    here()
    x, y = need(settle_on('#drag_.*'), 'no handle')
    shell('input', 'draganddrop', str(x), str(y), str(x), str(y + 420), '1500')
    box, end = None, time.time() + 60
    while not box and time.time() < end:
        began = time.time()  # the last look without the message: it came up after this
        box = next((n['bounds'] for n in nodes() if n.get('resource-id', '').endswith('notice_bar')), None)
    need(box, 'no message')
    x1, y1, x2, y2 = map(int, re.findall(r'\d+', box))
    middle = (y1 + y2) // 2
    # Along its lower edge, under the words.
    points = [(x1 + 60 + (x2 - x1 - 120) * i // 9, y2 - 12) for i in range(10)]
    bar = pixels(points)
    shell('input', 'swipe', str(x1 + 120), str(middle), str(x2 - 60), str(middle), '180'); time.sleep(0.6)
    after = pixels(points)
    took = time.time() - began
    light = sorted((p[0] * 3 + p[1] * 6 + p[2]) / 2550 for p in bar)[5]
    left = sum(a == b for a, b in zip(bar, after)) > 5
    print(f'-- message bar lightness {light:.2f}, {"still there" if left else "gone"} after the swipe, {took:.1f} s in', flush=True)
    if (light < 0.5) != dark:
        problems.append(f'{name}: the message bar is not in the theme')
    if left:
        problems.append(f'{name}: the swipe left the message bar')
    elif took > 9.5:  # it leaves by itself after ten
        problems.append(f'{name}: too slow to tell the swipe from the wait')


def message_bar():
    notice('dark', True)
    save_draft()
    back()
    tap(TABS['you'])
    need(tap('#you_settings_icon_button', settle=3), 'no Settings')
    need(press(r'^Light$'), 'no light mode')
    shot('settings-light')
    back()
    editor()
    notice('light', False)


def icon():
    shell('input', 'keyevent', 'HOME'); time.sleep(2)
    shell('input', 'swipe', '540', '1900', '540', '600', '250'); time.sleep(3)
    shot('icon-in-the-app-list')


def drag():
    here()
    # The first accessory, past the one under it.
    x, y = need(settle_on('#drag_.*'), 'no handle')
    shell('input', 'draganddrop', str(x), str(y), str(x), str(y + 420), '1500')
    saved('the drag', r'moved · week')
    shot('editor-dragged')


if __name__ == '__main__':
    wake(); launch()
    for walk in (program, editor, muscles_and_equipment, targets, swap_and_progression, drag, message_bar, icon):
        part(walk)
    finish()
