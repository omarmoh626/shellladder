// Tiny API caller for run.sh:  node /tests/call.mjs METHOD /path '{"json":1}'   prints the JSON reply.
import { newClient } from './lib.mjs';
const [method, path, body] = process.argv.slice(2);
const c = await newClient();
const r = await c.api(method, path, body ? JSON.parse(body) : (method === 'GET' ? undefined : {}));
console.log(JSON.stringify({ status: r.status, ...(r.json || {}) }));
process.exit(0);
