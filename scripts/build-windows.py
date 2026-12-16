"""Build the optional standalone Windows installer from a clean npm build."""
import argparse
import hashlib
from importlib.metadata import distribution
import json
from pathlib import Path
import shutil
import sys
import tempfile
from zipfile import ZipFile

from PyInstaller.__main__ import run

NODE = 'node-v22.24.0-win-x64'
SHA256 = '4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366'
ROOT = Path(__file__).resolve().parents[1]


def build(node_zip, out):
    if sys.platform != 'win32' or sys.maxsize <= 2**32:
        raise RuntimeError('Build with 64-bit Windows Python')
    if hashlib.sha256(node_zip.read_bytes()).hexdigest() != SHA256:
        raise ValueError('Expected the official ' + NODE + '.zip')
    version = json.loads((ROOT / 'package.json').read_text('utf-8'))['version']
    with tempfile.TemporaryDirectory(prefix='campus-setup-') as workspace:
        target = Path(workspace)
        runtime = target / 'runtime'
        runtime.mkdir()
        with ZipFile(node_zip) as archive:
            (runtime / 'node.exe').write_bytes(archive.read(NODE + '/node.exe'))
            (runtime / 'NODE-LICENSE.txt').write_bytes(archive.read(NODE + '/LICENSE'))
        shutil.copyfile(Path(sys.base_prefix) / 'LICENSE.txt',runtime / 'PYTHON-LICENSE.txt')
        for package in ('pywin32','pyinstaller'):
            dist = distribution(package)
            for entry in dist.files or ():
                if entry.name.lower().startswith(('license','copying')) and 'dist-info' in str(entry):
                    shutil.copyfile(entry.locate(), runtime / (package + '-' + entry.name))
        for name in ('package.json','LICENSE'):
            shutil.copyfile(ROOT / name,runtime / name)
        shutil.copytree(ROOT / 'dist',runtime / 'dist',ignore=shutil.ignore_patterns('*.map'))
        shutil.copytree(ROOT / 'assets',runtime / 'assets')
        run(['--onefile','--windowed','--noupx','--noconfirm',
             '--name','uestc-campus-'+version+'-windows-x64-setup',
             '--workpath',str(target / 'work'),'--specpath',str(target),
             '--distpath',str(out.resolve()),'--add-data',str(runtime)+';runtime',
             '--hidden-import','win32timezone',str(ROOT / 'scripts/campus-desktop.pyw')])


if __name__ == '__main__':
    args = argparse.ArgumentParser()
    args.add_argument('--node-zip',required=True,type=Path)
    args.add_argument('--out',required=True,type=Path)
    options=args.parse_args()
    build(options.node_zip,options.out)
