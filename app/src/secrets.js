// Master secret and credential derivation. The master key lives only in the app's data volume.
// The lab container never sees it: it only receives the derived values for levels being provisioned.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config.js';

const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
let master = null;

export function loadMaster() {
  if (master) return master;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const p = path.join(DATA_DIR, 'master.key');
  try {
    master = Buffer.from(fs.readFileSync(p, 'utf8').trim(), 'hex');
  } catch {
    const fresh = crypto.randomBytes(32);
    try {
      fs.writeFileSync(p, fresh.toString('hex') + '\n', { flag: 'wx', mode: 0o600 });
      master = fresh;
    } catch {
      master = Buffer.from(fs.readFileSync(p, 'utf8').trim(), 'hex');
    }
  }
  if (master.length !== 32) throw new Error('master.key is damaged (expected 32 bytes of hex)');
  return master;
}

function b62(buf, len) {
  let n = BigInt('0x' + buf.toString('hex'));
  let out = '';
  for (let i = 0; i < len; i++) { out += ALPHABET[Number(n % 62n)]; n /= 62n; }
  return out;
}

/** 32-character alphanumeric credential. Same inputs always give the same value. */
export function derive(purpose, level, instance) {
  const mac = crypto.createHmac('sha256', loadMaster()).update(`ladder/v1/${purpose}/${level}/${instance}`).digest();
  return b62(mac, 32);
}

export function safeEqual(a, b) {
  const ba = Buffer.from(String(a)); const bb = Buffer.from(String(b));
  const len = Math.max(ba.length, bb.length, 1);
  const pa = Buffer.alloc(len); const pb = Buffer.alloc(len);
  ba.copy(pa); bb.copy(pb);
  return crypto.timingSafeEqual(pa, pb) && ba.length === bb.length;
}

/** Stateless session cookie value: id.hmac(id). Not a secret between users: single-user local app. */
export function newSessionValue() {
  const id = crypto.randomBytes(16).toString('hex');
  const sig = crypto.createHmac('sha256', loadMaster()).update('session/' + id).digest('hex').slice(0, 32);
  return `${id}.${sig}`;
}
export function validSessionValue(v) {
  if (typeof v !== 'string') return false;
  const [id, sig] = v.split('.');
  if (!id || !sig || id.length !== 32) return false;
  const good = crypto.createHmac('sha256', loadMaster()).update('session/' + id).digest('hex').slice(0, 32);
  return safeEqual(sig, good);
}
