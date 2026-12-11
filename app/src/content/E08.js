export default {
  id: 'E08',
  number: 308,
  kind: 'extra',
  label: 'Mission E08',
  unlock: { after: 'L16', note: 'Opens when you finish Level 16.' },
  title: 'The queue is not answering',
  objective:
    'Two small clinic services run as your own account from `~/svc`: clinic-queue (clients expect it on 127.0.0.1 port 7101) and clinic-lookup (7102, healthy and busy). The queue is not right, and the cause is different each time. Find the real cause with `ps`, `ss`, the logs and the settings, restore the real clinic-queue on 7101 so that a restart would give the same result, leave clinic-lookup running exactly as it is, and run `mission-check`.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'ex08',
    start: '/home/ex08',
    note: 'Original practical mission. The services are real processes with real listening sockets, owned by your account. If the lab container restarts they stop: use "Reset this level" to get the starting situation back.',
  },
  commands: ['ps', 'ss', 'nc', 'kill', 'cat', 'tail', 'less'],
  concepts: [
    'A listening socket is owned by a process. `ss -ltnp` shows each listening TCP port with the process that holds it; you may only see the processes of your own account.',
    'A port can only have one listener. If an old program holds it, the new one fails to start and says "Address already in use" in its log. Stopping the right process (not every process that looks similar) is part of the repair.',
    'A service reads its settings when it starts. Fixing a setting does nothing for a process that is already running; you restart that one service.',
    '`kill PID` asks a process to end (SIGTERM). Choosing the PID from the listening socket, not from a guess, avoids killing a healthy neighbour. `pkill python3` would kill every Python program you own, healthy ones too.',
    '`nc 127.0.0.1 PORT` connects and prints what the server sends: a quick test of what really answers, as a client would see it.',
    'Logs explain failures that the terminal never showed because the service was started in the background. Read the last lines first: `tail ~/svc/queue.log`.',
  ],
  docs: [
    { label: 'man ss', why: '-l, -t, -n and -p' },
    { label: 'man ps', why: 'listing your processes with their full command lines' },
    { label: 'man nc', why: 'connecting to a port as a client' },
    { label: 'man kill', why: 'what kill sends and how to name a process' },
  ],
  hints: [
    'Compare what the question says with what is true: `nc 127.0.0.1 7101`, `ss -ltnp`, `ps -u $USER -o pid,args`, `tail ~/svc/queue.log`. What listens on 7101, if anything, and where is the queue?',
    'Three faults are possible: the queue is up on a different port (its settings say so), the queue stopped at start because a setting points to a file that is not there, or an old program holds 7101 so the queue could not start. The log and the process list tell them apart.',
    'Fix the setting if it is wrong (`~/svc/queue.conf`), stop only the process that should not be running (use its PID from `ss -ltnp` or `ps`), then `~/svc/start.sh queue`. Test with `nc 127.0.0.1 7101` and check that clinic-lookup still answers.',
  ],
  solution: {
    commands: [
      'ss -ltnp; ps -u $USER -o pid,lstart,args; tail ~/svc/queue.log; cat ~/svc/queue.conf',
      '# wrong port: set "port = 7101" in queue.conf, kill the queue PID on 7111, then ~/svc/start.sh queue',
      '# bad path: set "data = /home/ex08/svc/queue.dat" in queue.conf, then ~/svc/start.sh queue',
      '# old program on 7101: kill its PID (the one running old-queue.py), then ~/svc/start.sh queue',
      'nc 127.0.0.1 7101; nc 127.0.0.1 7102; mission-check',
    ],
    text: 'Find the cause first: a queue listening on 7111, a queue log that says it cannot read its data file, or a log that says the port is in use because old-queue holds 7101. Repair that cause, restart only the queue, and leave lookup alone.',
  },
  debrief: {
    why:
      'A service that does not answer has a cause you can read: which process holds the port, what its settings say, and what its log says. Guessing (restarting everything, killing all Python) can hide the cause and can break a service that was healthy. The test is the same as a client\'s: connect to 7101 and see which program answers.',
    breakdown: [
      { part: 'ss -ltnp', meaning: 'lists listening TCP sockets with the owning process (for your own processes).' },
      { part: 'ps -u $USER -o pid,lstart,args', meaning: 'your processes with their start time and full command line, so two Python programs can be told apart.' },
      { part: 'tail ~/svc/queue.log', meaning: 'the last messages of a service that was started in the background.' },
      { part: '~/svc/start.sh queue', meaning: 'starts ~/svc/queue.py again, detached, logging to queue.log.' },
      { part: 'kill PID', meaning: 'ends exactly that process. The PID comes from the evidence, not from the program name.' },
    ],
    mistakes: [
      { attempt: '~/svc/start.sh queue.py', error: 'no such service', meaning: 'start.sh takes the service name without .py.' },
      { attempt: 'pkill python3', error: 'killed', verify: 'skip', meaning: 'Never do this here: it ends every Python program you own, including the healthy clinic-lookup, which the checker would notice.' },
      { attempt: 'nc 127.0.0.1 7109', error: '', verify: 'skip', meaning: 'A port with no listener refuses the connection; that is what a client sees when the service is down.' },
    ],
    alternatives: [
      '`ps` instead of `ss`: `ps -u $USER -o pid,args | grep -E "queue|lookup"` shows the programs; `ss` shows which one holds which port.',
      '`ss -ltnp | grep :7101` or `ss -ltnp sport = :7101` narrows the output to the port in question.',
    ],
    realWorld: 'A wrong listener is a frequent cause of "the service is up but clients get the wrong thing": an old copy, a test instance, or a leftover after a deployment.',
    defensive: 'Look before you kill. Confirm the process by its port and command line, change only what the evidence points to, and re-test as a client would.',
    question: 'Why is it safer to take the PID from the listening socket than to kill every process called python3?',
  },
};
