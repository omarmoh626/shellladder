export default {
  id: 'L14',
  number: 14,
  kind: 'official',
  official: '14 → 15',
  title: 'Talk to a port',
  objective:
    'The access code for level 15 is given by a service listening on port 30000 on localhost. Send it this level\'s access code (the one in `/etc/ladder_pass/rung14`), and it answers with the next one.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung14',
    start: '/home/rung14',
    note: 'Your own access code is in `/etc/ladder_pass/rung14`. You are allowed to read it because it is yours.',
  },
  commands: ['nc', 'ncat', 'telnet', 'cat', 'ss', 'nmap'],
  concepts: [
    'A TCP service listens on an IP address and a port. A client connects to the pair and exchanges bytes.',
    '`localhost` is this machine (127.0.0.1 for IPv4, ::1 for IPv6). Traffic to it never leaves the host.',
    '`nc` (netcat) connects, then copies your input to the connection and the connection\'s output to your screen.',
    'Redirecting a file into a command (`< file`) supplies exactly its bytes as input.',
  ],
  docs: [
    { label: 'man nc', why: 'connecting to a host and port, and what happens at end of input' },
    { label: 'man ss', why: 'listing listening ports on this machine' },
  ],
  hints: [
    'You need a tool that opens a TCP connection and lets you type or send text. `nc` is one. Read the first lines of `man nc`.',
    'The syntax is `nc HOST PORT`. Whatever you type is sent when you press Enter. The service wants one line: the current level\'s code.',
    'nc localhost 30000 < /etc/ladder_pass/rung14',
  ],
  solution: {
    commands: ['nc localhost 30000 < /etc/ladder_pass/rung14'],
    text: 'Run `nc localhost 30000 < /etc/ladder_pass/rung14`. The redirect sends the file (your code plus a newline) as the one line the service expects.',
  },
  debrief: {
    why:
      'A network service is just a program that reads bytes from a socket and answers. `nc` lets you act as the client by hand, so you see the conversation exactly as it happens.',
    breakdown: [
      { part: 'nc localhost 30000', meaning: 'connect to port 30000 on this machine. After that, input goes to the service and its answer is printed.' },
      { part: '< /etc/ladder_pass/rung14', meaning: 'the shell opens that file and gives its content to `nc` as input. The file ends with a newline, which the service needs to know the line is complete.' },
      { part: 'cat /etc/ladder_pass/rung14 | nc localhost 30000', meaning: 'the same with a pipe.' },
      { part: 'ss -ltn', meaning: 'lists listening TCP sockets with numeric ports. You can see port 30000 there.' },
    ],
    mistakes: [
      { attempt: 'nc localhost', error: 'missing port number',
        meaning: '`nc` needs a port as well as a host.' },
      { attempt: 'echo wrongcode | nc localhost 30000', error: 'That is not the code for this level.',
        meaning: 'The service checks the line you send. A wrong line gets a refusal, not an error: that is the service working.' },
      { attempt: 'nc localhost 30009', error: '(no output; the connection is refused)', verify: 'silent',
        meaning: 'Nothing listens on that port, so the connection is refused. `nc` returns to the prompt and the exit status is not 0.' },
    ],
    alternatives: [
      'cat /etc/ladder_pass/rung14 | nc localhost 30000: the same with a pipe.',
      'ncat localhost 30000 < /etc/ladder_pass/rung14: ncat is the netcat of the Nmap project.',
      'telnet localhost 30000: connect interactively, then paste the code and press Enter.',
      'exec 3<>/dev/tcp/localhost/30000; cat /etc/ladder_pass/rung14 >&3; cat <&3: bash can open TCP connections itself.',
    ],
    realWorld:
      'Testing a service by hand with `nc` is a standard step when debugging firewalls, protocols and health checks.',
    defensive:
      'A service that accepts a secret in clear text can be read by anyone on the path. Next level adds encryption to fix that.',
    question:
      'In your own words: what are the two things you need to know to connect to a network service?',
  },
};
