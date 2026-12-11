export default {
  id: 'L22',
  number: 22,
  kind: 'official',
  official: '22 → 23',
  title: 'A job that names its file after the user',
  objective:
    'Another job runs every minute from `cron`. Look in `/etc/cron.d/` for its configuration and read the script. The script writes the access code for level 23 into a file whose name depends on who runs it. Work out the file name, read the file and submit the code.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung22',
    start: '/home/rung22',
    note: 'Reading scripts written by other people is a skill of its own. This script is short on purpose. If you cannot see what it does, run it (or a copy of it) and read what it prints.',
  },
  commands: ['ls', 'cat', 'echo', 'md5sum', 'cut', 'whoami'],
  concepts: [
    'A script can compute a file name from data such as the user name. If you can compute the same name, you know where the file is.',
    '`whoami` prints the name of the current user. In a script run by cron, that is the user in the cron file, not you.',
    'A hash function such as MD5 turns text into a fixed-length string. The same text always gives the same result. It is a way to name files, not a way to hide them.',
  ],
  docs: [
    { label: 'man md5sum', why: 'computing a checksum from standard input' },
    { label: 'man cut', why: 'selecting one field from a line' },
    { label: 'man 5 crontab', why: 'the format of the cron file' },
  ],
  hints: [
    'Read the cron file, then read the script it runs. What goes into the name of the output file?',
    'The name comes from the result of `whoami`, put into a sentence and hashed. When you run the script, `whoami` is you. The cron job runs as the other user. Compute the name for that user yourself.',
    'echo "job output for rung23" | md5sum | cut -d" " -f1     (the sentence must match the script exactly)',
  ],
  solution: {
    commands: [
      'cat /etc/cron.d/ladder-rung23',
      'cat /usr/local/bin/cronjob_rung23.sh',
      'cat /tmp/$(echo "job output for rung23" | md5sum | cut -d" " -f1)',
    ],
    text: 'The script hashes the sentence `job output for USER` and uses the hash as a file name in `/tmp`. The job runs as `rung23`, so compute the hash for that sentence with `rung23` in it, then read that file.',
  },
  debrief: {
    why:
      'You do not have to wait for or see the job run. You know what the script does and which user runs it, so you can recompute the file name yourself. This is how you reason about someone else\'s automation: read it, substitute the right values, predict the result.',
    breakdown: [
      { part: 'me=$(whoami)', meaning: 'the script asks the system who is running it. For the cron job that is `rung23`.' },
      { part: 'echo "job output for $me" | md5sum', meaning: 'hash the sentence. `echo` adds a newline, and the hash includes it, so you must use `echo` as well.' },
      { part: 'cut -d" " -f1', meaning: '`md5sum` prints the hash, a space and a dash. This keeps the first space-separated field: the hash.' },
      { part: 'cat /tmp/$(...)', meaning: '`$(...)` is replaced by the output of the command inside. The result is the full path to the file.' },
    ],
    mistakes: [
      { attempt: 'bash /usr/local/bin/cronjob_rung23.sh', error: 'Copying /etc/ladder_pass/rung22 to /tmp/',
        meaning: 'When you run the script, `whoami` is YOU. It publishes your own code under a name for your own user. That is not the file you want.' },
      { attempt: 'echo "job output for rung23" | md5sum', error: '-',
        meaning: 'You get the right hash followed by a space and a dash (the name of the input). The dash is not part of the file name.' },
      { attempt: 'cat /etc/ladder_pass/rung23', error: 'Permission denied',
        meaning: 'Only `rung23` may read that file. The job copies it to a place you can read.' },
    ],
    alternatives: [
      "n=$(echo 'job output for rung23' | md5sum | cut -d' ' -f1); cat /tmp/$n: keep the name in a variable.",
      'ls -l /tmp: list the files; the one owned by `rung23` with mode 644 is the output.',
      'me=rung23; echo "job output for $me" | md5sum | cut -d" " -f1: the same steps with the user name in a variable, as the script does.',
    ],
    realWorld:
      'Predictable file names for temporary data are a classic weakness. Anyone who understands the naming rule can find (or pre-create) the file.',
    defensive:
      'Use `mktemp` for temporary files, give them restrictive permissions, and never publish secrets to a shared directory such as `/tmp`.',
    question:
      'In your own words: why did you not need to wait for the job to run?',
  },
};
