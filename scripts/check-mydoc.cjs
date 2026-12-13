// Read-only check using the app's TS services and Metro middleware on loopback.
const fs = require('node:fs');
const http = require('node:http');
const { parseEnv } = require('node:util');
const ts = require('typescript');
const { once } = require('node:events');

process.env.EXPO_PUBLIC_API_URL = 'metro';
process.env.EXPO_PUBLIC_MYDOC_TEST = 'true';
require.extensions['.ts'] = (mod, file) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  mod._compile(outputText, file);
};
const config = require('../metro.config.js');
const proxy = http.createServer(config.server.enhanceMiddleware((req, res) => res.writeHead(404).end(), {}));
async function check() {
  proxy.listen(0, '127.0.0.1');
  await once(proxy, 'listening');
  const hostUri = '127.0.0.1:' + (process.argv.includes('--local-metro') ? 8094 : proxy.address().port);
  require.cache[require.resolve('expo-constants')] = { loaded: true, exports: { default: { expoConfig: { hostUri } } } };
  require.cache[require.resolve('@react-native-async-storage/async-storage')] = { loaded: true, exports: {} };
  const auth = require('../src/services/authService.ts');
  const { getBookingService } = require('../src/services/bookingService.ts');
  const { getAlmatyDateIso } = require('../src/utils/almatyTime.ts');
  const env = parseEnv(fs.readFileSync('backend/.env', 'utf8'));
  async function login(role) {
    const prefix = 'TEST_' + role.toUpperCase();
    auth.setAuthSession(await auth.loginWithPassword(env[prefix + '_PHONE'], env[prefix + '_PASSWORD'], role));
    console.log(role, 'OK');
  }
  await login('patient');
  const api = getBookingService();
  const branches = await api.getBranches();
  console.log('branches', branches.length);
  const day = getAlmatyDateIso(1);
  for (const branch of branches) {
    const services = await api.getServices(branch.id);
    const service = services[0];
    if (!service) throw Error('No services');
    const staff = await api.getStaff(branch.id, service.id);
    if (!staff.length) throw Error('No staff');
    let dates = [];
    let selected = day;
    let slots = await api.getSlots(branch.id, service.id, staff[0].id, day, service.durationSeconds, d => { dates = d; });
    if (!slots.length && dates.some(d => d > day)) {
      selected = dates.find(d => d > day);
      slots = await api.getSlots(branch.id, service.id, staff[0].id, selected, service.durationSeconds);
    }
    console.log('branch', branch.id, 'services', services.length, 'staff', staff.length, 'slots', selected, slots.length);
  }
  console.log('configured doctor services', (await api.getServices(branches[0].id, env.TEST_DOCTOR_ID)).length);
  console.log('KZ', (await api.getCountries()).some(c => c.code === 'KZ'));
  console.log('sources', (await api.getPatientSources()).length);
  const { loadVisits, doctorJournal, getExams } = require('../src/services/mobileRecords.ts');
  console.log('visits', (await loadVisits()).length);
  console.log('exams', (await getExams()).length);
  auth.logout();
  await login('doctor');
  console.log('doctor visits', (await doctorJournal(branches[0].id, day)).length);
  auth.logout();
}
check().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => proxy.close());
