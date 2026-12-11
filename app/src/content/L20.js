export default {
  id: 'L20',
  number: 20,
  kind: 'official',
  official: '20 → 21',
  title: 'A helper that connects to you',
  objective:
    'In your home directory there is a setuid program, `suconnect`. It connects to a port on this machine that you choose, reads one line, and compares it with the access code of this level. If the line matches, it sends back the access code of the next level. You have to supply the other end of the connection. Submit the code it sends.',
  context: {
    where: 'Terminals: 1 and 2 (the same account)',
    host: 'lab',
    user: 'rung20',
    start: '/home/rung20',
    note: 'You have two terminals on this level. One can wait for a connection while the other runs the program. You can also use one terminal with a background job (`&`).',
  },
  terminals: [
    { role: 'target', label: 'Terminal 1: rung20@lab' },
    { role: 'second', label: 'Terminal 2: rung20@lab' },
  ],
  commands: ['nc', 'ncat', 'cat', 'bg', 'fg', 'jobs'],
  concepts: [
    'A network connection has a server end that waits (listens) and a client end that connects. `suconnect` is the client: you must provide a server.',
    '`nc -l PORT` listens on a port and copies what arrives to the screen. What you give it on standard input is sent to whoever connects.',
    'The program reads this level\'s code with your real identity and the next level\'s code with the file owner\'s effective identity. That is the setuid trick again.',
    'Shell job control: `command &` runs in the background, `jobs` lists, `fg` brings one back.',
  ],
  docs: [
    { label: 'man nc', why: 'listening on a port with -l' },
    { label: 'man bash', why: 'section JOB CONTROL' },
  ],
  hints: [
    'Run `./suconnect` with no arguments to see what it needs. Then ask: what has to be listening on that port, and what must it say first?',
    'The listener must send one line: this level\'s code (in `/etc/ladder_pass/rung20`). Start it in one terminal, run `suconnect` in the other and look at both screens.',
    'Terminal 1:  cat /etc/ladder_pass/rung20 | nc -l 4444        Terminal 2:  ./suconnect 4444',
  ],
  solution: {
    commands: [
      'Terminal 1:  cat /etc/ladder_pass/rung20 | nc -l 4444',
      'Terminal 2:  ./suconnect 4444',
    ],
    text: 'In terminal 1 start a listener that sends this level\'s code. In terminal 2 run `./suconnect 4444`. The program connects, reads the code, sees that it matches and sends the next code, which appears in terminal 1.',
  },
  debrief: {
    why:
      'The program trusts whoever answers on the port you named. It compares what it hears with the code stored on the machine and, if they match, hands over the next one. Because you can read your own code and you control the listener, you can make them match. The setuid bit is what lets the program read the next level\'s file at all.',
    breakdown: [
      { part: 'cat /etc/ladder_pass/rung20 | nc -l 4444', meaning: 'listen on port 4444. When a client connects, send the line from the file. Whatever the client sends back is printed on this terminal.' },
      { part: './suconnect 4444', meaning: 'connect to 127.0.0.1:4444, read one line, compare, and on a match send the next code.' },
      { part: 'cmd & ./suconnect 4444', meaning: 'one terminal: the listener runs in the background (`&`), then the program runs in the foreground. Output of both goes to the same screen.' },
      { part: 'Ports 1024 and up', meaning: 'ports below 1024 need extra privilege on Linux. The helper only accepts 1024 to 65535.' },
    ],
    mistakes: [
      { attempt: './suconnect 4444', error: 'Connection refused',
        meaning: 'No listener is running on that port yet. Start the listener first.' },
      { attempt: './suconnect 80', error: 'The port must be a number from 1024 to 65535.',
        meaning: 'The helper refuses low ports. Pick one in the allowed range.' },
      { attempt: './suconnect', error: 'Usage:',
        meaning: 'With no argument it prints how to use it: one port number.' },
    ],
    alternatives: [
      'cat /etc/ladder_pass/rung20 | nc -l 4444 & ./suconnect 4444: one terminal. The listener runs as a background job.',
      'ncat -l 4444 < /etc/ladder_pass/rung20: ncat as the listener.',
      'Any port from 1024 to 65535 that is free works. Use a different one if the first says "Address already in use".',
    ],
    realWorld:
      'Programs that call back to a port, or that trust a service they connect to, are common in malware and in misconfigured tools. Netcat is the standard way to play the other end while testing.',
    defensive:
      'A program that trusts the reply of whatever it connects to can be tricked into acting on false input. Authenticate the other end, and do not let privileged programs take instructions from unprivileged ports.',
    question:
      'In your own words: who is the server and who is the client in this exercise, and why did you need a listener of your own?',
  },
};
