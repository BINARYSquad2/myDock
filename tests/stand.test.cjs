const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

process.env.EXPO_PUBLIC_API_URL = 'https://stand.invalid/api';
process.env.EXPO_PUBLIC_MYDOC_TEST = 'true';
require.extensions['.ts'] = (mod, file) => {
  mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText, file);
};
require.cache[require.resolve('@react-native-async-storage/async-storage')] = { loaded: true, exports: {} };
const { metroAddress } = require('../src/services/apiBase.ts');
const auth = require('../src/services/authService.ts');
const { getBookingService } = require('../src/services/bookingService.ts');

test('Expo Go local and tunnel origins share a fixed proxy path', () => {
  assert.equal(metroAddress('exp://192.168.1.5:8081'), 'http://192.168.1.5:8081/mydock-api');
  assert.equal(metroAddress('project.exp.direct:80'), 'https://project.exp.direct/mydock-api');
  assert.equal(metroAddress('mydock.up.railway.app'), 'https://mydock.up.railway.app/mydock-api');
  assert.equal(metroAddress('exp://name@host'), '');
});

test('known patient sends only scheduling parameters and selected source', async t => {
  auth.setAuthSession({ token: 'fixture', user: { role: 'patient', phone: 'fixture' } });
  const fetch = t.mock.method(global, 'fetch', async () => Response.json({ IsSuccess: true, Data: { id: 9 } }));
  await getBookingService().createAppointment({
    patient: { phone: 'fixture', fullName: 'fixture', iin: 'fixture' },
    countryId: '1', sourceId: '54', serviceId: '101', branchId: '2', staffId: '20',
    date: '2026-12-15', time: '11:00',
  });
  assert.equal(fetch.mock.callCount(), 1);
  const [url, init] = fetch.mock.calls[0].arguments;
  assert.equal(url, 'https://stand.invalid/api/appointments');
  assert.deepEqual(JSON.parse(init.body), {
    country_id: 1, source: 54, service_ids: '101', branch_id: 2, master_id: 20, day: '2026-12-15', time_from: '11:00',
  });
  auth.clearAuthSession();
});

test('available dates do not turn another day into a bookable slot', async t => {
  auth.setAuthSession({ token: 'fixture', user: { role: 'patient', phone: 'fixture' } });
  t.mock.method(global, 'fetch', async () => Response.json({ IsSuccess: true, Data: {
    date: '2026-12-15', available_dates: ['2026-12-15'], slots: [{ from_time: '10:00', to_time: '11:00' }],
  }}));
  let dates;
  const api = getBookingService();
  assert.deepEqual(await api.getSlots('2','101','20','2026-12-14',1800, list => { dates = list; }), []);
  assert.deepEqual(dates, ['2026-12-15']);
  assert.deepEqual((await api.getSlots('2','101','20','2026-12-15',1800)).map(s => s.time), ['10:00','10:30']);
  auth.clearAuthSession();
});
