"""Pursuit Iron: walks Edit program on an emulator: what a day trains, the equipment, new
targets, a swap, a drag, the progression sheet and Undo, with a screenshot per step.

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


def muscles_and_equipment():
    need(tap('#editor_hit_.*', settle=2), 'no muscle to open')
    shot('editor-muscle')
    expect('the lifts behind a number', r'^\d+ sets?$')
    need(tap('#editor_equipment', scroll=6, settle=2), 'no equipment')
    shot('editor-equipment')
    expect('equipment in groups', 'Free weights')
    for _ in range(4):
        shell('input', 'swipe', '540', '700', '540', '1900', '250'); time.sleep(1)


def targets():
    need(tap('#editor_more_.*', settle=3), 'no menu on a row')
    shot('editor-menu')
    back()
    # An accessory's own sheet: the second row at least, since a main lift's sets are the program's.
    rows = [n.get('resource-id').split('/')[-1] for n, _ in seen() if 'editor_lift_' in n.get('resource-id', '')]
    need(rows and tap('#' + rows[-1], settle=3), 'no lift to open')
    shot('editor-targets')
    need(press(r'^More Reps in reserve \(RIR\)$', settle=1), 'RIR does not move')
    need(settle_on('Save'), 'no Save')
    shot('editor-targets-changed')
    tap('Save', settle=25)
    shot('editor-saved')
    expect('the save', r'updated · week')
    need(press(r'^Undo$', settle=20), 'no Undo')
    shot('editor-undone')


def swap_and_progression():
    need(tap('#editor_swap_.*', settle=12), 'no swap on a row')
    shot('editor-swap')
    expect('swap choices', r'new to you|last ')
    back()
    need(tap('#editor_progression_.*', settle=10), 'no progression on a row')
    shot('editor-progression')
    expect('the progression sheet', 'Progression engine', 'Standard')
    back()


def drag():
    # The first accessory, past the one under it.
    x, y = need(settle_on('#drag_.*'), 'no handle')
    shell('input', 'draganddrop', str(x), str(y), str(x), str(y + 420), '1500'); time.sleep(1)
    shot('editor-drag')
    time.sleep(20)
    shot('editor-dragged')
    expect('the drag', r'moved · week')


if __name__ == '__main__':
    wake(); launch()
    for walk in (program, editor, muscles_and_equipment, targets, swap_and_progression, drag):
        part(walk)
    finish()
