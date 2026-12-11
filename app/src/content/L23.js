export default {
  id: 'L23',
  number: 23,
  kind: 'official',
  official: '23 → 24',
  title: 'Your first script, run by cron',
  objective:
    'A job runs every minute from `cron`, as the user `rung24`. Look in `/etc/cron.d/` and read what it does. The access code for level 24 is in `/etc/ladder_pass/rung24`, which only `rung24` can read. Write a script that the job will run for you, make it leave the code where you can read it, and submit the code.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung23',
    start: '/home/rung23',
    note: 'This level needs you to write a shell script. The job removes your script after it has run it, so keep a copy. The job fires once a minute, so be patient: it can take up to two minutes.',
  },
  commands: ['cat', 'chmod', 'mkdir', 'ls', 'sleep', 'cron'],
  concepts: [
    'A shell script is a text file of commands. The first line, `#!/bin/bash`, says which program runs it. The file must be executable (`chmod +x`).',
    'The job runs your script with the identity of `rung24`. Files it creates belong to `rung24`, and it can only write where `rung24` has permission.',
    'A directory where others have write and execute but not read lets you create files in it but not list it.',
  ],
  docs: [
    { label: 'man chmod', why: 'making a file executable and changing who can write' },
    { label: 'man bash', why: 'how a script is started and how redirection works' },
  ],
  hints: [
    'Read the cron file and the script it runs. It executes every file in one directory that belongs to you, and then deletes the file.',
    'Your script runs as `rung24`: it can read the code file, but it can not write into your home. It needs a place that anyone can write to, and the file it writes must be readable by you. Make the script executable.',
    'mkdir /tmp/work23 && chmod 777 /tmp/work23   then a script with:   cat /etc/ladder_pass/rung24 > /tmp/work23/code   saved in the drop folder, with chmod +x. Wait a minute or two, then cat /tmp/work23/code',
  ],
  solution: {
    commands: [
      'mkdir /tmp/work23 && chmod 777 /tmp/work23',
      "printf '#!/bin/bash\\ncat /etc/ladder_pass/rung24 > /tmp/work23/code\\nchmod 644 /tmp/work23/code\\n' > /var/spool/rung24/foo/get.sh",
      'chmod +x /var/spool/rung24/foo/get.sh',
      '(wait up to two minutes)',
      'cat /tmp/work23/code',
    ],
    text: 'Make a folder that everyone can write to, put a small script in the drop folder `/var/spool/rung24/foo`, make it executable, and wait. When cron runs the job, `rung24` runs your script, which copies the code to your folder.',
  },
  debrief: {
    why:
      'The cron job is a small program that runs files you write, with another user\'s rights. Whoever can put a file into that folder can act as `rung24`. This is called privilege escalation through a scheduled task. The details that make it work are ordinary ones: the file must be executable, and the output must go somewhere the other user can write and you can read.',
    breakdown: [
      { part: 'ls -ld /var/spool/rung24/foo', meaning: 'the folder has mode `drwxrwx-wx`: others can write and enter but not list.' },
      { part: '#!/bin/bash', meaning: 'the first line tells the system which interpreter runs the file.' },
      { part: 'chmod +x get.sh', meaning: 'gives the file the execute permission. Without it the job cannot start it.' },
      { part: 'mkdir /tmp/work23 && chmod 777 /tmp/work23', meaning: 'a folder anyone can write to. `rung24` writes there, and you read from it.' },
      { part: 'timeout -s 9 60 ./file', meaning: 'in the job script: stop your script after 60 seconds, so a loop cannot block the job.' },
    ],
    mistakes: [
      { attempt: 'ls /var/spool/rung24/foo', error: 'Permission denied',
        meaning: 'You may create files in that folder but you are not allowed to list it. That is by design.' },
      { attempt: 'cat /etc/ladder_pass/rung24', error: 'Permission denied',
        meaning: 'Only `rung24` can read it. The job runs as `rung24`.' },
      { attempt: 'cat > /var/spool/rung24/foo/get.sh', error: '(waits for input)', verify: 'hang',
        meaning: 'With no input given, `cat` reads your keyboard until you press Ctrl+D. Use a here-document or `printf` to write the file.' },
    ],
    alternatives: [
      'A here-document instead of printf: cat > /var/spool/rung24/foo/get.sh <<\'EOF\' ... EOF',
      'A script that copies the file and loosens the permission: cp /etc/ladder_pass/rung24 /tmp/work23/code && chmod 644 /tmp/work23/code',
      'umask 000 or `chmod 666` on a pre-created output file, if you prefer a file over a folder.',
    ],
    realWorld:
      'Writable scripts and drop folders used by scheduled jobs are a favourite place to escalate privileges on real servers. Penetration testers look for them first.',
    defensive:
      'A job that runs files from a folder other users can write to is a back door. Run jobs only from locations that only root can change, and never execute files that someone else owns.',
    question:
      'In your own words: which two permission details did you have to get right for the code to reach you?',
  },
};
