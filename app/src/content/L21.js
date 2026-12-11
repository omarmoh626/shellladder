export default {
  id: 'L21',
  number: 21,
  kind: 'official',
  official: '21 → 22',
  title: 'A job that runs by itself',
  objective:
    'A program runs automatically every minute, started by `cron`, the time-based job scheduler. Look in `/etc/cron.d/` for its configuration and find out what command it runs. The access code for level 22 ends up where that program puts it. Find it and submit the code.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung21',
    start: '/home/rung21',
    note: 'The job has already run at least once when this level opens. If you ever need to wait for it, it fires again every minute.',
  },
  commands: ['ls', 'cat', 'cron', 'crontab'],
  concepts: [
    'A cron schedule has five time fields: minute, hour, day of month, month, day of week. `* * * * *` means every minute.',
    'Files in `/etc/cron.d/` are system crontabs. Unlike a user\'s own crontab, each line also names the user the command runs as.',
    'A script run by cron runs with that user\'s identity, so it may read files you may not read, and write files you can read.',
  ],
  docs: [
    { label: 'man 5 crontab', why: 'the file format and the five time fields' },
    { label: 'man cron', why: 'how the daemon finds and runs jobs' },
  ],
  hints: [
    'List `/etc/cron.d/`. Each file there is a schedule. Read the file that mentions the next account.',
    'The line names a command (a script path). Read that script too. It says where it writes its output.',
    'ls /etc/cron.d ; cat /etc/cron.d/*   then read the script it names, then read the file the script writes.',
  ],
  solution: {
    commands: ['ls /etc/cron.d', 'cat /etc/cron.d/ladder-rung22', 'cat /usr/local/bin/cronjob_rung22.sh', 'cat THE-FILE-UNDER-/tmp-THAT-THE-SCRIPT-NAMES'],
    text: 'The job runs a script as `rung22`. The script copies the code into a file under `/tmp` that everybody can read. Read the script to get the file name, then read the file.',
  },
  debrief: {
    why:
      'Cron runs a command as another user on a schedule. The command (a script) is readable by everyone, and it publishes the next code in a world-readable file. Reading configuration and scripts of the system you are on is one of the most useful habits in practical Linux.',
    breakdown: [
      { part: '/etc/cron.d/ladder-rung22', meaning: 'one line: `* * * * * rung22 /usr/local/bin/cronjob_rung22.sh ...`. Fields: schedule, user, command.' },
      { part: '>/dev/null 2>&1', meaning: 'throw away the job\'s output and error messages, so nobody receives mail about them.' },
      { part: 'the script', meaning: 'two commands: copy the code file of `rung22` into a file under `/tmp`, then make that file readable by all.' },
      { part: 'ls -l /tmp', meaning: 'shows the file, owned by `rung22`, mode `644`: readable by anyone.' },
    ],
    mistakes: [
      { attempt: 'cat /etc/cron.d', error: 'Is a directory',
        meaning: '`cat` prints files, not directories. List the directory with `ls`, or use a pattern: `cat /etc/cron.d/*`.' },
      { attempt: 'crontab -l', error: 'no crontab for rung21',
        meaning: '`crontab` shows your own jobs. The job in this level is a system job in `/etc/cron.d`.' },
      { attempt: 'cat /etc/ladder_pass/rung22', error: 'Permission denied',
        meaning: 'Only `rung22` can read that file. The job runs as `rung22`, which is how the code reaches a place you can read.' },
    ],
    alternatives: [
      'grep -r . /etc/cron.d: print every line of every file in the directory with its file name.',
      'cat /etc/cron.d/* | grep -v "^#": show only the non-comment lines.',
      'ls -l /tmp: list the files in /tmp. The one owned by `rung22` is the output of the job.',
    ],
    realWorld:
      'Backups, log rotation, certificate renewal and monitoring all run from cron or a systemd timer. Looking at them is the first step when you take over a server.',
    defensive:
      'A scheduled job that writes secrets to a world-readable file turns a private value into a public one. Check what your jobs write, and with which permissions.',
    question:
      'In your own words: why could the job read a file that you could not, and what did it do with the content?',
  },
};
