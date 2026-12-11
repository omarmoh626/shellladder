export default {
  id: 'L13',
  number: 13,
  kind: 'official',
  official: '13 → 14',
  title: 'Log in with a key',
  objective:
    'The access code for level 14 is in `/etc/ladder_pass/rung14`, and only the user `rung14` can read it. You do not get the code this time: you get a private SSH key in your home directory. Use it to log in as `rung14` on this lab, and read the file there.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung13',
    start: '/home/rung13',
    note: 'The SSH server runs inside this lab and listens on this machine\'s loopback address (localhost), port 22. This is a real OpenSSH server and a real key check.',
  },
  commands: ['ssh', 'ls', 'cat', 'id', 'exit'],
  concepts: [
    'Public-key authentication uses a pair of keys. The server holds the public half. You hold the private half and prove you own it without sending it.',
    'A private key is a secret. Whoever can read the file can log in as the account it belongs to. That is why this level is about handling keys carefully.',
    'On first contact an SSH client shows the server\'s fingerprint and asks you to trust it. It then remembers it in `~/.ssh/known_hosts`.',
    'A shell is the same program whether you reach it locally or over SSH, but the user, environment and processes are the new account\'s.',
  ],
  docs: [
    { label: 'man ssh', why: 'the -i option (identity file) and how the user name and host are written' },
    { label: 'man ssh_config', why: 'optional: where host settings can be stored' },
    { label: 'man sshd', why: 'optional: how the server decides which keys are accepted' },
  ],
  hints: [
    'Look at what is in your home directory. `ls -l` also shows who owns each file and which group may read it.',
    '`ssh` takes a user and a host in the form `user@host` and an identity file with `-i`. The host is `localhost`. Read the messages: they say what the client is asking you.',
    'ssh -i sshkey.private rung14@localhost     (answer yes to the fingerprint question; then `cat /etc/ladder_pass/rung14`, then `exit`)',
  ],
  solution: {
    commands: ['ssh -i sshkey.private rung14@localhost', 'cat /etc/ladder_pass/rung14', 'exit'],
    text: 'Log in as `rung14` with the key, read the code, then leave with `exit`. You can also run the command in one go: `ssh -i sshkey.private rung14@localhost cat /etc/ladder_pass/rung14`.',
  },
  debrief: {
    why:
      'The server has the public key of `rung14` in a file you cannot change. The private key in your home directory matches it, so the server lets you in as that user. Your shell then runs with `rung14`\'s identity and can read the file that only `rung14` can read.',
    breakdown: [
      { part: 'ssh -i sshkey.private', meaning: 'use this file as the identity (private key) for the login.' },
      { part: 'rung14@localhost', meaning: 'the account to become, and the machine to connect to. `localhost` means this very machine, through the network stack.' },
      { part: 'The fingerprint question', meaning: 'the first connection to any server asks whether you trust its key. Say yes to continue. Real life: compare it to a fingerprint you got from a trusted source.' },
      { part: 'ssh ... rung14@localhost cat /etc/ladder_pass/rung14', meaning: 'a command after the host runs on the server instead of an interactive shell, then the connection ends.' },
      { part: 'ls -l', meaning: 'the key file is owned by `rung14` and readable by your group. That is why you can read it but not change it.' },
    ],
    mistakes: [
      { attempt: 'cat /etc/ladder_pass/rung14', error: 'Permission denied',
        meaning: 'Only `rung14` may read that file. You have to become that user, and the key is the way in.' },
      { attempt: 'ssh rung14@localhost', error: '(asks for a password)', verify: 'hang',
        meaning: 'Without `-i`, the client tries your default keys and, failing that, asks for the account password. You do not have it. Press Ctrl+C.' },
      { attempt: 'ssh -i nokey rung14@localhost', error: 'Identity file nokey not accessible', verify: 'skip',
        meaning: 'The client warns when the identity file does not exist, then falls back to other methods: here it asks for a password you do not have (press Ctrl+C).' },
    ],
    alternatives: [
      'ssh -i sshkey.private rung14@localhost cat /etc/ladder_pass/rung14: run one command and leave.',
      'scp -i sshkey.private rung14@localhost:/etc/ladder_pass/rung14 /tmp/code && cat /tmp/code: copy the file over the same login, then read your copy.',
      'ssh -i sshkey.private -o StrictHostKeyChecking=accept-new rung14@localhost id: trust a new server key automatically (for an unattended script; weigh the risk).',
    ],
    realWorld:
      'Servers, Git hosting and automation almost always use SSH keys. Administrators protect private keys with a passphrase and file permissions.',
    defensive:
      'Anyone who reads a private key can use it. Keys should be owned by one user with mode 600, never shared, and removed from `authorized_keys` when no longer needed. A key without a passphrase is as strong as the file permissions around it.',
    question:
      'In your own words: what stopped you from reading the file before you used the key, and what changed after you logged in?',
  },
};
