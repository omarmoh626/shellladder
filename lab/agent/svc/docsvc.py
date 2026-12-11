#!/usr/bin/env python3
"""ShellLadder capstone C34 service host:  python3 -I docsvc.py <config.json>

A small fictional clinic document service on 127.0.0.1. It serves synthetic letters from <data_dir>/docs/<folder>/<ID>.txt to callers
that present a bearer token. The server keeps a table of token HASHES (id, label, scopes); every request looks the token up and checks
the revocation list again, so a revoked token is refused on the very next request without a restart. Statuses:
  401  no credential, an unknown one or a revoked one (the message says which)
  403  a valid credential that lacks the scope the endpoint needs
Endpoints:  GET /health (no credential)   GET /letters?folder=NAME   GET /letters/FOLDER/ID   GET /export
Scopes:     read -> /letters*     export -> /export
Every request except /health is appended to the access log as one line:  DATE TIME src=ADDRESS key=KEYID METHOD PATH STATUS
(KEYID is the token's public id; "-" when no known token was presented.) Letters, names and addresses are invented."""
import hashlib
import hmac
import json
import os
import re
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

NEED = {"letters": "read", "letter": "read", "export": "export"}
FOLDER_RE = re.compile(r"^[a-z]{3,12}$")
ID_RE = re.compile(r"^[A-Z]-\d{4}$")


def make_handler(cfg):
    data = cfg["data_dir"]
    docs = os.path.join(data, "docs")
    revoked_path = os.path.join(data, "revoked.json")
    log_path = cfg["log"]
    tokens = cfg["tokens"]

    def revoked():
        try:
            with open(revoked_path) as f:
                return set(json.load(f))
        except (OSError, ValueError):
            return set()

    def authenticate(header):
        """-> (token record or None, key id for the log, error text or None)"""
        if not header or not header.lower().startswith("bearer "):
            return None, "-", "missing credential"
        digest = hashlib.sha256(header[7:].strip().encode()).hexdigest()
        rec = next((t for t in tokens if hmac.compare_digest(t["sha256"], digest)), None)
        if rec is None:
            return None, "-", "invalid credential"
        if rec["id"] in revoked():
            return None, rec["id"], "credential revoked"
        return rec, rec["id"], None

    def folders():
        try:
            return sorted(d for d in os.listdir(docs) if FOLDER_RE.match(d) and os.path.isdir(os.path.join(docs, d)))
        except OSError:
            return []

    def letters(folder):
        try:
            return sorted(f[:-4] for f in os.listdir(os.path.join(docs, folder)) if f.endswith(".txt") and ID_RE.match(f[:-4]))
        except OSError:
            return []

    def read_letter(folder, lid):
        try:
            with open(os.path.join(docs, folder, lid + ".txt")) as f:
                return f.read()
        except OSError:
            return None

    def log(src, key, method, path, status):
        clean = "".join(c if 32 < ord(c) < 127 else "?" for c in path)[:200]
        line = f"{time.strftime('%Y-%m-%d %H:%M:%S')} src={src} key={key} {method} {clean} {status}\n"
        try:
            fd = os.open(log_path, os.O_WRONLY | os.O_APPEND | os.O_NOFOLLOW)
            try:
                os.write(fd, line.encode())
            finally:
                os.close(fd)
        except OSError:
            pass

    class Handler(BaseHTTPRequestHandler):
        server_version = "clinic-docs"
        timeout = 5

        def reply(self, code, body, ctype="application/json", headers=None):
            raw = (body if isinstance(body, str) else json.dumps(body) + "\n").encode()
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(raw)))
            for k, v in (headers or {}).items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(raw)
            return code

        def route(self, method):
            url = urlparse(self.path)
            parts = [p for p in url.path.split("/") if p]
            if method == "GET" and parts == ["health"]:
                return self.reply(200, {"status": "ok", "service": "clinic-docs"})
            if method == "GET" and parts == ["letters"]:
                kind = "letters"
            elif method == "GET" and len(parts) == 3 and parts[0] == "letters":
                kind = "letter"
            elif method == "GET" and parts == ["export"]:
                kind = "export"
            else:
                return self.reply(404, {"error": "no such endpoint"})
            rec, key, err = authenticate(self.headers.get("Authorization"))
            if rec is None:
                return self.reply(401, {"error": err}, headers={"WWW-Authenticate": 'Bearer realm="clinic-docs"'})
            if NEED[kind] not in rec["scopes"]:
                return self.reply(403, {"error": "insufficient scope", "needed": NEED[kind], "have": rec["scopes"]})
            if kind == "letters":
                folder = (parse_qs(url.query).get("folder") or [""])[0]
                if folder == "":
                    return self.reply(200, {"folders": folders()})
                if folder not in folders():
                    return self.reply(404, {"error": "no such folder"})
                ids = letters(folder)
                return self.reply(200, {"folder": folder, "letters": ids, "count": len(ids)})
            if kind == "letter":
                folder, lid = parts[1], parts[2]
                body = read_letter(folder, lid) if FOLDER_RE.match(folder) and ID_RE.match(lid) else None
                if body is None:
                    return self.reply(404, {"error": "no such letter"})
                return self.reply(200, body, "text/plain; charset=utf-8")
            out = [f"# export {time.strftime('%Y-%m-%d %H:%M')} letters={sum(len(letters(f)) for f in folders())}\n"]
            for f in folders():
                for lid in letters(f):
                    out.append(f"LETTER {f}/{lid}\n{read_letter(f, lid) or ''}--\n")
            return self.reply(200, "".join(out), "text/plain; charset=utf-8")

        def do_GET(self):
            status = None
            key = "-"
            try:
                key = authenticate(self.headers.get("Authorization"))[1]
                status = self.route("GET")
            finally:
                if self.path.split("?")[0] != "/health":
                    log(self.client_address[0], key, "GET", self.path, status if status is not None else 500)

        def do_POST(self):
            self.reply(405, {"error": "method not allowed"})

        do_PUT = do_DELETE = do_PATCH = do_POST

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
