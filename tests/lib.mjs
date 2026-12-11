// Test helpers. Run inside the app container: docker compose exec -T app node /tests/<file>.mjs
// They talk to the real app over HTTP/WebSocket exactly like a browser would.
import { createRequire } from 'node:module';
import http from 'node:http';
const require = createRequire('/app/package.json');
export const WebSocket = require('ws');

const INTERNAL = 8470;                                   // where the app listens inside its container
export const PORT = Number(process.env.LADDER_PORT || 8470); // the published port: what browsers put in Host/Origin
export const HOST = `localhost:${PORT}`;
export const ORIGIN = `http://${HOST}`;

let passed = 0; let failed = 0; const failures = [];
export function check(name, cond, detail = '') {
  if (cond) { passed++; console.log(`  PASS  ${name}`); } else { failed++; failures.push(name); console.log(`  FAIL  ${name}${detail ? '  -> ' + detail : ''}`); }
}
export function finish(suite) {
  console.log(`\n${suite}: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
export const stripAnsi = (s) => s.replace(/\x1b\[[0-9;?]*[ -\/]*[@-~]/g, '').replace(/\x1b\][^\x07]*\x07/g, '').replace(/\x1b[=>]/g, '').replace(/\r/g, '');   // ESC = and ESC > are the keypad modes a pager (less) switches on and off
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Raw HTTP so tests can forge Host/Origin/cookie freely. */
export function raw({ method = 'GET', path = '/', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const h = { Host: HOST, ...headers };
    if (body !== undefined) { body = typeof body === 'string' ? body : JSON.stringify(body); h['Content-Type'] ??= 'application/json'; h['Content-Length'] = Buffer.byteLength(body); }
    const req = http.request({ host: '127.0.0.1', port: INTERNAL, method, path, headers: h }, (res) => {
      let data = ''; res.on('data', (c) => (data += c));
      res.on('end', () => { let json = null; try { json = JSON.parse(data); } catch { /* not json */ } resolve({ status: res.statusCode, headers: res.headers, text: data, json }); });
    });
    req.on('error', reject); if (body !== undefined) req.write(body); req.end();
  });
}

export async function newClient() {
  const r = await raw({ path: '/' });
  const sc = [].concat(r.headers['set-cookie'] || [])[0] || '';
  const cookie = sc.split(';')[0];
  const api = (method, path, body, extra = {}) => raw({
    method, path: '/api' + path, body,
    headers: { Cookie: cookie, ...(method !== 'GET' ? { Origin: ORIGIN } : {}), ...extra },
  });
  return { cookie, setCookie: sc, api, get: (p) => api('GET', p), post: (p, b = {}) => api('POST', p, b) };
}

/** A real terminal over the app's WebSocket. */
export function openTerm(client, { level = 'L00', role = 'target', cols = 80, rows = 24, origin = ORIGIN } = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${INTERNAL}/ws/terminal?level=${level}&role=${role}&cols=${cols}&rows=${rows}`,
      { headers: { Host: HOST, Origin: origin, Cookie: client.cookie } });
    const t = { ws, buf: '', events: [], session: null, closed: false, exit: null };
    ws.on('message', (data, isBinary) => {
      if (isBinary) { t.buf += data.toString('utf8'); return; }
      const m = JSON.parse(data.toString()); t.events.push(m);
      if (m.t === 'session') { t.session = m; resolve(t); }
      if (m.t === 'exit') t.exit = m;
      if (m.t === 'error') reject(Object.assign(new Error(`terminal refused: ${m.error}`), { wsError: m }));
    });
    ws.on('close', () => { t.closed = true; });
    ws.on('error', reject);
    ws.on('unexpected-response', (_q, res) => reject(Object.assign(new Error(`HTTP ${res.statusCode}`), { status: res.statusCode })));
    t.send = (s) => ws.send(JSON.stringify({ t: 'in', d: s }));
    t.resize = (c, r) => ws.send(JSON.stringify({ t: 'resize', cols: c, rows: r }));
    t.waitFor = async (re, ms = 8000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) { const m = t.buf.match(re); if (m) return m; await sleep(25); }
      throw new Error(`timeout waiting for ${re}; buffer tail: ${JSON.stringify(t.buf.slice(-300))}`);
    };
    /** Run a command line, return {out, status}. The marker uses %s so the echoed command never matches. */
    t.run = async (cmd, ms = 8000) => {
      t.buf = ''; const id = Math.random().toString(36).slice(2, 8);
      t.send(`${cmd}\n`); t.send(`printf '\\n@@END${id}:%s@@\\n' $?\n`);
      const m = await t.waitFor(new RegExp(`@@END${id}:(\\d+)@@`), ms);
      const out = t.buf.slice(0, m.index).replace(/\r/g, '');
      return { out, status: Number(m[1]) };
    };
    /** Like run(), but returns only the command's own output: BEG/END markers are printed on the same input line,
     *  so no prompt redraw or echoed command text lands between them. Do not pass commands that end in "&". */
    t.sh = async (cmd, ms = 8000) => {
      t.buf = ''; const id = Math.random().toString(36).slice(2, 8);
      t.send(`printf '\\n@@BEG%s@@\\n' ${id}; ${cmd}; printf '\\n@@END%s:%s@@\\n' ${id} $?\n`);
      const m = await t.waitFor(new RegExp(`@@END${id}:(\\d+)@@`), ms);
      const head = t.buf.slice(0, m.index);
      const b = head.indexOf(`@@BEG${id}@@`);
      let out = b < 0 ? head : head.slice(b + `@@BEG${id}@@`.length);
      out = out.replace(/\r/g, '').replace(/^\n/, '').replace(/\n$/, '');
      return { out, status: Number(m[1]) };
    };
    t.close = () => new Promise((r) => { if (t.closed) return r(); ws.once('close', r); ws.close(); });
    setTimeout(() => reject(new Error('open timeout')), 40000);   // the app provisions every unlocked level in a queue: right after a reset-all plus fast-forward the first open can wait behind it
  });
}

/** Upgrade request that should be refused. Resolves with the HTTP status or 'opened'. */
export function tryUpgrade({ host = HOST, origin, cookie, path = '/ws/terminal?level=L00&role=target' } = {}) {
  return new Promise((resolve) => {
    const headers = { Host: host };
    if (origin !== undefined) headers.Origin = origin;
    if (cookie) headers.Cookie = cookie;
    const ws = new WebSocket(`ws://127.0.0.1:${INTERNAL}${path}`, { headers });
    ws.on('open', () => { ws.close(); resolve('opened'); });
    ws.on('unexpected-response', (_q, res) => resolve(res.statusCode));
    ws.on('error', () => resolve('error'));
  });
}
