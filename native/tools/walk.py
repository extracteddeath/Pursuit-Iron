"""Finding, tapping and checking things on the emulator, for the walks beside it."""
import re, subprocess, sys, time
import xml.etree.ElementTree as ET

APP = 'io.github.extracteddeath.pursuitiron'
TABS = {'today': '#nav_today', 'plan': '#nav_plan', 'progress': '#nav_progress', 'exercises': '#nav_exercises', 'you': '#nav_you'}
out = sys.argv[1]
problems, count = [], 0


def adb(*args, raw=False):
    r = subprocess.run(['adb', *args], capture_output=True, timeout=90)
    return r.stdout if raw else r.stdout.decode(errors='replace')


def nodes():
    for _ in range(6):
        adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml')
        text = adb('exec-out', 'cat', '/sdcard/ui.xml')
        adb('shell', 'rm', '-f', '/sdcard/ui.xml')
        if '<hierarchy' in text:
            return [n.attrib for n in ET.fromstring(text[text.index('<?xml'):] if '<?xml' in text else text).iter('node')]
        time.sleep(2)
    return []


def matches(n, want):
    tag, text = n.get('resource-id', ''), (n.get('text') or n.get('content-desc') or '')
    return re.fullmatch(want[1:], tag.split('/')[-1]) if want.startswith('#') else text.strip() == want


def shot(name):
    global count
    count += 1
    with open(f'{out}/{count:02d}-{name}.png', 'wb') as f:
        f.write(adb('exec-out', 'screencap', '-p', raw=True))
    seen = nodes()
    texts = [t for n in seen if (t := n.get('text') or n.get('content-desc'))]
    # Android's status bar takes taps in its strip: nothing to press may sit there.
    bar = re.search(r'statusBars[^\n]*?frame=\[0,0\]\[\d+,(\d+)\]', adb('shell', 'dumpsys', 'window'))
    height = int(bar.group(1)) if bar else 0
    for n in seen:
        x1, y1, x2, y2 = map(int, re.findall(r'\d+', n['bounds']))
        # A tall sheet's scrim fills the screen; it closes from anywhere above the sheet.
        if n.get('package') == APP and n.get('content-desc') != 'Close sheet' and n.get('clickable') == 'true' and y2 > y1 and (y1 + y2) // 2 < height:
            problems.append(f'{name}: {n.get("resource-id") or n.get("content-desc")} is under the {height}px status bar')
            print(f'!! {problems[-1]}', flush=True)
    if not height:
        print('no status bar height found', flush=True)
    print(f'== {count:02d} {name}: ' + ' | '.join(texts)[:1500], flush=True)


def find(want, wait=20, scroll=0):
    end = time.time() + wait
    while True:
        seen = nodes()
        edges = [tuple(map(int, re.findall(r'\d+', n['bounds']))) for n in seen]
        # While scrolling, a match behind the bottom bar can't be tapped yet.
        low = max((e[3] for e in edges), default=0) * (0.8 if scroll else 1)
        for n, (x1, y1, x2, y2) in zip(seen, edges):
            if matches(n, want) and x2 > x1 and y2 > y1 and (y1 + y2) // 2 <= low:
                return (x1 + x2) // 2, (y1 + y2) // 2
        if scroll:
            adb('shell', 'input', 'swipe', '540', '1700', '540', '900', '300')
            scroll -= 1
            time.sleep(1)
        elif time.time() > end:
            return None


def tap(want, wait=20, scroll=0, settle=2):
    at = find(want, wait, scroll)
    if at is None:
        problems.append(f'not found: {want}')
        if APP not in ''.join(n.get('package', '') for n in nodes()):
            print('DEVICE_CHECK FAILED: left the app', problems, flush=True)
            sys.exit(1)
        print(f'!! not found: {want}', flush=True)
        shot('missing')
        return False
    print(f'-- tap {want} at {at}', flush=True)
    adb('shell', 'input', 'tap', str(at[0]), str(at[1]))
    time.sleep(settle)
    return True


def alive(step):
    if not adb('shell', 'pidof', APP).strip():
        problems.append(f'app not running after: {step}')
        print(f'!! app not running after: {step}', flush=True)
        launch()


def log():
    pid = adb('shell', 'pidof', APP).strip()
    lines = [x for x in adb('logcat', '-d', '-v', 'brief').splitlines() if f'({pid:>5})' in x or 'ANR' in x or 'InputDispatcher' in x]
    print('LOG\n' + '\n'.join(x[:260] for x in lines[-70:]), flush=True)


def scale(n):
    for k in ['window_animation_scale', 'transition_animation_scale', 'animator_duration_scale']:
        adb('shell', 'settings', 'put', 'global', k, str(n))


def launch():
    adb('shell', 'am', 'start', '-W', '-n', f'{APP}/.MainActivity')
    time.sleep(8)


def back():
    adb('shell', 'input', 'keyevent', 'BACK')
    time.sleep(2)



def seen():
    return [(n, (n.get('text') or n.get('content-desc') or '').strip()) for n in nodes()]


class Stop(Exception):
    """A step the rest of its part can't do without."""


def need(done, what):
    if not done:
        raise Stop(what)
    return done


def part(walk):
    """Runs one part. When a step it needs is missing, says so once and goes on with the next."""
    try:
        walk()
    except Stop as e:
        problems.append(f'{walk.__name__} stopped: {e}')
        print(f'!! {problems[-1]}', flush=True)
        shot(f'{walk.__name__}-stopped')
        shell('am', 'force-stop', APP); launch()


def press(pattern, wait=10, settle=3, last=False):
    """Taps the first (or last) thing whose words or id match, in whatever app is in front."""
    end = time.time() + wait
    while time.time() < end:
        for n, text in reversed(seen()) if last else seen():
            if re.search(pattern, text) or re.search(pattern, n.get('resource-id', '')):
                x1, y1, x2, y2 = map(int, re.findall(r'\d+', n['bounds']))
                print(f'-- press {text or n.get("resource-id")}', flush=True)
                adb('shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2))
                time.sleep(settle)
                return True
    return False


def chips():
    """The workout's lifts along the top: (words, x, y) of each on screen."""
    at = []
    for n in nodes():
        if re.search(r', \d+ of \d+ sets$', n.get('content-desc') or ''):
            x1, y1, x2, y2 = map(int, re.findall(r'\d+', n['bounds']))
            at.append((n['content-desc'], (x1 + x2) // 2, (y1 + y2) // 2))
    return at


def chip(want, settle=3):
    """Opens a lift from the top of the workout, by place or by name."""
    # The row follows the current lift, so it starts wherever that is.
    if want == 0 or not any(c[0].split(', ')[0] == want for c in chips()):
        y = next((str(c[2]) for c in chips()), None)
        for _ in range(3 if y else 0):
            adb('shell', 'input', 'swipe', '200', y, '1000', y, '200')
        time.sleep(1)
    row = chips()
    hit = next((c for i, c in enumerate(row) if i == want or c[0].split(', ')[0] == want), None)
    if hit:
        print(f'-- lift {hit[0]}', flush=True)
        adb('shell', 'input', 'tap', str(hit[1]), str(hit[2])); time.sleep(settle)
    return bool(hit)


def open_finish():
    """Finish is in the lineup; the bar has it only once no other lift is left."""
    return tap('Open workout lineup', wait=5, settle=3) and any(tap(t, wait=0, scroll=5, settle=4) for t in ['Finish early'])


def in_app():
    return any(n.get('package') == APP for n in nodes())


def settle_on(tag, tries=16):
    """Scrolls slowly until the control is well above the bottom edge."""
    for _ in range(tries):
        at = find(tag, wait=0)
        if at and at[1] < 1800:
            return at
        adb('shell', 'input', 'swipe', '540', '1500', '540', '1000', '1200'); time.sleep(1)
    problems.append(f'not found: {tag}')
    return None


def shell(*args):
    return adb('shell', *args)


def pixels(points):
    """The screen's red, green and blue at each point."""
    raw = adb('exec-out', 'screencap', raw=True)
    w, h = int.from_bytes(raw[:4], 'little'), int.from_bytes(raw[4:8], 'little')
    head = len(raw) - w * h * 4
    return [tuple(raw[head + (y * w + x) * 4:head + (y * w + x) * 4 + 3]) for x, y in points]


def state(when):
    keep = r'mWakefulness=|mCurrentFocus|mFocusedApp|isKeyguardShowing|mDreamingLockscreen|mStayOn=|screen_off_timeout|mTopResumedActivity|ResumedActivity:'
    text = adb('shell', 'dumpsys', 'power') + adb('shell', 'dumpsys', 'window') + adb('shell', 'dumpsys', 'activity', 'activities')
    print(f'STATE {when}: ' + ' / '.join(dict.fromkeys(x.strip()[:130] for x in text.splitlines() if re.search(keep, x))), flush=True)


def expect(what, *texts):
    seen = ' | '.join((n.get('text') or '') + ' ' + (n.get('content-desc') or '') for n in nodes())
    for t in texts:
        if not re.search(t, seen):
            problems.append(f'{what}: no "{t}"')
            print(f'!! {what}: no "{t}"', flush=True)


def wake():
    state('as booted')
    adb('shell', 'svc', 'power', 'stayon', 'true')
    adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP')
    adb('shell', 'wm', 'dismiss-keyguard')
    time.sleep(3)
    state('woken')


def program():
    """Gets past the welcome and builds the program the builder offers."""
    for _ in range(3):
        tap('#onboarding_continue_button')
    tap('#onboarding_open_builder_button')
    for _ in range(14):
        if find('#floating_start_fab', wait=1) or not tap('#program_builder_(next|save)_button', wait=60, settle=3):
            break
    time.sleep(60)  # the engine builds it
    tap(TABS['plan'])
    if tap('#plan_schedule_card', scroll=6):
        tap('#schedule_any_day', scroll=2, settle=6)
        back()


def finish():
    crash = adb('logcat', '-d', '-b', 'crash')
    if APP in crash:
        problems.append('crash in the log')
        print(crash[:6000])
    print('DEVICE_CHECK', 'FAILED' if problems else 'PASSED', problems)
    sys.exit(1 if problems else 0)
