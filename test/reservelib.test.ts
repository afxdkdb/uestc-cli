import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { UestcAuth } from '../src/auth/idas.js';
import { SubsystemManager } from '../src/auth/subsystem.js';
import { ConfigStore } from '../src/core/config.js';
import { AppError } from '../src/core/errors.js';
import { ReserveLibService } from '../src/modules/reservelib.js';

function createTestReserveLib(handler: (url: string) => { status?: number; location?: string; body: string }) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-rlib-test-'));
  const store = new ConfigStore(tmpDir);
  const auth = new UestcAuth({
    store,
    httpConfig: {
      allowLoopbackForTest: true,
      fetchImpl: async (input) => {
        const url = String(input);
        const res = handler(url);
        const headers: Record<string, string> = { 'content-type': 'application/json' };
        if (res.location) headers.location = res.location;
        return new Response(res.body, {
          status: res.status ?? 200,
          headers,
        });
      },
    },
  });
  const subs = new SubsystemManager(auth);
  return {
    service: new ReserveLibService(auth, subs, 'https://reservelib.uestc.edu.cn'),
    cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }),
  };
}

test('ReserveLibService completes 3-hop CAS bootstrap and parses seatMenu & roomMenu', async () => {
  let authed = false;
  const { service, cleanup } = createTestReserveLib((url) => {
    if (url.includes('/ic-web/auth/address')) {
      return {
        body: JSON.stringify({
          code: 0,
          data: 'https://reservelib.uestc.edu.cn/authcenter/toLoginPage?uuid=abc',
        }),
      };
    }
    if (url.includes('/authcenter/toLoginPage')) {
      return {
        status: 302,
        location: 'https://webvpn.uestc.edu.cn/https/7772/authserver/login?service=https%3A%2F%2Freservelib.uestc.edu.cn%2F',
        body: '',
      };
    }
    if (url.startsWith('https://idas.uestc.edu.cn/authserver/login')) {
      return {
        status: 302,
        location: 'https://reservelib.uestc.edu.cn/authcenter/doAuth/abc?ticket=ST-1-demo',
        body: '',
      };
    }
    if (url.includes('/authcenter/doAuth/')) {
      authed = true;
      return { status: 200, body: '<html>ok</html>' };
    }
    if (!authed) {
      return { body: JSON.stringify({ code: 300, message: '用户未登录' }) };
    }
    if (url.includes('/ic-web/seatMenu')) {
      return {
        body: JSON.stringify({
          code: 0,
          data: [
            {
              id: 1,
              name: '清水河校区',
              totalCount: 100,
              remainCount: 80,
              children: [{ id: 11, name: '一层', totalCount: 100, remainCount: 80, children: [] }],
            },
          ],
        }),
      };
    }
    if (url.includes('/ic-web/roomMenu')) {
      return {
        body: JSON.stringify({
          code: 0,
          data: [{ uuid: 'u1', kindId: 1001, kindName: '单人研修室', kindClass: 1, kindProp: 2 }],
        }),
      };
    }
    return { status: 404, body: '{}' };
  });

  try {
    const seats = await service.getSeatAvailability();
    assert.equal(seats.totalSeats, 100);
    assert.equal(seats.remainSeats, 80);
    assert.equal(seats.occupancyPct, 20);
    assert.equal(seats.campuses[0]?.children[0]?.name, '一层');

    const rooms = await service.getStudyRoomMenu();
    assert.equal(rooms.count, 1);
    assert.equal(rooms.rooms[0]?.kindName, '单人研修室');
  } finally {
    cleanup();
  }
});

test('ReserveLibService rejects untrusted redirect host in auth/address', async () => {
  const { service, cleanup } = createTestReserveLib((url) => {
    if (url.includes('/ic-web/auth/address')) {
      return {
        body: JSON.stringify({
          code: 0,
          data: 'https://evil.example/steal',
        }),
      };
    }
    return { status: 404, body: '{}' };
  });

  try {
    await assert.rejects(
      () => service.getSeatAvailability(),
      (err: unknown) => err instanceof AppError && err.kind === 'security'
    );
  } finally {
    cleanup();
  }
});
