// Web layer: Host header, Origin, cookie, CSRF, CSP, no command-execution routes, no HTML injection sinks.
import fs from 'node:fs';
import { raw, newClient, tryUpgrade, check, finish, HOST, ORIGIN } from './lib.mjs';

console.log('Host header (DNS rebinding)');
for (const h of ['evil.example', 'evil.example:8470', 'localhost', '10.0.0.5:8470']) {
  const r = await raw({ path: '/', headers: { Host: h } });
  check(`GET / with Host "${h}" is refused`, r.status === 421, `status ${r.status}`);
}
const ok = await raw({ path: '/' });
check('GET / with the real Host works', ok.status === 200);
const sc = [].concat(ok.headers['set-cookie'] || []).join(';');
check('session cookie is HttpOnly', /HttpOnly/i.test(sc));
check('session cookie is SameSite=Strict', /SameSite=Strict/i.test(sc));
check('CSP forbids inline script and foreign sources', /script-src 'self'/.test(ok.headers['content-security-policy'] || '') && /default-src 'none'/.test(ok.headers['content-security-policy'] || ''));
check('CSP forbids framing', /frame-ancestors 'none'/.test(ok.headers['content-security-policy'] || ''));
check('nosniff set', ok.headers['x-content-type-options'] === 'nosniff');

console.log('API session and CSRF');
const c = await newClient();
check('API without cookie is 401', (await raw({ path: '/api/state' })).status === 401);
check('API with forged cookie is 401', (await raw({ path: '/api/state', headers: { Cookie: 'sl_sid=' + 'a'.repeat(32) + '.' + 'b'.repeat(32) } })).status === 401);
check('API with valid cookie works', (await c.get('/state')).status === 200);
const post = (headers, ct = 'application/json') => raw({ method: 'POST', path: '/api/levels/L00/submit', body: '{"flag":"not-the-code"}', headers: { Cookie: c.cookie, 'Content-Type': ct, ...headers } });
check('POST without Origin is refused', (await post({})).status === 403);
check('POST from a foreign Origin is refused', (await post({ Origin: 'http://evil.example' })).status === 403);
check('POST from "null" Origin is refused', (await post({ Origin: 'null' })).status === 403);
check('POST with right Origin but form content type is refused', (await post({ Origin: ORIGIN }, 'application/x-www-form-urlencoded')).status === 415);
check('POST with right Origin works (a wrong code is a normal 200 answer)', (await post({ Origin: ORIGIN })).status === 200);
const put = await raw({ method: 'PUT', path: '/api/settings', body: { fontSize: 15 }, headers: { Cookie: c.cookie } });
check('PUT without Origin is refused', put.status === 403);

console.log('WebSocket handshake');
check('WS with correct Origin, Host and cookie opens', (await tryUpgrade({ origin: ORIGIN, cookie: c.cookie })) === 'opened');
check('WS from a foreign Origin is refused', (await tryUpgrade({ origin: 'http://evil.example', cookie: c.cookie })) === 403);
check('WS with no Origin is refused', (await tryUpgrade({ cookie: c.cookie })) === 403);
check('WS with foreign Host is refused', (await tryUpgrade({ host: 'evil.example', origin: ORIGIN, cookie: c.cookie })) === 421);
check('WS without cookie is refused', (await tryUpgrade({ origin: ORIGIN })) === 401);
check('WS for a locked level is refused', (await tryUpgrade({ origin: ORIGIN, cookie: c.cookie, path: '/ws/terminal?level=L01&role=target' })) === 403);
check('WS for a nonexistent level is refused', (await tryUpgrade({ origin: ORIGIN, cookie: c.cookie, path: '/ws/terminal?level=L99&role=target' })) === 403);
check('WS on another path is not served', (await tryUpgrade({ origin: ORIGIN, cookie: c.cookie, path: '/ws/other' })) === 404);

console.log('No host-command or Docker surface');
for (const p of ['/api/exec', '/api/run', '/api/docker', '/api/shell', '/api/command', '/api/containers']) {
  for (const m of ['GET', 'POST']) {
    const r = await c.api(m, p.slice(4), m === 'POST' ? {} : undefined);
    check(`${m} ${p} does not exist`, r.status === 404, `status ${r.status}`);
  }
}
const lv = await c.get('/levels/L00%3Brm%20-rf');
check('odd level id is rejected', lv.status === 404);
const trav = await raw({ path: '/vendor/xterm/%2e%2e/%2e%2e/package.json' });
check('static path traversal does not leak package.json', !/shellladder-app/.test(trav.text));
const trav2 = await raw({ path: '/..%2f..%2fetc/passwd' });
check('encoded traversal does not leak /etc/passwd', !/root:/.test(trav2.text));

console.log('Front end has no HTML-injection sinks');
const js = fs.readFileSync('/app/public/app.js', 'utf8');
for (const sink of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'eval(', 'new Function', 'srcdoc']) {
  check(`app.js does not use ${sink}`, !js.includes(sink));
}
const html = fs.readFileSync('/app/public/index.html', 'utf8');
check('index.html has no inline script', !/<script(?![^>]*\bsrc=)[^>]*>/i.test(html) && !/\son[a-z]+\s*=/i.test(html));

console.log('Error responses stay generic');
const bad = await raw({ method: 'POST', path: '/api/levels/L00/submit', body: '{bad json', headers: { Cookie: c.cookie, Origin: ORIGIN } });
check('malformed JSON is a clean 400', bad.status === 400 && !/at |node_modules/.test(bad.text));
finish('t01_web_security');
