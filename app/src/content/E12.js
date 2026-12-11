export default {
  id: 'E12',
  number: 312,
  kind: 'extra',
  label: 'Mission E12',
  unlock: { after: 'L17', note: 'Opens when you finish Level 17.' },
  title: 'What changed since sign-off?',
  objective:
    '`~/baseline.sha256` lists the hash of every file in `~/site` at its last sign-off, and `~/changes.txt` holds the change records. Compare the folder with the baseline, then write `~/report.txt` with one line for each difference: changed, added or removed, and whether a change record covers it. Do not repair anything. A hash difference says a file differs; it does not say who changed it or why. Then run `mission-check`.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'ex12',
    start: '/home/ex12',
    note: 'Original practical mission. The files and the people in the change records are invented. The checker looks at your report and at whether you left the files alone.',
  },
  commands: ['sha256sum', 'find', 'comm', 'sort', 'diff', 'awk', 'sed'],
  concepts: [
    'A cryptographic hash such as SHA-256 is a fixed-size fingerprint of a file\'s content. If the content changes, the hash changes. If only the modification time changes, it does not.',
    '`sha256sum -c LIST` reads lines of `HASH  PATH`, recomputes each hash and prints `OK` or `FAILED`. A missing file is `FAILED open or read`. Paths in the list are relative to where you run it.',
    'A baseline only covers the files that were in it. A new file has no baseline line, so `-c` never mentions it: compare the list of files with `find` and `comm`.',
    '`comm -13 A B` prints lines only in B; `comm -23 A B` lines only in A. Both inputs must be sorted the same way.',
    'A change record is a claim, not proof. A record for a change that did not happen, or for a different action, does not authorise what actually happened.',
    'Be careful what you conclude. "Needs review" is the honest word for a difference nobody has explained; it is not the same as "malicious".',
  ],
  docs: [
    { label: 'man sha256sum', why: '-c, and what the output means' },
    { label: 'man find', why: 'listing files with -type f' },
    { label: 'man comm', why: 'comparing two sorted lists' },
  ],
  hints: [
    'Run `sha256sum -c` from inside `~/site` against `../baseline.sha256`. Which lines are not OK? Separate "FAILED" (content differs) from "FAILED open or read" (the file is gone).',
    'Added files are not in the baseline at all. `find . -type f | sed "s|^\\./||" | sort` lists what is there now; the baseline paths are the part after the two spaces. `comm` tells you what is only on one side.',
    'For STATUS, look in changes.txt for the same action and the same path (fields are separated by `|`, and a path can contain spaces). A record for a file that did not change is not a finding.',
  ],
  solution: {
    commands: [
      'cd ~/site',
      'sha256sum -c ../baseline.sha256 2>/dev/null | sed -n \'s/: FAILED$//p\'      # changed',
      'sed \'s/^[0-9a-f]*  //\' ../baseline.sha256 | sort > /tmp/then; find . -type f | sed \'s|^\\./||\' | sort > /tmp/now',
      'comm -13 /tmp/then /tmp/now    # added          comm -23 /tmp/then /tmp/now    # removed',
      'for each: authorized if changes.txt has "|ACTION|PATH|" (modify, add, remove), else needs-review',
      'write ~/report.txt (CATEGORY STATUS PATH per line, plus a caveat: line); mission-check',
    ],
    text: 'Changed = FAILED in the hash check, removed = in the baseline but not in the folder, added = in the folder but not in the baseline. Authorized only when a change record names the same action for the same path.',
  },
  debrief: {
    why:
      'A hash baseline turns "something is different" into a precise list. It cannot say who made a change or whether it was legitimate: that needs the change records, and a human. A touched file with the same content is not a change, and a change record for a file that did not change is not a finding. Reporting differences with their status, and saying what the report cannot prove, keeps a review honest.',
    breakdown: [
      { part: 'sha256sum -c ../baseline.sha256', meaning: 'recomputes the hash of each listed file and compares it with the list.' },
      { part: "sed -n 's/: FAILED$//p'", meaning: 'keeps only files whose content differs (a missing file says `FAILED open or read` and is excluded).' },
      { part: 'comm -13 then now', meaning: 'lines only in the current list: files that are new.' },
      { part: 'comm -23 then now', meaning: 'lines only in the baseline: files that are gone.' },
      { part: 'awk -F\'|\' \'$3==a && $4==p\' changes.txt', meaning: 'finds a record with the same action and the same path.' },
    ],
    mistakes: [
      { attempt: 'sha256sum -c baseline.sha256', error: 'No such file or directory',
        meaning: 'The paths in the baseline are relative to ~/site. Run the command from there (or give the whole path with `cd ~/site &&`).' },
    ],
    alternatives: [
      'Hash the current tree yourself (`find . -type f -exec sha256sum {} + | sort -k2`) and `diff` it with the sorted baseline. The same differences appear in one text comparison.',
      'Use a small script: read the baseline into an associative array, walk the tree, and print one line per difference.',
    ],
    realWorld: 'File integrity monitoring tools do this on a schedule. What makes them useful is not the hash but the process around it: who approves changes, where records live, and who looks at the rest.',
    defensive: 'Protect the baseline (a baseline an attacker can edit proves nothing), record changes before making them, and treat an unexplained difference as a question, not a verdict.',
    question: 'A file shows a different hash and has no change record. What are three explanations other than an attack?',
  },
};
