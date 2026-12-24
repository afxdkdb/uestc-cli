import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AppError } from '../src/core/errors.js';
import {
  CHARGER_CENTERS,
  fetchCampusMapTile,
  fetchChargerOutlets,
  fetchChargerStations,
  isAllowedCampusTile,
  normalizeStation,
  parseChargerCampus,
} from '../src/modules/charger.js';
import { renderDashboardHtml } from '../src/ui/dashboard.js';

describe('charger module', () => {
  it('uses fixed campus centers and omits unrelated nearby or cross-campus results', async () => {
    assert.equal(parseChargerCampus(null), 'qsh');
    assert.equal(parseChargerCampus('sh'), 'sh');
    assert.throws(() => parseChargerCampus('other'), AppError);
    const rows = [
      { stationId: 1, stationName: '电子科大沙河校区西门', ...CHARGER_CENTERS.sh, freeNum: 2, switchType: 8 },
      { stationId: 2, stationName: '附近小区', ...CHARGER_CENTERS.sh, freeNum: 9 },
      { stationId: 3, stationName: '清水河校区商业街', ...CHARGER_CENTERS.qsh, freeNum: 4 },
      { stationId: 4, stationName: '电子科大沙河校区保卫处', longitude: 100, latitude: 21, freeNum: 1 },
    ];
    for (const campus of ['qsh', 'sh'] as const) {
      const result = await fetchChargerStations(async (_, init) => {
        const body = JSON.parse(String(init?.body));
        assert.equal(body.latitude, CHARGER_CENTERS[campus].latitude);
        assert.equal(body.longitude, CHARGER_CENTERS[campus].longitude);
        assert.equal(body.userLatitude, body.latitude);
        assert.equal(body.userLongitude, body.longitude);
        return Response.json({ code: 1, data: { elecStationData: [...rows, rows[0]] } });
      }, campus);
      assert.equal(result.campus, campus);
      assert.deepEqual(result.center, CHARGER_CENTERS[campus]);
      assert.deepEqual(result.stations.map(s => s.stationId), campus === 'sh' ? [1, 4] : [3]);
      assert.equal(result.stations[0]?.distance, 0);
      assert.equal(result.summary.totalFreeOutlets, campus === 'sh' ? 3 : 4);
      assert.equal(result.summary.locatedStations, 1);
    }
  });

  it('normalizeStation keeps campus stations, clears bogus far-away coords, and drops off-campus sites', () => {
    const ok = normalizeStation({
      stationId: 120204,
      stationName: '清水河校区创新中心3号充电桩',
      stationNo: 'S120204',
      address: '成都市郫都区电子科技大学(清水河校区)-成电国际创新中心',
      latitude: 30.74681,
      longitude: 103.924297,
      freeNum: 3,
      switchType: 8,
      distance: 263,
    });
    assert.ok(ok);
    assert.equal(ok.stationId, 120204);
    assert.equal(ok.freeNum, 3);
    assert.equal(ok.totalSlots, 8);
    assert.ok(ok.latitude !== null && ok.longitude !== null);

    // West gate station with erroneous airport coordinates is kept in list with null coords
    const badCoord = normalizeStation({
      stationId: 61021,
      stationName: '电子科大清水河校区西门3号电站',
      address: '西双版纳嘎洒国际机场',
      latitude: 21.973,
      longitude: 100.759,
      freeNum: 1,
      switchType: 8,
      distance: 1024865,
    });
    assert.ok(badCoord);
    assert.equal(badCoord.latitude, null);
    assert.equal(badCoord.longitude, null);

    // Unrelated off-campus site is filtered out
    const offCampus = normalizeStation({
      stationId: 999999,
      stationName: '成都医学城二期1号',
      address: '三医创新中心二期智慧医疗产业园',
      latitude: 30.69,
      longitude: 103.82,
      freeNum: 5,
      switchType: 8,
    });
    assert.equal(offCampus, null);
  });

  it('fetchChargerStations parses and summarizes stations', async () => {
    const res = await fetchChargerStations(async () => {
      return new Response(
        JSON.stringify({
          code: '1',
          msg: '成功',
          data: {
            elecStationData: [
              {
                stationId: 120204,
                stationName: '清水河校区创新中心3号充电桩',
                address: '电子科技大学清水河校区',
                latitude: 30.74681,
                longitude: 103.924297,
                freeNum: 2,
                switchType: 8,
              },
              {
                stationId: 177968,
                stationName: '成电国际创新中心D区3号充电桩',
                address: '电子科技大学清水河校区',
                latitude: 30.74681,
                longitude: 103.924297,
                freeNum: 0,
                switchType: 8,
              },
            ],
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    });
    assert.equal(res.summary.stationCount, 2);
    assert.equal(res.summary.freeStations, 1);
    assert.equal(res.summary.fullStations, 1);
    assert.equal(res.summary.totalFreeOutlets, 2);
    assert.equal(res.summary.locatedStations, 2);
  });

  it('fetchChargerOutlets fetches outlets and enriches busy ones with power, fee, and duration', async () => {
    const res = await fetchChargerOutlets(120204, async (input) => {
      const url = String(input);
      if (url.includes('/outlet/station/outlets/120204')) {
        return new Response(
          JSON.stringify({
            code: '1',
            data: [
              { outletSerialNo: 1, outletNo: 'O22071401189593', currentChargingRecordId: 1 },
              { outletSerialNo: 2, outletNo: 'O22071401190602', currentChargingRecordId: 2 },
              { outletSerialNo: 3, outletNo: 'O22071401191611', currentChargingRecordId: 99 },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (url.includes('/charging/outlet/O22071401190602')) {
        return new Response(
          JSON.stringify({
            code: '1',
            data: {
              powerFee: { billingPower: '223W' },
              usedfee: '0.65',
              usedmin: 84,
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      return new Response('not found', { status: 404 });
    });

    assert.equal(res.counts.free, 1);
    assert.equal(res.counts.busy, 1);
    assert.equal(res.counts.broken, 1);
    const busy = res.outlets.find((o) => o.serial === 2);
    assert.ok(busy);
    assert.equal(busy.powerW, 223);
    assert.equal(busy.fee, 0.65);
    assert.equal(busy.usedMin, 84);
  });

  it('preserves decimal power and distinguishes missing readings from zero', async () => {
    for (const [billingPower, expected] of [
      ['12.5W', 12.5], ['0.25 kW', 250], [0, 0], [undefined, null], ['1-2W', null],
    ] as const) {
      const result = await fetchChargerOutlets(1, async input => Response.json({
        code: 1,
        data: String(input).includes('/station/outlets/')
          ? [{ outletSerialNo: 1, outletNo: 'test1', currentChargingRecordId: 2 }]
          : { powerFee: { billingPower } },
      }));
      assert.equal(result.outlets[0]?.powerW, expected);
      assert.equal(result.outlets[0]?.usedMin, null);
    }
  });

  it('hides the charger tab and panel in the offline server', () => {
    const html = renderDashboardHtml({ nonce: 'testnonce123456', offlinePlanner: true });
    assert.doesNotMatch(html, /data-view="charger"|id="view-charger"/);
  });

  it('rejects invalid stationId and out-of-bounds map tiles', async () => {
    await assert.rejects(
      () => fetchChargerOutlets(-1),
      (err: unknown) => err instanceof AppError && err.kind === 'input'
    );
    assert.equal(isAllowedCampusTile(16, 51686, 26901), true);
    assert.equal(isAllowedCampusTile(5, 10, 10), false);
    assert.equal(isAllowedCampusTile(16, 0, 0), false);
    await assert.rejects(
      () => fetchCampusMapTile(16, 0, 0),
      (err: unknown) => err instanceof AppError && err.kind === 'input'
    );
  });

  it('renders charger tab after inbox in live dashboard HTML', () => {
    const html = renderDashboardHtml({ nonce: 'testnonce123456' });
    const inboxIdx = html.indexOf('data-view="inbox"');
    const chargerIdx = html.indexOf('data-view="charger"');
    assert.ok(inboxIdx > 0);
    assert.ok(chargerIdx > inboxIdx);
    assert.ok(html.includes('id="view-charger"'));
    assert.ok(html.includes('充电桩查找'));
  });
});
