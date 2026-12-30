"""Pursuit Iron on a phone whose WebView is too old to run the training engine (the workflow's android option, 28).

The app has to open, say what is wrong and how to fix it, and stay usable.
Usage: old_webview_check.py OUT_DIR
"""
from walk import *

CARD = '#engine_problem'
wake()
launch()
shot('onboarding')
expect('setup says the WebView is too old', 'Update Android System WebView')
tap('#onboarding_skip_button', scroll=0)
tap(TABS['today'])
shot('today')
if find(CARD, wait=20) is None:
    problems.append('no warning on Today')
expect('the warning', 'Update Android System WebView', 'Open Play Store', 'Try again', 'Report a problem')
tap('#engine_problem_retry', settle=6)
if find(CARD, wait=5) is None:
    problems.append('the warning went away though nothing changed')
for tab in ['plan', 'progress', 'exercises', 'you']:
    tap(TABS[tab])
    shot(tab)
    alive(tab)
finish()
