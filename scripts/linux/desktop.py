"""Linux launcher. No credentials, event or history files are written here."""
import datetime
import html
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.request

BASE = Path(__file__).resolve().parent
RELEASE = 'https://github.com/itknow666/uestc-cli/releases/latest'
BEIJING = datetime.timezone(datetime.timedelta(hours=8))


def version(text):
    match = re.fullmatch(r'v?(\d+)\.(\d+)\.(\d+)', text)
    if not match:
        raise ValueError("Invalid version")
    return tuple(map(int, match.groups()))


def check_update():
    current = json.loads((BASE / 'package.json').read_text(encoding='utf-8'))['version']
    req = urllib.request.Request("https://api.github.com/repos/itknow666/uestc-cli/releases/latest",
                                 headers={"User-Agent": "uestc-campus-linux/" + current})
    with urllib.request.urlopen(req, timeout=10) as response:
        result = json.loads(response.read(128 * 1024))
    tag = result["tag_name"]
    return "发现新版本 " + tag if version(tag) > version(current) else "当前已是最新版 " + current


def bj(ts):
    return datetime.datetime.fromtimestamp(ts / 1000, tz=BEIJING)


def quiet(clock, pair):
    start, end = pair
    return start <= clock < end if start <= end else clock >= start or clock < end


def notify_args(text):
    # No markup is accepted from the campus feed or schedule.
    return ('成电校园', 0, str(BASE / 'assets' / 'uestc-light.png'), '成电校园',
            html.escape(text), [], {}, 8000)


def dbus_notify(bus, glib, gio, text):
    bus.call_sync('org.freedesktop.Notifications', '/org/freedesktop/Notifications',
                  'org.freedesktop.Notifications', 'Notify',
                  glib.Variant('(susssasa{sv}i)', notify_args(text)), glib.VariantType.new('(u)'),
                  gio.DBusCallFlags.NONE, 4500, None)


def tray_summary(data, now):
    if not data or data.get('private') or not data.get('details'):
        return '成电校园'
    events = [row for row in data.get('events', []) if len(row) == 6 and
              row[0] in ('上课', '考试', '日程') and row[5] > now]
    if not events:
        return '成电校园'
    kind, start, title, _, _, end = min(events, key=lambda row: row[1])
    countdown = ('剩 ' + str((end-now+59999)//60000) + ' 分钟' if start <= now else
                 bj(start).strftime('%m-%d %H:%M'))
    return f'{kind} · {countdown} · {title}'[:88]


class Reminders:
    def __init__(self):
        self.owner = None
        self.sent = set()
        self.payload = {}

    def receive(self, data):
        if data.get('reset') or ('owner' in data and data['owner'] != self.owner):
            self.sent.clear()
            self.payload = {}
            self.owner = data.get('owner')
        if data.get('health') in ('signed-out', 'expired'):
            self.payload = {}
        elif 'events' in data and self.owner:
            self.payload = data
            current = {(r[4], r[0], r[1], r[3]) for r in data['events'] if len(r) == 6}
            self.sent.intersection_update(current)
        elif 'tables' in data and self.payload:
            # A changed course or exam must not trigger a stale reminder.
            self.payload['events'] = [r for r in self.payload['events'] if r[0] not in data['tables']]

    def tick(self, now, notify):
        data = self.payload
        if data.get('private'):
            return '隐私模式已开启'
        if not data:
            return '请登录并同步日程'
        upcoming = []
        for row in data['events']:
            if len(row) != 6:
                continue
            kind, start, title, lead, identifier, end = row
            if end <= now:
                continue
            when = bj(start).strftime('%m-%d %H:%M')
            summary = f'{when}  {kind}'
            if data.get('details') and title:
                summary += ' · ' + title
            if kind in ('上课', '考试', '日程') and (start, summary) not in upcoming:
                upcoming.append((start, summary))
            due = start - lead * 60000
            key = (identifier, kind, start, lead)
            if not data.get('enabled') or key in self.sent or not due <= now < due + 90000:
                continue
            if kind != '消息' and (lead <= 0 or now >= start):
                continue
            self.sent.add(key)
            if not quiet(bj(now).strftime('%H:%M'), data['quiet']):
                notify(summary)
        if not data.get('details'):
            return '在偏好中开启托盘详情可预览日程'
        return '\n'.join(item[1] for item in sorted(upcoming)[:6]) or '暂无近期安排'


def desktop():
    try:
        import gi
        gi.require_version('Gtk', '3.0')
        from gi.repository import Gtk, GLib, Gio
        if not Gtk.init_check()[0]:
            return False
    except (ImportError, ValueError, RuntimeError, TypeError):
        return False
    # GtkStatusIcon works on XEmbed desktops. Use a visible window where the
    # desktop does not support a tray, so closing the process is always possible.
    notify_send = shutil.which('notify-send')
    try:
        bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)
    except GLib.Error:
        bus = None
    has_notify = bool(bus or notify_send)
    environment = dict(os.environ, UESTC_CAMPUS_TRAY='1', UESTC_CAMPUS_TRAY_VERSION='2',
                       UESTC_CAMPUS_NOTIFY='1' if has_notify else '0')
    proc = subprocess.Popen([str(BASE / 'node'), 'dist/bin/uestc.js', 'ui', '--port', '0', '--reopen-on-stdin'],
                            cwd=BASE, stdin=subprocess.PIPE, stderr=subprocess.PIPE,
                            stdout=subprocess.DEVNULL, env=environment)
    queue = Reminders()
    window = Gtk.Window(title='成电校园')
    window.set_border_width(16)
    window.set_default_size(370, 210)
    icon = str(BASE / 'assets' / 'uestc-light.png')
    window.set_icon_from_file(icon)
    layout = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=10)
    window.add(layout)
    schedule = Gtk.Label(label='正在启动…')
    schedule.set_line_wrap(True)
    layout.add(schedule)
    status = Gtk.Label(label='提醒使用北京时间' if has_notify else '通知不可用，请安装 notify-send')
    status.set_line_wrap(True)
    layout.add(status)
    menu = Gtk.Menu()
    tray = Gtk.StatusIcon.new_from_file(icon)
    tray.set_title('成电校园')
    tray.set_tooltip_text('成电校园')
    tray.set_visible(True)

    def show(*_):
        window.show_all()
        window.present()

    def launch(*_):
        if proc.poll() is None:
            try:
                proc.stdin.write(b'open\n')
                proc.stdin.flush()
            except OSError:
                status.set_text('服务已停止，请重新打开。')

    def stop(*_):
        Gtk.main_quit()

    def hide(*_):
        if tray.is_embedded():
            window.hide()
        else:
            stop()
        return True

    def check(*_, automatic=False):
        if not update.get_sensitive():
            return
        if not automatic:
            show()
        status.set_text('检查更新中…')
        update.set_sensitive(False)
        update_item.set_sensitive(False)

        def run():
            try:
                message = check_update()
            except (ValueError, TypeError, KeyError, OSError):
                message = '无法检查，请稍后重试。'
            if automatic and message.startswith('发现新版本'):
                GLib.idle_add(notify, message)
            if not automatic or message.startswith('发现新版本'):
                GLib.idle_add(status.set_text, message)
            GLib.idle_add(update.set_sensitive, True)
            GLib.idle_add(update_item.set_sensitive, True)
        threading.Thread(target=run, daemon=True).start()

    def action(title, callback):
        button = Gtk.Button(label=title)
        button.connect('clicked', callback)
        layout.add(button)
        item = Gtk.MenuItem(label=title)
        item.connect('activate', callback)
        menu.append(item)
        return button, item

    action('打开成电校园', launch)
    action('近期安排', show)
    if has_notify:
        action('测试桌面通知', lambda *_: notify('测试成功，桌面提醒使用北京时间。'))
    update, update_item = action('检查更新', check)
    preference = Path(os.environ.get('XDG_CONFIG_HOME') or Path.home()/'.config')/'uestc-campus'/'check-updates'
    periodic = Gtk.CheckButton(label='每日检查 GitHub 正式版')
    periodic.set_active(preference.is_file())
    def toggle_updates(control):
        try:
            if control.get_active():
                preference.parent.mkdir(parents=True, exist_ok=True)
                preference.touch(mode=0o600)
            else:
                preference.unlink(missing_ok=True)
        except OSError:
            status.set_text('无法保存偏好设置。')
    periodic.connect('toggled',toggle_updates)
    layout.add(periodic)
    action('打开正式版下载页', lambda *_: Gtk.show_uri_on_window(window, RELEASE, 0))
    action('退出并停止服务', stop)
    menu.show_all()
    tray.connect('activate', show)
    tray.connect('popup-menu', lambda icon, button, stamp: menu.popup(None, None, None, None, button, stamp))
    window.connect('delete-event', hide)
    tray.connect('notify::embedded', lambda *_: None if tray.is_embedded() else show())
    show()

    def listen():
        # Discard the launch URL and diagnostics. Accept only the fixed display protocol.
        for line in proc.stderr:
            if line.startswith(b'[campus-tray]') and len(line) <= 65536:
                try:
                    payload = json.loads(line[len(b'[campus-tray]'):])
                    if isinstance(payload, dict):
                        GLib.idle_add(receive, payload)
                except (ValueError, UnicodeError):
                    continue
        GLib.idle_add(stop)

    def notify(text):
        def deliver():
            if bus:
                try:
                    dbus_notify(bus, GLib, Gio, text)
                    return
                except (GLib.Error, TypeError, ValueError):
                    pass
            if notify_send:
                try:
                    subprocess.run([notify_send, '--app-name=成电校园', '--', '成电校园',
                                    html.escape(text)], timeout=8, check=True, stderr=subprocess.DEVNULL)
                    return
                except (OSError, subprocess.SubprocessError):
                    pass
            GLib.idle_add(status.set_text, '桌面通知发送失败，请检查桌面通知服务与权限。')
        if has_notify:
            threading.Thread(target=deliver, daemon=True).start()

    def refresh():
        now = int(time.time() * 1000)
        schedule.set_text(queue.tick(now, notify))
        tray.set_tooltip_text(tray_summary(queue.payload, now))
        return True

    def receive(payload):
        queue.receive(payload)
        refresh()

    threading.Thread(target=listen, daemon=True).start()
    GLib.timeout_add_seconds(15, refresh)

    def scheduled_check():
        if periodic.get_active():
            check(automatic=True)
        return True
    scheduled_check()
    GLib.timeout_add_seconds(86400,scheduled_check)
    try:
        Gtk.main()
    finally:
        tray.set_visible(False)
        try:
            proc.stdin.close()
        except OSError:
            pass
        try:
            proc.wait(timeout=4)
        except subprocess.TimeoutExpired:
            proc.terminate()
            try:
                proc.wait(timeout=2)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()
    return True


if __name__ == '__main__':
    if '--check-update' in sys.argv:
        try:
            print(check_update(), RELEASE)
        except (ValueError, TypeError, KeyError, OSError):
            sys.exit('无法检查更新，请稍后重试。')
    elif not desktop():
        print('未找到 Python GTK 3 桌面组件，改用浏览器模式。Ctrl+C 退出。', file=sys.stderr)
        os.execv(str(BASE / 'node'), ['node', 'dist/bin/uestc.js', 'ui', '--port', '0'])
