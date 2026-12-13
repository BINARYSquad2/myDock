const test = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');

process.env.EXPO_PUBLIC_API_URL = 'https://fixture.invalid/api';
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  module._compile(outputText, filename);
};

const memory = new Map();
const secure = require.resolve('expo-secure-store');
require.cache[secure] = { loaded: true, exports: {
  async setItemAsync(key, value) { memory.set(key, value); },
  async getItemAsync(key) { return memory.get(key); },
  async deleteItemAsync(key) { memory.delete(key); },
} };
const storage = require.resolve('@react-native-async-storage/async-storage');
require.cache[storage] = { loaded: true, exports: {
  async getItem(key) { return memory.get(key); },
  async setItem(key, value) { memory.set(key, value); },
} };

const { tasksFor, examplePlan, reminderTime } = require('../src/services/carePlan.ts');
const auth = require('../src/services/authService.ts');
const { getBookingService } = require('../src/services/bookingService.ts');
const { storeDraft, readDraft } = require('../src/services/bookingDraft.ts');
const { getSavedAppointments, updateSavedAppointment, publishDemoProtocol } = require('../src/services/appointmentStore.ts');

function login(phone) {
  auth.setAuthSession({ token: 'session-' + phone, user: { phone, role: 'patient' } });
}

test('course crosses leap day, control dates are relative to visit in Almaty', () => {
  const tasks = tasksFor({ date: '28.02.2028', protocol: { plan: examplePlan } });
  assert.deepEqual(tasks.map(t => t.day), ['2028-02-28', '2028-02-29', '2028-03-01', '2028-03-06', '2028-03-13']);
  assert.equal(tasks.at(-1).kind, 'visit');
  assert.equal(new Date(reminderTime(tasks[0])).toISOString(), '2028-02-28T15:00:00.000Z');
  assert.equal(new Date(reminderTime(tasks[3])).toISOString(), '2028-03-06T04:00:00.000Z');
});

test('ambiguous instructions never become timed reminders', () => {
  const lines = ['Не повторять анализ через 14 дней', 'Курс: тест | 2 дня | 25:00', 'Контроль: тест | через 600 дней'];
  const tasks = tasksFor({ date: '01.01.2027', protocol: { plan: lines.join('\n') } });
  assert.deepEqual(tasks.map(t => t.title), lines);
  assert.ok(tasks.every(t => t.kind === 'note' && reminderTime(t) === 0));
});

test('plan progress survives reload, changed recommendations clear old marks', async () => {
  const visit = (await getSavedAppointments()).find(v => v.status === 'completed');
  await updateSavedAppointment(visit.id, { completedTasks: ['0-0'], reminders: { '0-1': 'test-id' } });
  const read = async () => (await getSavedAppointments()).find(v => v.id === visit.id);
  await publishDemoProtocol(visit, { ...visit.protocol, findings: 'Changed conclusion' });
  assert.deepEqual((await read()).completedTasks, ['0-0']);
  await publishDemoProtocol(visit, { ...visit.protocol, plan: 'Other plan' });
  assert.deepEqual((await read()).completedTasks, []);
  assert.deepEqual((await read()).reminders, {});
});

test('draft is limited to its account, mode and 24 hour window', async t => {
  const target = { branchId: '1', serviceId: '10', staffId: '222', date: '2099-10-01', time: '10:00' };
  login('100');
  await storeDraft(target);
  assert.deepEqual(await readDraft(), target);
  login('200');
  assert.equal(await readDraft(), undefined);
  auth.clearAuthSession();
  assert.equal(await readDraft(), undefined);
  login('100');
  const now = Date.now();
  t.mock.method(Date, 'now', () => now + 86400001);
  assert.equal(await readDraft(), undefined);
  await storeDraft();
  auth.clearAuthSession();
});

test('directory reads coalesce and retry, slots stay fresh, mutations never retry', async t => {
  login('300');
  const service = getBookingService();
  let reads = 0;
  let slots = 0;
  let writes = 0;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (init.method) {
      writes++;
      throw new TypeError('lost response');
    }
    if (url.includes('bookingavailability')) {
      slots++;
      return Response.json({ IsSuccess: true, Data: { date: '2099-10-01', slots: [] } });
    }
    if (++reads === 1) throw new TypeError('weak network');
    return Response.json({ IsSuccess: true, Data: [{ id: 1, name: 'Fixture' }] });
  });
  await Promise.all([service.getBranches(), service.getBranches()]);
  await service.getBranches();
  assert.equal(reads, 2);
  for (let i = 0; i < 2; i++) await service.getSlots('1', '10', '222', '2099-10-01', 1800);
  assert.equal(slots, 2);
  await assert.rejects(service.cancelAppointment('1'), { code: 'NETWORK_ERROR' });
  assert.equal(writes, 1);
  login('400');
  await service.getBranches();
  assert.equal(reads, 3);
  auth.clearAuthSession();
});

const { doctorAgenda, chartFor } = require('../src/services/doctorFlow.ts');
const { parseOrders, formatOrders } = require('../src/services/protocolOrders.ts');

test('doctor agenda excludes other doctors and cancellations, charts exclude future and other clinics', () => {
  const sample = { id: 'now', branchId: '1', staffId: '222', date: '02.01.2027', time: '10:00', status: 'upcoming' };
  const earlier = { ...sample, id: 'earlier', status: 'completed', time: '09:00', protocol: { plan: 'test' } };
  const agenda = doctorAgenda([
    sample, earlier, { ...sample, id: 'cancel', status: 'cancelled' }, { ...sample, staffId: '1' },
    { ...earlier, id: 'other', branchId: '2', date: '23.12.2026' },
    { ...earlier, id: 'later', date: '03.01.2027' },
  ], '2027-01-02');
  assert.equal(agenda.remaining, 1);
  assert.equal(agenda.completed, 1);
  assert.deepEqual(agenda.daily.map(v => v.id), ['earlier', 'now']);
  assert.deepEqual(chartFor(agenda.records, sample).map(v => v.id), ['earlier']);
  assert.equal(agenda.history.length, 3);
});

test('structured editor retains existing plans and generates tasks without manual formatting', () => {
  const orders = parseOrders(examplePlan);
  assert.equal(formatOrders(orders), examplePlan);
  orders[0].days = '2';
  orders[0].time = '07:45';
  orders[2].days = '21';
  const plan = formatOrders(orders);
  const tasks = tasksFor({ date: '12.12.2026', protocol: { plan } });
  assert.equal(tasks.length, 4);
  assert.equal(tasks[1].time, '07:45');
  assert.equal(tasks[3].day, '2027-01-02');
  assert.equal(formatOrders(parseOrders('Свободная рекомендация')), 'Свободная рекомендация');
  assert.throws(() => formatOrders([]));
  assert.throws(() => formatOrders([{ ...orders[0], days: '0' }]));
  assert.throws(() => formatOrders([{ ...orders[0], time: '29:20' }]));
  assert.throws(() => formatOrders([{ ...orders[0], days: '32' }]));
  assert.throws(() => formatOrders([{ ...orders[0], title: ' ' }]));
  assert.throws(() => formatOrders([{ type: 'Заметка', title: examplePlan.split('\n')[0] }]));
});

test('patient autofill is scoped to a single patient session', () => {
  const patient = { fullName: 'Fixture', phone: '100', iin: '000000000000' };
  auth.clearAuthSession();
  auth.rememberPatient(patient);
  assert.equal(auth.getRememberedPatient(), undefined);
  login('100');
  auth.rememberPatient(patient);
  assert.equal(auth.getRememberedPatient().phone, '100');
  login('200');
  assert.equal(auth.getRememberedPatient(), undefined);
  auth.rememberPatient(patient);
  auth.clearAuthSession();
  assert.equal(auth.getRememberedPatient(), undefined);
  auth.setAuthSession({ token: 'doctor', user: { phone: '100', role: 'doctor' } });
  auth.rememberPatient(patient);
  assert.equal(auth.getRememberedPatient(), undefined);
  auth.clearAuthSession();
});

test('preferences persist and refresh shared styles and translations', async () => {
  const { themed, colors } = require('../src/theme.ts');
  const styles = themed(() => ({ bg: colors.background }));
  const light = styles.bg;
  const { updatePreferences, preferences, loadPreferences } = require('../src/preferences.ts');
  const { tr } = require('../src/i18n.ts');
  await updatePreferences({ dark: true, language: 'kk', visits: false });
  assert.equal(tr('Настройки'), 'Баптаулар');
  assert.notEqual(styles.bg, light);
  const saved = memory.get('mydock.preferences.v1');
  await updatePreferences({ dark: false, language: 'en', visits: true });
  assert.equal(styles.bg, light);
  assert.equal(tr('Тёмный режим'), 'Dark mode');
  memory.set('mydock.preferences.v1', saved);
  await loadPreferences();
  assert.equal(preferences().visits, false);
  assert.equal(tr('Врачи'), 'Дәрігерлер');
  assert.notEqual(styles.bg, light);
});

test('catalog provides doctors, diagnostics and labs in demo', async () => {
  const { serviceTitle, categoryMatches } = require('../src/services/catalog.ts');
  const { demoBooking } = require('../src/services/demoBooking.ts');
  assert.equal(serviceTitle('УЗИ почее'), 'УЗИ почек');
  assert.equal(serviceTitle('УЗИ почек'), 'УЗИ почек');
  assert.equal(categoryMatches('Консультация инфекциониста', 'diagnostics'), false);
  const data = (await Promise.all((await demoBooking.getBranches()).map(b => demoBooking.getServices(b.id)))).flat();
  for (const category of ['diagnostics','labs']) {
    const service = data.find(x => categoryMatches(x.title, category));
    assert.ok(service);
    assert.ok((await demoBooking.getStaff(service.branchId, service.id)).length);
  }
});

test('charts do not mix patients of one doctor in one clinic', () => {
  const { chartFor } = require('../src/services/doctorFlow.ts');
  const visit = { id: '1', patientId: 'p', staffId: 'd', branchId: 'a', time: '12:00', date: '01.01.2026' };
  const prior = { ...visit, id: '2', time: '11:00', protocol: {} };
  assert.deepEqual(chartFor([prior, { ...prior, id: '3', patientId: 'another' }], visit), [prior]);
});
