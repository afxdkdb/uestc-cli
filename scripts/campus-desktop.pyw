"""Optional Windows tray companion. No account data or launch links are written to disk."""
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

HOME = Path(__file__).resolve().parent
NAME = '成电校园'
PORT = 3721
EVENT = rf'Local\UestcCampusDesktop{PORT}'
WM_ICON = wc.WM_USER + 20
WM_BOOT = wc.WM_USER + 21


def settings():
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
    target = Path(sys.executable).with_name('pythonw.exe')
    if link.exists():
        current = shell.CreateShortcut(str(link))
        if Path(current.TargetPath) != target or str(Path(__file__).resolve()) not in current.Arguments:
            raise RuntimeError('启动目录存在同名快捷方式，未更改。')
        link.unlink()
        return
    shortcut = shell.CreateShortcut(str(link))
    shortcut.TargetPath = str(target)
    shortcut.Arguments = '-I "' + str(Path(__file__).resolve()) + '"'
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
    def __init__(self):
        self.health = '登录检查中'
        self.events = []
        self.balance = ''
        self.quiet = ('22:30', '07:30')
        self.seen = set()

    def receive(self, payload):
        if payload.get('reset'):
            self.__init__()
        if 'health' in payload:
            self.health = {'active': '校园账号已登录', 'expired': '登录已过期，打开控制台扫码',
                           'signed-out': '尚未登录'}.get(payload['health'], '登录状态待确认')
        if 'events' in payload:
            self.events = payload['events']
            self.quiet = payload['quiet']
            self.balance = payload['balance']
            self.seen.intersection_update((kind, ts, lead) for kind, ts, _, lead in self.events)

    def labels(self):
        yield self.health
        for kind in ('上课', '考试'):
            upcoming = sorted((ts, name) for k, ts, name, _ in self.events
                              if k == kind and name and ts > time.time() * 1000)
            if upcoming:
                ts, name = upcoming[0]
                when = datetime.datetime.fromtimestamp(ts/1000, BEIJING).strftime('%m/%d %H:%M')
                yield f'{kind}  {when}  {name}'
        if self.balance:
            yield '一卡通余额 ¥' + self.balance + ' · 上次刷新'

    def due(self, now):
        clock = datetime.datetime.fromtimestamp(now / 1000, BEIJING).strftime('%H:%M')
        start, end = self.quiet
        if (start <= clock < end) if start <= end else (clock >= start or clock < end):
            return []
        rows = {}
        for kind, ts, text, lead in self.events:
            key = (kind, ts, lead)
            if 0 < ts-now <= lead*60000 and key not in self.seen:
                self.seen.add(key)
                rows[(kind, ts, text)] = f'{kind} · {math.ceil((ts-now)/60000)} 分钟后 {text}'
        return list(rows.values())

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
        self.agenda = Agenda()
        self.installing = False
        self.checking = False
        self.release = None
        self.previous = None
        self.release_label = '检查更新'
        self.last_check = 0
        self.last_notice = 0

    def show_icon(self):
        path = HOME / 'uestc.ico'
        self.icon = (gui.LoadImage(0, str(path), wc.IMAGE_ICON, 0, 0, wc.LR_LOADFROMFILE | wc.LR_DEFAULTSIZE)
                     if path.exists() else gui.LoadIcon(0, wc.IDI_APPLICATION))
        gui.Shell_NotifyIcon(gui.NIM_ADD, (self.hwnd, 0, gui.NIF_ICON | gui.NIF_MESSAGE | gui.NIF_TIP,
                                         WM_ICON, self.icon, NAME))

    def launch(self):
        bash, node, cli, self.browser = settings()
        self.proc = subprocess.Popen([
            str(bash), '--noprofile', '--norc', '-c',
            'exec "$1" "$2" ui --no-open --port "$3" --reopen-on-stdin',
            'campus', node.as_posix(), cli.as_posix(), str(PORT)],
            env=dict(os.environ, UESTC_CAMPUS_TRAY='1'), cwd=str(HOME), creationflags=subprocess.CREATE_NO_WINDOW,
            stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, bufsize=0)
        threading.Thread(target=self.listen, args=(self.proc,), daemon=True).start()

    def listen(self, proc):
        for data in proc.stderr:
            if proc is not self.proc:
                break
            if data.startswith(b'[campus-tray]'):
                try:
                    self.messages.put(('event', (proc, json.loads(data[len(b'[campus-tray]'):]))))
                except (ValueError, UnicodeError):
                    pass
                continue
            match = re.search(rb'http://127\.0\.0\.1:3721/\?token=[0-9a-f]{48}$', data.rstrip())
            if match:
                self.link = match.group().decode('ascii')
                gui.PostMessage(self.hwnd, WM_BOOT, 0, 0)

    def stop(self):
        proc, self.proc = self.proc, None
        self.link = None
        self.agenda = Agenda()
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
        self.installing = False
        if workspace:
            shutil.rmtree(workspace, ignore_errors=True)
        gui.MessageBox(self.hwnd, '更新成功' if success else '更新未完成，已恢复原版本。', NAME, wc.MB_OK)

    def tick(self):
        while not self.messages.empty():
            key, data = self.messages.get()
            if key == 'event':
                if data[0] is self.proc:
                    self.agenda.receive(data[1])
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
        if not self.last_check or time.monotonic() - self.last_check > 86400:
            self.check_release()
        if time.monotonic() - self.last_notice > 10:
            self.last_notice = time.monotonic()
            due = self.agenda.due(time.time() * 1000)
            if due:
                gui.Shell_NotifyIcon(gui.NIM_MODIFY, (self.hwnd, 0, gui.NIF_INFO, WM_ICON, self.icon,
                                                     NAME, '\n'.join(due)[:245], 10000, NAME, 1))
        for event, cmd in [(self.open, 1), (self.reset, 3), (self.shutdown, 4)]:
            if win32event.WaitForSingleObject(event, 0) == win32event.WAIT_OBJECT_0:
                self.command(cmd)
                return
        if self.proc and self.proc.poll() is not None:
            gui.MessageBox(self.hwnd, '控制台未能启动或已退出。请检查端口 3721 是否被占用。', NAME, wc.MB_ICONERROR)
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
                for line in self.agenda.labels():
                    gui.AppendMenu(menu, wc.MF_STRING | wc.MF_GRAYED, 0, line)
                gui.AppendMenu(menu, wc.MF_SEPARATOR, 0, '')
                for key, text in enumerate(['打开成电校园', '开机自动启动', '重新启动控制台', '退出', '正在更新…' if self.installing else self.release_label], 1):
                    flag = wc.MF_CHECKED if key == 2 and startup().exists() else 0
                    gui.AppendMenu(menu, wc.MF_STRING | flag, key, text)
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
            self.launch()
            while not self.closing and not gui.PumpWaitingMessages():
                self.tick()
                time.sleep(0.15)
        finally:
            self.stop()
            gui.Shell_NotifyIcon(gui.NIM_DELETE, (self.hwnd, 0))


if __name__ == '__main__':
    try:
        Campus().run()
    except Exception as exc:
        ctypes.windll.user32.MessageBoxW(None, '无法启动校园控制台，请检查配置。' + type(exc).__name__, NAME, 16)
