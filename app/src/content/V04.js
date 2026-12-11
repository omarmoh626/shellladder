export default {
  id: 'V04',
  number: 204,
  kind: 'variation',
  label: 'Variation V04',
  title: 'A setuid helper (new data)',
  unlock: { after: 'L20', note: 'Opens when you finish Level 20.' },
  objective:
    'The same skill as the setuid levels, with a different account and different files each time. `./var04-do` runs any command as the account that owns a folder you cannot open. Read `~/QUESTION.txt`, find the labelled file and submit the confirmation code in it.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'var04',
    start: '/home/var04',
    note: 'Optional. The helper is a real setuid program, installed like the one in the ladder.',
  },
  commands: ['./var04-do', 'ls', 'cat', 'grep', 'id'],
  concepts: [
    'A setuid program runs with the effective user of its OWNER, not of the person who starts it. `ls -l` shows an `s` where the owner\'s execute bit would be.',
    'This helper runs whatever command you give it, so you have that account\'s rights for the length of the command.',
    'Real and effective user differ: `id` shows both. Programs decide on the effective user.',
    'A setuid program that runs arbitrary commands is a deliberate hole in this exercise. In real systems it would be a serious one.',
  ],
  docs: [
    { label: 'man 7 credentials', why: 'real, effective and saved user IDs' },
    { label: 'man chmod', why: 'the setuid bit' },
    { label: 'man grep', why: 'search several files at once' },
  ],
  hints: [
    'You cannot list the folder yourself. Run `ls` through the helper to see what is inside.',
    'The helper takes a command: `./var04-do ls -l /home/ACCOUNT/files`. Then look inside the files. A `grep` over all of them saves time.',
    './var04-do grep -r "label: WORD" /home/var04t/files   shows the file; then ./var04-do cat that-file',
  ],
  solution: {
    commands: ['./var04-do ls /home/var04t/files', './var04-do grep -r "label: WORD" /home/var04t/files', './var04-do cat /home/var04t/files/FILE'],
    text: 'List the folder through the helper, find the file with the label from your question, and print it through the helper.',
  },
  debrief: {
    why:
      'The helper has the owner\'s identity while it runs, so everything it starts is allowed to read what that account can read. The folder is closed to you directly (mode 750, another owner) but open to the helper.',
    breakdown: [
      { part: './var04-do COMMAND ARGS', meaning: 'run COMMAND as the helper\'s owner.' },
      { part: 'ls -l', meaning: 'shows `-rwsr-x---`: the `s` is the setuid bit.' },
      { part: 'grep -r "label: X" DIR', meaning: 'search every file below DIR for that line and show the matching file name and line.' },
    ],
    mistakes: [
      { attempt: 'ls /home/var04t/files', error: 'Permission denied',
        meaning: 'Your own identity cannot enter that folder. The helper changes the identity that matters.' },
      { attempt: './var04-do', error: 'Run a command with this program',
        meaning: 'The helper needs a command to run.' },
    ],
    alternatives: [
      './var04-do grep -r "confirmation code" /home/var04t/files prints all five codes with their file names; the label line inside each file decides which one is right.',
      'A shell started through the helper may quietly drop the borrowed identity: `./var04-do bash -c "id -un"` prints your own account name, because bash resets its effective user unless it is started with `-p`. `./var04-do bash -p -c "id -un"` keeps it.',
    ],
    realWorld: 'Setuid programs exist for good reasons (changing a password, `sudo`). Each one is code that runs with someone else\'s power and must be written with great care.',
    defensive: 'Audit setuid files with `find / -perm -4000 -type f 2>/dev/null`. A setuid program that runs arbitrary commands is equivalent to handing over the account.',
    question: 'What is the difference between the real and the effective user while the helper runs?',
  },
};
