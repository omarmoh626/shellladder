export default {
  id: 'V05',
  number: 205,
  kind: 'variation',
  label: 'Variation V05',
  title: 'A scheduled job (new data)',
  unlock: { after: 'L23', note: 'Opens when you finish Level 23.' },
  objective:
    'The same skill as the cron levels. A job runs every minute as another account. Read `~/QUESTION.txt`, work out from the job\'s own script where it puts a confirmation code, and submit the code. The job is real, so it may take up to a minute for the file to appear.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'var05',
    start: '/home/var05',
    note: 'Optional. The phrase the script hashes changes with every new set of data.',
  },
  commands: ['ls', 'cat', 'md5sum', 'echo', 'cut'],
  concepts: [
    'Files in `/etc/cron.d` name a schedule, a user and a command. The command is an ordinary script you can usually read.',
    'The script builds a file name from a command. If you run the same command you get the same name.',
    '`echo` adds a newline, and the hash covers it. The script uses `echo`, so you must too.',
    'cron runs the job as the account named in the file, which is why it can read what you cannot.',
  ],
  docs: [
    { label: 'man 5 crontab', why: 'the format of cron files' },
    { label: 'man md5sum', why: 'what is printed and what is hashed' },
    { label: 'man cut', why: 'taking the hash out of md5sum output' },
  ],
  hints: [
    'Start in `/etc/cron.d` and read the file for the account named in the question. It points to a script.',
    'The script computes a file name from a phrase. Compute the same name yourself with the same pipeline.',
    'name=$(echo "PHRASE" | md5sum | cut -d" " -f1); cat /tmp/$name',
  ],
  solution: {
    commands: ['cat /etc/cron.d/ladder-var05t', 'cat /usr/local/bin/cronjob_var05t.sh', 'name=$(echo "PHRASE" | md5sum | cut -d" " -f1); cat /tmp/$name'],
    text: 'Read the cron entry and the script, repeat the script\'s name calculation, and read the file in `/tmp`.',
  },
  debrief: {
    why:
      'The cron entry runs the script as `var05t` every minute. The script copies the account\'s code into `/tmp` under a name derived from a phrase, and makes it world-readable. Once you can recompute the name, you can read it.',
    breakdown: [
      { part: '* * * * *', meaning: 'every minute, every hour, every day.' },
      { part: 'echo "PHRASE" | md5sum', meaning: 'a hash of the phrase plus a newline.' },
      { part: 'cut -d" " -f1', meaning: 'keeps the hash and drops the trailing "  -".' },
    ],
    mistakes: [
      { attempt: 'cat /home/var05t/code.txt', error: 'Permission denied',
        meaning: 'You are not that account. The job is the one that may read it.' },
      { attempt: 'cat /etc/cron.d/nothere', error: 'cat: /etc/cron.d/nothere: No such file or directory',
        meaning: 'List the folder first: `ls /etc/cron.d`.' },
    ],
    alternatives: [
      'ls -lt /tmp | head: the newest file the job wrote is at the top, if you do not want to compute the name.',
      'echo -n "PHRASE" | md5sum gives a different hash: the script uses echo with a newline.',
    ],
    realWorld: 'Scheduled jobs that handle secrets and write to shared locations are a classic leak. Reading the scripts that cron runs is a normal part of an audit.',
    defensive: 'Review `/etc/cron.d`, who owns each script, and where the output lands. A world-readable output file from a privileged job is a vulnerability.',
    question: 'Why does `echo -n "phrase" | md5sum` give a different file name from the script\'s?',
  },
};
