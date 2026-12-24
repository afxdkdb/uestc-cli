import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { linkFixture, sentinelFile } from './helpers/link-fixture.js';
import { getCalendarOutput } from '../src/cli/args.js';
import { AppError } from '../src/core/errors.js';
import { ConfigStore } from '../src/core/config.js';
import { encodeQrMatrix, renderQrToTerminal } from '../src/core/qr.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const BIN_JS = path.join(ROOT_DIR, 'dist', 'bin', 'uestc.js');
const POSTINSTALL_JS = path.join(ROOT_DIR, 'scripts', 'postinstall.mjs');

function getBinPath(): string {
  return BIN_JS;
}

describe('core/qr + CLI E2E + postinstall', () => {
  it('encodeQrMatrix produces valid ISO/IEC 18004 QR matrices verified by mathematical reverse decoding', () => {
    const testCases = [
      'HELLO',
      'https://open.weixin.qq.com/connect/confirm?uuid=TESTUUID1234567890',
      'https://open.weixin.qq.com/connect/confirm?uuid=' + 'A'.repeat(90), // Version >= 7
    ];

    const maskFn = (mask: number, r: number, c: number): boolean => {
      switch (mask) {
        case 0: return (r + c) % 2 === 0;
        case 1: return r % 2 === 0;
        case 2: return c % 3 === 0;
        case 3: return (r + c) % 3 === 0;
        case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
        case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
        case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
        case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
        default: return false;
      }
    };

    for (const inputText of testCases) {
      const qr = encodeQrMatrix(inputText);
      assert.equal(qr.size, 17 + qr.version * 4);
      assert.equal(qr.modules[0]![0], true);
      assert.equal(qr.modules[1]![1], false);
      assert.equal(qr.modules[3]![3], true);
      assert.equal(qr.modules[qr.size - 8]![8], true);

      // ISO/IEC 18004 Section 7.9.1: Both copies of 15-bit format info MUST match bit-for-bit!
      const copy1: boolean[] = [
        qr.modules[8]![0]!, qr.modules[8]![1]!, qr.modules[8]![2]!,
        qr.modules[8]![3]!, qr.modules[8]![4]!, qr.modules[8]![5]!,
        qr.modules[8]![7]!, qr.modules[8]![8]!, qr.modules[7]![8]!,
        qr.modules[5]![8]!, qr.modules[4]![8]!, qr.modules[3]![8]!,
        qr.modules[2]![8]!, qr.modules[1]![8]!, qr.modules[0]![8]!,
      ];
      const copy2: boolean[] = [
        qr.modules[qr.size - 1]![8]!, qr.modules[qr.size - 2]![8]!, qr.modules[qr.size - 3]![8]!,
        qr.modules[qr.size - 4]![8]!, qr.modules[qr.size - 5]![8]!, qr.modules[qr.size - 6]![8]!,
        qr.modules[qr.size - 7]![8]!,
        qr.modules[8]![qr.size - 8]!, qr.modules[8]![qr.size - 7]!, qr.modules[8]![qr.size - 6]!,
        qr.modules[8]![qr.size - 5]!, qr.modules[8]![qr.size - 4]!, qr.modules[8]![qr.size - 3]!,
        qr.modules[8]![qr.size - 2]!, qr.modules[8]![qr.size - 1]!,
      ];
      assert.deepEqual(copy1, copy2, `both QR format copies must match for "${inputText.slice(0, 16)}"`);

      // Decode BCH(15,5) format bits -> EC Level M (00) + mask (0..7)
      let fmtVal = 0;
      for (const bit of copy1) fmtVal = (fmtVal << 1) | (bit ? 1 : 0);
      const unmasked = fmtVal ^ 0x5412;
      const ecBits = (unmasked >>> 13) & 0b11;
      const mask = (unmasked >>> 10) & 0b111;
      assert.equal(ecBits, 0b00, 'format bits must encode EC Level M (00)');
      let rem = unmasked;
      for (let i = 14; i >= 10; i--) {
        if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
      }
      assert.equal(rem, 0, 'format bits BCH(15,5) remainder must be 0');

      // Mark function modules and read data bits back in zigzag order (single-block V1..V3 exact decode check)
      if (qr.version <= 3) {
        const size = qr.size;
        const isFunc: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
        const markRect = (r0: number, c0: number, r1: number, c1: number) => {
          for (let r = Math.max(0, r0); r <= Math.min(size - 1, r1); r++) {
            for (let c = Math.max(0, c0); c <= Math.min(size - 1, c1); c++) isFunc[r]![c] = true;
          }
        };
        markRect(0, 0, 8, 8);
        markRect(0, size - 8, 8, size - 1);
        markRect(size - 8, 0, size - 1, 8);
        for (let i = 0; i < size; i++) {
          isFunc[6]![i] = true;
          isFunc[i]![6] = true;
        }
        if (qr.version === 2) markRect(16, 16, 20, 20);
        if (qr.version === 3) markRect(20, 20, 24, 24);

        const bits: number[] = [];
        let upward = true;
        for (let right = size - 1; right >= 1; right -= 2) {
          if (right === 6) right = 5;
          for (let step = 0; step < size; step++) {
            const r = upward ? size - 1 - step : step;
            for (let j = 0; j < 2; j++) {
              const c = right - j;
              if (isFunc[r]![c]) continue;
              const raw = qr.modules[r]![c]!;
              bits.push((maskFn(mask, r, c) ? !raw : raw) ? 1 : 0);
            }
          }
          upward = !upward;
        }
        const readBits = (offset: number, len: number): number => {
          let v = 0;
          for (let i = 0; i < len; i++) v = (v << 1) | (bits[offset + i] ?? 0);
          return v;
        };
        assert.equal(readBits(0, 4), 0b0100, 'decoded mode must be Byte Mode (0100)');
        const len = readBits(4, 8);
        const bytes = Buffer.alloc(len);
        for (let i = 0; i < len; i++) bytes[i] = readBits(12 + i * 8, 8);
        assert.equal(bytes.toString('utf8'), inputText, 'reverse-decoded QR payload must match input verbatim');
      }
    }

    const rendered = renderQrToTerminal('https://open.weixin.qq.com/connect/confirm?uuid=ABC');
    const lines = rendered.split('\n');
    assert.ok(lines.length >= 12);
    assert.ok(lines.every((l) => l.length === lines[0]!.length));

    assert.throws(
      () => encodeQrMatrix('x'.repeat(500)),
      (e: unknown) => e instanceof AppError && e.kind === 'input'
    );
  });

  it('forgets only the selected local login, keeping other profiles and history intact', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-profiles-'));
    try {
      const main = new ConfigStore(root);
      const other = new ConfigStore(path.join(root, 'account-campus4'));
      for (const store of [main, other]) store.saveSession(store.loadSession());
      const before = fs.readFileSync(main.sessionFilePath);
      const history = path.join(other.dir, 'history-test');
      fs.writeFileSync(history, 'keep');
      const result = spawnSync(process.execPath, [getBinPath(), '--config-dir', root, 'auth', 'forget-local', '--profile', 'campus4'], {
        encoding: 'utf8', timeout: 10000,
      });
      assert.equal(result.status, 0);
      assert.equal(fs.existsSync(other.sessionFilePath), false);
      assert.deepEqual(fs.readFileSync(main.sessionFilePath), before);
      assert.equal(fs.readFileSync(history, 'utf8'), 'keep');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('compiled CLI executes read-only commands, enforces non-TTY fail-fast, and honors --compact', () => {
    const tmpCfg = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-cli-e2e-'));
    try {
      const bin = getBinPath();
      assert.ok(fs.existsSync(bin), `compiled CLI entry must exist at ${bin}`);

      const run = (args: string[], extraEnv: Record<string, string> = {}) =>
        spawnSync(process.execPath, [bin, '--config-dir', tmpCfg, ...args], {
          encoding: 'utf8',
          env: { ...process.env, ...extraEnv },
          timeout: 10_000,
        });

      const ver = run(['--version']);
      assert.equal(ver.status, 0);
      const manifest = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8')) as {
        name: string; version: string;
      };
      assert.equal(ver.stdout.trim(), manifest.name + ' ' + manifest.version);

      const verJson = run(['version', '--compact']);
      assert.equal(verJson.status, 0);
      assert.equal(verJson.stdout.trim().split('\n').length, 1);
      const parsedVer = JSON.parse(verJson.stdout) as { ok: boolean; data: { name: string; version: string } };
      assert.equal(parsedVer.ok, true);
      assert.equal(parsedVer.data.name, manifest.name);
      assert.equal(parsedVer.data.version, manifest.version);

      const cal = run(['calendar']);
      assert.equal(cal.status, 0);
      assert.equal((JSON.parse(cal.stdout) as { ok: boolean }).ok, true);

      const bus = run(['bus']);
      assert.equal(bus.status, 0);
      assert.equal((JSON.parse(bus.stdout) as { ok: boolean }).ok, true);

      const netTypes = run(['net', 'types']);
      assert.equal(netTypes.status, 0);
      const nt = JSON.parse(netTypes.stdout) as { ok: boolean; data: { types: unknown[] } };
      assert.equal(nt.data.types.length, 7);

      const ssoList = run(['sso', 'list']);
      assert.equal(ssoList.status, 0);
      const sl = JSON.parse(ssoList.stdout) as { ok: boolean; data: { subsystems: unknown[] } };
      assert.equal(sl.data.subsystems.length, 8);

      const vpn = run(['webvpn', 'url', 'https://idas.uestc.edu.cn/authserver/login']);
      assert.equal(vpn.status, 0);
      assert.ok(vpn.stdout.includes('77726476706e69737468656265737421f9f3408f69256d436a0bc7a99c406d3652'));

      const whoami = run(['auth', 'whoami']);
      assert.equal(whoami.status, 0);
      const who = JSON.parse(whoami.stdout) as { ok: boolean; data: { principal: string | null; hasCastgc: boolean } };
      assert.equal(who.data.principal, null);
      assert.equal(who.data.hasCastgc, false);

      // Prototype key injection in `sso check` must fail cleanly with exit code 2 (input)
      const ssoProto = run(['sso', 'check', 'constructor']);
      assert.equal(ssoProto.status, 2);
      assert.equal((JSON.parse(ssoProto.stdout) as { error: { kind: string } }).error.kind, 'input');

      // Explicit --compact=false overrides UESTC_CLI_COMPACT=1
      const pretty = run(['version', '--compact=false'], { UESTC_CLI_COMPACT: '1' });
      assert.equal(pretty.status, 0);
      assert.ok(pretty.stdout.trim().split('\n').length > 1);

      // Early error with -p must never echo password
      const earlySecret = run(['auth', 'login', '-p', 'UltraSecretPwd99!']);
      assert.equal(earlySecret.status, 2);
      assert.ok(!earlySecret.stdout.includes('UltraSecretPwd99!'));
      assert.ok(!earlySecret.stderr.includes('UltraSecretPwd99!'));

      // Merged/glued short option must be rejected
      const glued = run(['auth', 'login', '-u20230001']);
      assert.equal(glued.status, 2);

      for (const arg of ['-pmocked', '--password-stdin=mocked', '--code-stdin=mocked']) {
        const failure = run(['auth','login',arg]);
        assert.equal(failure.status,2);
        assert.ok(!(failure.stdout + failure.stderr).includes('mocked'));
      }
      const mfa = spawnSync(process.execPath, [bin,'--config-dir',tmpCfg,'auth','mfa','verify','--type','11','--code-stdin'],
        { input:'abc42858\n', encoding:'utf8', timeout:10_000 });
      assert.equal(mfa.status,2);
      assert.ok(!(mfa.stdout + mfa.stderr).includes('abc42858'));
      assert.match(JSON.parse(mfa.stdout).error.message, /二次|MFA|待验证|多因子/);

      // An SSO password must not be reused for the separate legacy network gateway.
      const net = run(['net','login','-u','demo','--type','invalid'],{UESTC_PASSWORD:'mocked',UESTC_NET_PASSWORD:''});
      assert.equal(net.status,2);
      assert.ok(!(net.stdout + net.stderr).includes('mocked'));
      assert.match(JSON.parse(net.stdout).error.message,/非交互/);

      // Ecard loss without --confirm returns dry-run JSON immediately
      const lossDry = run(['ecard', 'loss']);
      assert.equal(lossDry.status, 0);
      assert.equal((JSON.parse(lossDry.stdout) as { data: { dryRun: boolean } }).data.dryRun, true);

      // Non-TTY login without password must fail fast with exit code 2 (never hang!)
      const nonTty = run(['auth', 'login', '-u', '20230001']);
      assert.equal(nonTty.status, 2);
      const nonTtyJson = JSON.parse(nonTty.stdout) as { ok: boolean; error: { kind: string } };
      assert.equal(nonTtyJson.ok, false);
      assert.equal(nonTtyJson.error.kind, 'input');
    } finally {
      fs.rmSync(tmpCfg, { recursive: true, force: true });
    }
  });

  it('uses .ics for extensionless calendar exports and preserves explicit filenames', () => {
    assert.deepEqual(getCalendarOutput({}), {});
    assert.deepEqual(getCalendarOutput({ xlsx: '校历' }), { xlsxPath: '校历.xlsx' });
    assert.throws(() => getCalendarOutput({ ics: 'a', xlsx: 'b' }), AppError);
    assert.throws(() => getCalendarOutput({ ics: 'a.xlsx' }), AppError);
    assert.throws(() => getCalendarOutput({ xlsx: 'a.ics' }), AppError);
    assert.equal(getCalendarOutput({ ics: '学期.1/校历' }).icsPath, '学期.1/校历.ics');
    assert.equal(getCalendarOutput({ ics: 'exams.ICS' }).icsPath, 'exams.ICS');
    assert.equal(getCalendarOutput({ ics: 'my.backup' }).icsPath, 'my.backup');
    for (const ics of ['', true, 'dir/', '..']) assert.throws(() => getCalendarOutput({ ics }), AppError);
  });

  it('postinstall installs SKILL.md into fake HOME, skips symlinks, and respects UESTC_CLI_NO_SKILL=1', () => {
    const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-postinstall-'));
    // Simulate a local installation without inheriting the runner's home or CI opt-out.
    const localEnv = {
      ...process.env, HOME: fakeHome, USERPROFILE: fakeHome, DSH_HOME: '',
      CI: '', GITHUB_ACTIONS: '', UESTC_CLI_NO_SKILL: '',
    };
    try {
      // 1) Opt-out respected
      execFileSync(process.execPath, [POSTINSTALL_JS], {
        env: { ...localEnv, UESTC_CLI_NO_SKILL: '1' },
      });
      assert.equal(fs.existsSync(path.join(fakeHome, '.claude', 'skills', 'uestc-cli', 'SKILL.md')), false);

      // 2) Normal install creates both targets
      execFileSync(process.execPath, [POSTINSTALL_JS], {
        env: localEnv,
      });
      assert.equal(fs.existsSync(path.join(fakeHome, '.claude', 'skills', 'uestc-cli', 'SKILL.md')), true);
      assert.equal(fs.existsSync(path.join(fakeHome, '.agents', 'skills', 'uestc-cli', 'SKILL.md')), true);

      // 3) Symlink target file AND ancestor symlink directory are skipped safely
      const outside = sentinelFile(fakeHome, 'do-not-overwrite.txt', 'ORIGINAL');
      const claudeSkill = path.join(fakeHome, '.claude', 'skills', 'uestc-cli', 'SKILL.md');
      fs.unlinkSync(claudeSkill);
      linkFixture(outside, claudeSkill);

      const outsideDir = path.join(fakeHome, 'outside-dir');
      fs.mkdirSync(outsideDir);
      const agentsSkillsDir = path.join(fakeHome, '.agents', 'skills');
      fs.rmSync(agentsSkillsDir, { recursive: true, force: true });
      linkFixture(outsideDir, agentsSkillsDir, 'dir');

      execFileSync(process.execPath, [POSTINSTALL_JS], {
        env: localEnv,
      });
      assert.equal(fs.readFileSync(outside, 'utf8'), 'ORIGINAL');
      assert.ok(fs.lstatSync(claudeSkill).isSymbolicLink());
      assert.ok(fs.lstatSync(agentsSkillsDir).isSymbolicLink());
      assert.equal(fs.existsSync(path.join(outsideDir, 'uestc-cli', 'SKILL.md')), false);
    } finally {
      fs.rmSync(fakeHome, { recursive: true, force: true });
    }
  });
});
