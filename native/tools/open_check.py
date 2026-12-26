"""Pursuit Iron: installs aside, does the app file open and stay open? The short walk before a file is handed over.

Usage: open_check.py OUT_DIR
"""
from walk import *

wake()
launch()
shot('first-open')
expect('first open', 'Continue|Skip')
tap('#onboarding_skip_button')
for tab in TABS:
    tap(TABS[tab])
    alive(tab)
    shot(tab)
# Closed fully and opened again: it comes back past setup.
adb('shell', 'am', 'force-stop', APP)
launch()
alive('second open')
if not find(TABS['today'], wait=15):
    problems.append('second open: no bottom bar')
shot('second-open')
finish()
