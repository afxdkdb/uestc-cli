"""Verify that the built .app or packaged IPA actually embeds the WidgetKit target."""
from pathlib import Path
from plistlib import loads
from sys import argv
from zipfile import ZipFile


def verify(read):
    extension = 'PlugIns/CampusWidget.appex/'
    app = loads(read('Info.plist'))
    widget = loads(read(extension + 'Info.plist'))
    if app.get('NSSupportsLiveActivities') is not True:
        raise ValueError('Missing ActivityKit support')
    if not all(app.get(key) for key in ('NSFaceIDUsageDescription', 'NSCalendarsFullAccessUsageDescription')):
        raise ValueError('Missing native permission descriptions')
    if ('fetch' not in app.get('UIBackgroundModes', []) or
            app['CFBundleIdentifier'] + '.agenda' not in app.get('BGTaskSchedulerPermittedIdentifiers', [])):
        raise ValueError('Missing local agenda background scheduler')
    if widget.get('NSExtension', {}).get('NSExtensionPointIdentifier') != 'com.apple.widgetkit-extension':
        raise ValueError('No WidgetKit extension')
    if widget['CFBundleIdentifier'] != app['CFBundleIdentifier'] + '.widget':
        raise ValueError('Widget Bundle ID must be under the application Bundle ID')
    if not app['CampusAppGroup'].startswith('group.') or '$(' in app['CampusAppGroup']:
        raise ValueError('Unresolved App Group')
    for key in ('CFBundleShortVersionString', 'CFBundleVersion', 'CampusAppGroup'):
        if widget[key] != app[key]:
            raise ValueError(f'Widget and app mismatch for {key}')
    if widget.get('CFBundleExecutable') != 'CampusWidget' or not read(extension + 'CampusWidget'):
        raise ValueError('WidgetKit executable missing')
    print('PASS: embedded WidgetKit extension, App Group settings, version and build')


if __name__ == '__main__':
    source = Path(argv[1])
    if source.is_dir():
        verify(lambda path: (source / path).read_bytes())
    else:
        with ZipFile(source) as ipa:
            verify(lambda path: ipa.read('Payload/Campus.app/' + path))
