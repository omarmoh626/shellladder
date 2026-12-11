export default {
  id: 'L19',
  number: 19,
  kind: 'official',
  official: '19 → 20',
  title: 'A setuid helper',
  objective:
    'In your home directory there is a program named `rung20-do`. It is a setuid program: it runs with the identity of the user that owns it. Use it to read the access code of level 20 in the usual place (`/etc/ladder_pass/rung20`), which only `rung20` may read. Submit the code.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung19',
    start: '/home/rung19',
    note: 'Look at the permission string of the program with `ls -l`. An `s` in it is the sign of the setuid bit.',
  },
  commands: ['ls', 'id', 'cat', 'stat'],
  concepts: [
    'Every process has a real user ID (who started it) and an effective user ID (whose permissions apply). Normally they are the same.',
    'A program with the setuid permission bit runs with the effective user ID of the file\'s owner, whoever starts it. That is how `passwd` can change a root-owned file.',
    'Programs started by a setuid program inherit its effective identity. Some programs, like `bash`, drop it unless told not to.',
  ],
  docs: [
    { label: 'man chmod', why: 'the setuid bit and how it appears in ls -l' },
    { label: 'man credentials', why: 'real, effective and saved user IDs' },
    { label: 'Setuid on Wikipedia', why: 'why the feature exists and why it is risky' },
  ],
  hints: [
    'Run the program with no arguments. It prints how to use it.',
    '`./rung20-do COMMAND` runs COMMAND as `rung20`. Which command prints a file, and which file holds the code?',
    './rung20-do cat /etc/ladder_pass/rung20',
  ],
  solution: {
    commands: ['./rung20-do cat /etc/ladder_pass/rung20'],
    text: 'Run `./rung20-do cat /etc/ladder_pass/rung20`. The helper runs `cat` as `rung20`, so it can read the file.',
  },
  debrief: {
    why:
      'The helper executes whatever you give it, with the effective identity of its owner, `rung20`. That is why it can read a file that is closed to you. This is a deliberately unsafe program: a setuid helper that runs arbitrary commands gives its owner\'s power to everyone who may execute it.',
    breakdown: [
      { part: 'ls -l rung20-do', meaning: 'shows `-rwsr-x---`: the `s` where the owner\'s `x` would be is the setuid bit. Owner `rung20`, group `rung19`: only members of your group may run it.' },
      { part: './rung20-do id', meaning: 'prints your real identity and an extra `euid=` entry: the effective identity is `rung20`.' },
      { part: './rung20-do cat FILE', meaning: '`cat` is started by the helper and keeps the effective user, so the file permission check passes.' },
      { part: './rung20-do bash -c id', meaning: '`bash` resets its effective user to the real one when the two differ, so the `euid` is gone. `bash -p` keeps it.' },
    ],
    mistakes: [
      { attempt: './rung20-do', error: 'effective user',
        meaning: 'With no arguments it prints a short usage text instead of doing anything.' },
      { attempt: 'rung20-do cat /etc/ladder_pass/rung20', error: 'command not found',
        meaning: 'The current directory is not on your search path. Start the program with `./` in front.' },
      { attempt: 'cat /etc/ladder_pass/rung20', error: 'Permission denied',
        meaning: 'That file is only readable by `rung20`. Your own identity does not pass the check.' },
    ],
    alternatives: [
      './rung20-do cat /etc/ladder_pass/rung20: the intended way.',
      './rung20-do bash -p -c "cat /etc/ladder_pass/rung20": `bash -p` does not drop the effective identity, so the command also works inside a shell.',
      './rung20-do head -n 1 /etc/ladder_pass/rung20: any program that can read the file would do.',
    ],
    realWorld:
      '`sudo`, `passwd`, `ping` (in some systems) and `su` rely on setuid or on similar privilege mechanisms. Auditing setuid files is a standard hardening step: `find / -perm -4000 -type f`.',
    defensive:
      'Every setuid file is a risk. Keep the list short, owned by root, and without features that run arbitrary commands. Mount data file systems with `nosuid` where possible.',
    question:
      'In your own words: what is the difference between the real and the effective user ID, and which one decided whether you could read the file?',
  },
};
