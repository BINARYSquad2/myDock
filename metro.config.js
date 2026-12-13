const { getDefaultConfig } = require('expo/metro-config');
const http = require('node:http');

const config = getDefaultConfig(__dirname);
const previous = config.server.enhanceMiddleware;
const excluded = config.resolver.blockList;
config.resolver.blockList = [
  ...(Array.isArray(excluded) ? excluded : excluded ? [excluded] : []),
  /[/\\]backend[/\\]/, /[/\\]\.env(?:\..*)?$/,
];

// Expo Go reaches the loopback gateway through the same origin as the bundle.
config.server.enhanceMiddleware = (middleware, server) => {
  const next = previous ? previous(middleware, server) : middleware;
  return (req, res, done) => {
    if (/^\/(?:backend(?:\/|$)|\.env(?:[.?]|$))/i.test(req.url)) {
      res.writeHead(404).end();
      return;
    }
    if (!req.url.startsWith('/mydock-api/')) return next(req, res, done);
    const path = req.url.slice('/mydock-api'.length);
    const route = path.split('?')[0];
    const allowed = {
      GET: /^\/(branches|countries|patientsources|bookingservices|bookingstaff|bookingavailability|mobile\/(visits|exams))$/,
      POST: /^\/(auth\/(login|logout)|appointments)$/,
      PATCH: /^\/appointments\/\d+$/,
      DELETE: /^\/appointments\/\d+$/,
    };
    if (process.env.EXPO_PUBLIC_API_URL !== 'metro' || !allowed[req.method]?.test(route)) {
      res.writeHead(404).end();
      return;
    }
    const proxy = http.request({
      hostname: '127.0.0.1', port: 8080, path: '/api' + path, method: req.method,
      headers: { authorization: req.headers.authorization || '', 'content-type': 'application/json' },
    }, upstream => {
      res.writeHead(upstream.statusCode, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      upstream.pipe(res);
    });
    proxy.on('error', () => {
      if (!res.headersSent) res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end('{"error":"gateway_offline"}');
    });
    res.on('close', () => proxy.destroy());
    req.pipe(proxy);
  };
};
module.exports = config;
