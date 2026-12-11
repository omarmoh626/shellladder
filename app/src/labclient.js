// Client for the lab daemon's unix socket. Fixed operations only.
import net from 'node:net';
import fs from 'node:fs';
import { SOCK_PATH, TOKEN_PATH } from './config.js';

export const T = { DATA: 0, RESIZE: 1, EXIT: 2, CTRL: 3, REQ: 4 };

export class LabUnavailable extends Error {
  constructor(msg) { super(msg); this.name = 'LabUnavailable'; }
}

export function encode(t, payload = Buffer.alloc(0)) {
  const h = Buffer.alloc(5);
  h[0] = t; h.writeUInt32BE(payload.length, 1);
  return Buffer.concat([h, payload]);
}

export class FrameParser {
  constructor(onFrame) { this.buf = Buffer.alloc(0); this.onFrame = onFrame; }
  push(chunk) {
    this.buf = Buffer.concat([this.buf, chunk]);
    while (this.buf.length >= 5) {
      const n = this.buf.readUInt32BE(1);
      if (this.buf.length < 5 + n) return;
      const t = this.buf[0];
      const payload = this.buf.subarray(5, 5 + n);
      this.buf = this.buf.subarray(5 + n);
      this.onFrame(t, payload);
    }
  }
}

function connect() {
  return new Promise((resolve, reject) => {
    let token;
    try { token = fs.readFileSync(TOKEN_PATH, 'utf8').trim(); } catch (e) {
      return reject(new LabUnavailable(`cannot read lab token (${e.code || e.message})`));
    }
    const sock = net.createConnection(SOCK_PATH);
    const timer = setTimeout(() => { sock.destroy(); reject(new LabUnavailable('lab socket connect timeout')); }, 4000);
    sock.once('connect', () => { clearTimeout(timer); resolve({ sock, token }); });
    sock.once('error', (e) => { clearTimeout(timer); reject(new LabUnavailable(`lab socket: ${e.code || e.message}`)); });
  });
}

/** One request, one JSON reply. */
export async function call(op, args = {}, timeoutMs = 15000) {
  const { sock, token } = await connect();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { sock.destroy(); reject(new LabUnavailable(`lab op ${op} timed out`)); }, timeoutMs);
    const parser = new FrameParser((t, payload) => {
      if (t === T.CTRL) {
        clearTimeout(timer); sock.end();
        try { resolve(JSON.parse(payload.toString())); } catch (e) { reject(e); }
      }
    });
    sock.on('data', (d) => parser.push(d));
    sock.on('error', (e) => { clearTimeout(timer); reject(new LabUnavailable(`lab socket: ${e.code || e.message}`)); });
    sock.on('close', () => { clearTimeout(timer); reject(new LabUnavailable('lab closed the connection')); });
    sock.write(encode(T.REQ, Buffer.from(JSON.stringify({ op, token, ...args }))));
  });
}

/** Open a terminal stream. Resolves after the lab accepts it. Output is held until start() is called,
 *  so the caller can announce the session before any replayed scrollback arrives. */
export async function attach({ level, role, cols, rows, term }, handlers) {
  const { sock, token } = await connect();
  return new Promise((resolve, reject) => {
    let ready = false; let started = false; const queue = [];
    const deliver = (fn) => { if (started) fn(); else queue.push(fn); };
    const parser = new FrameParser((t, payload) => {
      if (t === T.CTRL) {
        const msg = JSON.parse(payload.toString());
        if (!ready) {
          if (!msg.ok) { sock.destroy(); return reject(Object.assign(new Error(msg.error || 'attach failed'), { lab: msg })); }
          ready = true;
          resolve({
            created: msg.created,
            bootId: msg.boot_id,
            start: () => { started = true; while (queue.length) queue.shift()(); },
            input: (data) => sock.write(encode(T.DATA, Buffer.from(data))),
            resize: (c, r) => { const b = Buffer.alloc(4); b.writeUInt16BE(c, 0); b.writeUInt16BE(r, 2); sock.write(encode(T.RESIZE, b)); },
            close: () => sock.destroy(),
          });
        } else deliver(() => handlers.onCtrl?.(msg));
      } else if (t === T.DATA) { const d = Buffer.from(payload); deliver(() => handlers.onData?.(d)); }
      else if (t === T.EXIT) { const info = JSON.parse(payload.toString()); deliver(() => handlers.onExit?.(info)); }
    });
    sock.on('data', (d) => { try { parser.push(d); } catch { sock.destroy(); } });
    sock.on('error', (e) => { if (!ready) reject(new LabUnavailable(`lab socket: ${e.code || e.message}`)); else deliver(() => handlers.onClose?.()); });
    sock.on('close', () => { if (!ready) reject(new LabUnavailable('lab closed the connection')); else deliver(() => handlers.onClose?.()); });
    sock.write(encode(T.REQ, Buffer.from(JSON.stringify({ op: 'attach', token, level, role, cols, rows, term }))));
  });
}
