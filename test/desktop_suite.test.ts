import { it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createPublicKey, randomBytes, publicEncrypt } from 'node:crypto';
import { mkdtempSync, rmSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { ConfigStore } from '../src/core/config.js';
import { sanitizeJsonValue } from '../src/core/output.js';
import { createAssistant } from '../src/ui/assistant.js';
import { desktopChannel } from '../src/ui/desktopService.js';
import { academicQueue } from '../src/ui/tray.js';

const principal = 'fixture',
  owner = 'uestc-campus-v1-' + createHash('sha256').update(principal).digest('base64');
const encode = (arg: object) => Buffer.from(JSON.stringify({ owner, ...arg }));

async function seal(bot: ReturnType<typeof createAssistant>, key: string, client = 'one') {
  const result = await bot.request(client, owner, encode({ op: 'prepare' }));
  assert.ok('spki' in result && 'label' in result);
  assert.ok(typeof result.spki === 'string' && typeof result.label === 'string');
  const sealed = publicEncrypt(
    {
      key: createPublicKey({ key: Buffer.from(result.spki, 'base64'), format: 'der', type: 'spki' }),
      oaepHash: 'sha256',
      oaepLabel: Buffer.from(result.label),
    },
    Buffer.from(key)
  ).toString('base64');
  return sealed;
}

it('keeps campus summary permission separate and rejects sensitive records before sending', async () => {
  const key = 'sk-' + randomBytes(20).toString('hex');
  const payload = { question: '明天有什么课', context: '课表 · 测试课程' };
  const sent: string[] = [];
  const bot = createAssistant(async (_, init) => {
    sent.push(JSON.parse(String(init?.body)).messages[1].content);
    return Response.json({ choices: [{ message: { content: 'example' } }] });
  });
  const set = { op: 'set', model: 'deepseek-flash', enabled: true };
  const ask = (context: string) => bot.request('one', owner, encode({ op: 'ask', ...payload, context }));
  await bot.request('one', owner, encode({ ...set, sealed: await seal(bot, key), analyze: false }));
  await ask(payload.context);
  await bot.request('one', owner, encode({ ...set, analyze: true }));
  for (const field of [key, '密码', 'CASTGC', '12345678901', 'test@example.org', 'https://example.org']) {
    await ask(payload.context + field);
  }
  assert.equal(sent.length, 0);
  await ask(payload.context);
  assert.deepEqual(sent.map((s) => JSON.parse(s)), [
    { question: payload.question, campusSummary: payload.context },
  ]);
  bot.clear();
});

it('assistant requires separate opt-in, sends only current prompt, stops on insufficient credit and isolates clients', async () => {
  let calls = 0,
    status = 200;
  const key = 'sk-' + randomBytes(20).toString('hex');
  const bot = createAssistant(async (url, init) => {
    calls++;
    assert.equal(url, 'https://api.deepseek.com/chat/completions');
    assert.equal(init?.redirect, 'error');
    const body = JSON.parse(String(init?.body));
    assert.equal(body.messages.length, 2);
    assert.deepEqual(body.messages[1], { role: 'user', content: '课程学分怎么算' });
    assert.ok(!String(init?.body).includes(owner));
    if (status === 0) throw Error('offline');
    if (status !== 200) return new Response(null, { status });
    return Response.json({ choices: [{ message: { content: 'example' } }] });
  });
  const set = { op: 'set', model: 'deepseek-flash', enabled: false };
  const ask = encode({ op: 'ask', question: '课程学分怎么算' });
  const config = await bot.request('one', owner, encode({ ...set, sealed: await seal(bot, key) }));
  assert.ok(!JSON.stringify(config).includes(key));
  await bot.request('one', owner, ask);
  await bot.request('one', owner, encode({ ...set, enabled: true }));
  await bot.request('two', owner, ask);
  await bot.request('one', owner, encode({ op: 'ask', question: '密码是example' }));
  assert.equal(calls, 0);
  assert.match(JSON.stringify(await bot.request('one', owner, ask)), /example/);
  for (status of [429, 503, 0, 402]) {
    const result = await bot.request('one', owner, ask);
    assert.ok('reason' in result && 'insufficientBalance' in result);
    assert.equal(result.insufficientBalance, status === 402);
    if (status === 402) {
      assert.match(String(result.reason), /余额不足/);
      assert.ok(!result.enabled);
    }
  }
  await bot.request('one', owner, ask);
  assert.equal(calls, 5);
  for (status of [401, 403]) {
    await bot.request('one', owner, encode({ ...set, enabled: true }));
    const result = await bot.request('one', owner, ask);
    assert.equal(result.enabled, false);
    assert.match(JSON.stringify(result), /密钥或权限无效/);
  }
  await assert.rejects(bot.request('one', 'other', ask));
  bot.clear();
  assert.equal((await bot.request('one', owner, encode({ op: 'status' }))).configured, false);
});

it('checks only the saved account balance on demand without enabling chat or disclosing credentials', async () => {
  const key = 'sk-' + randomBytes(20).toString('hex');
  const config = { op: 'set', model: 'deepseek-flash', enabled: false };
  const balance = encode({ op: 'balance' });
  const cny = { currency: 'CNY', total_balance: '0.0075', granted_balance: '0.0075', topped_up_balance: '0' };
  const usd = {
    currency: 'USD',
    total_balance: '11.80',
    granted_balance: '1.80',
    topped_up_balance: '10.00',
  };
  let response = Response.json({ is_available: true, balance_infos: [cny, usd], other: key });
  let calls = 0;
  const bot = createAssistant(async (url, init) => {
    calls++;
    assert.equal(url, 'https://api.deepseek.com/user/balance');
    assert.equal(init?.method, 'GET');
    assert.equal(init?.redirect, 'error');
    assert.equal(new Headers(init?.headers).get('cache-control'), 'no-store');
    assert.equal(init?.body, undefined);
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer ' + key);
    return response;
  });
  await bot.request('one', owner, encode({ ...config, sealed: await seal(bot, key) }));
  await bot.request('two', owner, balance);
  await assert.rejects(bot.request('one', 'wrong', balance));
  assert.equal(calls, 0);
  const data = await bot.request('one', owner, balance);
  assert.ok('balances' in data);
  assert.deepEqual(data.balances, [
    { currency: 'CNY', total: '0.0075', paid: '0', granted: '0.0075' },
    { currency: 'USD', total: '11.80', paid: '10.00', granted: '1.80' },
  ]);
  assert.equal(data.enabled, false);
  assert.ok(!JSON.stringify(data).includes(key));
  await bot.request('one', owner, encode({ ...config, enabled: true }));
  response = Response.json({ is_available: true, balance_infos: [{ ...cny, total_balance: key }] });
  const invalid = await bot.request('one', owner, balance);
  assert.ok('reason' in invalid && invalid.enabled && !JSON.stringify(invalid).includes(key));
  for (response of [
    Response.json({ is_available: false, balance_infos: [] }),
    new Response(null, { status: 402 }),
  ]) {
    const empty = await bot.request('one', owner, balance);
    assert.ok('insufficientBalance' in empty && empty.insufficientBalance && !empty.enabled);
  }
  await bot.request('one', owner, encode({ op: 'forget' }));
  const absent = await bot.request('one', owner, balance);
  assert.equal(absent.configured, false);
  assert.equal(calls, 4);
  bot.clear();
});

it('restores encrypted desktop choices across updates and preserves suspensions and account boundaries', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'campus-credential-'));
  try {
    const device = randomBytes(32).toString('hex');
    const credential = 'sk-' + randomBytes(20).toString('hex');
    assert.equal(sanitizeJsonValue('error ' + credential), 'error <redacted>');
    const setup = (secret = device, user = principal) => {
      const channel = desktopChannel();
      channel.receive('device ' + secret);
      return channel.assistantStorage(new ConfigStore(dir), user);
    };
    let calls = 0;
    const call: typeof fetch = async (url, init) => {
      calls++;
      assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer ' + credential);
      assert.equal(url, 'https://api.deepseek.com/user/balance');
      return Response.json({ is_available: false, balance_infos: [] });
    };
    const bot = createAssistant(call);
    const storage = setup();
    const set = { op: 'set', enabled: true, analyze: false, model: 'deepseek-v4-pro' };
    const request = encode({ ...set, sealed: await seal(bot, credential) });
    assert.ok(!request.toString().includes(credential));
    await assert.rejects(bot.request('one', owner, encode({ ...set, key: credential }), storage));
    await assert.rejects(bot.request('other', owner, request, storage));
    const saved = await bot.request('one', owner, request, storage);
    assert.ok(saved.configured && saved.encrypted && saved.enabled);
    assert.ok(!JSON.stringify(saved).includes(credential));
    await assert.rejects(bot.request('one', owner, request, storage));
    bot.clear();
    assert.equal(readdirSync(dir).length, 1);
    const path = join(dir, readdirSync(dir)[0]!);
    const raw = readFileSync(path, 'utf8');
    assert.ok(!raw.includes(credential) && !raw.includes(device));
    assert.equal(setup(device, 'another').load(), null);
    assert.throws(() => desktopChannel().assistantStorage(new ConfigStore(dir), principal).load());
    const updated = createAssistant(call);
    const wrong = setup(randomBytes(32).toString('hex'));
    await assert.rejects(
      updated.request('one', owner, encode({ ...set, sealed: await seal(updated, credential) }), wrong)
    );
    assert.equal(readFileSync(path, 'utf8'), raw);
    const check = encode({ op: 'status' });
    const restored = await updated.request('two', owner, check, setup());
    assert.ok(restored.configured && restored.enabled && restored.encrypted && !restored.analyze);
    assert.equal(restored.model, set.model);
    assert.ok(!JSON.stringify(restored).includes(credential));
    await updated.request('two', owner, encode({ op: 'ask', question: 'test', context: 'private' }), setup());
    assert.equal(calls, 0);
    await updated.request('two', owner, encode({ op: 'balance' }), setup());
    assert.equal(calls, 1);
    updated.clear();
    assert.equal((await updated.request('two', owner, check, setup())).enabled, false);
    await updated.request('two', owner, encode({ ...set, analyze: true }), setup());
    updated.clear();
    const enabled = await updated.request('three', owner, check, setup());
    assert.ok(enabled.analyze && enabled.enabled && enabled.model === set.model);
    await updated.request('two', owner, encode({ ...set, enabled: false }), setup());
    assert.equal((await updated.request('three', owner, check, setup())).enabled, false);
    updated.clear();
    assert.equal((await updated.request('two', owner, check, setup())).enabled, false);
    // A legacy record proves possession of the key but carries no consent flags.
    storage.save({ key: credential, model: set.model, id: 'old-version' });
    const legacy = await updated.request('two', owner, check, setup());
    assert.ok(legacy.configured && !legacy.enabled && !legacy.analyze);
    await updated.request('two', owner, encode(set), setup());
    updated.clear();
    assert.equal((await updated.request('two', owner, check, setup())).enabled, true);
    assert.equal(calls, 1);
    for (const status of [401, 402, 403]) {
      const unavailable = createAssistant(async () => new Response('', { status }));
      await unavailable.request('one', owner, encode(set), setup());
      const failed = await unavailable.request('one', owner, encode({ op: 'ask', question: 'test' }), setup());
      assert.equal(failed.enabled, false);
      unavailable.clear();
      assert.equal((await unavailable.request('two', owner, check, setup())).enabled, false);
      unavailable.clear();
    }
    await updated.request('one', owner, encode({ op: 'forget' }), setup());
    assert.equal((await updated.request('two', owner, check, setup())).configured, false);
    assert.equal(readdirSync(dir).length, 0);
    updated.clear();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it('desktop vault is encrypted, versioned, bound to the device and principal', () => {
  const dir = mkdtempSync(join(tmpdir(), 'campus-vault-'));
  try {
    const store = new ConfigStore(dir);
    const channel = desktopChannel();
    const device = randomBytes(32).toString('hex');
    channel.receive('device ' + device);
    const prefs = { tasks: [{ name: 'private coursework' }] };
    const write = (rev: string) => channel.vault(store, principal, encode({ op: 'copy', rev, prefs }));
    let rev = write('').rev;
    assert.throws(() => write(''));
    for (let i = 0; i < 8; i++) rev = write(rev).rev;
    const load = encode({ op: 'load' });
    const data = channel.vault(store, principal, load);
    assert.equal(data.history.length, 7);
    assert.ok('saved' in data);
    assert.deepEqual(data.saved.prefs, prefs);
    assert.throws(() => channel.vault(store, 'other', load));
    const other = desktopChannel();
    other.receive('device ' + randomBytes(32).toString('hex'));
    assert.throws(() => other.vault(store, principal, load));
    assert.ok(
      readdirSync(dir).every((file) => !readFileSync(join(dir, file), 'utf8').includes('private coursework'))
    );
    assert.ok(!JSON.stringify(channel.about()).includes(device));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it('academic reminders rebuild using Beijing time and identify room changes without sending the account name', () => {
  const schedule = (room: string) => ({
    semesterId: '1',
    syncedAt: 1,
    courses: [
      {
        courseName: '示例课',
        courseId: '1',
        room,
        teacher: '',
        weeks: [1],
        weeksText: '1',
        slots: [{ dayOfWeek: 1, startSection: 1, endSection: 2 }],
      },
    ],
  });
  const result = academicQueue(
    { v: 1, principal, schedule: schedule('A') },
    { v: 1, principal, schedule: schedule('B') },
    '2032-01-05',
    ['上课']
  );
  assert.match(result.changes[0]!, /A → .*B/);
  assert.equal(result.entries[0]?.[1], Date.parse('2032-01-05T08:30:00+08:00'));
  assert.ok(!JSON.stringify(result).includes(principal));
});

it('keeps the latest grade notification scoped to the active account', () => {
  const channel = desktopChannel();
  channel.gradeNotice(principal, ['one', 'two']);
  channel.receive('action grade');
  assert.deepEqual(channel.poll(principal).grades, ['one', 'two']);
  assert.equal(channel.poll('another').grades, undefined);
  channel.receive('action exams');
  assert.equal(channel.poll(principal).grades, undefined);
});

it('backs up portable preferences daily, rejects stale writes and deletes only a selected snapshot', () => {
  for (const platform of ['android', 'ios', 'harmony', 'web'] as const) {
    const base = mkdtempSync(join(tmpdir(), 'campus-portable-'));
    try {
      const store = new ConfigStore(base);
      const channel = desktopChannel(platform);
      assert.equal(channel.about().platform, platform);
      const vault = (body: object) => channel.vault(store, principal, encode(body));
      const prefs = { tasks: [{ id: 'fixture-local-task' }] };
      const { rev } = vault({ op: 'copy', rev: '', prefs });
      assert.throws(() => vault({ op: 'save', rev: '', prefs }), /其他窗口/);
      assert.throws(() => channel.vault(store, 'other', encode({ op: 'load' })), /账号/);
      assert.equal(vault({ op: 'daily', rev }).history.length, 1);
      const old = { at: Date.now() - 90000000, prefs };
      store.desktopRecord(principal, 'workspace', { rev, saved: old, history: [old] });
      assert.equal(vault({ op: 'daily', rev }).history.length, 2);
      assert.equal(vault({ op: 'daily', rev }).history.length, 2);
      const after = vault({ op: 'discard', rev, prefs: { at: old.at } });
      assert.equal(after.history.length, 1);
      const loaded = vault({ op: 'load' });
      assert.ok('saved' in loaded);
      assert.deepEqual(loaded.saved.prefs, prefs);
      let latest = rev;
      for (let i = 0; i < 9; i++) latest = vault({ op: 'copy', rev: latest, prefs }).rev;
      assert.equal(vault({ op: 'load' }).history.length, 7);
      for (const file of readdirSync(base, { withFileTypes: true }))
        if (file.isFile()) assert.ok(!readFileSync(join(base, file.name)).includes('fixture-local-task'));
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  }
});
