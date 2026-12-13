const test = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');

process.env.EXPO_PUBLIC_ENABLE_DEMO_PROFILE = 'true';
process.env.EXPO_PUBLIC_API_URL = 'https://test.invalid/api';

// Compile only the service graph. Replace native storage with its asynchronous contract.
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  module._compile(outputText, filename);
};
const memory = new Map();
const storage = require.resolve('@react-native-async-storage/async-storage');
require.cache[storage] = { loaded: true, exports: {
  async getItem(key) { return memory.get(key) ?? null; },
  async setItem(key, value) { memory.set(key, value); },
} };
const { getAlmatyDateIso } = require('../src/utils/almatyTime.ts');
const auth = require('../src/services/authService.ts');
const { getBookingService } = require('../src/services/bookingService.ts');
const store = require('../src/services/appointmentStore.ts');
const service = getBookingService();
const date = getAlmatyDateIso(2);
const input = { date, time: '09:00', branchId: '1', serviceId: '10', staffId: '222',
  branchName: 'Центр 1', serviceTitle: 'Приём', staffName: 'Алия Иванова' };
const slots = (branch) => service.getSlots(branch, branch + '0', '222', date, 1800);

test('demo credentials and two separate schedules', async () => {
  await assert.rejects(auth.loginWithPassword('77771234567', 'incorrect', 'patient'));
  for (const role of ['doctor', 'patient']) {
    const session = await auth.loginWithPassword('77771234567', 'demo2026', role);
    assert.equal(session.user.role, role);
    assert.equal(auth.getAuthToken(), null);
  }
  assert.equal((await service.getBranches()).length, 2);
  assert.notDeepEqual(await service.getServices('1'), await service.getServices('2'));
  assert.equal((await slots('1'))[0].time, '09:00');
  assert.equal((await slots('2'))[0].time, '14:00');
});

test('only one concurrent booking succeeds, moving and cancelling release the slot', async () => {
  const results = await Promise.allSettled([service.createAppointment(input), service.createAppointment(input)]);
  assert.equal(results[0].status, 'fulfilled');
  assert.equal(results[1].reason.code, 'SLOT_TAKEN');
  const id = results[0].value.id;
  assert.equal((await slots('1')).length, 7);
  await service.rescheduleAppointment(id, '222', '10', date, '09:30');
  assert.equal((await slots('1'))[0].time, '09:00');
  await service.cancelAppointment(id);
  assert.equal((await slots('1')).length, 8);
  await assert.rejects(service.rescheduleAppointment(id, '222', '10', date, '09:30'));
});

test('protocol and question survive module reload, unrelated branch cannot publish', async () => {
  const receipt = await service.createAppointment({ ...input, time: '11:00' });
  await store.updateSavedAppointment(receipt.id, { question: 'Тестовый вопрос' });
  const visit = (await store.getSavedAppointments()).find(v => v.id === receipt.id);
  const protocol = { template: 'Приём', findings: 'Пример', plan: 'Тест' };
  await assert.rejects(store.publishDemoProtocol({ ...visit, branchId: '2' }, protocol));
  await store.publishDemoProtocol(visit, protocol);
  delete require.cache[require.resolve('../src/services/appointmentStore.ts')];
  const reloaded = require('../src/services/appointmentStore.ts');
  const saved = (await reloaded.getSavedAppointments()).find(v => v.id === receipt.id);
  assert.equal(saved.question, 'Тестовый вопрос');
  assert.deepEqual(saved.protocol, protocol);
  assert.equal(saved.status, 'completed');
  await assert.rejects(service.cancelAppointment(visit.id));
});

test('API session is isolated and uses the MY-DOC booking contract', async t => {
  const before = [...memory.values()];
  auth.setAuthSession({ token: 'fixture', user: { role: 'patient', phone: 'test' } });
  t.after(() => auth.clearAuthSession());
  assert.deepEqual(await store.getSavedAppointments(), []);
  const api = getBookingService();
  assert.notEqual(api, service);
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push([url, init]);
    return Response.json({ IsSuccess: true, Data: { id: 42, day: date, time_from: '09:00' } });
  });
  const created = await api.createAppointment({ ...input, countryId: '1', sourceId: '21',
    patient: { fullName: 'Fixture', phone: '70000000000', birthDate: '15.05.1990', sex: '1', iin: '000000000000' } });
  assert.equal(created.id, '42');
  await store.saveAppointment(store.appointmentToProfileVisit(input, created.id, 1800));
  await api.rescheduleAppointment(created.id, '222', '10', date, '09:00');
  await api.cancelAppointment(created.id, '1', '3');
  assert.deepEqual(calls.map(c => c[1].method), ['POST', 'PATCH', 'DELETE']);
  assert.equal(calls[0][1].headers.Authorization, 'fixture');
  assert.equal(JSON.parse(calls[0][1].body).cl_need_update, 0);
  assert.match(calls[2][0], /appointments\/42\?branch_id=1&calling_res=3$/);
  assert.deepEqual([...memory.values()], before);
  auth.clearAuthSession();
  assert.ok(!(await store.getSavedAppointments()).some(v => v.id === '42'));
});
