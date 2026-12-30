"""Throwaway: every muscle on each Android screen, a focus on obliques, and a swap on Plan."""
from walk import *

ALL = ['Chest', 'Lats', 'Upper back', 'Lower back', 'Traps', 'Front delts', 'Side delts', 'Rear delts', 'Biceps', 'Brachialis', 'Triceps', 'Forearms', 'Abs',
       'Obliques', 'Serratus', 'Quads', 'Hamstrings', 'Glutes', 'Adductors', 'Abductors', 'Calves', 'Tibialis', 'Neck']


def size(h):
    if h: adb('shell', 'wm', 'size', f'1080x{h}')
    else: adb('shell', 'wm', 'size', 'reset')
    time.sleep(6)


def words():
    return ' | '.join(t for _, t in seen())


def every(what):
    said = words()
    miss = [m for m in ALL if not re.search(r'(^|\| |\b)' + m, said)]
    print(('PASS ' if not miss else 'FAIL ') + what + ' lists all 23, missing ' + ', '.join(miss), flush=True)
    if miss: problems.append(what + ' misses ' + ', '.join(miss))


def build():
    for _ in range(3): tap('#onboarding_continue_button')
    tap('#onboarding_open_builder_button')
    for _ in range(14):
        if re.search(r'Review your plan', words()): break
        if not tap('#program_builder_(next|save)_button', wait=60, settle=3): break
    need(press(r'^Edit Focus', settle=4) or press(r'^Focus', settle=4), 'no Focus step')
    size(4200); shot('builder-focus')
    tags = [n['resource-id'].split('/')[-1] for n, _ in seen() if re.search(r'muscle_obliques_', n.get('resource-id', ''))]
    print('TAGS', tags, flush=True); need(tags, 'no Obliques'); tap('#' + tags[-1], settle=3); shot('builder-focus-picked'); size(0)
    need(press(r'^Back to Review$', settle=4), 'no way back'); time.sleep(45)
    size(7600); time.sleep(5); press(r'2 · Lower', settle=4); shot('builder-review'); every('Builder review')
    print('LOWER DAY', [t for _, t in seen() if re.search(r'hop|runch|wist|lank', t)], flush=True); size(0)
    tap('#program_builder_save_button', wait=60, settle=3); time.sleep(60)
    tap(TABS['plan'])


def plan():
    tap(TABS['plan']); size(5200); shot('plan-focus'); every('Plan')
    press(r'^Lower$', settle=4); shot('plan-lower')
    print('CORE LIFTS ON PLAN', re.findall(r'[^|]*(?:hop|runch|wist|lank|erratus P|aise)[^|]*', words())[:12], flush=True); size(0)


def progress():
    tap(TABS['progress']); tap('Volume', settle=10); size(5200); time.sleep(4); shot('map'); every('Muscle map'); size(0)


def editor():
    tap(TABS['plan']); need(press(r'^Edit$', settle=15), 'no Edit on Plan')
    size(5200); time.sleep(5); shot('editor'); every('Edit program'); size(0); back()


def swap():
    tap(TABS['today'])
    for _ in range(4): shell('input', 'swipe', '540', '900', '540', '1900', '250')
    need(tap('#today_preview_button', scroll=2, settle=4), 'no Preview'); need(settle_on('#preview_swap_.*'), 'no swap')
    boxes = [n for n, _ in seen() if re.search(r'preview_swap_(?!hint)', n.get('resource-id', ''))]
    tap('#' + boxes[0]['resource-id'].split('/')[-1], settle=6)
    rows = [t for _, t in seen() if re.search(r'new to you|last ', t)]; print('ROWS', rows[:3], flush=True)
    need(press(r'new to you', settle=8), 'nothing to swap to'); shot('swapped'); back()
    tap(TABS['plan']); size(4200); shot('plan-swapped'); size(0)
    tap(TABS['today'])
    for _ in range(4): shell('input', 'swipe', '540', '900', '540', '1900', '250')
    need(tap('#today_start_workout_button', scroll=2, settle=12), 'no Start'); shot('workout')
    back(); back()
    if find('#nav_plan', wait=5): tap(TABS['plan']); size(4200); shot('plan-workout-open'); size(0)


wake(); launch(); size(0)
for p in (build, plan, progress): part(p); size(0)
finish()
