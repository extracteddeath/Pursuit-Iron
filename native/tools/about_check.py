"""Pursuit Iron: Help and about, and what the app says when the training engine can't start.

For a phone whose WebView is too old, see old_webview_check.py.
Run on the release build too (the workflow's shrunk option): it shows that the
engine, saving and the links work once R8 has shortened the code.
Usage: about_check.py OUT_DIR
"""
from walk import *

FILES = f'/data/data/{APP}/files'
CARD = '#engine_problem'


def settings():
    back(); back()
    if find(TABS['you'], wait=5) is None:
        shell('am', 'force-stop', APP); launch()
    tap(TABS['you'])
    tap('All settings', scroll=6)


def about():
    settings()
    need(tap('#settings_about_row', scroll=25), 'the Help and about row')
    shot('about')
    expect('Help and about', r'Version \d', 'Report a problem', 'Privacy policy', 'Not medical advice', 'not a medical device')
    tap('#about_copy', settle=1)
    shot('about-copied')
    expect('the address is copied', 'Email address copied|pursuitiron@gmail.com')
    # Leaves for an email app, or says there is none.
    for row in ['#about_report', '#about_privacy']:
        tap(row, settle=5)
        shot(row[1:])
        print('FRONT', re.search(r'mCurrentFocus=.*', shell('dumpsys', 'window')), flush=True)
        shell('am', 'start', '-W', '-n', f'{APP}/.MainActivity'); time.sleep(3)
        if find('#about_back_button', wait=5) is None:
            back()
    tap('#about_help', settle=3)
    shot('help')
    back()
    settings(); tap('#settings_about_row', scroll=25)
    back()
    expect('back from Help and about is Settings', 'Settings')


def cleared(when):
    tap('#engine_problem_retry', settle=15)
    shot('engine-back')
    if find(CARD, wait=3) is not None:
        problems.append(f'the warning stayed after {when}')
    expect(f'the program after {when}', 'Preview|Start')


def bad_start():
    shell('am', 'force-stop', APP)
    shell('cp', f'{FILES}/engine-workspace.json', '/data/local/tmp/kept.json')
    shell(f"echo broken > {FILES}/engine-workspace.json")
    launch(); tap(TABS['today'])
    shot('engine-failed')
    failed = find(CARD, wait=20) is not None
    if failed:
        expect('the warning when the engine fails', "Your training plan didn't load", 'Report a problem')
    else:
        problems.append('no warning when the engine fails')
    shell(f'cat /data/local/tmp/kept.json > {FILES}/engine-workspace.json')
    if failed:
        cleared('the saved file came back')


adb('root'); time.sleep(3); adb('wait-for-device')
wake()
launch()
program()
shot('today')
if find(CARD, wait=1) is not None:
    problems.append('the warning shows while the engine runs')
part(about)
part(bad_start)
finish()
