"""E11 -- access-review automation. Complete a small Python program that compares synthetic users, group memberships and a written
policy, and reports extra access, missing access, unknown people and inactive accounts. The checker runs the learner's program on
the real data and on a data set it has never shown, and compares the output with its own independent implementation."""
import csv
import hashlib
import io
import random
from datetime import date, timedelta

import missionkit as K
from ladderlib import common_checks, std_scope

NUMBER = 311
TITLE = "E11 access-review automation"
FINAL_PHASE = ""
ROLES = {"target": None}

DEPTS = ["pharmacy", "nursing", "helpdesk", "records", "facilities", "legal"]       # legal has no policy rows of its own
POLICY = [("*", "all-staff", "required"), ("*", "vpn-users", "allowed"),
          ("pharmacy", "pharmacy-staff", "required"), ("pharmacy", "dispensing-log", "allowed"),
          ("nursing", "nursing-staff", "required"), ("nursing", "ward-rota", "allowed"),
          ("helpdesk", "helpdesk-tools", "required"),
          ("records", "records-read", "required"), ("records", "records-edit", "allowed"),
          ("facilities", "facilities-keys", "allowed")]
GROUPS = sorted({g for _, g, _ in POLICY} | {"payroll-admin", "domain-admins", "test-accounts"})
NAMES = ["amira", "boris", "dalia", "emeka", "farah", "goran", "hana", "ivo", "jana", "karim", "lena", "milo", "nadia", "omar", "petra",
         "quinn", "rosa", "sami", "tara", "uri", "vera", "wim", "xena", "yusuf", "zora", "ada", "ben", "cleo", "dev", "eli", "fay", "gus"]
AS_OF = date(2025, 3, 4)


def csv_text(header, rows):
    out = io.StringIO()
    w = csv.writer(out, lineterminator="\n")
    w.writerow(header)
    w.writerows(rows)
    return out.getvalue()


def make_data(r, n_users):
    """One data set that exercises all four kinds of finding (drawn again, from the same generator, until it does)."""
    for _ in range(50):
        data = _draw(r, n_users)
        if {x.split(" ")[0] for x in reference(*data)} >= {"MISSING", "EXTRA", "INACTIVE", "UNKNOWN"}:
            break
    return data


def _draw(r, n_users):
    names = r.sample(NAMES, n_users)
    users = []
    for i, n in enumerate(names):
        dept = r.choice(DEPTS)
        status = "disabled" if r.random() < 0.15 else "active"
        if i == 0:                                   # edge cases are always present
            status, last = "active", AS_OF - timedelta(days=60)          # exactly at the limit: NOT inactive
        elif i == 1:
            status, last = "active", AS_OF - timedelta(days=61)          # one day over: inactive
        elif i == 2:
            status, last = "active", None                               # never logged in: inactive
        elif i == 3:
            status, last = "disabled", AS_OF - timedelta(days=200)       # disabled: never reported as inactive
        else:
            last = AS_OF - timedelta(days=r.randrange(0, 120))
        users.append([n, dept, status, last.isoformat() if last else ""])
    mem = []
    allowed = {}
    required = {}
    for d, g, rule in POLICY:
        (required if rule == "required" else allowed).setdefault(d, set()).add(g)
    for n, dept, status, _ in users:
        req = required.get("*", set()) | required.get(dept, set())
        alw = allowed.get("*", set()) | allowed.get(dept, set())
        if status == "disabled":
            for g in r.sample(GROUPS, r.randrange(0, 3)):
                mem.append([n, g])
            continue
        for g in sorted(req):
            if r.random() < 0.85:
                mem.append([n, g])
        for g in sorted(alw):
            if r.random() < 0.35:
                mem.append([n, g])
        if r.random() < 0.18:
            mem.append([n, r.choice([x for x in GROUPS if x not in req | alw])])
    mem.append(["zz_ghost", r.choice(GROUPS)])                              # a membership of somebody who is not in users.csv
    mem.append(list(mem[-1]))                                               # ...written twice: it must be reported once
    if mem:
        mem.append(list(r.choice(mem[:-1] or mem)))                         # a repeated row: report it once
    r.shuffle(mem)
    users_csv = csv_text(["user", "department", "status", "last_login"], users)
    mem_csv = csv_text(["user", "group"], mem)
    pol_csv = csv_text(["department", "group", "rule"], POLICY)
    settings = f"as_of: {AS_OF.isoformat()}\ninactive_days: 60\n"
    return users_csv, mem_csv, pol_csv, settings


def reference(users_csv, mem_csv, pol_csv, settings):
    """The checker's own implementation. The learner's program must print exactly this, one line each, sorted."""
    users = {row["user"]: row for row in csv.DictReader(io.StringIO(users_csv))}
    pol = list(csv.DictReader(io.StringIO(pol_csv)))
    st = dict((k.strip(), v.strip()) for k, v in (ln.split(":", 1) for ln in settings.splitlines() if ":" in ln))
    as_of, limit = date.fromisoformat(st["as_of"]), int(st["inactive_days"])
    mem = {}
    for row in csv.DictReader(io.StringIO(mem_csv)):
        mem.setdefault(row["user"], set()).add(row["group"])
    out = set()
    for u, groups in mem.items():
        if u not in users:
            out |= {f"UNKNOWN {u} {g}" for g in groups}
    for u, row in users.items():
        have = mem.get(u, set())
        if row["status"] == "disabled":
            out |= {f"EXTRA {u} {g}" for g in have}
            continue
        req = {p["group"] for p in pol if p["department"] in ("*", row["department"]) and p["rule"] == "required"}
        ok = {p["group"] for p in pol if p["department"] in ("*", row["department"])}
        out |= {f"MISSING {u} {g}" for g in req - have}
        out |= {f"EXTRA {u} {g}" for g in have - ok}
        if not row["last_login"] or (as_of - date.fromisoformat(row["last_login"])).days > limit:
            out.add(f"INACTIVE {u}")
    return sorted(out)


STARTER = '''#!/usr/bin/env python3
"""Access review.   python3 review.py DIR
Reads DIR/users.csv, DIR/memberships.csv, DIR/policy.csv and DIR/policy.txt and prints one line per finding (see ~/QUESTION.txt).
Complete the function report(). The rest is done for you."""
import csv
import sys
from datetime import date


def load_csv(path):
    """A CSV file as a list of dictionaries, one per row, keyed by the header names."""
    with open(path, newline="") as f:
        return list(csv.DictReader(f))


def load_settings(path):
    """policy.txt has lines such as 'as_of: 2025-03-04'. Returns {'as_of': '2025-03-04', ...} (values are text)."""
    out = {}
    with open(path) as f:
        for line in f:
            if ":" in line:
                key, value = line.split(":", 1)
                out[key.strip()] = value.strip()
    return out


def report(users, memberships, policy, as_of, inactive_days):
    """users: list of dicts (user, department, status, last_login)    memberships: list of dicts (user, group)
    policy: list of dicts (department, group, rule)                    as_of: a datetime.date    inactive_days: an int
    Return a list of finding lines (text). main() removes repeats and sorts them."""
    findings = []
    # Ideas to start from:
    #   * a dictionary  user -> set of groups  built from the memberships (a set ignores repeated rows);
    #   * a dictionary  user -> row  built from the users;
    #   * date.fromisoformat('2025-03-04') turns text into a date; subtracting two dates gives a timedelta with .days
    return findings


def main():
    folder = sys.argv[1]
    users = load_csv(f"{folder}/users.csv")
    memberships = load_csv(f"{folder}/memberships.csv")
    policy = load_csv(f"{folder}/policy.csv")
    settings = load_settings(f"{folder}/policy.txt")
    as_of = date.fromisoformat(settings["as_of"])
    for line in sorted(set(report(users, memberships, policy, as_of, int(settings["inactive_days"])))):
        print(line)


if __name__ == "__main__":
    main()
'''

WARMUP = '''# Python warm-up. Run it:   python3 ~/review/warmup.py      Then change a line and run it again.
import csv
from datetime import date

rows = list(csv.DictReader(open("users.csv", newline="")))
print("rows:", len(rows), "first row:", rows[0])                    # each row is a dictionary keyed by the header names

groups_of = {}                                                       # a dictionary of sets: user -> {groups}
for row in csv.DictReader(open("memberships.csv", newline="")):
    groups_of.setdefault(row["user"], set()).add(row["group"])      # setdefault creates the empty set the first time
print("one user's groups:", sorted(groups_of[rows[0]["user"]]) if rows[0]["user"] in groups_of else "none")

wanted, have = {"all-staff", "vpn-users"}, groups_of.get(rows[0]["user"], set())
print("in wanted but not in have:", sorted(wanted - have))        # set difference
print("in have but not in wanted:", sorted(have - wanted))

d1, d2 = date.fromisoformat("2025-03-04"), date.fromisoformat("2025-01-01")
print("days between:", (d1 - d2).days)                              # subtracting dates gives a timedelta
'''


def provision(ctx):
    K.begin(ctx)
    r = ctx.rng("e11")
    users_csv, mem_csv, pol_csv, settings = make_data(r, 24)
    base = f"{ctx.home}/review"
    ctx.make_dir(base, ctx.user, ctx.user, 0o750)
    for name, text in (("users.csv", users_csv), ("memberships.csv", mem_csv), ("policy.csv", pol_csv), ("policy.txt", settings)):
        ctx.write_file(f"{base}/{name}", text, ctx.user, ctx.user, 0o640)
    ctx.write_file(f"{base}/review.py", STARTER, ctx.user, ctx.user, 0o750)
    ctx.write_file(f"{base}/warmup.py", WARMUP, ctx.user, ctx.user, 0o640)
    ctx.write_file(f"{ctx.home}/QUESTION.txt",
                   "An access review compares who is supposed to have access with who does. ~/review has invented data:\n"
                   "  users.csv        user, department, status (active or disabled), last_login (a date, or empty)\n"
                   "  memberships.csv  user, group      (one row per membership; a row may repeat)\n"
                   "  policy.csv       department, group, rule   rule is required or allowed. department * means every department.\n"
                   "                   A department with no rows of its own (legal) still gets the * rows.\n"
                   "  policy.txt       as_of (the date of the review) and inactive_days\n\n"
                   "Finish ~/review/review.py so that   python3 ~/review/review.py DIR   prints these lines (repeats removed, sorted):\n"
                   "  MISSING user group    an ACTIVE user lacks a group that is required for their department (or *)\n"
                   "  EXTRA user group      a user is in a group that policy does not list for their department (or *) at all,\n"
                   "                        and EVERY membership of a DISABLED user is extra\n"
                   "  INACTIVE user         an ACTIVE user whose last_login is empty or MORE than inactive_days before as_of\n"
                   "                        (exactly inactive_days is still fine). Disabled users are never reported as inactive or missing.\n"
                   "  UNKNOWN user group    a membership of a user who is not in users.csv at all\n"
                   "Both a group that is `allowed` and one that is `required` count as listed for that department.\n"
                   "Run it on ~/review first. The checker also runs your program on data you have not seen, so it must read DIR,\n"
                   "not remember these files. Warm-up (not checked): `cd ~/review && python3 warmup.py`.\n"
                   "When done, run:   mission-check\n", ctx.user, ctx.user, 0o640)
    seed = ctx.secrets["own"][:12]
    K.write_truth(ctx, {"seed": seed, "expected": reference(users_csv, mem_csv, pol_csv, settings),
                        "input_sha": {n: hashlib.sha256(t.encode()).hexdigest() for n, t in (("users.csv", users_csv), ("memberships.csv", mem_csv), ("policy.csv", pol_csv), ("policy.txt", settings))}})


def verify(v, phase):
    base = f"{v.home}/review"
    prog = f"{base}/review.py"
    src = v.read(prog)
    v.check("~/review/review.py exists", src is not None, "use 'Reset this level' if you removed it")
    if src is None:
        return
    for name, sha in v.data["input_sha"].items():
        if v.sha(f"{base}/{name}") != sha:
            v.check(f"the input {name} is untouched", False, "a review reads the data; it does not edit it")
            break
    else:
        v.check("the input files are untouched", True)
    rc, out, err = v.run_as(v.user, ["/usr/bin/python3", prog, base], timeout=20, cwd=base)
    v.check("it runs on ~/review without an error and exits with status 0", rc == 0, (err.strip().splitlines() or [f"exit status {rc}"])[-1][:200])
    got = out.splitlines()
    exp = v.data["expected"]
    v.check("on the real data the output is exactly the expected lines, sorted, with no repeats", got == exp,
            f"{len(got)} lines, expected {len(exp)}; first difference: " + next((f"you {a!r}, expected {b!r}" for a, b in zip(got, exp) if a != b), "length only"))
    r = random.Random(int(hashlib.sha256((v.data["seed"] + "unseen").encode()).hexdigest(), 16))
    d = v.scratch()
    u2, m2, p2, s2 = make_data(r, 30)
    for name, text in (("users.csv", u2), ("memberships.csv", m2), ("policy.csv", p2), ("policy.txt", s2)):
        v.put(f"{d}/{name}", text)
    rc2, out2, err2 = v.run_as(v.user, ["/usr/bin/python3", prog, d], timeout=20, cwd=d)
    exp2 = reference(u2, m2, p2, s2)
    v.check("on data it has never seen the output is exactly the expected lines too", rc2 == 0 and out2.splitlines() == exp2,
            (err2.strip().splitlines() or [f"{len(out2.splitlines())} lines, expected {len(exp2)}"])[-1][:200])
    kinds = {x.split(" ")[0] for x in exp2}
    v.check("that unseen data really exercises all four kinds of finding", kinds >= {"MISSING", "EXTRA", "INACTIVE", "UNKNOWN"}, "checker data problem, not yours")


def scope(ctx):
    return std_scope(ctx, recreated=["~/review (your changes to review.py are gone, the data comes back the same)"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["QUESTION.txt", "review/users.csv", "review/review.py"])
