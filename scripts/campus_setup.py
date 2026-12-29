"""Per-user Windows standalone setup. The script/npm launcher never imports this module."""
import argparse
from contextlib import ExitStack
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time
import winreg

from win32com.client import Dispatch

KEY = r'Software\UestcCampus'
DEFAULT = Path(os.environ['LOCALAPPDATA']) / 'Programs' / 'UestcCampus'
MARKER = 'managed.txt'
PORTABLE = 'portable-data.txt'
CUSTOM = 'campus-data-path.txt'
MIB = 1024 ** 2
PROGRAM = 'Campus.exe'
DESKTOP_LINK = '成电校园（独立版）.lnk'
STARTUP_LINK = 'UESTC Campus Tray.lnk'
# Never move unrelated files from an existing directory.
TRAY_FILE = re.compile(r'(?:active-profile\.txt|window\.json|profiles\.json|desktop-key\.bin|'
                       r'update-history\.log|agenda(?:-\d+)?\.bin|identity-\d+\.bin|background-\d+\.enabled)')


def location():
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, KEY) as key:
            value, kind = winreg.QueryValueEx(key, 'InstallDir')
            if kind == winreg.REG_SZ and value:
                return Path(value)
    except FileNotFoundError:
        pass
    return None


def register(folder):
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, KEY) as key:
        if folder:
            winreg.SetValueEx(key, 'InstallDir', 0, winreg.REG_SZ, str(folder))
        else:
            try:
                winreg.DeleteValue(key, 'InstallDir')
            except FileNotFoundError:
                pass


def plain(path):
    # Path.is_symlink alone misses Windows directory junctions.
    if path.is_symlink() or path.is_junction():
        raise RuntimeError('路径含链接或目录联接，请选择普通文件夹。')
    return path


def directory(value):
    raw = str(value).replace(os.sep, '/')
    if not re.match(r'^[a-zA-Z]:/', raw) or re.search(r'[<>:"|?*\x00-\x1f]', raw[2:]):
        raise RuntimeError('请输入本地完整路径，例如 D:/UestcCampus。')
    if len(raw) > 200 or any(part.endswith((' ', '.')) or os.path.isreserved(part)
                             for part in raw[3:].split('/') if part):
        raise RuntimeError('路径过长或包含保留名称、末尾空格或点。')
    path = Path(raw)
    if not path.name:
        raise RuntimeError('请在磁盘中选择子文件夹，不能直接使用盘符根目录。')
    if not Path(path.anchor).is_dir():
        raise RuntimeError('此磁盘不可用，请检查盘符。')
    for item in [*reversed(path.parents), path]:
        if plain(item).exists() and not item.is_dir():
            raise RuntimeError('路径中已有同名文件，请改用其他文件夹。')
    return path


def marked(folder):
    marker = plain(folder / MARKER)
    return marker.is_file() and marker.stat().st_size <= 32 and marker.read_bytes().strip() == b'uestc-cli'


def managed(folder):
    return plain(folder / PROGRAM).is_file() and marked(folder)


def detect():
    for folder in (location(), DEFAULT):
        if folder:
            try:
                if managed(directory(folder)):
                    return folder
            except (OSError, RuntimeError):
                # A disconnected drive or stale registry value cannot authorize replacement.
                continue
    return None


def portable(folder):
    return bool(folder and plain(folder / PORTABLE).is_file())


def shared_folder():
    return Path(os.environ.get('APPDATA') or Path.home() / 'AppData/Roaming') / 'uestc-cli'


def data_path(folder, value):
    path = directory(value) if value else plain(folder / 'data')
    if path != folder / 'data' and (path == folder or path in folder.parents or folder in path.parents):
        raise RuntimeError('独立数据目录请与安装目录分开，或使用默认 data 子目录。')
    shared = shared_folder()
    if path == shared or shared in path.parents or path in shared.parents:
        raise RuntimeError('请选择独立文件夹，不要与命令行配置共用目录。')
    return path


def data_location(folder):
    if not portable(folder):
        return None
    marker = plain(folder / CUSTOM)
    if not marker.exists():
        return plain(folder / 'data')
    if not marker.is_file() or marker.stat().st_size > 1024:
        raise RuntimeError('无法读取独立数据目录。')
    return data_path(folder, marker.read_text('utf-8'))


def data_plan(folder, old, local_data, migrate, custom):
    retained = not old and marked(folder) and portable(folder)
    if (portable(old) or (marked(folder) and portable(folder))) and not local_data:
        raise RuntimeError('升级时请保留独立数据模式。')
    if not local_data:
        if custom:
            raise RuntimeError('自选目录需要启用独立数据模式。')
        return None, None
    previous = data_location(old or folder) if old or retained else None
    if custom is None and previous and previous != (old or folder) / 'data':
        custom = str(previous)
    target = data_path(folder, custom)
    if old and not previous and migrate:
        # Explicit switch to dedicated storage. Do not copy arbitrary CLI files or a custom CLI directory.
        shared = shared_folder()
        if os.environ.get('UESTC_CLI_CONFIG_DIR') and Path(os.environ['UESTC_CLI_CONFIG_DIR']) != shared:
            raise RuntimeError('已设置外部配置目录，请先备份并恢复默认目录后再迁移。')
        if shared.is_dir():
            previous = directory(shared)
    if previous == target and old != folder and old and not migrate:
        raise RuntimeError('两个独立安装不能共用独立数据，请启用迁移或选择新的数据目录。')
    if previous and previous != target:
        if previous in target.parents or target in previous.parents:
            raise RuntimeError('两个数据目录不能互相包含。')
        if old and target != folder / 'data' and (old == target or old in target.parents or target in old.parents):
            raise RuntimeError('请选择原安装目录以外的数据目录。')
    if previous and not previous.is_dir() and previous != (old or folder) / 'data':
        raise RuntimeError('原数据目录不可用，请检查磁盘连接。')
    if previous and old and folder != old and (previous == folder or previous in folder.parents or folder in previous.parents):
        raise RuntimeError('新程序目录不能与原数据目录重叠。')
    if previous != target and target.exists() and any(target.iterdir()):
        raise RuntimeError('请选择空数据目录，避免覆盖历史记录。')
    return previous if migrate and previous != target else None, target


def tree_size(path):
    if not plain(path).exists():
        return 0
    if path.is_dir():
        return sum(tree_size(item) for item in path.iterdir())
    return path.stat().st_size


def migration_files(folder, old, migrate):
    if old and old != folder and migrate:
        return [plain(item) for item in old.iterdir() if TRAY_FILE.fullmatch(item.name)]
    return []


def check_space(source, folder, files, previous, target):
    # The old executable is backed up by same-volume rename.
    program = source.stat().st_size
    settings = sum(tree_size(file) for file in files)
    size = (sum(tree_size(f) for f in profile_files(previous)) if previous == shared_folder()
            else tree_size(previous) if previous else 0)
    needed = {folder.anchor: program + settings + MIB}
    if target:
        needed[target.anchor] = needed.get(target.anchor, 0) + size + MIB
    details = []
    for drive, required in needed.items():
        free = shutil.disk_usage(drive).free
        if free < required:
            raise RuntimeError(f'{drive} 空间不足，需 {required/MIB:.1f} MB，可用 {free/MIB:.1f} MB。')
        details.append(f'{drive[:2]} 需 {required/MIB:.1f} MB，可用 {free/MIB/1024:.1f} GB')
    return f'程序 {program/MIB:.1f} MB · 迁移 {(settings+size)/MIB:.1f} MB\n' + '   '.join(details)


def check_installed(path):
    try:
        subprocess.run([str(path), '--health-check'], cwd=path.parent, check=True, timeout=60,
                       env=dict(os.environ, PYINSTALLER_RESET_ENVIRONMENT='1'),
                       creationflags=subprocess.CREATE_NO_WINDOW)
    except (OSError, subprocess.SubprocessError) as exc:
        raise RuntimeError('新版本的本机启动检查失败，已取消安装。') from exc


def configure_runtime(exe):
    """Bind the tray and its Node children (including logout) to this installation."""
    if exe.name.lower() != PROGRAM.lower() or not managed(directory(exe.parent)):
        raise RuntimeError('请先运行安装程序，再通过桌面快捷方式启动。')
    if portable(exe.parent):
        data = data_location(exe.parent)
        if data != exe.parent / 'data' and not data.is_dir():
            raise RuntimeError('独立数据目录不可用，请检查磁盘连接。')
        os.environ['UESTC_CLI_CONFIG_DIR'] = str(data)
    return exe.parent


def validate(value, old, source):
    folder = directory(value)
    target = plain(folder / PROGRAM)
    if source == target:
        raise RuntimeError('请将安装包放在目标程序之外。')
    if old and folder != old and (folder in old.parents or old in folder.parents):
        raise RuntimeError('新旧程序目录不能互相包含。')
    if folder != old and folder.exists() and any(folder.iterdir()):
        # Uninstall leaves an ownership marker alongside retained user files.
        if target.exists() or not marked(folder):
            raise RuntimeError('请选择空文件夹，避免覆盖已有文件。')
    if old and not managed(directory(old)):
        raise RuntimeError('原安装已变化，请重新打开安装程序。')
    return folder


def check_closed(folder):
    # Windows denies write access to a running executable. Do not rename a live app.
    try:
        with (folder / PROGRAM).open('r+b'):
            pass
    except PermissionError as exc:
        raise RuntimeError('请先退出独立版托盘，并确认程序文件可写。') from exc


def shortcut_targets(shell):
    return (Path(shell.SpecialFolders('Desktop')) / DESKTOP_LINK,
            Path(shell.SpecialFolders('Startup')) / STARTUP_LINK)


def owns_link(shell, link, folder):
    if not folder or not plain(link).is_file():
        return False
    item = shell.CreateShortcut(str(link))
    return Path(item.TargetPath) == folder / PROGRAM and item.Arguments == '--run'


def save_link(shell, link, folder):
    item = shell.CreateShortcut(str(link))
    item.TargetPath = str(folder / PROGRAM)
    item.Arguments = '--run'
    item.WorkingDirectory = str(folder)
    item.Description = '成电校园'
    item.Save()


def copy_data(source, target):
    plain(source)
    if source.is_dir():
        target.mkdir()
        for entry in source.iterdir():
            copy_data(entry, target / entry.name)
    else:
        shutil.copyfile(source, target)


class Changes:
    """Stage beside each destination, and undo replacements if a later step fails."""
    def __init__(self):
        self.changes = []

    def replace(self, dest, new=None):
        original = None
        if plain(dest).exists():
            if not dest.is_file():
                raise RuntimeError('目标被其他目录占用。')
            with tempfile.NamedTemporaryFile(dir=dest.parent, delete=False) as tmp:
                original = Path(tmp.name)
            try:
                dest.replace(original)
            except OSError:
                original.unlink(missing_ok=True)
                raise
        if original:
            # A failed rename must still participate in the common recovery path.
            self.changes.append((dest, original, new))
        if new:
            new.rename(dest)
        if not original:
            self.changes.append((dest, original, new))

    def __enter__(self):
        return self

    def __exit__(self, error, *_):
        failed = 0
        for dest, original, staged in reversed(self.changes):
            if error:
                # A locked shortcut must not prevent restoring the executable.
                for attempt in range(3):
                    try:
                        if original:
                            original.replace(dest)
                        elif staged:
                            dest.rename(staged)
                        else:
                            dest.unlink(missing_ok=True)
                        break
                    except OSError:
                        if attempt == 2:
                            failed += 1
                        else:
                            time.sleep(.15)
            elif original:
                try:
                    original.unlink()
                except OSError:
                    pass
        if failed:
            raise RuntimeError(f'有 {failed} 项未能回退，请关闭占用文件的程序并检查原目录中的备份。')


def install(source, value, old, shortcut, local_data, migrate, progress, custom=None, probe=None):
    folder = validate(value, old, source)
    moving = old and old != folder
    if old:
        check_closed(old)
    previous, data = data_plan(folder, old, local_data, migrate, custom)
    files = migration_files(folder, old, migrate)
    check_space(source, folder, files, previous, data)
    shell = Dispatch('WScript.Shell')
    desktop, startup = shortcut_targets(shell)
    owned = owns_link(shell, desktop, old)
    if shortcut and plain(desktop).exists() and not owned:
        raise RuntimeError('桌面已有其他同名快捷方式，请取消创建或先重命名。')
    autostart = owns_link(shell, startup, old)
    folder.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=folder, prefix='.campus-install-') as temp, ExitStack() as stack, Changes() as tx:
        stage = Path(temp)
        progress('正在复制程序…')
        shutil.copyfile(source, stage / PROGRAM)
        (stage / MARKER).write_text('uestc-cli', encoding='ascii')
        for entry in files:
            if plain(folder / entry.name).exists():
                raise RuntimeError('新目录中已有保留的配置，请选择空文件夹。')
            copy_data(entry, stage / entry.name)
        if data:
            (stage / PORTABLE).write_text('1', encoding='ascii')
            if data != folder / 'data':
                (stage / CUSTOM).write_text(str(data), encoding='utf-8')
            elif (folder / CUSTOM).exists():
                tx.replace(folder / CUSTOM)
            if previous and previous.is_dir():
                progress('正在迁移独立数据，原记录会保留…')
                data.parent.mkdir(parents=True, exist_ok=True)
                scratch = stack.enter_context(tempfile.TemporaryDirectory(dir=data.parent, prefix='.campus-data-'))
                staged = Path(scratch) / 'data'
                if previous == shared_folder():
                    staged.mkdir()
                    for entry in profile_files(previous):
                        destination = staged / entry.relative_to(previous)
                        destination.parent.mkdir(parents=True, exist_ok=True)
                        copy_data(entry, destination)
                else:
                    copy_data(previous, staged)
                if data.exists():
                    if any(data.iterdir()):
                        raise RuntimeError('目标数据目录已被占用。')
                    for item in list(staged.iterdir()):
                        tx.replace(data / item.name, item)
                else:
                    tx.replace(data, staged)
            elif data != folder / 'data':
                data.mkdir(parents=True, exist_ok=True)
        progress('正在备份旧版并替换程序…' if old else '正在写入程序…')
        for item in list(stage.iterdir()):
            tx.replace(folder / item.name, item)
        if probe:
            progress('正在启动隔离控制台并检查运行状态…')
            probe(folder / PROGRAM)
        progress('正在更新快捷方式…')
        if shortcut or owned:
            tx.replace(desktop)
            if shortcut:
                save_link(shell, desktop, folder)
        if moving and autostart:
            tx.replace(startup)
            save_link(shell, startup, folder)
        if moving and migrate:
            tx.replace(old / PROGRAM)
        register(folder)
    return folder


# Purge only known campus files. Never recursively delete a user-selected tree.
PROFILE_FILE = re.compile(r'(?:local\.key|session\.enc\.json|power_history\.json|academic_cache\.enc\.json|'
                          r'(?:watch|vault|history|assistant|workspace|courseLibrary|courseVault|selection|local-plan)-[0-9a-f]{64}\.enc\.json)')


def profile_files(folder):
    if folder and plain(folder).is_dir():
        for item in folder.iterdir():
            if PROFILE_FILE.fullmatch(item.name) and plain(item).is_file():
                yield item
            elif re.fullmatch(r'account-campus\d+', item.name) and plain(item).is_dir():
                yield from profile_files(item)


def uninstall(folder, purge=False):
    if not folder or not managed(directory(folder)):
        raise RuntimeError('未检测到可卸载的独立版。')
    check_closed(folder)
    shell = Dispatch('WScript.Shell')
    with Changes() as tx:
        tx.replace(folder / PROGRAM)
        if purge:
            data = data_location(folder)
            for file in list(profile_files(data)):
                tx.replace(file)
            keep_key = (not data or shared_folder().is_dir()) and plain(folder / 'desktop-key.bin').is_file()
            for entry in list(folder.iterdir()):
                if keep_key and entry.name in ('desktop-key.bin', MARKER):
                    continue  # Allow reinstall to recover the device key used by shared encrypted records.
                if TRAY_FILE.fullmatch(entry.name) or entry.name in (PORTABLE, CUSTOM, MARKER):
                    tx.replace(entry)
        for link in shortcut_targets(shell):
            if owns_link(shell, link, folder):
                tx.replace(link)
        if location() == folder:
            register(None)


def start_program(path, *args):
    # A second PyInstaller one-file process must unpack independently of its parent.
    subprocess.Popen([str(path), *args], cwd=path.parent,
                     env=dict(os.environ, PYINSTALLER_RESET_ENVIRONMENT='1'))


def options(argv):
    parser = argparse.ArgumentParser()
    parser.add_argument('--install-dir')
    parser.add_argument('--data-dir')
    parser.add_argument('--repair', action='store_true')
    parser.add_argument('--silent', action='store_true')
    parser.add_argument('--uninstall', action='store_true')
    parser.add_argument('--no-shortcut', action='store_true')
    parser.add_argument('--no-migrate', action='store_true')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--portable-data', dest='local_data', action='store_true', default=None)
    mode.add_argument('--no-portable-data', dest='local_data', action='store_false')
    return parser.parse_args(argv)


def run_setup(source, version, icon, palette, verify, lookup, argv, crest):
    import win32api
    import win32event
    # Serialize install/relocate/uninstall, including the interactive review step.
    _mutex = win32event.CreateMutex(None, False, r'Local\UestcCampusSetup')
    if win32api.GetLastError() == 183:
        raise RuntimeError('安装向导已打开。')
    args = options(argv)
    old = detect()
    folder = directory(args.install_dir) if args.install_dir is not None else old or DEFAULT
    if args.repair and (not old or folder != old or args.uninstall or args.data_dir):
        raise RuntimeError('修复安装仅适用于已有安装目录，请勿同时迁移或卸载。')
    if args.uninstall:
        if not args.silent:
            from tkinter import messagebox
            if not messagebox.askyesno('卸载成电校园', f'卸载 {folder} 中的程序？\n将保留账号、缓存和个人设置。'):
                return
        uninstall(folder)
        return
    shortcut = not args.no_shortcut
    if old and shortcut:
        shell = Dispatch('WScript.Shell')
        shortcut = owns_link(shell, shortcut_targets(shell)[0], old)
    local_data = args.local_data if args.local_data is not None else portable(old or folder)
    if args.data_dir is not None:
        if not args.data_dir.strip() or args.local_data is False:
            raise RuntimeError('请指定有效的独立数据目录。')
        local_data = True
    if args.silent:
        verify()
        install(source, args.install_dir or folder, old, shortcut, local_data, not args.no_migrate, lambda _: None,
                args.data_dir, check_installed)
        return
    wizard = Wizard(source, version, icon, palette, verify, lookup, old, args.install_dir or folder,
                    shortcut, local_data, not args.no_migrate, crest, check_installed)
    if args.data_dir:
        wizard.custom.set(args.data_dir)
    wizard.root.mainloop()


class Wizard:
    def __init__(self, source, version, icon, palette, verify, lookup, old, folder, shortcut, local_data, migrate, crest, probe=None):
        import tkinter as tk
        from tkinter import ttk
        import queue
        self.source, self.old, self.verify, self.lookup = source, old, verify, lookup
        self.probe = probe
        self.purge = False
        self.events = queue.Queue()
        self.busy = False
        self.checking = False
        self.colors = c = dict(palette, white='#ffffff')
        self.root = root = tk.Tk()
        root.withdraw()
        root.title('成电校园 · 安装向导')
        root.iconbitmap(str(icon))
        root.configure(bg=c['bg'])
        root.resizable(False, False)
        root.protocol('WM_DELETE_WINDOW', self.close)
        root.bind('<Escape>', self.close)
        root.bind('<Return>', lambda _: self.submit() if root.focus_get() == self.entry else None)
        self.path = tk.StringVar(root, str(folder))
        self.shortcut = tk.BooleanVar(root, shortcut)
        self.local_data = tk.BooleanVar(root, local_data)
        self.migrate = tk.BooleanVar(root, migrate)
        saved = data_location(old or Path(folder)) if old or marked(Path(folder)) else None
        self.custom = tk.StringVar(root, str(saved) if saved and saved != Path(old or folder) / 'data' else '')
        self.controls = []

        def label(parent, value, size=10, color='text', bold=False, **kwargs):
            return tk.Label(parent, text=value, font=('Microsoft YaHei UI', size, 'bold' if bold else 'normal'),
                            bg=parent['bg'], fg=c[color], anchor='w', justify='left', **kwargs)

        def button(parent, value, action, base='lilac', ink='purple'):
            hover = {'lilac':'rule', 'action':'active', 'rose':'rule'}[base]
            btn = tk.Button(parent, text=value, command=action, bg=c[base], fg=c[ink], activebackground=c[hover],
                            activeforeground=c[ink], relief='flat', bd=0, cursor='hand2', padx='12p', pady='6p',
                            font=('Microsoft YaHei UI', 10, 'bold'), highlightthickness=1)
            btn.bind('<Enter>', lambda _: btn.configure(bg=c[hover]))
            btn.bind('<Leave>', lambda _: btn.configure(bg=c[base]))
            self.controls.append(btn)
            return btn

        header = tk.Frame(root, bg=c['wash'], padx='19p', pady='14p')
        header.pack(fill='x')
        try:
            self.logo = crest(root, root.winfo_pixels('36p'))
            label(header, '', image=self.logo).pack(side='left', padx=(0, '9p'))
        except (tk.TclError, OSError, ValueError):
            pass
        self.check = button(header, '检查更新', self.check_version, 'action', 'white')
        self.check.pack(side='right')
        label(header, '成电校园', 18, bold=True).pack(anchor='w')
        self.version_label = label(header, f'Windows 独立版   ·   v{version}', 10, 'sub')
        self.version_label.pack(anchor='w', pady=('3p', 0))
        body = tk.Frame(root, bg=c['bg'], padx='19p', pady='14p')
        body.pack(fill='both')
        label(body, '安装位置', 11, bold=True).pack(anchor='w')
        if old:
            label(body, '已安装在 ' + str(old), 9, 'sub', wraplength='335p').pack(anchor='w')
        line = tk.Frame(body, bg=c['bg'])
        line.pack(fill='x', pady=('6p', '5p'))
        button(line, '浏览…', self.browse).pack(side='right', padx=('6p', 0))
        self.entry = tk.Entry(line, textvariable=self.path, width=55, relief='flat', bd=0, highlightthickness=1,
                              highlightbackground=c['rule'], highlightcolor=c['action'], font=('Segoe UI', 11),
                              fg=c['text'], bg=c['soft'], insertbackground=c['text'])
        self.entry.pack(side='left', expand=True, fill='both', ipady='4p')
        self.controls.append(self.entry)
        self.hint = label(body, '', 9, 'sub', wraplength='340p')
        self.hint.pack(anchor='w', pady=(0, '10p'))
        label(body, '安装选项', 11, bold=True).pack(anchor='w', pady=(0, '4p'))

        style = ttk.Style(root)
        style.configure('Campus.TCheckbutton', background=c['bg'], foreground=c['text'],
                        font=('Microsoft YaHei UI', 10), padding=(0, '4p'))
        style.map('Campus.TCheckbutton', background=[('active', c['soft'])],
                  foreground=[('disabled', c['sub']), ('active', c['purple'])])

        def option(text, variable):
            box = ttk.Checkbutton(body, text=text, variable=variable, style='Campus.TCheckbutton', cursor='hand2')
            box.pack(fill='x')
            self.controls.append(box)
            return box
        option('创建桌面快捷方式', self.shortcut)
        self.portable_box = option('独立数据目录（留空使用安装目录下的 data）', self.local_data)
        field = tk.Frame(body, bg=c['bg'])
        field.pack(fill='x', pady='3p')
        self.pick_data = button(field, '选择数据目录', self.browse_data)
        self.pick_data.pack(side='right', padx=(6, 0))
        self.data_entry = tk.Entry(field, textvariable=self.custom, relief='flat', bd=0, highlightthickness=1,
                                   highlightbackground=c['rule'], highlightcolor=c['action'], font=('Segoe UI', 10),
                                   fg=c['text'], bg=c['soft'], insertbackground=c['text'])
        self.data_entry.pack(side='left', expand=True, fill='both', ipady='3p')
        self.controls.append(self.data_entry)
        if old:
            self.move_box = option('换盘时迁移设置和独立数据，移除旧版程序', self.migrate)
        self.detail = label(body, '', 9, 'sub', wraplength='340p')
        self.detail.pack(anchor='w', pady=('5p', '9p'))
        self.progress = ttk.Progressbar(body, mode='indeterminate')
        self.status = label(body, '', 9, 'red', wraplength='340p')
        self.status.pack(anchor='w')
        foot = tk.Frame(root, bg=c['soft'], padx='19p', pady='12p')
        foot.pack(fill='x')
        if old:
            button(foot, '卸载', self.remove, 'rose', 'red').pack(side='left')
        self.apply = button(foot, '', self.submit, 'action', 'white')
        self.apply.pack(side='right')
        button(foot, '取消', self.close).pack(side='right', padx='7p')
        self.path.trace_add('write', self.changed)
        self.local_data.trace_add('write', self.changed)
        self.custom.trace_add('write', self.changed)
        self.migrate.trace_add('write', self.changed)
        self.changed()
        root.update_idletasks()
        x = max(0, (root.winfo_screenwidth() - root.winfo_reqwidth()) // 2)
        y = max(0, (root.winfo_screenheight() - root.winfo_reqheight()) // 2)
        root.geometry(f'+{x}+{y}')
        root.deiconify()
        self.entry.focus_set()
        root.after(100, self.poll)

    def close(self, *_):
        if not self.busy:
            self.root.destroy()

    def browse(self):
        from tkinter import filedialog
        try:
            initial = directory(self.path.get())
        except (OSError, RuntimeError):
            initial = self.old or DEFAULT
        selected = filedialog.askdirectory(parent=self.root, title='选择安装位置',
                                          initialdir=str(initial if initial.is_dir() else initial.parent))
        if selected:
            folder = Path(selected)
            try:
                if not folder.name or (folder != self.old and not marked(folder) and any(folder.iterdir())):
                    folder /= 'UestcCampus'
            except (OSError, RuntimeError):
                pass  # Let changed() display the path error in the window.
            self.path.set(str(folder))

    def browse_data(self):
        from tkinter import filedialog
        path = filedialog.askdirectory(parent=self.root, title='选择空数据目录')
        if path:
            self.custom.set(path)

    def changed(self, *_):
        if self.busy:
            return
        self.status.config(text='', fg=self.colors['sub'])
        self.portable_box.config(state='disabled' if portable(self.old) else 'normal')
        self.detail.config(text=('会复制已识别的共享账号及配置，原文件保留。' if self.old and not portable(self.old) and self.local_data.get() else
                                 '独立数据可迁移到其他空目录，原记录将保留。' if self.old and self.local_data.get() else
                                 '此模式与命令行配置分开。请使用仅自己可访问的文件夹。' if self.local_data.get() else
                                 '默认使用当前 Windows 用户的校园配置，无需管理员权限。'))
        try:
            folder = validate(self.path.get(), self.old, self.source)
            moving = self.old and self.old != folder
            if not self.old and marked(folder) and portable(folder):
                if not self.local_data.get():
                    self.local_data.set(True)
                self.portable_box.config(state='disabled')
                self.detail.config(text='检测到此前保留的独立数据，重新安装后会继续使用。')
            for control in (self.data_entry, self.pick_data):
                control.config(state='normal' if self.local_data.get() else 'disabled')
            if self.old:
                self.move_box.config(state='normal' if moving else 'disabled')
            custom = self.custom.get() if self.local_data.get() else None
            previous, data = data_plan(folder, self.old, self.local_data.get(), not moving or self.migrate.get(), custom)
            files = migration_files(folder, self.old, self.migrate.get())
            self.apply.config(state='normal', text='迁移并安装' if moving and self.migrate.get() else
                              '迁移数据并安装' if previous else '修复 / 更新安装' if folder == self.old else '开始安装')
            hint = '请先退出独立版托盘，原目录的个人数据会保留。' if self.old else '可安装到其他盘，请选择空文件夹。'
            self.hint.config(text=hint, fg=self.colors['sub'])
            self.status.config(text=check_space(self.source, folder, files, previous, data))
        except (OSError, RuntimeError) as exc:
            self.apply.config(state='disabled', text='开始安装')
            self.hint.config(text=str(exc) if isinstance(exc, RuntimeError) else '无法访问此路径。',
                             fg=self.colors['red'])

    def check_version(self):
        import threading
        def check():
            try:
                self.events.put(('version', self.lookup()))
            except Exception:
                self.events.put(('version', False))
        self.checking = True
        self.check.config(state='disabled', text='检查中…')
        threading.Thread(target=check, daemon=True).start()

    def submit(self):
        if self.busy or self.apply['state'] == 'disabled':
            return
        migrate = self.migrate.get() or Path(self.path.get()) == self.old
        args = (self.source, self.path.get(), self.old, self.shortcut.get(), self.local_data.get(), migrate)
        custom = self.custom.get() if self.local_data.get() else None
        def work():
            self.verify()
            return install(*args, lambda text: self.events.put(('status', text)), custom, self.probe)
        self.start('正在验证安装包…', work)

    def remove(self):
        from tkinter import messagebox
        if self.busy:
            return
        keep = messagebox.askyesnocancel('卸载成电校园', f'从 {self.old} 卸载独立版。\n\n是否保留个人数据？\n'
                                         '选“是”可在重新安装后继续使用。取消将退出卸载。',
                                         parent=self.root, default='yes')
        if keep is None:
            return
        if not keep and not messagebox.askyesno('确认清理', '清除本机独立版账号、缓存与托盘设置？此操作无法撤销。\n'
                                                 '不会删除命令行共享目录、浏览器数据、其他文件或旧目录副本。',
                                                 parent=self.root, default='no'):
            return
        self.purge = not keep
        self.start('正在卸载独立版…', lambda: uninstall(self.old, self.purge))

    def start(self, text, work):
        import threading
        import pythoncom
        def worker():
            pythoncom.CoInitialize()
            try:
                self.events.put(('done', work()))
            except Exception as exc:
                error = str(exc) if isinstance(exc, RuntimeError) else '操作未完成，请退出独立版托盘，检查目录权限和可用空间。'
                self.events.put(('error', error))
            finally:
                pythoncom.CoUninitialize()
        self.busy = True
        for control in self.controls:
            control.config(state='disabled')
        self.progress.pack(before=self.status, fill='x')
        self.progress.start()
        self.status.config(text=text, fg=self.colors['sub'])
        threading.Thread(target=worker, daemon=True).start()

    def poll(self):
        from tkinter import messagebox
        while not self.events.empty():
            key, value = self.events.get()
            if key == 'version':
                self.checking = False
                self.check.config(state='disabled' if self.busy else 'normal', text='重新检查')
                if not self.busy:
                    if value and messagebox.askyesno('发现新版本', f'成电校园 v{value[0]}\n\n{value[3][:350]}\n\n打开该版本的下载页？',
                                                    parent=self.root):
                        os.startfile('https://github.com/itknow666/uestc-cli/releases/tag/v' + value[0])
                    elif not value:
                        messagebox.showinfo('检查更新', '暂时无法检查更新，请稍后重试。' if value is False else
                                            '当前安装包已是最新正式版或更高版本。', parent=self.root)
            elif key == 'status':
                self.status.config(text=value)
            elif key == 'error':
                self.busy = False
                self.progress.stop()
                self.progress.pack_forget()
                for control in self.controls:
                    control.config(state='normal')
                if self.checking:
                    self.check.config(state='disabled')
                self.changed()
                self.status.config(text=value, fg=self.colors['red'])
            elif key == 'done':
                self.progress.stop()
                if not value:
                    messagebox.showinfo('卸载完成', '独立版和独立配置已清理。' if self.purge else '独立版已卸载，个人数据已保留。', parent=self.root)
                elif messagebox.askyesno('安装完成', f'已安装到 {value}\n\n现在打开成电校园？', parent=self.root):
                    try:
                        start_program(value / PROGRAM, '--run')
                    except OSError:
                        messagebox.showerror('启动失败', '请从安装目录打开 Campus.exe。', parent=self.root)
                self.root.destroy()
                return
        self.root.after(100, self.poll)
