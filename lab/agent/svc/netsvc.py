#!/usr/bin/env python3
"""ShellLadder mission E09 service host:  python3 -I netsvc.py <config.json>

One process, two kinds of listener, both on 127.0.0.1:
  * a small DNS server over UDP that answers A and CNAME questions from the zone in the configuration
    (real DNS messages: `dig @127.0.0.1 -p PORT name` works; names that are not in the zone get NXDOMAIN);
  * several HTTPS sites, each with its own certificate. GET /health answers "<site> ok token=<nonce>", where the nonce is read from a file
    on every request (the mission checker rotates it, so a script has to ask the server).
It reads its configuration and keys while still root, binds, then drops to the unprivileged service user.
"""
import json
import os
import socket
import ssl
import struct
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

TTL = 60


def encode_name(name):
    out = b""
    for label in name.rstrip(".").split("."):
        out += bytes([len(label)]) + label.encode("ascii")
    return out + b"\0"


def read_name(data, off):
    labels = []
    while True:
        n = data[off]
        off += 1
        if n == 0:
            return ".".join(labels).lower(), off
        if n & 0xC0:                                   # compression pointers do not appear in a question
            raise ValueError("pointer in question")
        labels.append(data[off:off + n].decode("ascii", "replace"))
        off += n


def dns_reply(zone, data):
    """Answer one DNS query from the zone {name: {"type": "A", "addr": ...} | {"type": "CNAME", "target": ...}}."""
    if len(data) < 17:
        return None
    tid = data[:2]
    flags, qdcount = struct.unpack("!HH", data[2:6])
    if flags & 0x8000 or qdcount != 1:
        return None
    try:
        name, off = read_name(data, 12)
        qtype, qclass = struct.unpack("!HH", data[off:off + 4])
    except (ValueError, IndexError, struct.error):
        return tid + struct.pack("!HHHHH", 0x8001, 0, 0, 0, 0)       # FORMERR
    question = data[12:off + 4]
    answers, rcode, cur, hops = [], 0, name, 0
    while True:
        rec = zone.get(cur)
        if rec is None:
            rcode = 3 if not answers else 0                          # NXDOMAIN only when the name asked for does not exist at all
            break
        if rec["type"] == "CNAME":
            answers.append((cur, 5, encode_name(rec["target"])))
            cur = rec["target"].rstrip(".").lower()
            hops += 1
            if hops > 5:
                break
            continue
        if qtype in (1, 255):
            answers.append((cur, 1, socket.inet_aton(rec["addr"])))
        break
    out_flags = 0x8000 | 0x0400 | (flags & 0x0100) | 0x0080 | rcode   # response, authoritative, recursion desired copied, recursion available
    body = b"".join(encode_name(n) + struct.pack("!HHIH", t, 1, TTL, len(rd)) + rd for n, t, rd in answers)
    return tid + struct.pack("!HHHHH", out_flags, 1, len(answers), 0, 0) + question + body


def serve_dns(zone, port):
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.bind(("127.0.0.1", port))
    return sock


def dns_loop(sock, zone):
    while True:
        try:
            data, addr = sock.recvfrom(1500)
            reply = dns_reply(zone, data)
            if reply:
                sock.sendto(reply, addr)
        except OSError:
            continue


class Site(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True
    request_queue_size = 16

    def get_request(self):
        sock, addr = self.socket.accept()
        sock.settimeout(10)
        return self.tls.wrap_socket(sock, server_side=True, do_handshake_on_connect=False), addr


def make_handler(site, nonce_path):
    class Handler(BaseHTTPRequestHandler):
        server_version = "clinic-site"
        timeout = 10

        def handle(self):
            try:
                self.request.do_handshake()
            except (ssl.SSLError, OSError):
                return
            super().handle()

        def do_GET(self):
            if self.path.split("?")[0] in ("/", "/health"):
                try:
                    with open(nonce_path) as f:
                        nonce = f.read().strip()
                except OSError:
                    nonce = "unavailable"
                body = f"{site} ok token={nonce}\n".encode()
                self.send_response(200)
            else:
                body = b"not found\n"
                self.send_response(404)
            self.send_header("Content-Type", "text/plain")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *a):
            pass

    return Handler


def main():
    with open(sys.argv[1]) as f:
        cfg = json.load(f)
    nonce_path = os.path.join(cfg["data_dir"], "nonce")
    sites = []
    for s in cfg["sites"]:
        tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        tls.minimum_version = ssl.TLSVersion.TLSv1_2
        tls.load_cert_chain(s["cert"], s["key"])
        srv = Site(("127.0.0.1", s["port"]), make_handler(s["site"], nonce_path))
        srv.tls = tls
        sites.append(srv)
    dns = serve_dns(cfg["zone"], cfg["dns_port"])
    os.setgroups([])
    os.setgid(cfg["gid"])
    os.setuid(cfg["uid"])
    threads = [threading.Thread(target=s.serve_forever, daemon=True) for s in sites]
    threads.append(threading.Thread(target=dns_loop, args=(dns, cfg["zone"]), daemon=True))
    for t in threads:
        t.start()
    for t in threads:
        t.join()


if __name__ == "__main__":
    main()
