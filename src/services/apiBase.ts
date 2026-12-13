const address = process.env.EXPO_PUBLIC_API_URL || process.env.EXPO_PUBLIC_BOOKING_API_URL || '';

export function metroAddress(hostUri?: string | null) {
  if (!hostUri) return '';
  const host = hostUri.replace(/^[a-z]+:\/\//i, '').split('/')[0];
  if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return '';
  const tunnel = /\.(?:exp\.direct|up\.railway\.app)(:\d+)?$/i.test(host) || /^(https|exps):/.test(hostUri);
  return (tunnel ? 'https://' + host.replace(/:80$/, '') : 'http://' + host) + '/mydock-api';
}

function metroOrigin() {
  // Native runtime is unnecessary for offline mode and Node contract tests.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const constants = require('expo-constants').default;
  return metroAddress(constants.expoConfig?.hostUri || constants.experienceUrl);
}

export const API_BASE_URL = address === 'metro' ? metroOrigin() : address.replace(/\/$/, '');
export const testStand = process.env.EXPO_PUBLIC_MYDOC_TEST === 'true' && process.env.EXPO_PUBLIC_ENABLE_DEMO_PROFILE !== 'true';
