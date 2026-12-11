export default {
  id: 'E06',
  number: 306,
  kind: 'extra',
  label: 'Mission E06',
  unlock: { after: 'L23', note: 'Opens when you finish Level 23.' },
  title: 'A backup script you can rely on',
  objective:
    '`~/bin/backup-notes.sh SRC DEST` is supposed to copy every note in SRC into DEST as `NAME.bak` and write a summary. It breaks on awkward names, appends to the summary, ignores errors and checks nothing. Repair it so it meets the six rules in `~/QUESTION.txt`. `mission-check` runs your script on inputs you have not seen, including a file it cannot read, and prints the code when every rule holds.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'ex06',
    start: '/home/ex06',
    note: 'Original practical mission. Edit with `nano` or `vi`. The checker never changes your script; "Reset this level" brings back the faulty original.',
  },
  commands: ['nano', 'bash', 'cp', 'mkdir', 'test', 'printf'],
  concepts: [
    'Quote every expansion: `"$src"` stays one word, `$src` is split at spaces and its wildcard characters are expanded.',
    '`for f in $(ls ...)` breaks names at spaces. Let the shell expand a glob instead: `for f in "$src"/* "$src"/.[!.]*`. Then skip anything that is not a regular file with `[ -f "$f" ]`.',
    'An unmatched glob stays as the literal pattern. Test that the file exists before using it, or set `shopt -s nullglob dotglob`.',
    'Every command ends with an exit status: 0 for success. `cmd || handle` reacts to failure. `$?` holds the last status; `exit N` ends the script with status N.',
    'Print errors on standard error (`>&2`), not on standard output, so a caller can tell them apart from results.',
    'A script that can run twice must give the same end state: write the summary with `>` (replace) at the start, not `>>` (append) each time.',
    '`cp -- "$f" "$dest/$name.bak"` — the `--` stops a name that starts with `-` being read as an option.',
  ],
  docs: [
    { label: 'man bash', why: 'Quoting, Pathname Expansion, the shopt options and Exit Status' },
    { label: 'man cp', why: 'the -- argument and exit status' },
  ],
  hints: [
    'Run the script on `~/notes` and look at what it does with `ward round.txt`. Then list the six rules and mark which the original already fails.',
    'Check the argument count first (`$#`), then `[ -d "$src" ]`, only then `mkdir`. Replace the `ls` loop with a glob loop, quote everything, and use `cp --`. Keep a counter for copied and failed files.',
    'Write the summary to a temporary name or truncate it at the start (`: > "$dest/summary.txt"`), append one `copied:` or `failed:` line per file, then print `done: N copied, M failed` and `exit 1` if M is more than 0.',
  ],
  solution: {
    commands: [
      'nano ~/bin/backup-notes.sh      # replace the body with the script below',
      '#!/bin/bash\n[ $# -eq 2 ] || { echo "usage: backup-notes.sh SRC DEST" >&2; exit 2; }\nsrc=$1; dest=$2\n[ -d "$src" ] || { echo "backup-notes.sh: $src is not a directory" >&2; exit 1; }\nmkdir -p -- "$dest" || exit 1\nshopt -s nullglob dotglob\nok=0; bad=0; : > "$dest/summary.txt"\nfor f in "$src"/*; do\n  [ -f "$f" ] || continue\n  n=${f##*/}\n  if cp -- "$f" "$dest/$n.bak" 2>/dev/null; then ok=$((ok+1)); echo "copied: $n" >> "$dest/summary.txt"\n  else bad=$((bad+1)); echo "failed: $n" >> "$dest/summary.txt"; fi\ndone\necho "done: $ok copied, $bad failed" >> "$dest/summary.txt"\n[ "$bad" -eq 0 ]',
      'mission-check',
    ],
    text: 'Check arguments and the source before creating anything, loop over a glob rather than the output of `ls`, quote every variable, count successes and failures, rewrite the summary on each run, and exit non-zero only when something failed.',
  },
  debrief: {
    why:
      'The original works only for tidy names and a perfect world. Each rule closes a way a real script fails: splitting at spaces, appending forever, creating output before checking input, hiding failure behind an exit status of 0. The checker uses inputs you did not write, so only a script that is actually right passes.',
    breakdown: [
      { part: '[ $# -eq 2 ] || { ...; exit 2; }', meaning: 'refuses the wrong number of arguments with a usage line on standard error and status 2.' },
      { part: '[ -d "$src" ] || ...', meaning: 'checks the source is a directory before `mkdir` creates anything.' },
      { part: 'shopt -s nullglob dotglob', meaning: 'an empty folder gives no iterations, and hidden names are included by `*`.' },
      { part: 'cp -- "$f" "$dest/$n.bak"', meaning: 'one quoted source, one quoted destination, `--` for names that start with a dash.' },
      { part: ': > "$dest/summary.txt"', meaning: 'truncates the summary at the start of each run, so repeated runs give the same file.' },
      { part: '[ "$bad" -eq 0 ]', meaning: 'the last command decides the exit status: 0 only when nothing failed.' },
    ],
    mistakes: [
      { attempt: 'bash ~/bin/backup-notes.sh ~/notes /tmp/e06-try', error: 'No such file or directory',
        meaning: 'The original splits `ward round.txt` at the space, so it copies `ward` and `round.txt`, which do not exist.' },
      { attempt: 'bash ~/bin/backup-notes.sh /nonexistent /tmp/e06-try2', error: 'No such file or directory',
        meaning: 'The original creates the destination first, then fails to list the source, and still exits with status 0.' },
    ],
    alternatives: [
      'Use `find "$src" -maxdepth 1 -type f -print0 | while IFS= read -r -d "" f`; but variables set in a pipe loop are lost, so use `done < <(find ...)` for the counters.',
      'Add `set -u` to stop on a variable that was never set. Avoid `set -e` for this script: it would stop at the first failed copy instead of continuing.',
    ],
    realWorld: 'Backups and cleanup jobs run unattended. A script that always exits 0 hides failures, and one that cannot run twice cannot be safely repeated.',
    defensive: 'Check inputs before changing anything, send errors to standard error, return honest exit statuses, and make jobs safe to repeat.',
    question: 'Why does the script create DEST only after it checks that SRC is a directory?',
  },
};
