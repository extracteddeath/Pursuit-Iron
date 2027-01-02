"""Fresh Android emulator only. Exercise the actual Compose screens and persisted engine."""
from walk import *


def use(want, scroll=0):
    need(tap(want, wait=25, scroll=scroll, settle=3), want)


def open_cycle():
    use(TABS['today'])
    use('#no_program_templates', 4)
    use('#sekufit_open')
    need(find('Workout history', wait=6) or find('Back to workout', wait=6) or find('Save SekuFit Advanced', scroll=8), 'cycle screen')


def input_number(label, value):
    need(press(label), label)
    shell('input', 'text', value)
    back()


def run():
    wake()
    launch()
    use('#onboarding_skip_button')
    open_cycle()
    use('Skip maxes · estimate as I train', 8)
    shot('preview')
    use('#sekufit_start', 7)
    shot('logging')
    input_number(r'^Load \(', '40')
    input_number('Reps completed', '10')
    input_number('Actual RIR', '2')
    use('#sekufit_log', 5)
    expect('logged', '1/30 logged')
    shell('am', 'force-stop', APP)
    launch()
    if not find('Workout history', wait=2) and not find('Back to workout', wait=3):
        if find('#sekufit_open', wait=2):
            use('#sekufit_open')
        else:
            open_cycle()
    if find('Back to workout', wait=25):
        use('Back to workout')
    shot('reopened')
    expect('resumed', '1/30 logged', 'Set 2 of 3')
    use('Undo last set', 5)
    expect('undone', '0/30 logged')
    use('Back')
    use('#templates_back_button')
    use('#no_program_build', 5)
    use('#builder_by_hand', 5)
    use('#hand_name')
    shell('input', 'text', 'Guided')
    back()
    use('#hand_guided', 6)
    use('#hand_advanced', 3)
    shot('guided')
    need(press(r'^\+ .+ · .+ × ', wait=25), 'guided suggestion')
    use('Weekly muscle balance', 6)
    shot('balance')
    expect('weekly balance', 'direct', 'assisted')
    use('#hand_save_button')
    need(find(TABS['plan'], wait=60), 'manual save')
    shot('saved')
    expect('saved day duration', r'3 sets · [1-9][0-9]* min')
    alive('guided save')
    use('#plan_program_switcher_card')
    need(press(r'SekuFit Advanced · Resume', wait=30), 'saved cycle in program switcher')
    shot('resumed-from-library')
    use('Peak loads')
    expect('peak during workout', 'Starting weights', 'Squat')
    use('Back to workout')
    expect('program switcher resume', '0/30 logged', 'Set 1 of 3')


part(run)
if problems:
    log()
    sys.exit(str(problems))
print('PASS Android template, first set, cold resume, undo and guided manual save')
