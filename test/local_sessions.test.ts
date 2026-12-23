import assert from 'node:assert/strict';
import test from 'node:test';
import { localSessions, readSessionToken } from '../src/ui/localSessions.js';

test('launch and browser credentials are single-purpose, time-limited and revocable', () => {
  let now = 0;
  const auth = localSessions(false, () => now);
  const expired = auth.issueLink();
  now += 120_000;
  assert.equal(auth.exchange([expired]), undefined);
  const create = () => {
    const link = auth.issueLink();
    assert.equal(auth.authenticate(link),undefined);
    const token = readSessionToken(auth.exchange([link]));
    assert.ok(token && auth.authenticate(token));
    assert.equal(auth.exchange([link]),undefined);
    return token;
  };
  const idle = create();
  now += 2 * 3600_000;
  assert.equal(auth.authenticate(idle),undefined);
  const regular = create();
  for (let h = 1; h < 24; h++) {
    now += 3600_000;
    assert.ok(auth.authenticate(regular));
  }
  now += 3600_000;
  assert.equal(auth.authenticate(regular),undefined);
  const first = create();
  for (let i = 0; i < 8; i++) create();
  assert.equal(auth.authenticate(first),undefined);
  const current = create();
  const next = readSessionToken(auth.rotate());
  assert.equal(auth.authenticate(current),undefined);
  assert.ok(auth.authenticate(next));
  auth.clear();
  assert.equal(auth.authenticate(next),undefined);
});

test('native sessions are bound to the private runtime and still rotate at login', () => {
  let now = 0;
  const auth = localSessions(true, () => now);
  const initial = readSessionToken(auth.exchange([auth.issueLink()]));
  now += 25 * 3600_000;
  assert.ok(auth.authenticate(initial));
  const fresh = readSessionToken(auth.rotate());
  assert.equal(auth.authenticate(initial),undefined);
  assert.ok(auth.authenticate(fresh));
  auth.clear();
  assert.equal(auth.authenticate(fresh),undefined);
});
