export default {
  id: 'E07',
  number: 307,
  kind: 'extra',
  label: 'Mission E07',
  unlock: { after: 'L08', note: 'Opens when you finish Level 8.' },
  title: 'Who really logged in?',
  objective:
    'Three invented hosts left sshd and sudo records in `~/logs`. A manager asks whether someone other than the owner used a staff account, and what happened next. Find the account, the outside address, the sequence, copy the evidence exactly, and keep what the logs show apart from what you conclude. Write `~/findings.txt` as `key: value` lines (the format is in `~/QUESTION.txt`), then run `mission-check`.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'ex07',
    start: '/home/ex07',
    note: 'Original practical mission. Everything is synthetic: invented staff, invented hosts, documentation-range addresses. There is noise on purpose.',
  },
  commands: ['grep', 'sort', 'uniq', 'awk', 'cut', 'wc', 'less'],
  concepts: [
    'A log line is a record of one event: when, which host, which program, what happened, to whom, from where. Reading it means saying which of those you can see and which you are guessing.',
    'An observation is what a record states: "vpn01 accepted a password for nu_emeka from 203.0.113.9 at 09:14:10". An inference is a conclusion drawn from observations: "the owner probably did not type it". Keep them on separate lines and say how sure you are.',
    'Counting is a tool, not an answer. The address with the most failures is often a scanner that never got in. What matters is the sequence: failures, then a success, then what that session did next.',
    '`grep -h` hides the file name, `grep -v` removes lines that match, `sort` puts syslog-style lines in time order, `uniq -c` counts neighbours that are the same.',
    'Logs show that a password was accepted from an address. They do not show who typed it. A conclusion should not say more than the records support.',
  ],
  docs: [
    { label: 'man grep', why: '-h, -v, -o and -E' },
    { label: 'man sort', why: 'putting lines in order' },
    { label: 'man uniq', why: '-c to count repeated lines' },
  ],
  hints: [
    'Start from the lines that matter most: successful logins. Which ones came from an address that is not a clinic address (10.20…)?',
    '`grep -h Accepted ~/logs/*-auth.log | grep -v \' from 10\\.20\\.\'` lists them. Then look at everything that account did from that address, on all three hosts, in time order.',
    'Collect the failed passwords for that account from that address (`grep -h "for ACCOUNT from ADDRESS" ~/logs/*-auth.log | sort`), the first success, the later login on another host, and the account\'s `sudo:` lines. Copy log lines exactly into `evidence:` lines.',
  ],
  solution: {
    commands: [
      'grep -h Accepted ~/logs/*-auth.log | grep -v \' from 10\\.20\\.\' | sort',
      'grep -h "for ACCOUNT from ADDRESS" ~/logs/*-auth.log | sort',
      'grep -h "sudo:.*ACCOUNT" ~/logs/*-auth.log',
      'write ~/findings.txt: account, source_ip, first_host, success_time, failures_before_success, later_host, conclusion: B, evidence lines, observation lines, inference lines',
      'mission-check',
    ],
    text: 'One staff account had a run of failed passwords from an outside address and then an accepted one from the same address, then a second host, then sudo commands. The scanner with the most failures never got in and is not the story. The supported conclusion is B: it is likely unauthorised use, but the logs cannot say who typed the password.',
  },
  debrief: {
    why:
      'The strongest signal in an authentication log is a sequence, not a number: repeated failures for a real account from an address that account never used, followed by a success from that same address and then activity on another host. The noisy scanner and the person who mistyped a password are both real and both harmless to this conclusion. Reporting what the records state separately from what you infer is what lets someone else check your work.',
    breakdown: [
      { part: 'grep -h Accepted ~/logs/*-auth.log', meaning: 'every successful login on all three hosts, without file names in front.' },
      { part: "grep -v ' from 10\\.20\\.'", meaning: 'removes the clinic addresses, leaving the logins from outside.' },
      { part: 'sort', meaning: 'syslog lines start with the time, so sorting puts the events in order across hosts.' },
      { part: 'grep -h "for ACCOUNT from ADDRESS"', meaning: 'everything about one account and one address: failures and successes.' },
    ],
    mistakes: [
      { attempt: 'cat ~/logs/*-auth.log | grep -o "from [0-9.]*" | sort | uniq -c | sort -rn | head -1', error: '198.51.100.',
        meaning: 'The address with the most lines is the scanner (198.51.100.x), which only tried invented users and never got in. Counting alone points at the wrong address.' },
      { attempt: 'cat ~/logs/web01.log', error: 'No such file or directory',
        meaning: 'The files are named `HOST-auth.log`. `ls ~/logs` shows the names.' },
    ],
    alternatives: [
      'Start from the account instead: `grep -h "Failed password for" ~/logs/*-auth.log | grep -v invalid | awk \'{print $9, $11}\' | sort | uniq -c`, then check which pair also has an Accepted line.',
      'Use `awk` to print the host and time of each outside success: `grep -h Accepted ~/logs/*-auth.log | awk \'$11 !~ /^10\\.20\\./ {print $3, $4, $9, $11}\'`.',
    ],
    realWorld: 'Real incident notes are read by people who were not there. They want to know which lines you relied on, what you saw, and what you are only inferring.',
    defensive: 'Repeated failures followed by a success from a new address are worth alerting on. So are logins from outside the usual ranges for accounts that never use them.',
    question: 'Which one sentence in your findings is an inference, and which observation would change your mind about it?',
  },
};
