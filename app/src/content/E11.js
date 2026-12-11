export default {
  id: 'E11',
  number: 311,
  kind: 'extra',
  label: 'Mission E11',
  unlock: { after: 'L23', note: 'Opens when you finish Level 23.' },
  title: 'An access review in Python',
  objective:
    'Finish `~/review/review.py`, a beginner-sized program that compares invented users, group memberships and a written policy, and prints extra access, missing access, unknown people and inactive accounts. Start with the warm-up (`~/review/warmup.py`), then complete `report()`. `mission-check` runs your program on the real data and on data you have not seen, and compares its output with its own implementation.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'ex11',
    start: '/home/ex11',
    note: 'Original practical mission. All people, departments and groups are invented. Python 3 is installed in the lab; edit with `nano`.',
  },
  commands: ['python3', 'nano', 'cat', 'head', 'sort'],
  concepts: [
    'A CSV file is plain text with commas between fields. `csv.DictReader` turns each row into a dictionary keyed by the header names, so `row["user"]` reads one field.',
    'A dictionary maps a key to a value: `groups_of["boris"]`. `d.setdefault(key, set()).add(x)` builds a dictionary of sets.',
    'A set holds each item once and supports set arithmetic: `wanted - have` is what is in `wanted` but not in `have`; `have - allowed` is what is in `have` but not allowed.',
    'Dates: `date.fromisoformat("2025-03-04")` makes a date; subtracting two dates gives a `timedelta` whose `.days` is a whole number.',
    'A policy is written down so a program can follow it. Read the rules once, as code: `required` groups must be present, listed groups are acceptable, everything else is extra.',
    'The program is checked on data you have not seen. Reading the folder you are given is the job; remembering the sample is not.',
  ],
  docs: [
    { label: 'man python3', why: 'running a script and what `-i` does' },
  ],
  hints: [
    'Run the warm-up first: `cd ~/review && python3 warmup.py`. Then read `QUESTION.txt` once more and write each of the four kinds of line on paper before you code.',
    'Build two dictionaries first: user -> row (from users.csv) and user -> set of groups (from memberships.csv). Then loop over memberships for UNKNOWN, over users for the rest. Compute `required` and `listed` groups for a department from the policy rows whose department is `*` or equals it.',
    'Disabled users: every membership is EXTRA, nothing else. Active users: MISSING = required − have, EXTRA = have − listed, INACTIVE if last_login is empty or `(as_of − date.fromisoformat(last_login)).days > inactive_days`.',
  ],
  solution: {
    commands: [
      'nano ~/review/review.py   # complete report():',
      '  users_by = {u["user"]: u for u in users}; groups_of = {}',
      '  for m in memberships: groups_of.setdefault(m["user"], set()).add(m["group"])',
      '  for user, have in groups_of.items(): if user not in users_by: findings += [f"UNKNOWN {user} {g}" for g in have]',
      '  for each user: required = groups of policy rows with rule "required" for "*" or their department; listed = all groups for those departments',
      '  disabled: EXTRA for every group; active: MISSING required - have, EXTRA have - listed, INACTIVE per last_login',
      'python3 ~/review/review.py ~/review; mission-check',
    ],
    text: 'Index users and memberships by user name, derive the required and the listed groups per department from the policy (including the `*` rows), and produce the four kinds of line. A set keeps repeated membership rows from being reported twice.',
  },
  debrief: {
    why:
      'An access review is a comparison between what should be and what is. Writing the policy as code makes the comparison repeatable: the same rules apply to this month\'s data and to next month\'s. The edge cases are the review: a user exactly at the inactivity limit, a user who never logged in, a disabled account that still has groups, a membership with no matching person.',
    breakdown: [
      { part: 'csv.DictReader(f)', meaning: 'reads a CSV file as rows of dictionaries keyed by the header line.' },
      { part: 'groups_of.setdefault(user, set()).add(group)', meaning: 'builds user → set of groups; a repeated row changes nothing.' },
      { part: 'required - have', meaning: 'set difference: the required groups the user does not have: MISSING.' },
      { part: 'have - listed', meaning: 'the groups the user has that the policy does not list for them: EXTRA.' },
      { part: '(as_of - date.fromisoformat(x)).days > limit', meaning: 'more than `limit` days before the review date: exactly the limit is still fine.' },
    ],
    mistakes: [
      { attempt: 'python3 ~/review/review.py', error: 'IndexError', meaning: 'The program reads the folder name from the command line; without one, `sys.argv[1]` does not exist.' },
      { attempt: 'python3 ~/review/review.py ~/review/nothing-here', error: 'No such file or directory', meaning: 'The folder has to contain users.csv, memberships.csv, policy.csv and policy.txt.' },
    ],
    alternatives: [
      'Use `collections.defaultdict(set)` instead of `setdefault`; it does the same with less typing.',
      'Use `csv.reader` with column numbers instead of `DictReader`; it works but breaks when columns move.',
    ],
    realWorld: 'Access reviews are done every quarter in many organisations. The value of automating one is that it is the same every time and that the edge cases were decided once, in writing.',
    defensive: 'A report of extra and missing access is only a start: a human decides what to change. Disabled accounts that keep memberships and people who never signed in are the usual first findings.',
    question: 'Why does the program report a membership of a person who is not in users.csv as UNKNOWN rather than ignoring it?',
  },
};
