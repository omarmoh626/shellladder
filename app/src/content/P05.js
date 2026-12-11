export default {
  id: 'P05',
  number: 105,
  kind: 'practice',
  label: 'Practice P05',
  title: 'A key that SSH refuses to use',
  objective:
    'The account `prac05t` on this same host keeps a file `vault.txt` in its home. Your own home has the private key for that account: `~/keys/lab.key`. Log in with it over SSH (`localhost`), read `vault.txt` and submit the code in it.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'prac05',
    start: '/home/prac05',
    note: 'Optional practice for key logins (levels 13 and 16). The login is a real one against the real SSH server, and the key really is too open.',
  },
  commands: ['ssh', 'chmod', 'ls', 'cat'],
  concepts: [
    'Public-key login: the server holds a public key; the client proves it owns the matching private key. The private key must stay private.',
    'The SSH client refuses a private key that other users can read, because then it is no longer private. This is a client-side rule, not something the server checks.',
    'A permission like `rw-------` (octal 600) means: the owner can read and write, nobody else can do anything.',
    'The first time you connect to a host, SSH asks whether you trust its host key and remembers the answer in `~/.ssh/known_hosts`.',
  ],
  docs: [
    { label: 'man ssh', why: 'options -i and -o, and how the command at the end is run on the server' },
    { label: 'man chmod', why: 'numeric and symbolic modes' },
    { label: 'man ssh_config', why: 'StrictHostKeyChecking and BatchMode' },
  ],
  hints: [
    'Try to log in with `-i keys/lab.key`. Read the message you get back carefully.',
    'The message names the permissions of the key file. Make them owner-only with `chmod`.',
    'chmod 600 keys/lab.key, then ssh -i keys/lab.key prac05t@localhost cat vault.txt (answer yes to the fingerprint question).',
  ],
  solution: {
    commands: ['chmod 600 keys/lab.key', 'ssh -i keys/lab.key prac05t@localhost cat vault.txt'],
    text: 'Restrict the key to its owner, then log in with it and run `cat vault.txt` on the server. The first connection asks whether to trust the host key.',
  },
  debrief: {
    why:
      'OpenSSH refuses to use an identity file that is readable by group or others ("UNPROTECTED PRIVATE KEY FILE"), because anyone who can read it could impersonate you. `chmod 600` fixes it. When the key is ignored SSH falls back to other methods (here a password, which this account does not have), which is why the visible failure is "Permission denied".',
    breakdown: [
      { part: 'chmod 600 keys/lab.key', meaning: 'owner read and write; group and others nothing.' },
      { part: 'ssh -i keys/lab.key', meaning: 'use this private key file as the identity.' },
      { part: 'prac05t@localhost', meaning: 'log in as user `prac05t` on this host.' },
      { part: 'cat vault.txt', meaning: 'a command given after the host is run on the server instead of opening a shell; its output comes back to you.' },
      { part: 'host key question', meaning: 'the first connection shows the server\'s fingerprint. Answering `yes` saves it in `~/.ssh/known_hosts`.' },
    ],
    mistakes: [
      { attempt: 'ssh -o StrictHostKeyChecking=accept-new -o BatchMode=yes -i keys/lab.key prac05t@localhost cat vault.txt',
        error: "Permissions 0644 for 'keys/lab.key' are too open.",
        meaning: 'The client ignores the key ("This private key will be ignored") and the server then refuses the login. `BatchMode=yes` only stops it from asking for a password so the message is easy to read.' },
      { attempt: 'cat keys/lab.key.pub', error: 'cat: keys/lab.key.pub: No such file or directory',
        meaning: 'Only the private half is here. The public half lives on the server side, in a file the account owner does not edit.' },
    ],
    alternatives: [
      'ssh -o StrictHostKeyChecking=accept-new -i keys/lab.key prac05t@localhost cat vault.txt: trust a new host key without being asked (weigh the risk).',
      'ssh -i keys/lab.key prac05t@localhost, then run `cat vault.txt` in the shell that opens.',
    ],
    realWorld: 'Admins use key pairs for servers and for automation. A key file left world-readable on a shared host is a real incident.',
    defensive: 'Protect private keys with owner-only permissions and a passphrase, never copy them through chat or mail, and remove public keys from servers when people leave.',
    question: 'The server did nothing wrong when the key had mode 644. Which side enforced the rule, and why is that still useful?',
  },
};
