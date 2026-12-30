"""Throwaway: names, tap sizes and big text on every main screen of the Android app."""
from walk import *

DP = None
found = {}


def look(screen):
    """What a screen reader and a finger would meet here."""
    global DP
    if DP is None:
        DP = int(re.search(r'(\d+)\s*$', adb('shell', 'wm', 'density').strip()).group(1)) / 160
    text = ''
    for _ in range(6):
        adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml')
        text = adb('exec-out', 'cat', '/sdcard/ui.xml')
        if '<hierarchy' in text:
            break
        time.sleep(2)
    root = ET.fromstring(text)
    order = []
    size = [int(x) for x in re.findall(r'\d+', root.find('.//node').attrib['bounds'])] if root.find('.//node') is not None else [0, 0, 1080, 2400]

    def words(n):
        own = (n.attrib.get('content-desc') or n.attrib.get('text') or '').strip()
        return own or ' '.join(filter(None, (words(c) for c in n)))

    def walk_tree(n, inside=False):
        a = n.attrib
        if a.get('package') == APP or n.tag != 'node':
            press_ = a.get('clickable') == 'true' or a.get('checkable') == 'true' or a.get('long-clickable') == 'true'
            if n.tag == 'node':
                x1, y1, x2, y2 = map(int, re.findall(r'\d+', a['bounds']))
                name, tag = words(n), a.get('resource-id', '').split('/')[-1]
                w, h = (x2 - x1) / DP, (y2 - y1) / DP
                edge = y1 <= size[1] + 2 or y2 >= size[3] - 2 or x1 <= 0 or x2 >= size[2]
                if press_ and w > 0 and h > 0:
                    if not name:
                        found.setdefault(('no name', tag or a.get('class'), f'{w:.0f}x{h:.0f}'), []).append(screen)
                    elif not re.search(r'\w', name):
                        found.setdefault(('symbol name', tag, name), []).append(screen)
                    if (w < 47 or h < 47) and not edge:
                        found.setdefault(('small', tag or name[:40], f'{w:.0f}x{h:.0f}'), []).append(screen)
                if (a.get('text') or a.get('content-desc')) and not inside:
                    order.append(('*' if press_ else '') + (a.get('content-desc') or a.get('text'))[:50])
                inside = inside or press_
        for c in n:
            walk_tree(c, inside)
    walk_tree(root)
    print(f'ORDER {screen}: ' + ' | '.join(order)[:2200], flush=True)


def scan(name, scrolls=2):
    shot(name); look(name)
    for i in range(scrolls):
        adb('shell', 'input', 'swipe', '540', '1700', '540', '700', '500'); time.sleep(1.2)
        look(f'{name}+{i + 1}')
    for _ in range(scrolls + 1):
        adb('shell', 'input', 'swipe', '540', '800', '540', '1900', '200')
    time.sleep(1)


adb('shell', 'pm', 'grant', APP, 'android.permission.POST_NOTIFICATIONS')
wake(); launch()


def picked():
    """Which tabs and choices say they are the picked one."""
    adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml')
    root = ET.fromstring(adb('exec-out', 'cat', '/sdcard/ui.xml'))
    return [(n.attrib.get('resource-id', '').split('/')[-1], ' '.join(filter(None, [n.attrib.get('content-desc')] + [c.attrib.get('text') or c.attrib.get('content-desc') for c in n.iter('node')]))[:60]) for n in root.iter('node') if n.attrib.get('selected') == 'true']


for i in range(4):
    tap('#onboarding_continue_button'); print('PICKED setup', i + 2, picked(), flush=True)
    if i == 2:
        break
tap('#onboarding_open_builder_button')
for i in range(14):
    print('PICKED builder', i + 1, picked(), flush=True); look(f'builder-{i + 1}')
    if not tap('#program_builder_(next|save)_button', wait=4, settle=2):
        problems.pop(); break
    if find('#floating_start_fab', wait=1):
        break
time.sleep(45)


def tour(tag, scrolls):
    for t in ['today', 'plan', 'progress', 'exercises', 'you']:
        tap(TABS[t], settle=4); print('PICKED', tag + t, picked(), flush=True); scan(f'{tag}{t}', scrolls)
    tap(TABS['you'])
    if tap('#you_settings_icon_button', settle=4):
        scan(f'{tag}settings', scrolls); back()


tour('', 1)
adb('shell', 'settings', 'put', 'system', 'font_scale', '2.0'); time.sleep(6)
tour('big-', 1)
tap(TABS['plan']); tap('#floating_start_fab', settle=14)
scan('big-logger', 1)
adb('shell', 'settings', 'put', 'system', 'font_scale', '1.0')
print('=== FOUND')
for k, v in sorted(found.items()):
    if float(k[2].split('x')[-1]) >= 47 or k[0] != 'no name':
        print('FOUND', k, sorted(set(v))[:6])
print('WALK', problems)
