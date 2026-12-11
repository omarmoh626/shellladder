"""E07 -- authentication-log investigation (synthetic logs only). Three hosts' sshd and sudo records: pick the account, the source
and the sequence that matter, copy the evidence exactly, and keep what the logs show apart from what you conclude from them.
Noise is deliberate: a scanner with more failures than anyone, and a staff member who mistyped a password and then got in."""
import re

import missionkit as K
from ladderlib import common_checks, std_scope

NUMBER = 307
TITLE = "E07 authentication-log investigation"
FINAL_PHASE = ""
ROLES = {"target": None}

STAFF = ["ph_amira", "ph_boris", "nu_dalia", "nu_emeka", "hd_farah", "hd_goran", "rec_hana", "fac_ivo"]
HOSTS = ["web01", "db01", "vpn01"]
DAY = {3: "Mar  3", 4: "Mar  4"}
HEDGE = re.compile(r"\b(probably|likely|suggests?|might|may|could|possibl[ey]|appears?|seems?|unclear|not sure|cannot be sure|consistent with)\b", re.I)
PROOF = re.compile(r"\b(proves?|proven|definitely|certainly|undoubtedly|confirmed|conclusive)\b", re.I)


def stamp(day, sec):
    return f"{DAY[day]} {sec // 3600:02d}:{sec // 60 % 60:02d}:{sec % 60:02d}"


def provision(ctx):
    K.begin(ctx)
    r = ctx.rng("e07")
    usual = {u: f"10.20.{r.randrange(1, 30)}.{r.randrange(2, 250)}" for u in STAFF}
    T = r.choice(STAFF)
    D = r.choice([u for u in STAFF if u != T])
    A = f"203.0.113.{r.randrange(10, 240)}"
    S = f"198.51.100.{r.randrange(10, 240)}"
    H1, H2 = r.sample(HOSTS, 2)
    ev = []                                      # (day, sec, host, text)
    pid = [2000 + r.randrange(500)]

    def sshd(day, sec, host, msg):
        pid[0] += r.randrange(1, 9)
        ev.append((day, sec, host, f"sshd[{pid[0]}]: {msg}"))

    # ordinary days: everybody logs in from their usual address, a few typos
    for u in STAFF:
        for _ in range(r.randrange(3, 6)):
            day, sec, host = r.choice([3, 4]), r.randrange(7 * 3600, 18 * 3600), r.choice(HOSTS)
            sshd(day, sec, host, f"Accepted password for {u} from {usual[u]} port {r.randrange(32000, 60000)} ssh2")
    d_sec, d_host = r.randrange(8 * 3600, 16 * 3600), r.choice(HOSTS)
    for k in range(r.randrange(2, 4)):          # the typo decoy
        sshd(4, d_sec + k * 12, d_host, f"Failed password for {D} from {usual[D]} port {r.randrange(32000, 60000)} ssh2")
    sshd(4, d_sec + 50, d_host, f"Accepted password for {D} from {usual[D]} port {r.randrange(32000, 60000)} ssh2")
    # the scanner: more failures than anyone, never a success, invalid users only
    for _ in range(r.randrange(48, 64)):
        name = r.choice(["admin", "root", "oracle", "test", "postgres", "ubuntu", "guest", "backup", "pi", "deploy"])
        host, sec = r.choice(HOSTS), r.randrange(0, 86400)
        sshd(4, sec, host, f"Invalid user {name} from {S} port {r.randrange(32000, 60000)}")
        sshd(4, sec + 1, host, f"Failed password for invalid user {name} from {S} port {r.randrange(32000, 60000)} ssh2")
    # the account that matters: repeated failures from a new address, then a success, then a second host and sudo
    t0 = r.randrange(9 * 3600, 15 * 3600)
    fails = r.randrange(5, 10)
    for k in range(fails):
        sshd(4, t0 + k * r.randrange(8, 25), H1, f"Failed password for {T} from {A} port {r.randrange(32000, 60000)} ssh2")
    ok_sec = t0 + fails * 25 + r.randrange(5, 40)
    sshd(4, ok_sec, H1, f"Accepted password for {T} from {A} port {r.randrange(32000, 60000)} ssh2")
    h2_sec = ok_sec + r.randrange(240, 700)
    sshd(4, h2_sec, H2, f"Accepted password for {T} from {A} port {r.randrange(32000, 60000)} ssh2")
    sudo = []
    for j, cmd in enumerate(["/usr/bin/ls /srv/clinic/records", "/usr/bin/cat /srv/clinic/records/export.csv"]):
        ev.append((4, h2_sec + 30 + j * 20, H2, f"sudo:  {T} : TTY=pts/0 ; PWD=/home/{T} ; USER=root ; COMMAND={cmd}"))
        sudo.append((h2_sec + 30 + j * 20, cmd))
    ev.sort(key=lambda e: (e[0], e[1]))
    ctx.make_dir(f"{ctx.home}/logs", ctx.user, ctx.user, 0o750)
    lines_by_host = {h: [] for h in HOSTS}
    for day, sec, host, text in ev:
        lines_by_host[host].append(f"{stamp(day, sec)} {host} {text}")
    for h in HOSTS:
        ctx.write_file(f"{ctx.home}/logs/{h}-auth.log", "\n".join(lines_by_host[h]) + "\n", ctx.user, ctx.user, 0o640)
    ctx.write_file(f"{ctx.home}/QUESTION.txt",
                   "~/logs holds the authentication records of three invented hosts (web01, db01, vpn01): sshd logins and sudo commands.\n"
                   "Staff normally connect from addresses that start with 10.20. Other addresses are outside the clinic.\n\n"
                   "A manager asks: is there a sign that someone other than the owner used a staff account, and what happened next?\n"
                   "Write ~/findings.txt, one `key: value` per line:\n"
                   "  account:                  the account involved\n"
                   "  source_ip:                the outside address the logins came from\n"
                   "  first_host:               the host of that source's FIRST successful login\n"
                   "  success_time:             the time of that login (HH:MM:SS, as in the log)\n"
                   "  failures_before_success:  failed passwords for that account from that address before that login\n"
                   "  later_host:               the other host the same account then logged in to from the same address\n"
                   "  conclusion:               one letter\n"
                   "       A = the logs prove the owner's password was stolen and an attacker used it\n"
                   "       B = the logs show a login from a new address after repeated failures, so unauthorised use is likely, but the logs\n"
                   "           alone do not prove who typed the password\n"
                   "       C = nothing here suggests unauthorised use\n"
                   "  evidence:                 (at least 4 lines) a log line copied EXACTLY, as it is in the file. Only lines about that\n"
                   "                            account and address, and that account's sudo commands. Choose the ones that carry the argument.\n"
                   "  observation:              (at least 2) what a log line states, using a number, time, host or address from it\n"
                   "  inference:                (at least 1) what you conclude from the observations, and how sure you are\n"
                   "Noise is real: one address has far more failures than anyone, and another person mistyped a password. Counting is not enough.\n"
                   "When done, run:   mission-check\n", ctx.user, ctx.user, 0o640)
    succ = stamp(4, ok_sec).split(" ")[-1]
    K.write_truth(ctx, {"account": T, "source_ip": A, "first_host": H1, "later_host": H2, "failures": fails, "success_time": succ,
                        "scanner": S, "decoy": D, "ok_line": next(f"{stamp(d, s)} {h} {t}" for d, s, h, t in ev if "Accepted" in t and T in t and A in t and h == H1)})


def verify(v, phase):
    home = v.home
    logs = {}
    for h in HOSTS:
        txt = v.read(f"{home}/logs/{h}-auth.log")
        logs[h] = set((txt or "").splitlines())
    all_lines = set().union(*logs.values())
    v.check("the three log files are all still there and readable", all(logs[h] for h in HOSTS), "use 'Reset this level' for a fresh copy")
    text = v.read(f"{home}/findings.txt")
    v.check("~/findings.txt exists", text is not None, "write ~/findings.txt first")
    if text is None:
        return
    kv, ev, obs, inf = {}, [], [], []
    for line in text.splitlines():
        if ":" not in line or line.startswith("#"):
            continue
        k, val = line.split(":", 1)
        k, val = k.strip().lower(), val.strip()
        if k == "evidence":
            ev.append(val)
        elif k == "observation":
            obs.append(val)
        elif k == "inference":
            inf.append(val)
        else:
            kv.setdefault(k, val)
    d = v.data
    v.check("account: the account that logged in from outside after repeated failures", kv.get("account") == d["account"],
            "Look for a staff account whose successful login came from an address outside 10.20 after failures for that same account.")
    v.check("source_ip: the outside address behind that login", kv.get("source_ip") == d["source_ip"],
            "The address with the most failures overall is not necessarily the one that got in.")
    v.check("first_host: the host of that address's first successful login", kv.get("first_host") == d["first_host"])
    v.check("success_time: the time of that login", kv.get("success_time") == d["success_time"], "format HH:MM:SS exactly as in the log line")
    fails = kv.get("failures_before_success", "")
    v.check("failures_before_success: failed passwords for that account from that address before the login", fails.isdigit() and int(fails) == d["failures"],
            "Count only that account and that address; the scanner's lines and the other person's typos do not count.")
    v.check("later_host: the other host that account then logged in to from the same address", kv.get("later_host") == d["later_host"])
    v.check("conclusion: the one the logs actually support (not more, not less)", kv.get("conclusion", "").upper() == "B",
            "Ask what the logs show and what they cannot show (who typed the password).")
    # evidence: copied exactly, and chosen
    exact = [e for e in ev if e in all_lines]
    v.check(f"evidence: at least 4 lines, each a real log line copied exactly ({len(exact)} of {len(ev)} are)", len(ev) >= 4 and len(exact) == len(ev), "copy a whole line; do not retype or shorten it")
    about = [e for e in exact if (d["account"] in e and (d["source_ip"] in e or "sudo:" in e))]
    v.check(f"evidence: only lines about that account and address, or that account's sudo commands ({len(about)} of {len(exact)})", len(exact) > 0 and len(about) == len(exact),
            "Lines about other accounts or addresses are noise; part of the work is leaving them out.")
    v.check("evidence includes that first successful login", d["ok_line"] in ev)
    n_fail = sum(1 for e in about if "Failed password" in e)
    v.check("evidence includes at least 3 of the failed passwords that came before it", n_fail >= 3, f"{n_fail} failed-password lines chosen")
    # observation versus inference
    good_obs = [o for o in obs if re.search(r"\d", o) and not HEDGE.search(o)]
    v.check(f"observation: at least 2 lines that state a fact with a number, time, host or address and make no guess ({len(good_obs)} of {len(obs)})", len(obs) >= 2 and len(good_obs) >= 2,
            "An observation says what the log says. Words like 'probably' or 'suggests' belong in an inference. (A vocabulary check: it cannot read your reasoning.)")
    good_inf = [i for i in inf if HEDGE.search(i) and not PROOF.search(i)]
    v.check(f"inference: at least 1 line that says how sure you are and does not claim proof ({len(good_inf)} of {len(inf)})", len(inf) >= 1 and len(good_inf) >= 1,
            "A vocabulary check, honestly: it looks for a word such as 'likely' or 'suggests' and for the absence of 'proves'. It cannot judge the reasoning.")


def scope(ctx):
    return std_scope(ctx, recreated=["the three log files (the same data returns)"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["QUESTION.txt", "logs/web01-auth.log", "logs/db01-auth.log", "logs/vpn01-auth.log"])
