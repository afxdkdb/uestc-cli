"""Offline contract tests for the packaged Linux launcher and its display payload."""
import datetime
import importlib.util
import json
from pathlib import Path
import unittest
from unittest.mock import patch, MagicMock

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("campus_desktop", ROOT / 'scripts' / 'linux' / 'desktop.py')
desktop = importlib.util.module_from_spec(spec)
spec.loader.exec_module(desktop)


def at(date, hm):
    stamp = datetime.datetime.fromisoformat(f'{date}T{hm}:00+08:00')
    return int(stamp.timestamp() * 1000)


def schedule(**kwargs):
    event = at('2030-12-31', '09:00')
    later = at('2031-01-01', '09:00')
    data = dict(owner='test', enabled=True, private=False, details=True,
                quiet=['22:00', '07:00'], health='active', events=[
                    ['考试', later, '模拟考试', 60, 'a', later + 3600000],
                    ['上课', event, '演示课', 15, 'b', event + 3600000],
                    ['考试', later, '模拟考试', 1440, 'a', later + 3600000],
                ])
    return dict(data, **kwargs)


class DesktopTests(unittest.TestCase):
    def setUp(self):
        self.agent = desktop.Reminders()
        self.messages = []

    def tick(self, hm):
        return self.agent.tick(at('2030-12-31', hm), self.messages.append)

    def test_orders_by_start_dedupes_leads_and_stationary_clock(self):
        self.agent.receive(schedule())
        self.assertEqual(self.tick('08:44'), '12-31 09:00  上课 · 演示课\n01-01 09:00  考试 · 模拟考试')
        self.assertFalse(self.messages)
        self.tick('08:45')
        self.agent.receive(schedule())
        self.tick('08:46')
        self.assertEqual(self.messages, ['12-31 09:00  上课 · 演示课'])
        self.tick('09:00')
        self.assertEqual(len(self.messages), 2)
        self.assertIn('模拟考试', self.messages[1])
        self.assertNotIn('演示课', self.tick('10:00'))

    def test_expiry_owner_rotation_table_change_and_privacy(self):
        self.agent.receive(schedule(private=True))
        self.assertNotIn('演示课', self.tick('08:45'))
        self.agent.receive(schedule(details=False))
        self.assertNotIn('演示课', self.tick('08:45'))
        self.assertEqual(self.messages, ['12-31 09:00  上课'])
        for payload in [{'reset': True}, {'owner': 'other'}, {'health': 'expired'},
                        {'health': 'signed-out'}, {'tables': ['上课']}]:
            self.agent.receive(schedule())
            self.agent.receive(payload)
            self.assertNotIn('演示课', self.tick('08:45'))
        self.assertEqual(len(self.messages), 1)

    def test_mini_tray_privacy_countdown_and_native_notification(self):
        now = at('2030-12-31','09:15')
        self.assertIn('剩 45 分钟', desktop.tray_summary(schedule(), now))
        self.assertEqual(desktop.tray_summary(schedule(private=True), now), '成电校园')
        self.assertEqual(desktop.tray_summary(schedule(details=False), now), '成电校园')
        self.assertNotIn('演示课', desktop.tray_summary(schedule(), at('2030-12-31','10:00')))
        bus, glib, gio = MagicMock(), MagicMock(), MagicMock()
        desktop.dbus_notify(bus, glib, gio, '<试课> &')
        args = glib.Variant.call_args.args
        self.assertEqual(args[0], '(susssasa{sv}i)')
        self.assertEqual(args[1][4], '&lt;试课&gt; &amp;')
        self.assertEqual(bus.call_sync.call_args.args[3], 'Notify')

    def test_quiet_hours_and_disabled(self):
        self.assertTrue(desktop.quiet('23:01', ('22:30', '06:30')))
        self.assertTrue(desktop.quiet('06:29', ('22:30', '06:30')))
        self.assertFalse(desktop.quiet('06:30', ('22:30', '06:30')))
        self.agent.receive(schedule(enabled=False))
        self.tick('08:45')
        self.agent.receive(schedule(quiet=['08:00', '09:00']))
        self.tick('08:45')
        self.tick('08:46')
        self.assertFalse(self.messages)

    def test_release_query_uses_project_repo_and_no_user_data(self):
        response = MagicMock()
        response.__enter__.return_value.read.return_value = json.dumps({'tag_name': 'v2.10.0'}).encode()
        with patch.object(desktop.urllib.request, 'urlopen', return_value=response) as request, \
                patch.object(desktop.Path, 'read_text', return_value='{"version":"2.9.0"}'):
            self.assertEqual(desktop.check_update(), '发现新版本 v2.10.0')
            req = request.call_args[0][0]
            self.assertEqual(req.full_url, 'https://api.github.com/repos/itknow666/uestc-cli/releases/latest')
            self.assertIsNone(req.data)
        with self.assertRaises(ValueError):
            desktop.version('v2.11.0-beta.1')


if __name__ == '__main__':
    unittest.main()
