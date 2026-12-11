export default {
  id: 'L26',
  number: 26,
  kind: 'official',
  official: '26 → 27',
  title: 'Out of the shell, then a setuid helper',
  objective:
    'This terminal starts as `rung26` through that account\'s real login shell, the same one as in the last level. Break out of it again. In your home directory there is a setuid program, `rung27-do`, that runs a command as `rung27`. Use it to read the access code of level 27 from `/etc/ladder_pass/rung27`. Submit the code.',
  context: {
    where: 'Terminal: target (opens through the restricted login shell)',
    host: 'lab',
    user: 'rung26',
    start: '/home/rung26',
    note: 'The terminal opens through the account\'s own login shell, so the notice appears first. If the window is tall, the text fits and the shell ends ("Shell ended"): choose Height: Tiny above the terminal and use "Start a new shell".',
  },
  commands: ['more', 'vi', 'ls', 'id', 'cat'],
  concepts: [
    'The terminal of this level is started the way a real login would start it: the account\'s own login shell, not bash. That shell is the first thing you have to get past.',
    'Once you are out, the setuid idea of level 19 applies again: a program owned by another user with the `s` bit runs with that user\'s effective identity.',
    '`:set shell=PROGRAM` followed by `:shell` in the editor starts PROGRAM. Commands you run inside the editor with `:!` also use that `shell` option.',
  ],
  docs: [
    { label: 'man more', why: 'the pager that the login shell runs' },
    { label: 'man vim', why: ':shell, :set shell= and :!' },
    { label: 'man chmod', why: 'the setuid bit in the permission string' },
  ],
  hints: [
    'The notice you see first comes from `more`. Make the terminal small (Height: Tiny), start a new shell so the text no longer fits, and press `v` while `more` waits.',
    'In the editor: `:set shell=/bin/bash`, Enter, `:shell`, Enter. In the new shell, `ls -l` shows `rung27-do`; run it with no arguments to see how it is used.',
    './rung27-do cat /etc/ladder_pass/rung27',
  ],
  solution: {
    commands: ['(terminal height: Tiny, then a new shell)', 'v   (in more)', ':set shell=/bin/bash', ':shell', './rung27-do cat /etc/ladder_pass/rung27'],
    text: 'Start the terminal small so `more` waits, press `v`, set the editor\'s shell to bash with `:set shell=/bin/bash`, start it with `:shell`, then run `./rung27-do cat /etc/ladder_pass/rung27`.',
  },
  debrief: {
    why:
      'This level combines two things you already met: a login shell that is really a pager (level 25) and a setuid helper that runs a command as the next user (level 19). The helper does the same job here, so the work is in getting a shell at all. The terminal opens through the real login shell on purpose: opening bash directly would remove the puzzle.',
    breakdown: [
      { part: 'v (in more)', meaning: 'opens the editor on the notice file.' },
      { part: ':set shell=/bin/bash then :shell', meaning: 'gives you a bash running as `rung26`.' },
      { part: './rung27-do cat FILE', meaning: 'runs `cat` with the effective identity of `rung27`, so the file permission check passes.' },
    ],
    mistakes: [
      { attempt: 'cat /etc/ladder_pass/rung27', error: 'Permission denied',
        meaning: 'Only `rung27` may read it. Your own identity does not pass the check; use the helper.' },
      { attempt: 'rung27-do cat /etc/ladder_pass/rung27', error: 'command not found',
        meaning: 'The current directory is not on your search path. Start the program with `./` in front.' },
    ],
    alternatives: [
      ':r !/home/rung26/rung27-do cat /etc/ladder_pass/rung27 inside the editor (after `:set shell=/bin/bash`): reads the helper\'s output into the text.',
      './rung27-do bash -p -c "cat /etc/ladder_pass/rung27": `bash -p` keeps the effective identity.',
    ],
    realWorld:
      'Restricted environments and setuid helpers show up together in appliances and kiosks. Every extra helper that runs a command for you is another way out.',
    defensive:
      'A setuid program must never run a command chosen by its caller. Give a helper one fixed job, and keep the number of such programs small.',
    question:
      'In your own words: the helper is the same as in level 19. What made this level harder, and why does that not make the helper any safer?',
  },
};
