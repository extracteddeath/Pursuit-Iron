"""Pursuit Iron: may this app file be handed over? On an emulator:

1. the app file from before (if given) makes a backup, as Haiden would before removing it;
2. the new file installs, opens, and restores that backup into a program that works;
3. the next file, one number up, installs over it and everything is still there;
4. a backup from the new file brings the program back with its edits.

Usage: app_file_check.py OUT_DIR NEW_DIR NEXT_DIR EARLIER_DIR
"""
import glob, hashlib, json, os, tempfile
from walk import *
from editor_check import editor, rows, saved, save_draft

NEW, NEXT, EARLIER = ((glob.glob(f'{d}/*.apk') + [None])[0] for d in sys.argv[2:5])
DATA = f'/data/data/{APP}/files'
CSV = '''"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_lbs","reps","distance_miles","duration_seconds","rpe"
"Push day","3 Nov 2026, 18:02","3 Nov 2026, 19:10","","Bench Press (Barbell)","","",1,"normal",185,8,,,8
"Pull day","5 Nov 2026, 7:30","5 Nov 2026, 8:10","","Pull Up","","",0,"normal",,9,,,
'''


def install(apk, *flags):
    r = subprocess.run(['adb', 'install', *flags, apk], capture_output=True, timeout=300)
    said = (r.stdout + r.stderr).decode(errors='replace').strip()
    print(f'-- install {" ".join(flags)} {os.path.basename(apk)}: {said[-300:]}', flush=True)
    return r.returncode == 0 and 'Success' in said, said


def number():
    text = shell('dumpsys', 'package', APP)
    return re.search(r'versionCode=(\d+)', text).group(1) + ' ' + re.search(r'versionName=(\S+)', text).group(1)


def scan():
    shell('content', 'call', '--uri', 'content://media', '--method', 'scan_volume', '--arg', 'external_primary'); time.sleep(2)


def kept(name):
    text = adb('exec-out', 'cat', f'{DATA}/{name}')
    return json.loads(text) if text.startswith('{') else None


def plans():
    """The engine's programs as saved: each plan's id, revision and a print of its weeks."""
    found = {}

    def look(x):
        if isinstance(x, dict):
            if isinstance(x.get('weeks'), list) and 'id' in x and 'revision' in x:
                found[x['id']] = (x['revision'], hashlib.sha256(json.dumps(x['weeks'], sort_keys=True).encode()).hexdigest()[:12])
            for v in x.values(): look(v)
        elif isinstance(x, list):
            for v in x: look(v)
        elif isinstance(x, str) and x[:1] in '{[' and len(x) > 200:
            try: look(json.loads(x))
            except ValueError: pass
    look(kept('engine-workspace.json'))
    return found


def holding():
    """What has to survive: the programs, the workouts and the engine's plans."""
    shell('am', 'force-stop', APP); time.sleep(2)
    s = kept('pursuit-state.json')['state']
    now = {'programs': [p['id'] for p in s.get('savedPrograms', [])], 'active': s.get('activeProgramId'), 'linked': s.get('enginePlans'),
           'workouts': len(s.get('workoutHistory', [])), 'plans': plans()}
    print('HOLDS', json.dumps(now), flush=True)
    return now


def settings_row(tag):
    tap(TABS['you'])
    need(tap('#you_settings_icon_button', settle=3), 'no Settings')
    # The rows for data are near the end: up fast, then slowly to a place well on the screen.
    for i in range(25):
        at = find(tag, wait=0)
        if at and at[1] < 1900:
            return
        shell('input', 'swipe', '540', '1700', '540', *(['900', '700'] if at or i > 8 else ['500', '200'])); time.sleep(1.5)
    raise Stop(f'no {tag} in Settings')


def pick(name):
    if press(name, wait=6, settle=6):
        return
    need(press(r'^(Show roots|Open navigation drawer)$', wait=4), 'no folders in the picker')
    need(press(r'^Downloads?$', wait=5, last=True), 'no Downloads')
    need(press(name, wait=6, settle=6), 'the file is not in the picker')


def history():
    settings_row('#settings_import_row')
    tap('#settings_import_row', settle=6)
    pick(r'^hevy\.csv$')
    need(tap('Add', wait=8, settle=1), 'no Add')
    saved('the import', 'Added 2 workouts')
    back()


def workout():
    """One set logged and saved, so there is a finished workout to keep."""
    tap(TABS['plan'])
    need(tap('#floating_start_fab', settle=20), 'no Start')
    need(press(r'^Next exercise', settle=4), 'the next lift')
    for _ in range(9):
        need(tap('Increase Weight · lb', wait=5, settle=1), 'no set to log')
    need(tap('#active_set_log_button', wait=5, settle=4), 'no Log button')
    press(r'^Allow$', wait=6); press(r'^Skip$', wait=2)
    need(tap('#workout_finish_early_button', wait=5, settle=4), 'no way to finish')
    need(tap('Save workout', wait=5, settle=20), 'no Save workout')
    need(tap('#recap_done_button', wait=5, scroll=6, settle=6), 'the recap has no Done')


def backup(name):
    """Backs up to a file; its size and what it holds."""
    shell('rm', '-f', '/sdcard/Download/pursuit-iron-backup*'); scan()
    settings_row('#settings_backup_row')
    tap('#settings_backup_row', settle=6)
    need(press(r'^(SAVE|Save)$', wait=8, settle=1, last=True), 'no Save in the picker')
    saved('the backup', r'^Backup saved$')
    shot(name)
    file = shell('ls', '/sdcard/Download/').split()
    file = need([f for f in file if f.startswith('pursuit-iron-backup')], 'no backup file in Downloads')[0]
    body = json.loads(adb('exec-out', 'cat', f'/sdcard/Download/{file}'))
    print(f'BACKUP {file} keys {sorted(body)} engine part {len(body.get("engineWorkspace") or "")} characters', flush=True)
    back(); back()
    return body


def restore(name, workouts):
    settings_row('#settings_restore_row')
    tap('#settings_restore_row', settle=3)
    need(press(r'^Choose file$', settle=6), 'no Choose file')
    pick(r'^pursuit-iron-backup.*json$')
    saved('the restore', rf'^Backup restored · {workouts} workouts?$')
    shot(name)
    time.sleep(75)  # a program the file didn't carry is built again


def works(name):
    """The program is in the engine: Edit program opens on it."""
    shell('am', 'force-stop', APP); launch()
    alive(name)
    editor()
    shot(name)


def edit():
    shell('input', 'swipe', '540', '1700', '540', '1100', '400'); time.sleep(1)
    need(tap(rows('editor_lift_')[-1], settle=3), 'no lift to open')
    need(press(r'^More Reps in reserve \(RIR\)$', settle=1), 'RIR does not move')
    need(tap('Save', settle=1), 'no Save')
    if not any(re.search(r'not saved yet', t) for t in wait_words(r'not saved yet|OK$', 60)):
        dump_engine()
    saved('the edit', r'updated · week.* · not saved yet')
    save_draft('the edit saved')
    shot('edited')


def wait_words(pattern, seconds):
    end = time.time() + seconds
    while time.time() < end:
        words = [t for _, t in seen()]
        if any(re.search(pattern, t) for t in words):
            return words
    return []


def dump_engine():
    """The engine's saved workspace, gzipped, into the log, to trace a refused change."""
    import base64, gzip, textwrap
    raw = subprocess.run(['adb', 'exec-out', 'cat', f'/data/data/{APP}/files/engine-workspace.json'], capture_output=True).stdout
    print(f'ENGINE_DUMP_BEGIN {len(raw)}', flush=True)
    print('\n'.join(textwrap.wrap(base64.b64encode(gzip.compress(raw)).decode(), 1024)), flush=True)
    print('ENGINE_DUMP_END', flush=True)


def same(what, before, after):
    if before != after:
        problems.append(f'{what}: something changed')
        print(f'!! {what}: {before} became {after}', flush=True)
    else:
        print(f'KEPT {what}', flush=True)


def from_before():
    if not EARLIER:
        print('no earlier app file given'); return
    need(install(EARLIER)[0], 'the earlier file does not install')
    print('EARLIER', number()); launch()
    program(); workout(); history()
    earlier_edit()
    kept_before = holding(); progs = plans(); launch()
    backup('earlier-backup')
    over, said = install(NEW, '-r')
    print('OVER_THE_EARLIER_FILE', 'installs' if over else 'refused: ' + (re.findall(r'INSTALL_\w+', said) or [said[-120:]])[0], flush=True)
    if over:
        # Haiden's phone: the new file over the earlier one, with its edited
        # program, keeps it and opens it.
        launch(); alive('the new file over the earlier one')
        now = plans()
        print('PROGRAMS_OVER_THE_EARLIER_FILE', progs, now, flush=True)
        same('the programs from the earlier file, through the install over it', sorted(progs), sorted(now))
        same('everything through the install over the earlier file', kept_before, holding())
        shot('over-the-earlier-file'); works('edited-program-over-the-earlier-file')
        # The editor is a page of its own, with no tabs: back to them first.
        back(); tap(TABS['today']); shot('today-over-the-earlier-file')
    adb('uninstall', APP)


def earlier_edit():
    """One lift's effort changed in the earlier file's editor, as a program on
    Haiden's phone was edited. That file's editor may be older: steps it
    lacks are noted, not failed."""
    before = plans()
    try:
        tap(TABS['plan'])
        need(press(r'^Edit$', settle=15), 'no Edit on Plan')
        need(find('#editor_day_sum', wait=60), 'the editor did not open')
        shell('input', 'swipe', '540', '1700', '540', '1100', '400'); time.sleep(1)
        lifts = rows('editor_lift_')
        need(lifts and find(lifts[-1], wait=5), 'no lift to open')
        tap(lifts[-1], settle=3)
        need(press(r'^More Reps in reserve \(RIR\)$', settle=1), 'RIR does not move')
        need(press(r'^Save$', settle=1), 'no Save')
        wait_words(r'updated|not saved yet|saved$', 60)
        save_draft('the earlier edit saved')
    except Stop as e:
        print(f'EARLIER_EDIT not made: {e}', flush=True)
    shot('earlier-edited')
    after = plans()
    print('EARLIER_EDIT', 'made' if after != before else 'none', flush=True)
    shell('am', 'force-stop', APP)


def new_file():
    need(install(NEW)[0], 'the new file does not install')
    print('NEW', number()); launch()
    shot('first-open')
    if EARLIER:
        tap('#onboarding_skip_button')
        restore('restored-from-before', 1)
        works('program-from-before')
        holding(); launch(); editor()
    else:
        program(); workout(); history(); works('program')
    edit()


def next_file():
    before = holding()
    need(install(NEXT, '-r')[0], 'the next file does not install over this one')
    print('NEXT', number()); launch()
    alive('the update')
    shot('after-update')
    works('program-after-update')
    same('everything through an update', before, holding())
    launch()


def own_backup():
    before = holding(); launch()
    body = backup('own-backup')
    if not body.get('engineWorkspace'):
        problems.append('the backup has no program from the engine')
    shell('pm', 'clear', APP); launch()
    tap('#onboarding_skip_button')
    restore('restored', before['workouts'])
    works('program-restored')
    same('everything through a backup', before, holding())


def tabs():
    launch()
    for tab in TABS:
        tap(TABS[tab]); alive(tab); shot(tab)


wake()
adb('root'); time.sleep(3); adb('wait-for-device')
with tempfile.NamedTemporaryFile('w', suffix='.csv') as f:
    f.write(CSV); f.flush()
    adb('push', f.name, '/sdcard/Download/hevy.csv')
scan()
for step in [from_before, new_file, next_file, own_backup, tabs]:
    part(step)
    if problems:
        break  # each part stands on the one before
finish()
