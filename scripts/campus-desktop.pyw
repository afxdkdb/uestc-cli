"""Optional Windows tray companion. Opt-in reminders use Windows per-user encryption."""
import ctypes
import datetime
import hashlib
import math
import queue
import tempfile
import urllib.request
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import threading
import time

import win32api
import win32con as wc
import win32event
import win32gui as gui
from win32com.client import Dispatch

FROZEN = bool(getattr(sys, 'frozen', False))
HOME = Path(os.environ['LOCALAPPDATA']) / 'Programs' / 'UestcCampus' if FROZEN else Path(__file__).resolve().parent
NAME = '成电校园'
PORT = 3721
EVENT = rf'Local\UestcCampusDesktop{PORT}'
WM_ICON = wc.WM_USER + 20
WM_BOOT = wc.WM_USER + 21


def settings():
    if FROZEN:
        runtime = Path(sys._MEIPASS) / 'runtime'
        return None, runtime / 'node.exe', runtime / 'dist/bin/uestc.js', None
    file = HOME / 'desktop.json'
    config = json.loads(file.read_text(encoding='utf-8')) if file.is_file() else {}
    git = Path(shutil.which('git.exe') or 'git')
    root = git.parent.parent
    if root.name.lower() in ('mingw64', 'mingw32'):
        root = root.parent
    bash = Path(config.get('bash') or root / 'bin/bash.exe')
    node = Path(config.get('node') or shutil.which('node.exe') or 'node')
    cli = Path(config.get('cli') or Path(os.environ['APPDATA']) / 'npm/node_modules/uestc-cli/dist/bin/uestc.js')
    drive = Path(os.environ.get('SystemRoot', 'C:/Windows')).parent
    roots = [Path(os.environ.get(env, str(drive / default)))
             for env, default in [('ProgramFiles(x86)', 'Program Files (x86)'), ('ProgramFiles', 'Program Files')]]
    if os.environ.get('LOCALAPPDATA'):
        roots.append(Path(os.environ['LOCALAPPDATA']))
    browsers = [path / relative
                for path in roots
                for relative in ['Microsoft/Edge/Application/msedge.exe', 'Google/Chrome/Application/chrome.exe']]
    for item in (bash, node, cli):
        if not item.is_absolute() or not item.is_file():
            raise RuntimeError('请检查桌面配置中的 Git Bash、Node 和 uestc-cli 路径。')
    return bash, node, cli, next((p for p in browsers if p.is_absolute() and p.is_file()), None)


def startup():
    return Path(Dispatch('WScript.Shell').SpecialFolders('Startup')) / 'UESTC Campus Tray.lnk'


def toggle_startup():
    shell = Dispatch('WScript.Shell')
    link = startup()
    target = Path(sys.executable) if FROZEN else Path(sys.executable).with_name('pythonw.exe')
    arguments = '--run' if FROZEN else '-I "' + str(Path(__file__).resolve()) + '"'
    if link.exists():
        current = shell.CreateShortcut(str(link))
        if Path(current.TargetPath) != target or current.Arguments != arguments:
            raise RuntimeError('启动目录存在同名快捷方式，未更改。')
        link.unlink()
        return
    shortcut = shell.CreateShortcut(str(link))
    shortcut.TargetPath = str(target)
    shortcut.Arguments = arguments
    shortcut.WorkingDirectory = str(HOME)
    shortcut.Description = NAME
    shortcut.Save()



RELEASES = 'https://api.github.com/repos/itknow666/uestc-cli/releases/latest'
ASSETS = 'https://github.com/itknow666/uestc-cli/releases/download/'
BEIJING = datetime.timezone(datetime.timedelta(hours=8))


def version_number(value):
    if not re.fullmatch(r'\d+\.\d+\.\d+', value):
        raise ValueError('invalid release')
    return tuple(map(int, value.split('.')))


def read_release(url, limit):
    req = urllib.request.Request(url, headers={'User-Agent': 'uestc-cli-desktop'})
    with urllib.request.urlopen(req, timeout=20) as response:
        if not response.geturl().startswith('https://'):
            raise ValueError('invalid URL')
        data = response.read(limit + 1)
        if len(data) > limit:
            raise ValueError('download limit')
        return data


def release_info(current):
    data = json.loads(read_release(RELEASES, 1024 * 1024))
    tag = data['tag_name']
    version = tag.removeprefix('v')
    if data.get('prerelease') or data.get('draft') or version_number(version) <= version_number(current):
        return None
    name = f'uestc-cli-{version}.tgz'
    url = ASSETS + tag + '/' + name
    asset = next(item for item in data['assets'] if item['browser_download_url'] == url)
    if not re.fullmatch('sha256:[0-9a-f]{64}', asset.get('digest') or ''):
        raise ValueError('no digest')
    return version, url, asset['digest'][7:], (data.get('body') or '无更新说明')[:1600]


def package_version(folder):
    package = json.loads((folder / 'package.json').read_text('utf-8'))
    if package['name'] != 'uestc-cli':
        raise ValueError('invalid package')
    return package['version']


def run_bash(bash, command, *values):
    return subprocess.run([str(bash), '--noprofile', '--norc', '-c', command, 'campus', *values],
                          cwd=HOME, creationflags=subprocess.CREATE_NO_WINDOW, check=True,
                          stdin=subprocess.DEVNULL, capture_output=True, timeout=75,
                          encoding='utf-8', errors='replace').stdout.strip()


def install_release(info):
    bash, node, cli, _ = settings()
    version, url, digest, _ = info
    folder = cli.parents[2]
    if folder.name != 'uestc-cli' or folder.parent.name != 'node_modules' or folder.resolve() != folder:
        raise ValueError('not a standalone install')
    root = run_bash(bash, 'cygpath -am "$(npm root -g)"')
    if Path(root).resolve() != folder.parent or version_number(version) <= version_number(package_version(folder)):
        raise ValueError('incompatible installation')
    content = read_release(url, 32 * 1024 * 1024)
    if hashlib.sha256(content).hexdigest() != digest:
        raise ValueError('invalid archive')
    workspace = Path(tempfile.mkdtemp(prefix='.campus-update-', dir=folder.parent))
    keep = False
    try:
        archive = workspace / 'release.tgz'
        archive.write_bytes(content)
        run_bash(bash, 'npm install --prefix "$1" --offline --ignore-scripts --no-fund --no-audit --no-save "$2"',
                 workspace.as_posix(), archive.as_posix())
        new = workspace / 'node_modules/uestc-cli'
        if package_version(new) != version:
            raise ValueError('mismatched version')
        manifest = json.loads((new / 'package.json').read_text('utf-8'))
        if manifest.get('dependencies'):
            raise ValueError('requires full install')

        def verify(base):
            output = run_bash(bash, 'exec "$1" "$2" --version', node.as_posix(),
                              (base / 'dist/bin/uestc.js').as_posix())
            if version not in output:
                raise ValueError('verification failed')
            run_bash(bash, 'exec "$1" "$2" ui --help', node.as_posix(), (base / 'dist/bin/uestc.js').as_posix())

        verify(new)
        backup = workspace / 'previous'
        keep = True
        folder.rename(backup)
        try:
            new.rename(folder)
            verify(folder)
        except Exception:
            if folder.exists():
                folder.rename(workspace / 'rejected')
            backup.rename(folder)
            keep = False
            raise
        # Retain the previous version until the new UI has started.
        return workspace
    finally:
        if not keep:
            shutil.rmtree(workspace, ignore_errors=True)


def restore_release(workspace):
    folder = settings_path(workspace)
    folder.rename(workspace / 'rejected')
    (workspace / 'previous').rename(folder)


def settings_path(workspace):
    if not workspace.name.startswith('.campus-update-') or not (workspace / 'previous/package.json').is_file():
        raise ValueError('invalid backup')
    return workspace.parent / 'uestc-cli'


class Agenda:
    def __init__(self, path=None):
        self.health = '登录检查中'
        self.events = []
        self.balance = ''
        self.quiet = ('22:30', '07:30')
        self.seen = set()
        self.path = path
        self.owner = ''
        self.details = self.persist = self.received = False
        self.saved = None
        self.warning = ''

    def forget(self):
        self.saved = None
        if self.path:
            try:
                self.path.unlink(missing_ok=True)
            except OSError:
                self.warning = '未能清除本机提醒副本'

    def save(self):
        if not self.path or not self.persist:
            return
        raw = json.dumps(dict(owner=self.owner, events=self.events, quiet=self.quiet,
                              details=self.details, seen=sorted(self.seen))).encode()
        if raw == self.saved:
            return
        temp = None
        try:
            import win32crypt
            sealed = win32crypt.CryptProtectData(raw, 'Campus reminders', None, None, None, 1)
            with tempfile.NamedTemporaryFile(dir=self.path.parent, delete=False) as f:
                temp = Path(f.name)
                f.write(sealed)
            os.replace(temp, self.path)
            self.saved = raw
            self.warning = ''
        except Exception:
            self.forget()
            self.warning = '提醒未能加密保存，仅本次运行有效'
        finally:
            if temp:
                try:
                    temp.unlink(missing_ok=True)
                except OSError:
                    pass

    def restore(self, owner):
        if not self.path or not self.path.is_file():
            return
        try:
            import win32crypt
            if self.path.stat().st_size > 128 * 1024:
                raise ValueError()
            raw = win32crypt.CryptUnprotectData(self.path.read_bytes(), None, None, None, 1)[1]
            data = json.loads(raw)
            if not owner or data['owner'] != owner:
                self.forget()
                return
            now = time.time()*1000
            data['events'] = [r for r in data['events'] if r[-1] > now]
            self.owner = owner
            self.seen = {tuple(k) for k in data['seen']}
            self.receive(dict(data, balance='', persist=True, health='active'))
        except Exception:
            self.forget()
            self.warning = '无法恢复提醒，请打开控制台同步'

    def receive(self, payload):
        if payload.get('startup') and self.received:
            return
        health = payload.get('health')
        if payload.get('reset') or health in ('expired', 'signed-out'):
            self.__init__(self.path)
            self.received = True
            self.forget()
        if health:
            self.health = {'active': '校园账号已登录', 'expired': '登录已过期，打开控制台扫码',
                           'signed-out': '尚未登录'}.get(health, '登录状态待确认')
        if payload.get('startup') and health == 'active':
            self.restore(payload.get('owner'))
        if 'events' not in payload or health in ('expired', 'signed-out'):
            return
        self.received = True
        if self.owner != payload.get('owner', ''):
            self.seen.clear()
        self.owner = payload.get('owner', '')
        self.details = payload.get('details', True)
        self.persist = bool(self.owner and payload.get('persist') and health == 'active')
        # Legacy senders have four columns. Keep duplicate notices for distinct titles.
        self.events = [r if len(r) == 6 else [*r, r[2], r[1]] for r in payload['events']]
        self.quiet = payload['quiet']
        self.balance = payload['balance']
        self.seen.intersection_update((k, ts, lead, uid) for k, ts, _, lead, uid, _ in self.events)
        if self.persist:
            self.save()
        else:
            self.forget()

    def upcoming(self, now):
        if not self.details:
            return []
        items = {}
        for k, ts, text, _, uid, end in self.events:
            if k in ('上课', '考试') and text and end > now:
                items[k, ts, uid] = (ts, end, k, text)
        return sorted(items.values())

    def labels(self):
        yield self.health
        if self.warning:
            yield self.warning
        now = time.time()*1000
        rows = self.upcoming(now)
        for kind in ('上课', '考试'):
            for ts, _, k, name in rows:
                if kind == k:
                    when = datetime.datetime.fromtimestamp(ts/1000, BEIJING).strftime('%m/%d %H:%M')
                    left = '进行中' if ts <= now else f'还有 {math.ceil((ts-now)/60000)} 分钟'
                    yield f'{kind}  {when}  {name} · {left}'
                    break
        if self.balance and self.details:
            yield '一卡通余额 ¥' + self.balance + ' · 上次刷新'

    def due(self, now):
        clock = datetime.datetime.fromtimestamp(now / 1000, BEIJING).strftime('%H:%M')
        start, end = self.quiet
        if (start <= clock < end) if start <= end else (clock >= start or clock < end):
            return []
        rows = {}
        for kind, ts, text, lead, uid, _ in self.events:
            key = (kind, ts, lead, uid)
            if 0 < ts-now <= lead*60000 and key not in self.seen:
                self.seen.add(key)
                label = text if self.details else ''
                rows[kind, ts, uid] = f'{kind} · {math.ceil((ts-now)/60000)} 分钟后 {label}'
        if rows:
            self.save()
        return list(rows.values())


def reminder_text(rows):
    for count in range(min(len(rows), 5), 0, -1):
        tail = [f'另有 {len(rows)-count} 项，请打开控制台查看'] if count < len(rows) else []
        text = '\n'.join(rows[:count] + tail)
        if len(text.encode('utf-16-le')) <= 490:
            return text
    return f'共 {len(rows)} 项提醒，请打开控制台查看'


class Timetable:
    """Non-blocking window, updated on the tray's message thread."""
    def __init__(self, campus):
        import tkinter as tk
        self.root = tk.Tk()
        self.root.withdraw()
        self.root.title('成电校园 · 桌面课表')
        self.root.configure(bg='#f5f6fe')
        self.root.resizable(False, False)
        self.root.protocol('WM_DELETE_WINDOW', self.root.withdraw)
        self.root.bind('<Escape>', lambda _: self.root.withdraw())
        self.root.bind('<Double-Button-1>', lambda _: campus.command(1))
        self.heading = tk.Label(self.root, bg='#f5f6fe', fg='#242950', font=('Microsoft YaHei UI', 12, 'bold'))
        self.heading.pack(anchor='w', padx=16, pady=12)
        self.content = tk.Frame(self.root, bg='#f5f6fe')
        self.content.pack(fill='x', padx=12)
        tk.Button(self.root, text='打开成电校园', bg='#e9e6ff', fg='#4839b9',
                  relief='flat', command=lambda: campus.command(1)).pack(padx=12, pady=12, fill='x', ipady=5)
        self.previous = None

    def refresh(self, agenda, now):
        import tkinter as tk
        entries = agenda.upcoming(now)
        rows = entries[:4]
        exam = next((r for r in entries if r[2] == '考试'), None)
        if exam and exam not in rows:
            rows[-1] = exam
        current = (int(now//60000), rows, agenda.details)
        if self.previous == current:
            return
        self.previous = current
        self.heading.config(text=datetime.datetime.fromtimestamp(now/1000, BEIJING).strftime('%m 月 %d 日 · 近期课表'))
        for child in self.content.winfo_children():
            child.destroy()
        def row(text, bg):
            tk.Label(self.content, text=text, bg=bg, fg='#222d50', font=('Microsoft YaHei UI', 10),
                     width=34, wraplength=320, padx=12, pady=10, justify='left', anchor='w').pack(fill='x', pady=3)
        for ts, end, kind, text in rows:
            start = datetime.datetime.fromtimestamp(ts/1000, BEIJING).strftime('%m/%d %H:%M')
            stop = datetime.datetime.fromtimestamp(end/1000, BEIJING).strftime('–%H:%M') if end > ts else ''
            mins = math.ceil((ts-now)/60000)
            left = '进行中' if mins <= 0 else f'{mins//60} 时 {mins%60} 分后' if mins >= 60 else f'{mins} 分后'
            color = '#ddf7ec' if mins <= 0 else '#fff2ce' if kind == '考试' else '#e2f1ff'
            row(f'{kind} · {start}{stop} · {left}\n{text}', color)
        if not rows:
            row('最近同步的课表中暂无待上课程或考试' if agenda.details else
                '打开控制台，在偏好中开启托盘详情。\n隐私模式下不显示课程和考试。', '#ffffff')



def verify_bundle():
    # Verify the frozen GUI resources as well as Node before replacing an installation.
    import tkinter as tk
    root = tk.Tk()
    try:
        root.withdraw()
        root.update_idletasks()
    finally:
        root.destroy()
    _, node, cli, _ = settings()
    expected = package_version(cli.parents[2])
    probe = subprocess.run([str(node), str(cli), '--version'], timeout=15, check=True,
                           encoding='utf-8', capture_output=True, creationflags=subprocess.CREATE_NO_WINDOW)
    if probe.stdout.strip() != 'uestc-cli ' + expected:
        raise RuntimeError('version mismatch')


def install_bundle():
    """Keep the installed tray separate from the npm and script-based launchers."""
    shell = Dispatch('WScript.Shell')
    target = HOME / 'Campus.exe'
    link = Path(shell.SpecialFolders('Desktop')) / '成电校园（独立版）.lnk'
    if Path(sys.executable).resolve() == target.resolve():
        Campus().run()
        return
    if link.exists() and Path(shell.CreateShortcut(str(link)).TargetPath) != target:
        raise RuntimeError('unmanaged shortcut')
    if target.exists() and not (HOME / 'managed.txt').exists():
        raise RuntimeError('unmanaged installation')
    prompt = '安装成电校园到当前用户并创建桌面快捷方式？\n无需管理员权限。'
    if target.exists():
        prompt = '更新成电校园？\n选择“否”可卸载独立版，保留校园账号与个人数据。'
    action = gui.MessageBox(0, prompt, NAME, wc.MB_YESNOCANCEL | wc.MB_ICONQUESTION)
    if action == wc.IDNO and target.exists():
        if gui.MessageBox(0, '确认卸载独立版？请先退出系统托盘。', NAME, wc.MB_YESNO) == wc.IDYES:
            target.unlink()
            link.unlink(missing_ok=True)
            if startup().exists() and Path(shell.CreateShortcut(str(startup())).TargetPath) == target:
                startup().unlink()
            (HOME / 'managed.txt').unlink(missing_ok=True)
        return
    if action != wc.IDYES:
        return
    verify_bundle()
    HOME.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=HOME,delete=False) as f:
        temp = Path(f.name)
    try:
        shutil.copyfile(sys.executable, temp)
        os.replace(temp, target)
    finally:
        temp.unlink(missing_ok=True)
    (HOME / 'managed.txt').write_text('uestc-cli',encoding='ascii')
    shortcut = shell.CreateShortcut(str(link))
    shortcut.TargetPath = str(target)
    shortcut.Arguments = '--run'
    shortcut.WorkingDirectory = str(HOME)
    shortcut.Description = NAME
    shortcut.Save()
    gui.MessageBox(0, '已安装。双击桌面的“成电校园（独立版）”打开。', NAME, wc.MB_OK)


def persist_option(file, value):
    temp = file.with_suffix('.new')
    temp.write_text(value,encoding='ascii')
    os.replace(temp,file)


def record_update(status):
    try:
        entry = datetime.datetime.now(BEIJING).strftime('%Y-%m-%d %H:%M') + ' ' + status
        log = HOME / 'update-history.log'
        history = log.read_text(encoding='utf-8').splitlines() if log.exists() else []
        log.write_text('\n'.join(history[-29:] + [entry]) + '\n',encoding='utf-8')
    except OSError:
        pass


class Campus:
    def __init__(self):
        self.open = win32event.CreateEvent(None, False, False, EVENT + 'Open')
        self.exists = win32api.GetLastError() == 183
        self.reset = win32event.CreateEvent(None, False, False, EVENT + 'Restart')
        self.shutdown = win32event.CreateEvent(None, False, False, EVENT + 'Exit')
        self.proc = None
        self.link = None
        self.last_open = 0
        self.browser = None
        self.closing = False
        self.messages = queue.Queue()
        self.widget = None
        self.mode = ''
        self.hotkey = False
        selected = HOME / 'active-profile.txt'
        code = selected.read_text('ascii').strip() if selected.exists() else '0'
        self.profile = int(code) if code in ('0','1','2') else 0
        self.sync_label = ''
        self.agenda = Agenda(self.queue_path())
        self.installing = False
        self.checking = False
        self.release = None
        self.previous = None
        self.release_label = '检查更新'
        self.last_check = 0
        self.last_notice = 0

    def queue_path(self):
        return HOME / ('agenda.bin' if not self.profile else f'agenda-{self.profile}.bin')

    def sync_option(self):
        return HOME / f'background-{self.profile}.enabled'

    def show_icon(self):
        path = HOME / 'uestc.ico'
        self.icon = (gui.LoadImage(0, str(path), wc.IMAGE_ICON, 0, 0, wc.LR_LOADFROMFILE | wc.LR_DEFAULTSIZE)
                     if path.exists() else gui.LoadIcon(0, wc.IDI_APPLICATION))
        gui.Shell_NotifyIcon(gui.NIM_ADD, (self.hwnd, 0, gui.NIF_ICON | gui.NIF_MESSAGE | gui.NIF_TIP,
                                         WM_ICON, self.icon, NAME))

    def launch(self):
        bash, node, cli, self.browser = settings()
        self.port = PORT + self.profile + (10 if self.mode == '--demo' else 0)
        args = ['ui', '--no-open', '--port', str(self.port), '--reopen-on-stdin']
        if self.profile:
            args.extend(['--profile', 'campus' + str(self.profile+1)])
        if self.mode:
            args.append(self.mode)
        if FROZEN:
            launch = [str(node),str(cli),*args]
        else:
            launch = [str(bash), '--noprofile', '--norc', '-c', 'exec "$@"',
                      'campus',node.as_posix(),cli.as_posix(),*args]
        self.proc = subprocess.Popen(launch,
            env=dict(os.environ, UESTC_CAMPUS_TRAY='1', UESTC_CAMPUS_TRAY_VERSION='2',
                     UESTC_DESKTOP_SYNC='1' if self.sync_option().is_file() else '0'),
            cwd=str(HOME), creationflags=subprocess.CREATE_NO_WINDOW,
            stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, bufsize=0)
        threading.Thread(target=self.listen, args=(self.proc,), daemon=True).start()

    def listen(self, proc):
        pattern = rb'http://127\.0\.0\.1:' + str(self.port).encode('ascii') + rb'/\?token=[0-9a-f]{48}$'
        for data in proc.stderr:
            if proc is not self.proc:
                break
            if data.startswith(b'[campus-tray]'):
                try:
                    self.messages.put(('event', (proc, json.loads(data[len(b'[campus-tray]'):]))))
                except (ValueError, UnicodeError):
                    pass
                continue
            match = re.search(pattern, data.rstrip())
            if match:
                self.link = match.group().decode('ascii')
                gui.PostMessage(self.hwnd, WM_BOOT, 0, 0)

    def stop(self):
        proc, self.proc = self.proc, None
        self.link = None
        self.agenda = Agenda(self.queue_path())
        if proc:
            if proc.stdin:
                proc.stdin.close()
            try:
                proc.wait(8)
            except subprocess.TimeoutExpired:
                proc.terminate()
                proc.wait(4)

    def check_release(self, show=False):
        if self.checking or self.installing:
            return
        self.checking = True
        self.last_check = time.monotonic()
        self.release_label = '正在检查更新…'

        def lookup():
            try:
                current = package_version(settings()[2].parents[2])
                info = release_info(current)
                label = '更新到 ' + info[0] if info else '已是最新正式版或更高 · 点击复查'
                self.messages.put(('release', (label, info, show)))
            except Exception:
                self.messages.put(('release', ('暂时无法检查更新 · 点击重试', None, show)))
        threading.Thread(target=lookup, daemon=True).start()

    def update(self):
        if FROZEN and self.release:
            os.startfile('https://github.com/itknow666/uestc-cli/releases/latest')
            return
        if not self.release:
            self.check_release(True)
            return
        info = self.release
        if gui.MessageBox(self.hwnd, '更新到 ' + info[0] + ' 并重新启动？请先保存网页内容。\n\n' + info[3],
                          NAME, wc.MB_YESNO | wc.MB_ICONQUESTION) != wc.IDYES:
            return
        self.installing = True
        self.stop()

        def work():
            try:
                self.messages.put(('start', install_release(info)))
            except Exception:
                self.messages.put(('start', None))
        threading.Thread(target=work, daemon=True).start()

    def finish_update(self, success):
        workspace, self.previous = self.previous, None
        if not success:
            self.stop()
            if workspace:
                restore_release(workspace)
            self.launch()
        else:
            self.release = None
            self.release_label = '检查更新'
        record_update('更新成功' if success else '已回退至原版本')
        self.installing = False
        if workspace:
            shutil.rmtree(workspace, ignore_errors=True)
        gui.MessageBox(self.hwnd, '更新成功' if success else '更新未完成，已恢复原版本。', NAME, wc.MB_OK)

    def tick(self):
        while not self.messages.empty():
            key, data = self.messages.get()
            if key == 'event':
                if data[0] is self.proc:
                    payload = data[1]
                    self.agenda.receive(payload)
                    if 'synced' in payload:
                        self.sync_label = '已同步课表与考试' if payload['synced'] else '教务同步不完整，请在控制台核对'
                    if payload.get('change') in ('成绩', '通知'):
                        start, end = self.agenda.quiet
                        now = datetime.datetime.now(BEIJING).strftime('%H:%M')
                        silent = start <= now < end if start <= end else now >= start or now < end
                        if not silent:
                            msg = f"{payload['count']} 条{payload['change']}更新，请打开控制台查看"
                            gui.Shell_NotifyIcon(gui.NIM_MODIFY, (self.hwnd, 0, gui.NIF_INFO, WM_ICON, self.icon, NAME, msg, 10000, NAME, 1))
            elif key == 'release':
                self.checking = False
                self.release_label, self.release, show = data
                if show:
                    if self.release:
                        self.update()
                    else:
                        gui.MessageBox(self.hwnd, self.release_label, NAME, wc.MB_OK)
            elif key == 'start':
                self.previous = data
                if data:
                    self.deadline = time.monotonic() + 35
                    try:
                        self.launch()
                    except Exception:
                        self.finish_update(False)
                else:
                    self.finish_update(False)
        if self.installing:
            if self.previous and (not self.proc or self.proc.poll() is not None or time.monotonic() > self.deadline):
                self.finish_update(False)
            return
        if self.widget:
            self.widget.refresh(self.agenda, time.time()*1000)
            self.widget.root.update()
        if not self.mode and (not self.last_check or time.monotonic() - self.last_check > 86400):
            self.check_release()
        if time.monotonic() - self.last_notice > 10:
            self.last_notice = time.monotonic()
            due = self.agenda.due(time.time() * 1000)
            if due:
                gui.Shell_NotifyIcon(gui.NIM_MODIFY, (self.hwnd, 0, gui.NIF_INFO, WM_ICON, self.icon,
                                                     NAME, reminder_text(due), 10000, NAME, 1))
        for event, cmd in [(self.open, 1), (self.reset, 3), (self.shutdown, 4)]:
            if win32event.WaitForSingleObject(event, 0) == win32event.WAIT_OBJECT_0:
                self.command(cmd)
                return
        if self.proc and self.proc.poll() is not None:
            gui.MessageBox(self.hwnd, f'控制台未能启动或已退出。请检查端口 {self.port} 是否被占用。', NAME, wc.MB_ICONERROR)
            self.command(4)

    def command(self, cmd):
        if self.installing:
            return
        if cmd == 5:
            self.update()
            return
        if cmd == 1 and self.proc and self.proc.poll() is None:
            if time.monotonic() - self.last_open > 1:
                self.proc.stdin.write(b'open\n')
                self.last_open = time.monotonic()
        elif cmd in (7,8,9,10,11,12):
            if cmd == 12:
                option = self.sync_option()
                if option.is_file():
                    option.unlink()
                else:
                    if gui.MessageBox(self.hwnd, '启用后，托盘启动时自动同步课表和考表，运行中每 30 分钟检查成绩和校园通知。此设置仅对当前账号配置生效。', NAME, wc.MB_YESNO) != wc.IDYES:
                        return
                    persist_option(option, '1')
            self.stop()
            self.sync_label = ''
            if cmd in (7,8,9):
                self.profile = cmd-7
                persist_option(HOME / 'active-profile.txt', str(self.profile))
            self.mode = {10:'--offline',11:'--demo'}.get(cmd, '')
            self.agenda = Agenda(self.queue_path())
            self.launch()
        elif cmd == 13:
            history = HOME / 'update-history.log'
            gui.MessageBox(self.hwnd, history.read_text('utf-8') if history.exists() else '暂无本地更新记录', NAME, wc.MB_OK)
        elif cmd == 14:
            if not self.widget:
                self.command(6)
            if self.widget:
                root = self.widget.root
                root.deiconify()
                root.attributes('-topmost', not root.attributes('-topmost'))
        elif cmd == 6:
            if self.widget is None:
                self.widget = Timetable(self)
            if self.widget.root.state() == 'normal':
                self.widget.root.withdraw()
            else:
                self.widget.refresh(self.agenda, time.time()*1000)
                self.widget.root.deiconify()
                self.widget.root.lift()
        elif cmd == 2:
            toggle_startup()
        elif cmd == 3:
            self.stop()
            self.launch()
        elif cmd == 4:
            self.closing = True
            gui.DestroyWindow(self.hwnd)

    def tray(self, hwnd, msg, wparam, lparam):
        if lparam == wc.WM_LBUTTONDBLCLK:
            self.command(1)
        if lparam == wc.WM_RBUTTONUP:
            menu = gui.CreatePopupMenu()
            try:
                if self.sync_label:
                    gui.AppendMenu(menu,wc.MF_STRING | wc.MF_GRAYED,0,self.sync_label)
                if self.mode:
                    gui.AppendMenu(menu,wc.MF_STRING | wc.MF_GRAYED,0,'演示模式' if self.mode=='--demo' else '离线模式')
                for line in ([] if self.mode else self.agenda.labels()):
                    gui.AppendMenu(menu, wc.MF_STRING | wc.MF_GRAYED, 0, line)
                gui.AppendMenu(menu, wc.MF_SEPARATOR, 0, '')
                for key, text in enumerate(['打开成电校园', '开机自动启动', '重新启动控制台', '退出', '正在更新…' if self.installing else self.release_label, '桌面课表'], 1):
                    checked = key == 2 and startup().exists() or key == 6 and self.widget and self.widget.root.state() == 'normal'
                    flag = wc.MF_CHECKED if checked else 0
                    gui.AppendMenu(menu, wc.MF_STRING | flag, key, text)
                gui.AppendMenu(menu,wc.MF_SEPARATOR,0,'')
                options = ['主账号','账号 2','账号 3','离线查看','演示模式','启动同步与后台检查','更新与回退记录','课表和考试倒计时置顶']
                for code, title in enumerate(options,7):
                    enabled = ((code==7+self.profile and not self.mode) or
                               (code==10 and self.mode=='--offline') or (code==11 and self.mode=='--demo') or
                               (code==12 and self.sync_option().is_file()) or
                               (code==14 and self.widget and self.widget.root.attributes('-topmost')))
                    gui.AppendMenu(menu,wc.MF_STRING | (wc.MF_CHECKED if enabled else 0),code,title)
                x, y = gui.GetCursorPos()
                gui.SetForegroundWindow(hwnd)
                cmd = gui.TrackPopupMenu(menu, wc.TPM_RETURNCMD | wc.TPM_RIGHTBUTTON, x, y, 0, hwnd, None)
                if cmd:
                    self.command(cmd)
            finally:
                gui.DestroyMenu(menu)
        return 0

    def on_message(self, hwnd, msg, wparam, lparam):
        try:
            if msg == wc.WM_HOTKEY and wparam == 31:
                self.command(1)
                return 0
            if msg == WM_ICON:
                return self.tray(hwnd, msg, wparam, lparam)
            if msg == WM_BOOT:
                url, self.link = self.link, None
                if url and self.previous:
                    self.finish_update(True)
                if url:
                    self.last_open = time.monotonic()
                    if self.browser:
                        win32api.ShellExecute(0, 'open', str(self.browser), '--app=' + url, str(HOME), wc.SW_SHOWNORMAL)
                    else:
                        os.startfile(url)
            elif msg == self.taskbar:
                self.show_icon()
            elif msg == wc.WM_DESTROY:
                self.closing = True
                gui.PostQuitMessage(0)
            else:
                return gui.DefWindowProc(hwnd, msg, wparam, lparam)
        except Exception as exc:
            gui.MessageBox(hwnd, '操作未完成，请检查本机配置。' + type(exc).__name__, NAME, wc.MB_ICONERROR)
        return 0

    def run(self):
        if self.exists:
            win32event.SetEvent(self.reset if win32api.GetAsyncKeyState(wc.VK_SHIFT) & 0x8000 else self.open)
            return
        self.taskbar = gui.RegisterWindowMessage('TaskbarCreated')
        cls = gui.WNDCLASS()
        cls.hInstance = win32api.GetModuleHandle(None)
        cls.lpszClassName = 'UestcCampusTray'
        cls.lpfnWndProc = self.on_message
        atom = gui.RegisterClass(cls)
        self.hwnd = gui.CreateWindow(atom, NAME, 0, 0, 0, 0, 0, 0, 0, cls.hInstance, None)
        try:
            self.show_icon()
            self.hotkey = ctypes.windll.user32.RegisterHotKey(ctypes.c_void_p(self.hwnd),31,0x4003,ord('U'))
            self.launch()
            while not self.closing and not gui.PumpWaitingMessages():
                self.tick()
                time.sleep(0.15)
        finally:
            if self.hotkey:
                ctypes.windll.user32.UnregisterHotKey(ctypes.c_void_p(self.hwnd),31)
            self.stop()
            if self.widget:
                self.widget.root.destroy()
            gui.Shell_NotifyIcon(gui.NIM_DELETE, (self.hwnd, 0))


if __name__ == '__main__':
    try:
        if FROZEN and '--verify' in sys.argv:
            verify_bundle()
        elif FROZEN and '--run' not in sys.argv:
            install_bundle()
        else:
            Campus().run()
    except Exception as exc:
        if '--verify' in sys.argv:
            sys.exit(1)
        ctypes.windll.user32.MessageBoxW(None, '无法启动校园控制台，请检查配置。' + type(exc).__name__, NAME, 16)
