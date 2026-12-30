"""Pursuit Iron: the workout's one bottom button. It names the next lift in the list with sets left,
through a workout done out of order, with a screenshot per step.

Usage: bar_check.py OUT_DIR
"""
from walk import *
from additions_check import program


def bar():
    said = next((d for d in (n.get('content-desc') or '' for n in nodes()) if re.match(r'Next exercise: |Finish workout$', d)), '')
    print('-- the button:', said, flush=True)
    return said


def names(lift):
    said = bar()
    if said != 'Next exercise: ' + lift:
        problems.append(f'the button says "{said}", not {lift}')
        print('!! ' + problems[-1], flush=True)


def behind(said):
    if not any((n.get('content-desc') or '') == said for n in nodes()):
        problems.append(f'the arrow back does not say "{said}"')
        print('!! ' + problems[-1], flush=True)


def go():
    need(tap('#workout_next_exercise', wait=5, settle=3), 'no button')


def logged():
    return next((t for _, t in seen() if re.match(r'\d+/\d+ sets$', t)), '')


def log_set():
    was = logged()
    need(tap('#active_set_log_button', wait=5, settle=4), 'no Log button')
    if logged() == was:  # no weight yet: the logger asks for one
        for _ in range(9):
            tap('Increase Weight · lb', settle=1)
        need(tap('#active_set_log_button', wait=5, settle=4), 'no Log button')
    press(r'^Allow$', wait=2)
    box = {k: next((list(map(int, re.findall(r'\d+', n['bounds']))) for n in nodes() if (n.get('resource-id') or '').endswith(k)), None)
           for k in ('notice_bar', 'workout_next_exercise')}
    if all(box.values()) and box['notice_bar'][3] > box['workout_next_exercise'][1]:
        problems.append('the message covers the button to the next lift')


def sets(place):
    a, b = re.search(r'(\d+) of (\d+) sets$', chips()[place][0]).groups()
    return int(a), int(b)


def out_of_order():
    tap(TABS['plan'])
    need(tap('#floating_start_fab', settle=20), 'no Start')
    row = [c[0].split(', ')[0] for c in chips()]
    print('-- lifts on screen:', row, flush=True)
    need(len(row) > 1, 'no lifts along the top')
    shot('start')
    names(row[1])
    behind('No previous exercise')
    go()
    behind('Previous exercise: ' + row[0])
    need(tap('#workout_previous_exercise', wait=5, settle=3), 'no arrow back')
    names(row[1])  # on the first lift again
    go()
    log_set()  # the second lift, half done
    shot('half-done')
    if any('Logged' == t for _, t in seen()) and '0 lb' in [t for _, t in seen()]:
        problems.append('a dumbbell row went in at 0 lb')
    third = bar().removeprefix('Next exercise: ')
    need(third and third not in row[:2], 'no third lift')
    need(chip(0), 'the first lift')
    names(row[1])  # half done is not done
    go(); go()     # on to the third
    for _ in range(8):
        if find('#active_set_log_button', wait=1) is None:
            break
        log_set()
    shot('third-finished')
    fourth = bar().removeprefix('Next exercise: ')
    need(fourth not in (third, 'Finish workout'), 'no fourth lift')
    need(chip(row[1]), 'the second lift')
    names(fourth)  # the finished third is passed over
    shot('third-passed-over')
    seen_lifts = [fourth]
    for _ in range(12):
        go()
        said = bar().removeprefix('Next exercise: ')
        if said == row[0]:
            break
        seen_lifts.append(said)
    print('-- in order:', seen_lifts, flush=True)
    if third in seen_lifts:
        problems.append('the finished lift came up again')
    shot('last-lift')
    if not any(c[0].startswith(seen_lifts[-1]) for c in chips()):
        problems.append('the current lift is out of sight at the top')
    names(row[0])  # after the last lift, back to the one never done
    go()
    names(row[1])


def elsewhere():
    """What the old bar held has a place of its own."""
    need(tap('#workout_exercise_title_button', wait=5, settle=5), "the lift's name")
    shot('lift-sheet')
    need(press(r'^Something hurt\?$', wait=5, settle=4), 'no Something hurt?')
    shot('hurt')
    expect('the pain sheet', 'Something hurt', 'Log it')
    back()
    need(tap('Open workout lineup', wait=5, settle=4), 'no lineup')
    shot('lineup')
    expect('the lineup', r'done', r'started', r'up next')
    need(tap('Finish early', wait=0, scroll=5, settle=4), 'no way to finish')
    shot('finish')
    expect('the finish sheet', r'Finish early\?', 'Save workout')
    need(tap('Keep going', wait=5, settle=3), 'no Keep going')
    expect('back in the workout', r'Next exercise: ')


def swap(first, want='#swapper_engine_.*'):
    """Swaps the lift of that name from the lineup, or takes its swap back."""
    need(tap('Open workout lineup', wait=5, settle=4), 'no lineup')
    need(tap('Swap ' + first, wait=5, scroll=4, settle=4), f'no swap for {first}')
    need(find(want, wait=60), f'nothing to do instead of {first}')
    shot('swap-sheet')
    tap(want, wait=5, settle=6)


def lifts():
    """Today's lifts in order, from the lineup: the row along the top shows only some of them."""
    need(tap('Open workout lineup', wait=5, settle=4), 'no lineup')
    names = [d.removeprefix('Swap ') for d in (n.get('content-desc') or '' for n in nodes()) if d.startswith('Swap ')]
    need(tap('Done', wait=5, settle=3), 'no Done')
    print('-- lifts:', names, flush=True)
    return names


def evening():
    """Swaps after sets are logged, a swap of a swap, one taken back, a set unlogged, and the gym changed, all in one workout."""
    need(chip(0), 'the first lift')
    log_set()
    before = lifts()
    first = before[0]  # a main lift with a set done: the sets left are swapped
    swap(first)
    shot('main-lift-swapped')
    after = lifts()
    need(len(after) == len(before) + 1 and after[0] == first, 'the main lift was not swapped')
    log_set()
    swap(after[1])  # a set of it is done, so what is left is swapped again
    twice = lifts()
    need(len(twice) == len(after) + 1, 'the swapped lift was not swapped again')
    shot('swapped-twice')
    swap(twice[2], '#swapper_back')
    need(lifts() == after, 'the swap was not taken back')
    shot('swap-back')
    # Unlogged, the set keeps what it had.
    need(chip(after[1]), 'the swapped lift')
    had = [t for _, t in seen() if re.search(r'\d+ ?(×|x) ?\d+', t)][:1]
    need(tap('#compact_set_check_.*', wait=5, settle=3), 'no set to unlog')
    shot('unlogged')
    print('-- had', had, 'now', [t for _, t in seen() if re.fullmatch(r'[\d.]+', t)][:6], flush=True)
    log_set()
    alive('the evening')


if __name__ == '__main__':
    wake(); launch()
    for walk in (program, out_of_order, elsewhere, evening):
        part(walk)
    finish()
