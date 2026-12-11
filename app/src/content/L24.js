export default {
  id: 'L24',
  number: 24,
  kind: 'official',
  official: '24 → 25',
  title: 'Ten thousand guesses',
  objective:
    'A service listens on port 30002 on localhost. It gives you the access code for level 25 if you send it the access code of this level and a secret four-digit pin on one line. There is no way to learn the pin except to try all 10000 combinations. You do not need a new connection for each try. Submit the code it returns.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung24',
    start: '/home/rung24',
    note: 'Your own code is in `/etc/ladder_pass/rung24`. The pin is from 0000 to 9999: the leading zeros matter.',
  },
  commands: ['nc', 'seq', 'for', 'echo', 'cat', 'grep'],
  concepts: [
    'Trying every possible value of a small secret is called brute force. With 10000 combinations, a computer needs a fraction of a second per thousand tries.',
    'A shell loop can print every pin: `seq -w 0 9999` prints 0000 to 9999, with leading zeros (-w makes all numbers equal width).',
    'A pipe can feed a whole stream of lines into one connection. The service answers each line, one at a time.',
  ],
  docs: [
    { label: 'man seq', why: 'the -w option for equal width' },
    { label: 'man bash', why: 'section Compound Commands, for the for loop' },
    { label: 'man nc', why: 'connecting and sending input from a pipe' },
  ],
  hints: [
    'Connect first and read what the service says. Try a single line by hand to see the format and the answer for a wrong pin.',
    'Generate all 10000 lines in a loop, each with the code and one pin. Send them through one pipe to one `nc`. Then pick the answer that is not a refusal.',
    'pw=$(cat /etc/ladder_pass/rung24); for i in $(seq -w 0 9999); do echo "$pw $i"; done | nc localhost 30002',
  ],
  solution: {
    commands: ['pw=$(cat /etc/ladder_pass/rung24)', 'for i in $(seq -w 0 9999); do echo "$pw $i"; done | nc localhost 30002'],
    text: 'Save your code in a variable. Print 10000 lines of `CODE PIN` and pipe them to `nc localhost 30002`. The service answers each line. Look for the answer that is not a refusal.',
  },
  debrief: {
    why:
      'Four digits mean 10000 possibilities. A script can try them all in seconds. The service allows unlimited attempts on one connection, which is what makes brute force practical. Real systems add delays, lock-outs or limits on attempts to stop this.',
    breakdown: [
      { part: 'seq -w 0 9999', meaning: 'prints 0000, 0001, … 9999, all four characters wide.' },
      { part: 'for i in ...; do echo "$pw $i"; done', meaning: 'repeats `echo` for each value of `i`, producing one line per guess.' },
      { part: '| nc localhost 30002', meaning: 'sends all the lines through a single connection. The answers print on screen.' },
      { part: '| grep -v "Not accepted"', meaning: 'hides the refusals so that only the success message is left.' },
    ],
    mistakes: [
      { attempt: 'echo "wrongcode 0000" | nc localhost 30002', error: 'Not accepted', verify: 'hang', expect: 'Not accepted',
        meaning: 'The service checks both the code and the pin. A wrong line gets a refusal, and the service keeps the connection open for the next line, so nc does not return. Press Ctrl+C. This is also why one connection with many lines is fast: nothing has to be reopened.' },
      { attempt: 'seq 0 9999 | head -n 3', error: '0', verify: 'skip',
        meaning: 'Without `-w` there are no leading zeros: `7` instead of `0007`. The service would see the wrong pin.' },
    ],
    alternatives: [
      'for i in {0000..9999}; do echo "$pw $i"; done | nc localhost 30002: brace expansion with leading zeros (bash).',
      'A new connection for each pin works but is much slower.',
      'python3 -c "..." with a socket: the same loop in Python, if you prefer.',
    ],
    realWorld:
      'Four-digit pins, short passwords and one-time codes without limits are brute-forced all the time. Rate limits and lock-outs exist for exactly this reason.',
    defensive:
      'Limit the number of attempts, slow the answers down after a failure, and lock or alert after repeated failures. A long secret is much better than a short one.',
    question:
      'In your own words: how many tries were needed in the worst case, and what could the service do to make that attack impractical?',
  },
};
