"""E09 -- DNS, HTTP and TLS. Three invented clinic sites each fail for a different reason: the name does not exist (DNS), the name is right
but nothing answers on the port that was typed (reachability), and the name resolves and connects but the certificate is for another
name (TLS). The learner diagnoses each layer with the real tools (dig, curl, nc, ss, openssl s_client) against real lab services, then
writes a script that makes a VERIFIED request to each site by its correct name, using the clinic CA, and never skips verification."""
import hashlib
import os
import re
import subprocess

import ladderlib as L
import missionkit as K
import services
from ladderlib import common_checks, std_scope

NUMBER = 309
TITLE = "E09 DNS, HTTP and TLS"
FINAL_PHASE = ""
ROLES = {"target": None}
DNS_PORT = 5353
BASES = ["intake", "records", "portal", "orders", "results", "rota", "supplies"]
LAYERS = ["dns", "reachability", "tls"]
EVIDENCE = {   # phrases the real tools print for each kind of failure (searched in the learner's evidence line, ignoring case)
    "dns": re.compile(r"NXDOMAIN|could not resolve host|name or service not known|no servers could be reached", re.I),
    "reachability": re.compile(r"connection refused|failed to connect|couldn.t connect|errno=111|\(7\)", re.I),
    "tls": re.compile(r"no alternative certificate subject name|hostname mismatch|verify error:num=62|return code: 62", re.I),
}
INSECURE = re.compile(r"(^|\s)-[a-zA-Z]*k[a-zA-Z]*(\s|$)|--insecure|--proxy-insecure|verify\s*=\s*False|CERT_NONE|check_hostname\s*=\s*False|_create_unverified_context|-no-verify|-verify_quiet", re.M)


def sh(argv, **kw):
    return subprocess.run(argv, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **kw)


def make_pki(d, names):
    """A throw-away CA and one certificate per name (the name in the subjectAltName). Returns {name: (crt, key)} and the CA file."""
    ca_key, ca_crt = f"{d}/ca.key", f"{d}/ca.pem"
    sh(["openssl", "req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-keyout", ca_key, "-out", ca_crt,
        "-days", "30", "-subj", "/CN=Clinic Lab CA", "-addext", "basicConstraints=critical,CA:TRUE", "-addext", "keyUsage=critical,keyCertSign,cRLSign"])
    out = {}
    for n in names:
        key, csr, crt, ext = f"{d}/{n}.key", f"{d}/{n}.csr", f"{d}/{n}.crt", f"{d}/{n}.ext"
        sh(["openssl", "req", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-keyout", key, "-out", csr, "-subj", f"/CN={n}"])
        with open(ext, "w") as f:
            f.write(f"subjectAltName=DNS:{n}\nextendedKeyUsage=serverAuth\nbasicConstraints=CA:FALSE\n")
        sh(["openssl", "x509", "-req", "-in", csr, "-CA", ca_crt, "-CAkey", ca_key, "-CAcreateserial", "-out", crt, "-days", "30", "-extfile", ext])
        out[n] = (crt, key)
    return out, ca_crt


def provision(ctx):
    K.begin(ctx)
    r = ctx.rng("e09")
    bases = r.sample(BASES, 3)
    layers = LAYERS[:]
    r.shuffle(layers)
    ports = r.sample(range(8441, 8499), 6)
    sites, zone, truth_sites = [], {}, []
    for i, (base, layer) in enumerate(zip(bases, layers)):
        real = f"{base}{r.randrange(1, 9):02d}.clinic.test"
        port = ports[i]
        zone[real] = {"type": "A", "addr": "127.0.0.1"}
        if layer == "dns":
            typed = f"{base}.clinic.test:{port}"                     # the name people type does not exist
        elif layer == "reachability":
            typed = f"{real}:{ports[3 + i]}"                         # right name, a port nobody listens on
        else:
            typed = f"{base}.clinic.test:{port}"                     # an alias that resolves, but the certificate names only the real host
            zone[f"{base}.clinic.test"] = {"type": "CNAME", "target": real}
        sites.append({"site": base, "real": real, "port": port})
        truth_sites.append({"typed": typed, "layer": layer, "correct": f"{real}:{port}", "site": base})
    for extra in ("mail", "files"):
        zone[f"{extra}.clinic.test"] = {"type": "A", "addr": "127.0.0.1"}
    # keys and certificates (root only), the public CA for the learner, the nonce the sites print
    svc_root = f"{L.STATE_DIR}/svc"
    pki = f"{svc_root}/e09"
    ctx.sys_dir(svc_root, "root", "root", 0o700)
    ctx.sys_dir(pki, "root", "root", 0o700, wipe=True)
    certs, ca = make_pki(pki, [s["real"] for s in sites])
    data_dir = f"{L.SVC_DATA}/e09"
    ctx.sys_dir(L.SVC_DATA, "root", "root", 0o755)
    ctx.sys_dir(data_dir, "ladsvc", "ladsvc", 0o700, wipe=True)
    ctx.sys_write(f"{data_dir}/nonce", ctx.secrets["own"][:12] + "\n", "ladsvc", "ladsvc", 0o600)
    with open(ca) as f:
        ca_text = f.read()
    cfg = {"script": "netsvc.py", "dns_port": DNS_PORT, "data_dir": data_dir, "zone": zone, "ports": [s["port"] for s in sites],
           "sites": [{"site": s["site"], "port": s["port"], "cert": certs[s["real"]][0], "key": certs[s["real"]][1],
                      "fp": hashlib.sha256(open(certs[s["real"]][0], "rb").read()).hexdigest()} for s in sites]}
    ctx.service("e09", cfg)
    ctx.make_dir(f"{ctx.home}/ca", ctx.user, ctx.user, 0o750)
    ctx.write_file(f"{ctx.home}/ca/clinic-ca.pem", ca_text, ctx.user, ctx.user, 0o644)
    inv = "".join(f"{s['site']:<10} {s['real']:<28} port {s['port']}\n" for s in sites)
    ctx.write_file(f"{ctx.home}/inventory.txt",
                   "Clinic site inventory (what the systems team says is deployed). Names are in the clinic.test zone.\n"
                   "Nobody has checked that this list is current.\n\n" + inv, ctx.user, ctx.user, 0o640)
    tickets = "".join(f"  {i + 1}. https://{t['typed']}/health\n" for i, t in enumerate(truth_sites))
    ctx.write_file(f"{ctx.home}/QUESTION.txt",
                   "The front desk reports that three clinic sites do not open. What they type:\n" + tickets + "\n"
                   "Each one fails at a different layer: the NAME (dns), getting a connection (reachability) or the CERTIFICATE (tls).\n"
                   f"The lab's name server listens on 127.0.0.1 port {DNS_PORT}, not on the usual port 53, so ask it explicitly:\n"
                   f"   dig @127.0.0.1 -p {DNS_PORT} NAME\n"
                   "(curl does not use that server by itself. `curl --resolve NAME:PORT:ADDRESS URL` tells it which address a name has.)\n"
                   "The clinic's certificate authority is in ~/ca/clinic-ca.pem (public). ~/inventory.txt is the systems team's list.\n\n"
                   "1. Write ~/diagnosis.txt, one block per ticket, in this order of keys:\n"
                   "     site: the endpoint exactly as typed above, for example  name.clinic.test:8443\n"
                   "     layer: dns, reachability or tls\n"
                   "     cause: your own words (a sentence)\n"
                   "     evidence: ONE line copied from the output of a real tool run (dig, curl, nc, openssl s_client) that shows the failure\n"
                   "     correct: NAME:PORT that works and verifies\n"
                   "2. Write ~/verified.sh: it makes a VERIFIED request, `https://NAME:PORT/health`, to each of the three sites by its correct\n"
                   "   name and prints each answer. Verification must stay on: use the clinic CA with --cacert (never -k / --insecure).\n"
                   "   The sites print a token that changes every time the checker looks, so a script that only echoes one will fail.\n"
                   "When done, run:   mission-check\n", ctx.user, ctx.user, 0o640)
    K.write_truth(ctx, {"sites": truth_sites, "data_dir": data_dir, "tokens_at": f"{data_dir}/nonce"})


def parse_blocks(text):
    blocks, cur = {}, None
    for line in (text or "").splitlines():
        if ":" not in line or line.lstrip().startswith("#"):
            continue
        k, val = line.split(":", 1)
        k, val = k.strip().lower(), val.strip()
        if k == "site":
            cur = blocks.setdefault(val.lower(), {})
        elif cur is not None:
            cur.setdefault(k, val)
    return blocks


def verify(v, phase):
    home, d = v.home, v.data
    text = v.read(f"{home}/diagnosis.txt")
    v.check("~/diagnosis.txt exists", text is not None, "write ~/diagnosis.txt first (the blocks are described in ~/QUESTION.txt)")
    blocks = parse_blocks(text)
    for i, s in enumerate(d["sites"], 1):
        b = blocks.get(s["typed"].lower())
        label = f"ticket {i} ({s['typed']})"
        if b is None:
            v.check(f"{label}: there is a block that starts with  site: {s['typed']}", False, "copy the endpoint exactly as it is written in the ticket")
            continue
        v.check(f"{label}: layer", b.get("layer", "").lower() == s["layer"], "dns, reachability or tls: which layer fails first for this endpoint?")
        ev = b.get("evidence", "")
        v.check(f"{label}: the evidence line shows that failure", bool(ev) and bool(EVIDENCE[s["layer"]].search(ev)) and b.get("layer", "").lower() == s["layer"],
                "Run a real tool against the endpoint and copy the line that shows the failure. (This looks for the words the tools print; it cannot read your reasoning.)")
        v.check(f"{label}: the endpoint that works and verifies", b.get("correct", "").lower() == s["correct"], "NAME:PORT, with the name the certificate belongs to")
        v.check(f"{label}: a cause in your own words (counted, not graded)", len(b.get("cause", "")) >= 20, "write at least a short sentence; this check only counts characters")
    # the verified requests
    script = v.read(f"{home}/verified.sh")
    v.check("~/verified.sh exists", script is not None, "write it, as described in ~/QUESTION.txt")
    if script is None:
        return
    v.check("it does not switch verification off (no -k, --insecure and the like; a vocabulary check)", not INSECURE.search(script),
            "Verification is the point: trust the clinic CA with --cacert instead. (The checker searches your script for the usual ways to skip it; it cannot see inside a program.)")
    nonce = os.urandom(6).hex()
    with open(d["tokens_at"], "w") as f:
        f.write(nonce + "\n")
    os.chown(d["tokens_at"], L.uid_of("ladsvc"), L.uid_of("ladsvc"))
    rc, out, err = v.run_as(v.user, ["/bin/bash", f"{home}/verified.sh"], timeout=40, cwd=home)
    seen = [s["site"] for s in d["sites"] if f"{s['site']} ok token={nonce}" in out]
    v.check("it runs without an error (exit status 0)", rc == 0, (err.strip().splitlines() or [f"exit status {rc}"])[-1][:200])
    v.check(f"it prints the live answer of all three sites ({len(seen)} of 3 seen, using a token that was just changed)", len(seen) == 3,
            "Each answer reads  SITE ok token=...  and the token is new on every check. Ask the servers; do not copy an old answer.")


def scope(ctx):
    return std_scope(ctx, recreated=["~/QUESTION.txt, ~/inventory.txt and ~/ca (a new certificate authority and new certificates), the name server and the three sites (restarted with them)"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["QUESTION.txt", "inventory.txt", "ca/clinic-ca.pem"],
                         extra=[services.service_check("e09", "The E09 name server and the three sites are running")])
