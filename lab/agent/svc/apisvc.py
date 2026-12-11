#!/usr/bin/env python3
"""ShellLadder mission E10 service host:  python3 -I apisvc.py <config.json>

A toy clinic API on 127.0.0.1 with opaque bearer tokens, roles and scopes. The server keeps a table of token hashes; every request
looks the token up, so a revoked token is refused on the very next request. Statuses:
  401  no credential, an unknown one, an expired one or a revoked one (the message says which)
  403  a valid credential that lacks the scope the endpoint needs
Endpoints: GET /whoami, GET /records, POST /dispense, GET /admin/tokens, POST /admin/revoke?id=ID
Revocations are kept in <data_dir>/revoked.json, read on every request (the mission can reset them without restarting the process).
"""
import hashlib
import hmac
import json
import os
import sys
import time
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

SCOPES = {"reader": ["records:read"], "pharmacy": ["records:read", "dispense:write"], "admin": ["records:read", "dispense:write", "tokens:admin"]}
RECORDS = [{"id": "R-101", "item": "saline 500 ml", "ward": "A"}, {"id": "R-102", "item": "gauze pack", "ward": "B"}, {"id": "R-103", "item": "syringe 5 ml", "ward": "A"}]
lock = threading.Lock()


def make_handler(cfg):
    revoked_path = os.path.join(cfg["data_dir"], "revoked.json")
    tokens = cfg["tokens"]

    def revoked():
        try:
            with open(revoked_path) as f:
                return set(json.load(f))
        except (OSError, ValueError):
            return set()

    def authenticate(header):
        """-> (token record or None, error text or None)"""
        if not header or not header.lower().startswith("bearer "):
            return None, "missing credential"
        digest = hashlib.sha256(header[7:].strip().encode()).hexdigest()
        rec = next((t for t in tokens if hmac.compare_digest(t["sha256"], digest)), None)
        if rec is None:
            return None, "invalid credential"
        if rec["id"] in revoked():
            return None, "credential revoked"
        if rec.get("expires") and rec["expires"] < time.time():
            return None, "credential expired"
        return rec, None

    class Handler(BaseHTTPRequestHandler):
        server_version = "clinic-api"

        def reply(self, code, obj, headers=None):
            body = (json.dumps(obj) + "\n").encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            for k, v in (headers or {}).items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(body)

        def route(self, method):
            url = urlparse(self.path)
            need = {("GET", "/whoami"): None, ("GET", "/records"): "records:read", ("POST", "/dispense"): "dispense:write",
                    ("GET", "/admin/tokens"): "tokens:admin", ("POST", "/admin/revoke"): "tokens:admin"}
            if (method, url.path) not in need:
                return self.reply(404, {"error": "no such endpoint"})
            rec, err = authenticate(self.headers.get("Authorization"))
            if rec is None:
                return self.reply(401, {"error": err}, {"WWW-Authenticate": 'Bearer realm="clinic-api"'})
            scopes = SCOPES[rec["role"]]
            wanted = need[(method, url.path)]
            if wanted and wanted not in scopes:
                return self.reply(403, {"error": "insufficient scope", "needed": wanted, "have": scopes})
            if url.path == "/whoami":
                return self.reply(200, {"token_id": rec["id"], "principal": rec["principal"], "role": rec["role"], "scopes": scopes})
            if url.path == "/records":
                return self.reply(200, {"records": RECORDS, "count": len(RECORDS)})
            if url.path == "/dispense":
                return self.reply(200, {"dispensed": "ok", "ref": "D-%04d" % (int(time.time()) % 10000)})
            if url.path == "/admin/tokens":
                gone = revoked()
                return self.reply(200, {"tokens": [{"id": t["id"], "principal": t["principal"], "role": t["role"],
                                                    "state": "revoked" if t["id"] in gone else ("expired" if t.get("expires") and t["expires"] < time.time() else "active")} for t in tokens]})
            if url.path == "/admin/revoke":
                tid = (parse_qs(url.query).get("id") or [""])[0]
                if tid not in {t["id"] for t in tokens}:
                    return self.reply(404, {"error": "no such token id"})
                with lock:
                    gone = revoked()
                    gone.add(tid)
                    tmp = revoked_path + ".tmp"
                    with open(tmp, "w") as f:
                        json.dump(sorted(gone), f)
                    os.replace(tmp, revoked_path)
                return self.reply(200, {"revoked": tid})

        def do_GET(self):
            self.route("GET")

        def do_POST(self):
            n = int(self.headers.get("Content-Length") or 0)
            if n:
                self.rfile.read(min(n, 4096))
            self.route("POST")

        def log_message(self, *a):
            pass

    return Handler


def main():
    with open(sys.argv[1]) as f:
        cfg = json.load(f)
    srv = ThreadingHTTPServer(("127.0.0.1", cfg["port"]), make_handler(cfg))
    srv.daemon_threads = True
    os.setgroups([])
    os.setgid(cfg["gid"])
    os.setuid(cfg["uid"])
    srv.serve_forever()


if __name__ == "__main__":
    main()
