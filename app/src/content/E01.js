export default {
  id: 'E01',
  number: 301,
  kind: 'extra',
  label: 'Mission E01',
  unlock: { after: 'L08', note: 'Opens when you finish Level 8.' },
  title: 'Streams and command flow',
  objective:
    'A feed of supply requests (`~/visits.log`) has damaged lines. `~/bin/feed-reader` prints the valid lines on standard output and complains about each damaged one on standard error. Build `~/out/pipeline.sh` so that `bash ~/out/pipeline.sh INPUT OUTDIR` writes `OUTDIR/pharmacy.txt` (the valid PHARMACY requests, sorted) and `OUTDIR/errors.txt` (only the complaints). Run it on the real feed, keep the input unchanged, and write one line per stage in `~/out/stages.txt`. Then run `mission-check`; it prints the confirmation code when everything holds, also on a feed it has not shown you.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'ex01',
    start: '/home/ex01',
    note: 'Original practical mission, not part of the official levels. All names and requests are invented. `mission-check` only reports; it never changes your files.',
  },
  commands: ['cat', 'grep', 'sort', 'cut', 'wc', 'tee', 'bash'],
  concepts: [
    'Every program has three streams: standard input (0), standard output (1) and standard error (2). A pipe `|` connects the standard output of one program to the standard input of the next; it does not carry standard error.',
    '`> file` redirects standard output, `2> file` redirects standard error, and `2>&1` sends error output to the same place as output.',
    'Redirecting with `>` onto a file you are also reading from empties it before the program starts. Write results to a different file.',
    'A script receives its arguments as `$1`, `$2`. Quote them (`"$1"`) so that spaces in a value do not split it.',
    'A pipeline is built one stage at a time: run the first command alone, look at the output, add the next stage.',
  ],
  docs: [
    { label: 'man bash', why: 'section REDIRECTION and the Pipelines paragraph' },
    { label: 'man grep', why: 'matching a fixed word with context around it' },
    { label: 'man sort', why: 'default ordering of lines' },
  ],
  hints: [
    'Run `bin/feed-reader visits.log` alone first. What appears on the screen, and which part of it would still appear if you redirected only standard output?',
    'Send the complaints to a file with `2> file` on the feed-reader command, and pipe its standard output into the next stages. The department is a whole word between spaces in the second column.',
    'Shape: `"$HOME/bin/feed-reader" "$1" 2> "$2/errors.txt" | grep ... | sort > "$2/pharmacy.txt"`. Then run the script on `~/visits.log` with `~/out` as OUTDIR, and describe each stage in `~/out/stages.txt`.',
  ],
  solution: {
    commands: [
      'cat > ~/out/pipeline.sh <<\'EOF\'\n#!/bin/bash\n"$HOME/bin/feed-reader" "$1" 2> "$2/errors.txt" | grep \' PHARMACY \' | sort > "$2/pharmacy.txt"\nEOF',
      'bash ~/out/pipeline.sh ~/visits.log ~/out',
      'write ~/out/stages.txt: one line per stage (feed-reader, grep, sort)',
      'mission-check',
    ],
    text: 'feed-reader keeps the damaged lines out of its standard output, so only the complaints are on standard error: redirect that with `2>`. The department word with its surrounding spaces separates the real department column from look-alikes such as an item called `pharmacy-pack`.',
  },
  debrief: {
    why:
      'The reader already separates good from bad by using two streams. The job is to route each stream to the right place: standard error into a file, standard output on through the pipe. Matching the department with its surrounding spaces keeps look-alikes out, and the script, not your typing, is what has to be right on the next feed.',
    breakdown: [
      { part: '2> "$2/errors.txt"', meaning: 'standard error of `feed-reader` goes to a file; the pipe still carries only standard output.' },
      { part: '| grep \' PHARMACY \'', meaning: 'keeps lines that contain the department as a whole space-bounded word. Lower-case `pharmacy` inside an item name does not match.' },
      { part: '| sort', meaning: 'puts the lines in order (the time stamp is first, so this is time order).' },
      { part: '> "$2/pharmacy.txt"', meaning: 'standard output of the last stage goes to the result file. The input file is never written.' },
    ],
    mistakes: [
      { attempt: 'bin/feed-reader', error: 'usage: feed-reader FILE',
        meaning: 'The program needs the file name. It printed the usage on standard error and exited with status 2.' },
      { attempt: 'bin/feed-reader visits.log > /dev/null', error: 'feed-reader: line',
        meaning: 'Only standard output was thrown away. The complaints are on standard error, so they still reach the screen.' },
      { attempt: 'grep PHARMACY visits.log', error: 'PHARMACY', verify: 'skip',
        meaning: 'This runs on the raw feed, so damaged lines that still contain the word are included. The reader must filter first.' },
    ],
    alternatives: [
      '`bin/feed-reader "$1" 2> errors.txt | grep -w PHARMACY | sort`: `-w` also matches whole words; here that is equivalent.',
      'Capture both streams separately with process substitution: `... > >(grep ...) 2> errors.txt`. More powerful, harder to read.',
    ],
    realWorld: 'Log pipelines depend on keeping errors and data apart. If complaints travel down the pipe, they become "data" for the next stage.',
    defensive: 'Keep a copy of the untouched input before you transform it, and make the transformation a script that can be rerun on new data and checked.',
    question: 'Which stream does a pipe carry, which does it not, and what changes if the complaints are sent with `2>&1` into the pipe?',
  },
};
