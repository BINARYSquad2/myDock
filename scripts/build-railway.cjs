// Build the exact Expo Go manifests and launch bundles once, before deployment.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { setTimeout: delay } = require('node:timers/promises');
const out = path.resolve('.expo/railway');
const origin = 'http://127.0.0.1:8097';
const env = {
  ...process.env, CI: '1', EXPO_NO_TELEMETRY: '1', EXPO_OFFLINE: '1', EXPO_NO_DOTENV: '1',
  EXPO_PUBLIC_API_URL: 'metro', EXPO_PUBLIC_MYDOC_TEST: 'true', EXPO_PUBLIC_ENABLE_DEMO_PROFILE: 'false',
  EXPO_PUBLIC_TEST_BRANCH_IDS: '2,19', EXPO_PUBLIC_TEST_DOCTOR_ID: '436',
};
const metro = spawn(process.execPath, [
  'node_modules/expo/bin/cli', 'start', '--localhost', '--port', '8097', '--go',
  '--no-dev', '--minify', '--max-workers', '1',
], { env, stdio: 'inherit' });

async function build() {
  fs.mkdirSync(out, { recursive: true });
  for (let attempt = 0; ; attempt++) {
    if (metro.exitCode !== null || attempt >= 90) throw Error('Metro did not start');
    await delay(1000);
    const status = await fetch(origin + '/status').catch(() => null);
    if (status?.ok && (await status.text()).includes('packager-status:running')) break;
  }
  for (const platform of ['ios', 'android']) {
    const response = await fetch(origin, { headers: { 'Expo-Platform': platform, Accept: 'application/expo+json' } });
    if (!response.ok) throw Error('Expo manifest error ' + response.status);
    const manifest = await response.json();
    const url = new URL(manifest.launchAsset.url);
    if (url.searchParams.get('platform') !== platform || url.searchParams.get('dev') !== 'false') throw Error('Unexpected Expo URL');
    const bundle = await fetch(origin + url.pathname + url.search);
    if (!bundle.ok) throw Error((await bundle.text()).slice(0, 600));
    const bytes = Buffer.from(await bundle.arrayBuffer());
    if (bytes.length < 100000 || !bytes.includes('/mydock-api')) throw Error('Missing mobile gateway in bundle');
    fs.writeFileSync(path.join(out, platform + '.bundle'), bytes);
    fs.writeFileSync(path.join(out, platform + '.bundle.gz'), zlib.gzipSync(bytes));
    const { expoClient, expoGo } = manifest.extra;
    delete expoClient._internal;
    delete expoGo.username;
    if (expoGo.developer) delete expoGo.developer.projectRoot;
    const host = expoClient.hostUri;
    if (!host || !/^(localhost|127\.0\.0\.1):8097$/.test(host)) throw Error('Unexpected Metro authority: ' + host);
    manifest.launchAsset.url = 'https://MYDOCK_HOST/' + platform + '.bundle?v=' + manifest.id;
    const json = JSON.stringify(manifest).replaceAll('http://' + host, 'https://MYDOCK_HOST').replaceAll(host, 'MYDOCK_HOST');
    fs.writeFileSync(path.join(out, platform + '.json'), json);
    console.log(platform, manifest.runtimeVersion, bytes.length, 'bytes');
  }
  fs.cpSync('assets', path.join(out, 'assets/assets'), { recursive: true });
  for (const name of ['expo-router/assets', '@expo-google-fonts/material-symbols/400Regular']) {
    const from = path.join('node_modules', name);
    if (fs.existsSync(from)) fs.cpSync(from, path.join(out, 'assets', from), {
      recursive: true, filter: file => fs.statSync(file).isDirectory() || /\.(png|ttf|xml)$/.test(file),
    });
  }
}
build().catch(err => { console.error(err); process.exitCode = 1; }).finally(() => metro.kill());
