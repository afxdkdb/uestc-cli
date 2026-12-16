import datetime
import pathlib
import runpy
from unittest.mock import patch

script = pathlib.Path(__file__).resolve().parents[1]/'scripts/campus-desktop.pyw'
app = runpy.run_path(str(script))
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
