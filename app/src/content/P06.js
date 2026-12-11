export default {
  id: 'P06',
  number: 106,
  kind: 'practice',
  label: 'Practice P06',
  title: 'Two programs that have to meet',
  objective:
    'A delivery service listens on port 30110. Send it a port number and it connects back to that port and sends you a confirmation code. So you must be listening on that port first. Receive the delivery and submit the code. Two terminals are available.',
  context: {
    where: 'Terminals: target and second',
    host: 'lab',
    user: 'prac06',
    start: '/home/prac06',
    note: 'Optional practice for level 20: one program listens, another connects, and the order matters.',
  },
  terminals: [
    { role: 'target', label: 'Terminal A: prac06@lab' },
    { role: 'second', label: 'Terminal B: prac06@lab' },
  ],
  commands: ['nc', 'echo', 'jobs', 'fg', 'ss'],
  concepts: [
    'A TCP connection has a listening side (it waits on a port) and a connecting side. Whoever listens must already be waiting when the other side connects.',
    '`nc -l PORT` makes `nc` wait for one connection on PORT and print what arrives. A port number below 1024 needs special rights; choose a high one.',
    'Two terminals let you run both sides and watch them. Without a second terminal you can put the listener in the background with `&` and use the first terminal for both.',
    'When the other side closes the connection, the listening `nc` ends by itself.',
  ],
  docs: [
    { label: 'man nc', why: 'listen mode (-l)' },
    { label: 'man bash', why: 'section JOB CONTROL (&, jobs, fg)' },
  ],
  hints: [
    'Think about who connects to whom. The service connects to you, so something of yours must already be waiting.',
    'In terminal A start a listener on a free high port, for example `nc -l 40123`. In terminal B send that same number to port 30110.',
    'Terminal A: nc -l 40123. Terminal B: echo 40123 | nc localhost 30110. The code appears in terminal A.',
  ],
  solution: {
    commands: ['(terminal A) nc -l 40123', '(terminal B) echo 40123 | nc localhost 30110'],
    text: 'Start the listener first, then ask the service to deliver to that port. The delivery arrives in the listener.',
  },
  debrief: {
    why:
      'The service makes an outgoing connection to the port you name. If nobody is listening there, the connection is refused and the service tells you so. `nc -l` is the waiting side; the `echo ... | nc` is the asking side.',
    breakdown: [
      { part: 'nc -l 40123', meaning: 'listen on port 40123 and print what comes in, until the other side closes.' },
      { part: 'echo 40123 | nc localhost 30110', meaning: 'connect to the service and send one line, the port to deliver to.' },
      { part: 'nc -l 40123 > got.txt &', meaning: 'single-terminal variant: the listener runs in the background and writes to a file; read the file afterwards.' },
    ],
    mistakes: [
      { attempt: 'echo 40999 | nc -w 5 localhost 30110', error: 'Nothing is listening on port 40999',
        meaning: 'You asked for a delivery before anything was waiting. The service tried to connect, was refused and told you.' },
      { attempt: 'echo hello | nc -w 5 localhost 30110', error: 'Send one port number between 1024 and 65535',
        meaning: 'The service wants a port number, as digits only.' },
    ],
    alternatives: [
      'nc -l 40123 > got.txt & then echo 40123 | nc localhost 30110; wait; cat got.txt: all in one terminal.',
      'ncat -l 40123 (ncat is also installed) behaves the same here.',
    ],
    realWorld: 'Callbacks are everywhere: web hooks, reverse connections, passive FTP. The listening side has to exist first, and it must be reachable by the other side.',
    defensive: 'A listener you forget to close is an open door. Check with `ss -ltn` what is listening and close what you do not need.',
    question: 'Why did the service report "nothing is listening" instead of waiting for you?',
  },
};
