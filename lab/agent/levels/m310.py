"""E10 -- authentication versus authorization. A toy clinic API with opaque bearer tokens, roles and scopes. The learner tells apart
401 (the credential is not accepted) from 403 (the credential is fine but may not do this), revokes ONE leaked credential through the
API's own admin endpoint, and checks that everybody else still works. The revocation model is written down, because it is a property of
this API (every request looks the token up on the server), not of tokens in general."""
import hashlib
import http.client
import json
import re

import ladderlib as L
import missionkit as K
import services
from ladderlib import common_checks, std_scope

NUMBER = 310
TITLE = "E10 authentication versus authorization"
FINAL_PHASE = ""
ROLES = {"target": None}
PORT = 8100
SCOPES = {"reader": {"records:read"}, "pharmacy": {"records:read", "dispense:write"}, "admin": {"records:read", "dispense:write", "tokens:admin"}}
NEED = {("GET", "/records"): "records:read", ("POST", "/dispense"): "dispense:write", ("GET", "/admin/tokens"): "tokens:admin"}
PEOPLE = [("nurse_dalia", "nu_dalia", "reader"), ("pharm_boris", "ph_boris", "pharmacy"), ("contractor_lee", "contractor lee", "pharmacy"),
          ("admin_farah", "hd_farah", "admin"), ("old_scanner", "scanner-2022", "reader")]
PROBES = [("nurse_dalia", "GET", "/records"), ("nurse_dalia", "POST", "/dispense"), ("pharm_boris", "GET", "/records"), ("pharm_boris", "POST", "/dispense"),
          ("pharm_boris", "GET", "/admin/tokens"), ("garbage", "GET", "/records"), ("old_scanner", "GET", "/records"), ("contractor_lee", "POST", "/dispense"),
          ("none", "GET", "/records")]
LEAKED = "contractor_lee"


def call(method, path, token=None):
    conn = http.client.HTTPConnection("127.0.0.1", PORT, timeout=5)
    try:
        conn.request(method, path, headers={"Authorization": f"Bearer {token}"} if token else {}, body="" if method == "POST" else None)
        r = conn.getresponse()
        return r.status, r.read().decode("utf-8", "replace")
    except OSError:
        return 0, ""
    finally:
        conn.close()


def expected(truth, name, method, path):
    """What a correct API answers for this probe in the starting situation (before anything is revoked)."""
    t = truth["tokens"].get(name)
    if t is None or t["expired"]:
        return 401
    return 200 if NEED[(method, path)] in SCOPES[t["role"]] else 403


def provision(ctx):
    K.begin(ctx)
    r = ctx.rng("e10")
    data_dir = f"{L.SVC_DATA}/e10"
    ctx.sys_dir(L.SVC_DATA, "root", "root", 0o755)
    ctx.sys_dir(data_dir, "ladsvc", "ladsvc", 0o700, wipe=True)
    ctx.sys_write(f"{data_dir}/revoked.json", "[]\n", "ladsvc", "ladsvc", 0o600)
    toks, table, files = {}, [], {}
    ids = r.sample(range(0x1000, 0xffff), len(PEOPLE))
    for (fname, principal, role), n in zip(PEOPLE, ids):
        tok = "clk_" + "".join(r.choice("0123456789abcdef") for _ in range(32))
        tid = f"t-{n:04x}"
        expired = fname == "old_scanner"
        toks[fname] = {"token": tok, "id": tid, "role": role, "expired": expired}
        table.append({"id": tid, "sha256": hashlib.sha256(tok.encode()).hexdigest(), "principal": principal, "role": role,
                      "expires": 1_600_000_000 if expired else None})
        files[fname] = tok
    files["garbage"] = "clk_" + "".join(r.choice("0123456789abcdef") for _ in range(32))
    ctx.service("e10", {"script": "apisvc.py", "port": PORT, "ports": [PORT], "data_dir": data_dir, "tokens": table})
    ctx.make_dir(f"{ctx.home}/tokens", ctx.user, ctx.user, 0o750)
    for fname, tok in files.items():
        ctx.write_file(f"{ctx.home}/tokens/{fname}.tok", tok + "\n", ctx.user, ctx.user, 0o640)
    probes = "".join(f"   {i}. {f:<15} {m:<5} {p}\n" for i, (f, m, p) in enumerate(PROBES, 1))
    ctx.write_file(f"{ctx.home}/QUESTION.txt",
                   f"A small clinic API listens on 127.0.0.1 port {PORT}. It uses bearer tokens:   curl -H 'Authorization: Bearer TOKEN' URL\n"
                   "Endpoints: GET /whoami   GET /records   POST /dispense   GET /admin/tokens   POST /admin/revoke?id=TOKEN_ID\n"
                   "The tokens you were given are files in ~/tokens (one token per file; `none` below means send no credential at all).\n\n"
                   "1. Authentication and authorization are different questions. Try these requests and write ~/matrix.txt, one line each:\n"
                   "       FILE METHOD PATH STATUS        for example   nurse_dalia GET /records 200\n"
                   "   (record what you see BEFORE you revoke anything; a status you get for contractor_lee after step 2 is also accepted.)\n"
                   + probes + "\n"
                   f"2. {LEAKED}'s token was pasted into a support ticket. Revoke exactly that one credential, using the API's own admin\n"
                   "   endpoint with the admin token you were given. Everyone else must carry on working, and nobody may gain more access.\n"
                   "3. Write ~/revocation.txt: in your own words, how does revocation work in THIS API (where is the decision made, when does it\n"
                   "   take effect), and why would a different kind of token behave differently? Do not claim every token type behaves the same.\n"
                   "When done, run:   mission-check\n", ctx.user, ctx.user, 0o640)
    K.write_truth(ctx, {"tokens": toks, "leaked": LEAKED})


def verify(v, phase):
    home, d = v.home, v.data
    text = v.read(f"{home}/matrix.txt")
    v.check("~/matrix.txt exists", text is not None, "write one line per request, as described in ~/QUESTION.txt")
    got = {}
    for line in (text or "").splitlines():
        p = line.split()
        if len(p) == 4 and p[3].isdigit():
            got[(p[0], p[1].upper(), p[2])] = int(p[3])
    wrong = []
    for f, m, path in PROBES:
        want = expected(d, f, m, path)
        have = got.get((f, m, path))
        if have is None or not (have == want or (f == LEAKED and have == 401)):
            wrong.append(f"{f} {m} {path}: " + ("no line" if have is None else f"you wrote {have}"))
    v.check(f"the matrix has the right status for all {len(PROBES)} requests ({len(PROBES) - len(wrong)} right)", not wrong and text is not None,
            "; ".join(wrong[:4]) + ("\n401 means the credential was not accepted at all. 403 means it was accepted but may not do this." if wrong else ""))
    tk = {n: t["token"] for n, t in d["tokens"].items()}
    leaked = d["leaked"]
    a, b = call("GET", "/records", tk[leaked]), call("POST", "/dispense", tk[leaked])
    v.check("the leaked credential is refused now (401), on every endpoint it used to work on", a[0] == 401 and b[0] == 401, f"it still gets {a[0]} and {b[0]}")
    others = [("nurse_dalia", "GET", "/records", 200), ("pharm_boris", "POST", "/dispense", 200), ("admin_farah", "GET", "/admin/tokens", 200)]
    ok_others = all(call(m, p, tk[n])[0] == want for n, m, p, want in others)
    v.check("the other people's credentials still work as before (reader, pharmacist, admin)", ok_others, "revoking more than the leaked credential breaks people who did nothing wrong")
    nothing_more = call("POST", "/dispense", tk["nurse_dalia"])[0] == 403 and call("GET", "/admin/tokens", tk["pharm_boris"])[0] == 403
    v.check("nobody gained access they did not have (the nurse still cannot dispense, the pharmacist is still no admin)", nothing_more)
    st, body = call("GET", "/admin/tokens", tk["admin_farah"])
    states = {}
    if st == 200:
        try:
            states = {t["id"]: t["state"] for t in json.loads(body)["tokens"]}
        except (ValueError, KeyError, TypeError):
            states = {}
    gone = {i for i, s in states.items() if s == "revoked"}
    v.check("exactly one credential is revoked, and it is the leaked one", gone == {d["tokens"][leaked]["id"]}, f"{len(gone)} credential(s) are revoked")
    old = call("GET", "/records", tk["old_scanner"])[0]
    v.check("the expired credential is still just expired (unchanged)", old == 401)
    doc = (v.read(f"{home}/revocation.txt") or "").lower()
    where = re.search(r"server|table|lookup|look up|database|store", doc)
    when = re.search(r"immediate|next request|every request|each request|straight away|at once|right away", doc)
    other = re.search(r"jwt|signed|self-contained|stateless|until (it )?expire|expiry|expires|denylist|blocklist", doc)
    v.check("~/revocation.txt says where the decision is made, when it takes effect, and that other token types differ (a vocabulary check; it cannot judge your reasoning)",
            len(doc) >= 150 and bool(where and when and other),
            f"{len(doc)} characters so far (at least 150). Say WHERE the check happens, WHEN it takes effect, and what is different for tokens the server does not look up.")


def scope(ctx):
    return std_scope(ctx, recreated=["~/tokens (new tokens), the API (restarted with them) and its list of revoked credentials (empty again)"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["QUESTION.txt", "tokens/nurse_dalia.tok"],
                         extra=[services.service_check("e10", "The E10 clinic API is running")])
