import datetime
import pathlib
import runpy
from unittest.mock import patch

script = pathlib.Path(__file__).resolve().parents[1]/'scripts/campus-desktop.pyw'
app = runpy.run_path(str(script))

# Read back actual Win32 icon handles, including the physical 48px frame
# used for a Windows 11 taskbar at 200% scaling.
def check_window_icons():
    gui, wc = app['gui'], app['wc']
    size = app['icon_size']
    assert [size(24, dpi) for dpi in (96, 120, 144, 168, 192)] == [24, 30, 36, 42, 48]
    assert app['icon_path']().is_file()
    desk = app['Campus'].__new__(app['Campus'])
    desk.icons = {}
    desk.browser = True
    desk.tag = 'icon-test'
    desk.next_icon_check = desk.last_open = 0
    cls = gui.WNDCLASS()
    cls.lpszClassName = 'Chrome_WidgetWin_CampusIconTest'
    cls.hInstance = app['win32api'].GetModuleHandle(None)
    cls.lpfnWndProc = {}
    atom = gui.RegisterClass(cls)
    w = desk.app_window = gui.CreateWindow(atom, 'UESTC Campus Console [icon-test]', 0,
                                         0, 0, 1, 1, 0, 0, cls.hInstance, None)
    try:
        for dpi in (192, 96):
            desk.next_icon_check = 0
            with patch.dict(desk.refresh_window_icons.__globals__, window_dpi=lambda _: dpi):
                desk.refresh_window_icons()
            for kind, logical in ((wc.ICON_SMALL, 16), (wc.ICON_BIG, 24)):
                assert gui.SendMessage(w, wc.WM_GETICON, kind, 0) == desk.icons[size(logical, dpi)]
        assert len(desk.icons) == 4
        gui.SetWindowText(w, 'Other window')
        gui.SendMessage(w, wc.WM_SETICON, wc.ICON_BIG, 0)
        desk.next_icon_check = 0
        desk.refresh_window_icons()
        assert not gui.SendMessage(w, wc.WM_GETICON, wc.ICON_BIG, 0)
    finally:
        gui.DestroyWindow(w)
        gui.UnregisterClass(atom, cls.hInstance)
        for handle in desk.icons.values():
            gui.DestroyIcon(handle)


check_window_icons()
agenda = app['Agenda']()
now = int(datetime.datetime(2026, 9, 2, 12, 0, tzinfo=app['BEIJING']).timestamp()*1000)
agenda.receive(dict(events=[['上课', now+600000, '课程', 15],['考试', now+600000,'考试',120],['考试',now+600000,'考试',1440]],
                    quiet=['22:30','07:30'],balance='20.00'))
assert agenda.due(now-7200000) == ['考试 · 130 分钟后 考试']
assert len(agenda.due(now)) == 2 and not agenda.due(now+2000)
agenda.receive({'reset':True})
assert not agenda.events and not agenda.balance
agenda.receive(dict(events=[['日程',now+20000,'例会',30]],quiet=['11:30','12:30'],balance=''))
assert not agenda.due(now)
assert not agenda.due(now+7200000)
assert app['version_number']('0.10.0') > app['version_number']('0.3.1')
import json
mock = dict(tag_name='v0.3.1', assets=[dict(browser_download_url=app['ASSETS']+'v0.3.1/uestc-cli-0.3.1.tgz',digest='sha256:'+'1'*64)])
with patch.dict(app['release_info'].__globals__, read_release=lambda *_: json.dumps(mock)):
    assert app['release_info']('0.3.0')[0] == '0.3.1'
    assert app['release_info']('0.3.1') is None
    mock['assets'][0]['browser_download_url']='https://example.org/bad'
    try:
        app['release_info']('0.3.0')
        raise AssertionError('accepted another host')
    except StopIteration:
        pass
print('Tray checks passed.')

# Install and roll back only inside a temporary fake prefix. Never touch a user's npm installation.
import hashlib
import tempfile
import time

# Two distinct events at the same instant must survive privacy mode and restarts.
with tempfile.TemporaryDirectory() as temp:
    path = pathlib.Path(temp) / 'agenda.bin'
    clock = int(time.time()*1000)
    events = [['日程', clock+300000, '示例任务', 10, key*16, clock+300000] for key in ['a', 'b']]
    events.extend([['考试', clock+600000, '示例考试', lead, 'c'*16, clock+7800000] for lead in [120,1440]])
    config = dict(owner='fixture', health='active', details=True, persist=True,
                  quiet=['00:00','00:00'], balance='10.00', events=events)
    a = app['Agenda'](path)
    a.receive(config)
    assert path.exists() and b'fixture' not in path.read_bytes()
    b = app['Agenda'](path)
    b.receive(dict(startup=True, health='active', owner='fixture'))
    assert len(b.upcoming(clock+610000)) == 1 and not b.balance
    assert len(b.due(clock)) == 3
    c = app['Agenda'](path)
    c.receive(dict(startup=True, health='active', owner='fixture'))
    assert not c.due(clock)
    c.receive(dict(config, persist=False))
    assert not path.exists()
    c.receive(dict(config, owner='other', details=False))
    assert not c.upcoming(clock) and all('示例' not in x for x in c.due(clock))
    d = app['Agenda'](path)
    d.receive(dict(startup=True, health='active', owner='fixture'))
    assert not d.events and not path.exists()
    path.write_bytes(b'broken')
    d.receive(dict(startup=True, health='active', owner='fixture'))
    assert not d.events and not path.exists()
    assert '另有' in app['reminder_text'](['示例提醒'*10]*10)
print('Encrypted queue, privacy and parallel reminders passed.')

with tempfile.TemporaryDirectory() as temp:
    root = pathlib.Path(temp).resolve() / 'node_modules'
    package = root / 'uestc-cli'
    package.mkdir(parents=True)
    manifest = package / 'package.json'
    manifest.write_text('{"name":"uestc-cli","version":"0.1.0"}',encoding='utf-8')
    mock_cli = package / 'dist/bin/uestc.js'
    info = ('0.3.0','https://example.org/test',hashlib.sha256(b'fixture').hexdigest(),'')
    def runner(_, cmd, *args):
        if 'root -g' in cmd:
            return str(root)
        if 'npm install' in cmd:
            stage = pathlib.Path(args[0]) / 'node_modules/uestc-cli'
            stage.mkdir(parents=True)
            (stage/'package.json').write_text('{"name":"uestc-cli","version":"0.3.0"}',encoding='utf-8')
        if '--version' in cmd and args[-1] == mock_cli.as_posix() and fail:
            raise ValueError('verification failed')
        return '0.3.0'

    with patch.dict(app['install_release'].__globals__,settings=lambda:('mock',package,mock_cli,None),
                    run_bash=runner,read_release=lambda *_: b'fixture'):
        fail = True
        try:
            app['install_release'](info)
            raise AssertionError('verification ignored')
        except ValueError as exc:
            assert str(exc) == 'verification failed'
        assert app['package_version'](package) == '0.1.0'
        fail = False
        backup = app['install_release'](info)
        assert app['package_version'](package) == '0.3.0'
        app['restore_release'](backup)
        assert app['package_version'](package) == '0.1.0'
print('Update rollback passed.')

# A fake shell avoids changing the actual desktop and Startup folder.
from types import SimpleNamespace
with tempfile.TemporaryDirectory() as temp:
    root = pathlib.Path(temp)
    source = root / 'setup.exe'
    source.write_bytes(b'fixture')
    home = root / 'program'
    link = root / '成电校园（独立版）.lnk'
    shortcut = SimpleNamespace(Save=lambda: link.touch())
    shell = SimpleNamespace(SpecialFolders=lambda _: str(root), CreateShortcut=lambda _: shortcut)
    result = iter([app['wc'].IDYES, app['wc'].IDOK, app['wc'].IDNO, app['wc'].IDYES])
    with patch.dict(app['install_bundle'].__globals__, HOME=home, FROZEN=True, Dispatch=lambda _: shell,
                    verify_bundle=lambda: None, gui=SimpleNamespace(MessageBox=lambda *_: next(result)),
                    startup=lambda: root/'startup.lnk', sys=SimpleNamespace(executable=str(source))):
        app['install_bundle']()
        assert link.exists() and shortcut.Arguments == '--run'
        target = home / 'Campus.exe'
        assert pathlib.Path(shortcut.TargetPath) == target and target.read_bytes() == source.read_bytes()
        app['install_bundle']()
        assert not target.exists() and not link.exists() and source.exists()
print('Isolated standalone setup and uninstall passed.')

with tempfile.TemporaryDirectory() as temp:
    folder = pathlib.Path(temp)
    key = app['device_key'](folder)
    assert len(key)==64 and app['device_key'](folder)==key
    assert bytes.fromhex(key) not in (folder/'desktop-key.bin').read_bytes()
    a = app['Agenda']()
    a.receive(dict(config, persist=False, enabled=True, details=False))
    new = dict(owner='fixture',tables=['上课'],entries=[['上课',clock+5000,'example',0,'d'*16,clock+3600000]])
    assert not a.rebuild(dict(new, owner='other'))
    assert a.rebuild(new) and any(r[0]=='上课' and not r[2] for r in a.events)
    assert any(r[0]=='日程' for r in a.events)
    assert a.due(clock)
    changed_id = ['上课',clock+5000,'',15,'e'*16,clock+3600000]
    a.receive(dict(config, persist=False, events=events + [changed_id]))
    assert not a.due(clock)
    a.rebuild(new)
    assert not a.due(clock)
    import socket
    with socket.socket() as s:
        s.bind(('127.0.0.1',0))
        s.listen()
        port=s.getsockname()[1]
        assert app['free_port'](port) != port
print('Device encryption, offline queue and port fallback passed.')

metrics = app['widget_metrics']
assert [metrics(n,3840,2160)[1] for n in [96,120,144,192]] == [316,395,474,632]
assert metrics(192,800,600)[1] <= 365
assert metrics(144,1920,1080)[0] == 21
print('Monitor scaling passed.')
