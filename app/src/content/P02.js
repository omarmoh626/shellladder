export default {
  id: 'P02',
  number: 102,
  kind: 'practice',
  label: 'Practice P02',
  title: 'Two output streams and an exit status',
  objective:
    'Run `./noisy`. It prints 300 report lines and, somewhere in them, one notice that holds a code. Submit the code. Then find out how to see only the notice, and what exit status the program returns.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'prac02',
    start: '/home/prac02',
    note: 'Optional practice for redirection. `noisy` is a small program that reads its notice from a file you cannot read yourself, so you have to run it.',
  },
  commands: ['./noisy', 'echo', 'cat', 'grep', 'wc'],
  concepts: [
    'A program has two output streams: standard output (1) and standard error (2). In a terminal both appear on the screen, which hides the difference.',
    '`>` redirects stream 1 to a file. `2>` redirects stream 2. `2>&1` points stream 2 at wherever stream 1 goes right now.',
    'Order matters: `cmd >file 2>&1` sends both to the file; `cmd 2>&1 >file` sends errors to the old stdout (the screen) and only stdout to the file.',
    'Every command ends with an exit status (0 means success). `echo $?` prints the status of the last command.',
  ],
  docs: [
    { label: 'man bash', why: 'section REDIRECTION' },
    { label: 'man grep', why: 'filtering lines, and the option that inverts a match' },
  ],
  hints: [
    'The screen shows two streams mixed together. Only one of them holds the notice.',
    'Send the stream with the report lines somewhere you do not need to look at, such as `/dev/null`.',
    '`./noisy >/dev/null` leaves only standard error on the screen. `echo $?` straight afterwards prints the exit status.',
  ],
  solution: {
    commands: ['./noisy >/dev/null', 'echo $?'],
    text: 'Redirect standard output away (`>/dev/null`); the notice is written to standard error, so it still reaches the screen. The exit status is 3.',
  },
  debrief: {
    why:
      'The program writes the report to standard output and the notice to standard error. `>/dev/null` throws stream 1 away and leaves stream 2 on the terminal. The status is stored by the shell as `$?` and is overwritten by the next command, so read it straight away.',
    breakdown: [
      { part: '>/dev/null', meaning: 'redirects standard output to the null device, which discards everything written to it.' },
      { part: '2>err.txt', meaning: 'writes standard error to a file, so you can read it later.' },
      { part: '2>&1 >/dev/null', meaning: 'first point stream 2 at the terminal (where stream 1 goes now), then discard stream 1: only the notice remains on screen.' },
      { part: 'echo $?', meaning: 'prints the exit status of the previous command. It is 3 here; by convention non-zero means "something to look at".' },
    ],
    mistakes: [
      { attempt: './noisy > out.txt', error: 'notice: ',
        meaning: 'Only stream 1 went to the file. The notice is on stream 2, so it still appeared on the screen. `wc -l out.txt` then shows 300 lines of report only.' },
      { attempt: './noisy | grep notice', error: 'notice: ', verify: 'skip',
        meaning: 'A pipe carries only stream 1. The notice does not pass through `grep`: it goes straight to the terminal, which is why you still see it, but `grep` never saw it. (Not auto-checked: it prints a line either way.)' },
    ],
    alternatives: [
      './noisy 2>&1 >/dev/null: the order stated above; same result here.',
      './noisy 2>err.txt >/dev/null; cat err.txt: keep the notice in a file.',
      './noisy 2>&1 | grep notice: merge both streams into the pipe, then filter.',
    ],
    realWorld: 'Scripts and cron jobs keep errors apart from normal output on purpose, so that a person only sees what needs attention.',
    defensive: 'If you only collect standard output in a log, errors can go missing. When you review a job, check where stream 2 ends up.',
    question: 'What does `./noisy 2>&1 >/dev/null` show, and what does `./noisy >/dev/null 2>&1` show? Why do they differ?',
  },
};
