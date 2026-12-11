"""P07 -- read cron schedules (minute hour day-of-month month day-of-week) and tell which job fits a time.
The jobs are ordinary scripts; the exercise is reading the schedule, not waiting for cron (levels 21-23 do that)."""
from ladderlib import common_checks, std_scope

NUMBER = 107
ROLES = {"target": None}
DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
# (minute, hour, day-of-week) fields only. Day-of-month and month stay `*` so the OR rule of cron cannot make this ambiguous.
POOL = ["*/15 8-17 * * 1-5", "30 2 * * 0", "0 */6 * * *", "15 14 * * 1,3,5", "45 23 * * 6", "5 9-11 * * 2,4",
        "0 0 * * 1", "10 */4 * * 1-5", "20 7 * * 6,0", "55 18 * * 5", "*/20 22-23 * * *", "40 12 * * 3"]


def field_matches(field, value):
    for part in field.split(","):
        step = 1
        if "/" in part:
            part, s = part.split("/")
            step = int(s)
        if part == "*":
            lo, hi = 0, 59
            if value % step == 0:
                return True
            continue
        if "-" in part:
            lo, hi = map(int, part.split("-"))
        else:
            lo = hi = int(part)
        if lo <= value <= hi and (value - lo) % step == 0:
            return True
    return False


def runs_at(spec, dow, hour, minute):
    m, h, dom, mon, d = spec.split()
    return field_matches(m, minute) and field_matches(h, hour) and field_matches(d, dow)


def provision(ctx):
    r = ctx.rng("p07")
    while True:
        specs = r.sample(POOL, 6)
        target = r.randrange(6)
        times = [(d, h, m) for d in range(7) for h in range(24) for m in range(60) if runs_at(specs[target], d, h, m)]
        r.shuffle(times)
        for dow, hour, minute in times[:200]:
            if sum(runs_at(s, dow, hour, minute) for s in specs) == 1:
                break
        else:
            continue
        break
    ctx.make_dir(f"{ctx.home}/jobs", ctx.user, ctx.user, 0o750)
    tab = ["# minute hour day-of-month month day-of-week   job"]
    for i, spec in enumerate(specs, 1):
        tab.append(f"{spec}   {ctx.home}/jobs/job{i}.sh check")
        code = ctx.secrets["answer"] if i - 1 == target else ctx.fake_code(r)
        ctx.write_file(f"{ctx.home}/jobs/job{i}.sh",
                       f'#!/bin/sh\n# Prints a confirmation when it is called with the word "check".\n'
                       f'if [ "$1" = check ]; then\n  echo "confirmation code: {code}"\nelse\n  echo "usage: $0 check"\nfi\n',
                       ctx.user, ctx.user, 0o750)
    ctx.write_file(f"{ctx.home}/schedule.txt", "\n".join(tab) + "\n", ctx.user, ctx.user, 0o640)
    ctx.write_file(f"{ctx.home}/QUESTION.txt",
                   f"schedule.txt lists six jobs in cron syntax.\n"
                   f"Which ONE of them starts at {hour:02d}:{minute:02d} on a {DAYS[dow]}?\n"
                   f"Run that job's script with the word check. It prints a confirmation code.\n",
                   ctx.user, ctx.user, 0o640)


def scope(ctx):
    return std_scope(ctx, recreated=["schedule.txt, QUESTION.txt and the six job scripts"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["schedule.txt", "QUESTION.txt", "jobs/job1.sh"])
