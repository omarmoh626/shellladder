// Central configuration. Everything the web layer trusts is listed here.
import path from 'node:path';

export const INTERNAL_PORT = 8470;                               // port inside the container
export const PUBLIC_PORT = Number(process.env.LADDER_PORT || 8470); // port published on 127.0.0.1
export const DATA_DIR = process.env.LADDER_DATA || '/data';
export const CTL_DIR = process.env.LADDER_CTL || '/run/ladder';
export const SOCK_PATH = path.join(CTL_DIR, 'ctl.sock');
export const TOKEN_PATH = path.join(CTL_DIR, 'token');

// DNS-rebinding defence: only these Host headers are served. Origin for state changes/WebSocket is the same set.
export const ALLOWED_HOSTS = new Set([
  `localhost:${PUBLIC_PORT}`, `127.0.0.1:${PUBLIC_PORT}`, `[::1]:${PUBLIC_PORT}`,
]);
export const ALLOWED_ORIGINS = new Set([...ALLOWED_HOSTS].map((h) => `http://${h}`));
export const COOKIE_NAME = 'sl_sid';
// Per level, per minute. A 32-character code cannot be guessed at this rate; the limit only stops a runaway script.
export const SUBMIT_LIMIT = { max: Number(process.env.LADDER_SUBMIT_MAX || 20), windowMs: 60_000 };
