#!/usr/bin/env python3
"""ShellLadder lab service host. Started by the root agent as:  python3 -I portsvc.py <config.json>

It reads its configuration and TLS material while still root, binds its ports, then drops to the
unprivileged service user. Learners cannot read this file or the configuration.

Listener kinds (each listener is one TCP port on 127.0.0.1):
  password  one line in; if it equals `expect`, answer with `reply`, otherwise a short refusal
  echo      every byte sent is sent straight back
  key       like `password`, but the answer is `reply` (a private key) after a "Correct!" line
  pin       lines of "<password> <4 digits>"; the connection stays open for further tries
  callback  one line holding a port number; the service connects to that port on 127.0.0.1 and sends `payload`
            (exercise P06: the learner has to be listening there first)
"""
import json
import os
import socket
import socketserver
import ssl
import sys
import threading

MAX_LINE = 512
IDLE = 30


def load_cfg(path):
    with open(path) as f:
        return json.load(f)


def drop(uid, gid):
    os.setgroups([])
    os.setgid(gid)
    os.setuid(uid)


def make_handler(spec, tls_ctx, sem):
    kind = spec["kind"]

    class Handler(socketserver.BaseRequestHandler):
        def handle(self):
            if not sem.acquire(blocking=False):
                return
            conn = self.request
            try:
                conn.settimeout(IDLE)
                if tls_ctx is not None:
                    try:
                        conn = tls_ctx.wrap_socket(conn, server_side=True)
                    except (ssl.SSLError, OSError):
                        return
                self.serve(conn)
            except (OSError, ssl.SSLError):
                pass
            finally:
                sem.release()
                try:
                    if isinstance(conn, ssl.SSLSocket):
                        try:
                            conn = conn.unwrap()
                        except (OSError, ssl.SSLError, ValueError):
                            pass
                    conn.close()
                except OSError:
                    pass

        def lines(self, conn, grace=None):
            """Yield input lines. With `grace`, bytes that arrive without a newline and are followed by silence for
            that many seconds count as a line (so a probe that sends no newline is answered instead of left waiting)."""
            buf = b""
            while True:
                while b"\n" in buf:
                    line, buf = buf.split(b"\n", 1)
                    yield line.rstrip(b"\r").decode("utf-8", "replace")
                try:
                    if buf and grace:
                        conn.settimeout(grace)
                    chunk = conn.recv(4096)
                except socket.timeout:
                    if buf:
                        yield buf.rstrip(b"\r").decode("utf-8", "replace")
                        buf = b""
                        conn.settimeout(IDLE)
                        continue
                    return
                except (OSError, ssl.SSLError):
                    return
                if not chunk:
                    if buf:   # input that ended without a newline still counts as a line
                        yield buf.rstrip(b"\r").decode("utf-8", "replace")
                    return
                buf += chunk
                if len(buf) > MAX_LINE and b"\n" not in buf:
                    return

        def finish_quietly(self, conn):
            """Close without a TCP reset. A client that streams many tries may still have lines in flight when the
            right one arrives; closing a socket that holds unread input makes the kernel send a reset, which can
            throw away the reply we just wrote. So: half-close, read what is still coming (briefly), then close."""
            try:
                conn.shutdown(socket.SHUT_WR)
                conn.settimeout(1.0)
                while conn.recv(65536):
                    pass
            except (OSError, ssl.SSLError):
                pass

        def serve(self, conn):
            if kind in ("password", "key"):
                for line in self.lines(conn, grace=0.4):
                    if line.strip() == spec["expect"]:
                        conn.sendall((spec["reply"]).encode())
                    else:
                        conn.sendall(spec.get("refuse", "Wrong. Send this level's password as one line.\n").encode())
                    return
            elif kind == "echo":
                while True:      # a real echo service: every byte comes straight back
                    data = conn.recv(4096)
                    if not data:
                        return
                    conn.sendall(data)
            elif kind == "callback":
                for line in self.lines(conn, grace=0.4):
                    word = line.strip()
                    if not word.isdigit() or not 1024 <= int(word) <= 65535 or int(word) == spec["port"]:
                        conn.sendall(b"Send one port number between 1024 and 65535, as digits only.\n")
                        return
                    port = int(word)
                    try:
                        with socket.create_connection(("127.0.0.1", port), timeout=3) as out:
                            out.sendall(spec["payload"].encode())
                    except OSError:
                        conn.sendall(f"Nothing is listening on port {port}, so there is nobody to deliver to.\n".encode())
                        return
                    conn.sendall(f"Delivered to port {port}.\n".encode())
                    return
            elif kind == "pin":
                conn.sendall(spec["banner"].encode())
                for line in self.lines(conn):
                    parts = line.split()
                    if len(parts) == 2 and parts[0] == spec["expect"] and parts[1] == spec["pin"]:
                        conn.sendall(spec["reply"].encode())
                        self.finish_quietly(conn)
                        return
                    conn.sendall(spec["refuse"].encode())

    return Handler


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True
    request_queue_size = 32


def main():
    cfg = load_cfg(sys.argv[1])
    servers = []
    sem = threading.BoundedSemaphore(cfg.get("max_conns", 32))
    for spec in cfg["listeners"]:
        ctx = None
        if spec.get("tls"):
            ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            ctx.minimum_version = ssl.TLSVersion.TLSv1_2
            ctx.load_cert_chain(cfg["cert"], cfg["key"])
        srv = Server(("127.0.0.1", spec["port"]), make_handler(spec, ctx, sem))
        servers.append(srv)
    drop(cfg["uid"], cfg["gid"])
    threads = [threading.Thread(target=s.serve_forever, daemon=True) for s in servers]
    for t in threads:
        t.start()
    for t in threads:
        t.join()


if __name__ == "__main__":
    main()
