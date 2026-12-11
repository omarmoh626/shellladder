export default {
  id: 'L25',
  number: 25,
  kind: 'official',
  official: '25 → 26',
  title: 'A login shell that only shows a text',
  objective:
    'The account `rung26` does not use bash as its login shell. In your home directory there is a private key, `rung26.sshkey`, for that account. Log in to `rung26` with the key, find out what its shell is and how it works, and break out of it. Then read the access code of level 26 from `/etc/ladder_pass/rung26` (only `rung26` may read it). Submit the code.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung25',
    start: '/home/rung25',
    note: 'The login uses the real SSH server of the lab. A shell that ends at once is the real behaviour, not a fault: make the terminal small with the Height selector above it (choose Tiny) BEFORE you log in.',
  },
  commands: ['ssh', 'cat', 'getent', 'more', 'vi'],
  concepts: [
    'The login shell of an account is the program named in the last field of its line in `/etc/passwd`. It does not have to be a shell: any program can be set there, and the account then gets only what that program offers.',
    '`more` is a pager. It stops and waits for a key only when the text does not fit on the screen; when it does, it prints the text and ends. So the size of the terminal changes what happens.',
    'Many pagers and editors can start other programs. In `more`, the key `v` opens an editor on the file. In `vi`/`vim`, `:set shell=PROGRAM` chooses which program `:shell` starts, and `:r FILE` reads a file into the text.',
  ],
  docs: [
    { label: 'man ssh', why: 'logging in with a key (-i) and what the first-connection question means' },
    { label: 'man more', why: 'what the pager does when the text fits or does not fit' },
    { label: 'man getent', why: 'looking up the account line of rung26, including its login shell' },
    { label: 'man 5 shells', why: 'what a login shell is and where the valid ones are listed' },
    { label: 'man vim', why: 'the commands :shell, :set shell= and :r' },
  ],
  hints: [
    'Look at the last field of the line for `rung26` in `/etc/passwd` (`getent passwd rung26` prints just that line). Is the program something you can read?',
    'The login shell runs `more` on a text file. `more` only waits for a key when the text does not fit. Choose Height: Tiny above the terminal, then log in with `ssh -i rung26.sshkey rung26@localhost`. While `more` is waiting, press `v`.',
    'In the editor that opens: type `:set shell=/bin/bash` and press Enter, then `:shell` and Enter. You now have a shell as `rung26`: run `cat /etc/ladder_pass/rung26`.',
  ],
  solution: {
    commands: ['getent passwd rung26', 'cat /usr/local/bin/showtext', 'ssh -i rung26.sshkey rung26@localhost   (terminal height: Tiny)', 'v   (in more)', ':set shell=/bin/bash', ':shell', 'cat /etc/ladder_pass/rung26'],
    text: 'The login shell of `rung26` is `/usr/local/bin/showtext`, a small script that runs `more` on a notice and ends. Make the terminal small, log in with the key, press `v` in `more` to open the editor, set the editor\'s shell to bash, start it with `:shell`, and read `/etc/ladder_pass/rung26`.',
  },
  debrief: {
    why:
      'Your key opens a real SSH login, and SSH starts whatever program the account names as its shell. Here that is a script that shows a notice and ends. The notice only stops long enough to be useful when it does not fit on the screen, and a pager that has stopped will start an editor on request. An editor can run commands. Each of those features is reasonable on its own; together they let you out of the restriction. Restricting a user by choosing an unusual login shell is weak unless every program that shell starts is also locked down.',
    breakdown: [
      { part: 'getent passwd rung26', meaning: 'prints the account line. The last field, `/usr/local/bin/showtext`, is the login shell.' },
      { part: 'cat /usr/local/bin/showtext', meaning: 'the shell is a readable script: it sets `TERM` and runs `more ~/text.txt`.' },
      { part: 'ssh -i rung26.sshkey rung26@localhost', meaning: '`-i` names the private key. The server runs the account\'s login shell for the new session, with a terminal of the size of yours.' },
      { part: 'v (in more)', meaning: 'starts the editor from `$VISUAL`, `$EDITOR` or `vi` on the file.' },
      { part: ':set shell=/bin/bash then :shell', meaning: 'by default the editor starts the shell from the `SHELL` variable, which here is the notice script again. Setting the option first gives you a real bash.' },
    ],
    mistakes: [
      { attempt: 'ssh rung26@localhost', error: 'password', verify: 'hang',
        meaning: 'Without `-i` the client asks for a password. This account is meant to be entered with the key, so no password helps. Press Ctrl+C.' },
      { attempt: 'ssh -i rung26.sshkey rung26@localhost', error: 'Connection to localhost closed',
        meaning: 'In a tall terminal the notice fits, `more` ends and the session ends with it. Make the terminal smaller before you log in.' },
      { attempt: 'cat /etc/ladder_pass/rung26', error: 'Permission denied',
        meaning: 'You are still `rung25`. Only `rung26` may read that file, so you have to become that user first.' },
    ],
    alternatives: [
      ':set shell=/bin/bash then :shell, and cat the file in the shell (the usual way).',
      ':r /etc/ladder_pass/rung26 inside the editor: reads the file into the text, as `rung26` (the editor runs as that user).',
      ':e /etc/ladder_pass/rung26: opens the file itself in the editor.',
    ],
    realWorld:
      'Limited shells, "kiosk" accounts and menu programs are used to give people a narrow job. They fail the same way whenever an allowed program has an escape: pagers, editors, mail readers and many "help" screens can all run commands.',
    defensive:
      'Do not rely on the login shell as the only barrier. Give the account only the permissions it needs, use a forced command in `authorized_keys` or `ForceCommand` where a fixed command is wanted, and make sure the allowed program cannot start another one (for a pager: `LESSSECURE=1`, or a program without an escape).',
    question:
      'In your own words: which three features had to exist together for you to get out, and which one would you remove first?',
  },
};
