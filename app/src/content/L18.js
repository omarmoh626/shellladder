export default {
  id: 'L18',
  number: 18,
  kind: 'official',
  official: '18 → 19',
  title: 'A login that logs you out',
  objective:
    'The access code for level 19 is in a file named `readme` in the home directory of the account `rung18`. Someone changed that account\'s `.bashrc` so that you are logged out as soon as you log in with SSH. Get the file\'s content anyway.',
  context: {
    where: 'Terminal: workbench (a neutral account)',
    host: 'lab',
    user: 'bench',
    start: '/home/bench',
    note: 'Your terminal is on the account `bench`, a neutral starting point. You reach `rung18` with `ssh`, like on a real server. The password for `rung18` is the code you earned in the last level: use the box below to copy it.',
  },
  earned: { label: 'Password for rung18' },
  terminals: [{ role: 'target', label: 'Workbench: bench@lab (log in to rung18 from here)' }],
  commands: ['ssh', 'ls', 'cat', 'exit'],
  concepts: [
    'When you log in, the shell reads startup files. Interactive shells read `~/.bashrc`. Whoever controls that file controls what happens right after login.',
    '`ssh user@host COMMAND` does not start an interactive shell. It runs COMMAND on the server and then closes the connection.',
    'A shell tells you whether it is interactive: the special variable `$-` contains the letter `i` when it is. Many `.bashrc` files stop reading early when it is not.',
  ],
  docs: [
    { label: 'man ssh', why: 'running a command on the remote machine, and the -t option' },
    { label: 'man bash', why: 'section INVOCATION: which startup files are read in which case' },
  ],
  hints: [
    'First log in once the normal way and read what happens. Then think about what else `ssh` can do besides opening a shell.',
    'After the host name you can write a command. SSH runs that command on the server in place of an interactive shell. Which command prints a file?',
    'ssh rung18@localhost cat readme',
  ],
  solution: {
    commands: ['ssh rung18@localhost cat readme'],
    text: 'Run `ssh rung18@localhost cat readme` and enter the password from the box. SSH runs `cat` on the server and returns without opening an interactive shell, so the logout line at the end of `.bashrc` is never reached.',
  },
  debrief: {
    why:
      'The change to `.bashrc` only affects interactive sessions. A command given to `ssh` is run by a non-interactive shell. The default `.bashrc` begins with a check that stops reading the file in that case, so the added lines at the end do not run. The server allowed exactly what it was told to allow: a command, but no session.',
    breakdown: [
      { part: 'ssh rung18@localhost', meaning: 'a normal login. You are asked for the password, and then the shell reads `.bashrc`, prints the farewell line and exits.' },
      { part: 'ssh rung18@localhost cat readme', meaning: 'log in, run `cat readme` in the home directory of rung18, print the result here, close the connection.' },
      { part: '$-', meaning: 'the flags of the current shell. An `i` means interactive.' },
      { part: 'ssh -t rung18@localhost /bin/sh', meaning: 'asks for a terminal (-t) and runs `sh`, which does not read `.bashrc`. You get an interactive prompt on the account.' },
    ],
    mistakes: [
      { attempt: 'ssh rung18@localhost', error: 'Byebye!', verify: 'skip',
        meaning: 'The login works, `.bashrc` runs, prints its message and ends the session. This is the situation the level is about.' },
      { attempt: 'cat /home/rung18/readme', error: 'Permission denied',
        meaning: 'You are on the `bench` account, which has no access to that home directory. SSH is the way in.' },
      { attempt: 'ssh rung18', error: 'Could not resolve hostname',
        meaning: 'The part before `@` is the user and the part after it is the host. With no `@`, SSH takes `rung18` as a host name.' },
    ],
    alternatives: [
      'ssh -t rung18@localhost /bin/sh: an interactive shell that does not read `.bashrc`.',
      'ssh -t rung18@localhost bash --norc: an interactive bash that skips its startup file.',
      'scp rung18@localhost:readme /tmp/readme19 && cat /tmp/readme19: copy the file instead of running a command.',
      "ssh rung18@localhost 'echo $-': prints the flags of the non-interactive shell (no letter i).",
    ],
    realWorld:
      'Restricted accounts often use a shell or startup file that ends the session or allows a single command. The restriction is only as strong as the way you wrote it. Backup accounts allow one command and nothing else, enforced on the server.',
    defensive:
      'Do not rely on `.bashrc` to restrict an account. Use `ForceCommand` in the SSH server configuration, a restricted shell, or `command=` in `authorized_keys`, and test with commands as well as interactive logins.',
    question:
      'In your own words: why did the logout line not run when you gave SSH a command?',
  },
};
