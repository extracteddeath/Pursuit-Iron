"""Throwaway: the rows of each sheet, dark and light."""
from walk import *

adb('shell', 'pm', 'grant', APP, 'android.permission.POST_NOTIFICATIONS')
wake(); launch()
tap('#onboarding_palette_amethyst', wait=20, scroll=2)
for i in range(3):
    tap('#onboarding_continue_button')
tap('#onboarding_open_builder_button')
for i in range(14):
    if not tap('#program_builder_(next|save)_button', wait=4, settle=2):
        problems.pop(); break
    if find('#floating_start_fab', wait=1):
        break
time.sleep(40)


def sheets(tag):
    tap(TABS['today'], settle=3)
    if tap('#today_preview_button|#rest_preview_button', wait=4, settle=4):
        shot(tag + 'preview'); back()
    tap(TABS['plan'], settle=3)
    if tap('#plan_program_switcher_card', wait=4, scroll=6, settle=4):
        shot(tag + 'programs'); back()
    if tap('#plan_edit_program_button', wait=4, scroll=4, settle=6):
        shot(tag + 'editor')
        if tap('#editor_more_.*', wait=5, scroll=4, settle=4):
            shot(tag + 'editor-lift'); back()
        back()
    tap(TABS['exercises'], settle=3)
    if press(r'^Barbell Bench Press', settle=5):
        shot(tag + 'lift'); back()
    tap(TABS['progress'], settle=3); tap('Body', settle=3)
    if tap('#progress_log_weight_button', wait=4, scroll=2, settle=4):
        shot(tag + 'weight'); back()


sheets('dark-')
tap(TABS['you']); tap('#you_settings_icon_button', settle=4)
press(r'^Light', settle=3); shot('light-settings'); back()
sheets('light-')
tap(TABS['plan']); tap('#floating_start_fab', settle=12)
if tap('Open workout lineup', wait=5, settle=3):
    shot('light-lineup'); back()
print('WALK', problems)
