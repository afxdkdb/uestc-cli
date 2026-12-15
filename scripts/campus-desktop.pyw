"""Optional Windows tray companion. No account data or launch links are written to disk."""
import ctypes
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
            cwd=str(HOME), creationflags=subprocess.CREATE_NO_WINDOW,
            stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, bufsize=0)
        threading.Thread(target=self.listen, args=(self.proc,), daemon=True).start()

    def listen(self, proc):
        for data in proc.stderr:
            if proc is not self.proc:
                break
            match = re.search(rb'http://127\.0\.0\.1:3721/\?token=[0-9a-f]{48}$', data.rstrip())
            if match:
                self.link = match.group().decode('ascii')
                gui.PostMessage(self.hwnd, WM_BOOT, 0, 0)

    def stop(self):
        proc, self.proc = self.proc, None
        self.link = None
        if proc:
            if proc.stdin:
                proc.stdin.close()
            try:
                proc.wait(8)
            except subprocess.TimeoutExpired:
                proc.terminate()
                proc.wait(4)

    def tick(self):
        for event, cmd in [(self.open, 1), (self.reset, 3), (self.shutdown, 4)]:
            if win32event.WaitForSingleObject(event, 0) == win32event.WAIT_OBJECT_0:
                self.command(cmd)
                return
        if self.proc and self.proc.poll() is not None:
            gui.MessageBox(self.hwnd, '控制台未能启动或已退出。请检查端口 3721 是否被占用。', NAME, wc.MB_ICONERROR)
            self.command(4)

    def command(self, cmd):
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
                for key, text in enumerate(['打开成电校园', '开机自动启动', '重新启动控制台', '退出'], 1):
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
