export default {
  id: 'V03',
  number: 203,
  kind: 'variation',
  label: 'Variation V03',
  title: 'A key login, then a service (new data)',
  unlock: { after: 'L16', note: 'Opens when you finish Level 16.' },
  objective:
    'The same skills as the remote-access levels, chained: read `~/QUESTION.txt`. Use the private key `~/lab.key` over SSH to read a password you cannot read directly, give that password to a TCP service, and submit the confirmation code the service answers with.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'var03',
    start: '/home/var03',
    note: 'Optional. A new key, password and service port every time you ask for new data. The login and the service are real.',
  },
  commands: ['ssh', 'nc', 'cat', 'chmod'],
  concepts: [
    'Public-key login: the key file proves who you are. The key must be readable only by you (here it already is).',
    'A command after the host name (`ssh -i key user@host cat file`) runs on the server and sends its output back.',
    'A TCP service reads what you send. `nc host port` connects; a line from a pipe or a here-string is its input.',
    'Passwords on a command line are visible to other users in the process list. Passing them through standard input is better.',
  ],
  docs: [
    { label: 'man ssh', why: '-i, -o and running a remote command' },
    { label: 'man nc', why: 'connecting to a port and sending input' },
  ],
  hints: [
    'There are two steps: first get the password from the other account, then use it on the port named in the question.',
    'Use `ssh -i lab.key ACCOUNT@localhost cat service-pass.txt` (accept the host key), then pipe the password into `nc localhost PORT`.',
    'ssh -o StrictHostKeyChecking=accept-new -i lab.key var03t@localhost cat service-pass.txt, then: echo PASSWORD | nc localhost PORT',
  ],
  solution: {
    commands: ['ssh -o StrictHostKeyChecking=accept-new -i lab.key var03t@localhost cat service-pass.txt', 'echo PASSWORD | nc localhost PORT'],
    text: 'Read the password through the key login, then send it as one line to the port from the question.',
  },
  debrief: {
    why:
      'The key opens the account `var03t`, whose home you cannot read, and `cat` there prints the password. The service accepts exactly that line and replies with the code. Two different mechanisms, one chain.',
    breakdown: [
      { part: 'ssh -i lab.key var03t@localhost cat service-pass.txt', meaning: 'log in with the key and run `cat` on the server; its output returns to you.' },
      { part: 'echo PASSWORD | nc localhost PORT', meaning: 'send the password as one line to the service and print the reply.' },
      { part: 'accept-new', meaning: 'trust a host key seen for the first time without asking; changed keys are still refused.' },
    ],
    mistakes: [
      { attempt: 'cat /home/var03t/service-pass.txt', error: 'Permission denied',
        meaning: 'The home belongs to another account. The key login is how you act as that account.' },
      { attempt: 'echo wrongpassword | nc -w 3 localhost 30120', error: 'That is not the password for this service.', verify: 'skip',
        meaning: 'The service refuses anything but the exact password. (The port in your question may differ; this shows the shape of a refusal.)' },
    ],
    alternatives: [
      'ssh -i lab.key var03t@localhost, then run cat service-pass.txt in the shell that opens and leave.',
      'pw=$(ssh ... cat service-pass.txt); echo "$pw" | nc localhost PORT: keep the password in a variable instead of copying it.',
    ],
    realWorld: 'Operators routinely fetch a secret from one system and use it on another. Doing it in a pipe keeps it out of shell history.',
    defensive: 'A key that opens an account that holds other secrets is as sensitive as the secrets. Limit what accounts hold and what keys can reach.',
    question: 'Why is `echo PASSWORD | nc ...` safer than putting the password in a command argument?',
  },
};
