export default {
  id: 'L09',
  number: 9,
  kind: 'official',
  official: '9 → 10',
  title: 'Text hidden in binary data',
  objective:
    'The access code for level 10 is in the file `data.txt`. It is one of the few human-readable strings in an otherwise binary file, and it comes right after several `=` characters. Find it and submit the code.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung09',
    start: '/home/rung09',
    note: 'Do not print this file with `cat`: binary data can scramble the terminal. If that happens, `reset` repairs it.',
  },
  commands: ['file', 'strings', 'grep', 'sort', 'uniq', 'reset'],
  concepts: [
    'A binary file is a sequence of arbitrary bytes. Some byte sequences happen to be printable text.',
    '`strings` scans a file and prints every run of printable characters that is long enough (4 characters by default).',
    'Many tools read from the output of another one. `strings FILE | grep PATTERN` keeps only the lines you want.',
  ],
  docs: [
    { label: 'man strings', why: 'what counts as a string, and the -n option' },
    { label: 'man grep', why: 'how a pattern is matched, and why binary files are treated differently' },
  ],
  hints: [
    'Ask what kind of file this is before you print it. Then think: is there a tool that prints only the readable parts of a file?',
    '`strings data.txt` prints every readable run of characters. That is a long list. The code follows a run of `=` characters: pick that out with `grep`.',
    'strings data.txt | grep ===     (then choose the line whose second part looks like a 32-character code)',
  ],
  solution: {
    commands: ['strings data.txt | grep ==='],
    text: 'Run `strings data.txt | grep ===`. Several lines start with `=`. One of them continues with a 32-character code. That one is yours.',
  },
  debrief: {
    why:
      '`strings` extracts runs of printable characters from any file, so you can read the useful part of a binary without sending raw bytes to your terminal. `grep` then narrows the list to lines that contain the marker you were told about.',
    breakdown: [
      { part: 'file data.txt', meaning: 'reports what the content looks like. Here: `data`, which means "nothing it recognises", so do not print it.' },
      { part: 'strings data.txt', meaning: 'prints every run of 4 or more printable characters, one per line. Random bytes produce plenty of accidental runs, so the output is long.' },
      { part: '| grep ===', meaning: 'the pipe sends that list to `grep`, which keeps only the lines that contain three equals signs.' },
      { part: 'strings -n 8 data.txt', meaning: 'raises the minimum length to 8, which removes most accidental runs.' },
    ],
    mistakes: [
      { attempt: 'cat data.txt', error: '(rows of odd symbols; the prompt may look wrong afterwards)', verify: 'skip',
        meaning: 'The bytes include control codes that your terminal obeys. Type `reset` and press Enter to repair the display. Nothing on disk is harmed.' },
      { attempt: 'strings', error: '(no error: the terminal just waits)', verify: 'hang',
        meaning: 'With no file name, `strings` reads standard input, which is your keyboard. Press Ctrl+C.' },
      { attempt: 'grep === data.txt', error: 'binary file matches',
        meaning: 'When `grep` sees binary data it does not print the matching lines. It only reports that a match exists. `grep -a` forces text mode, but then the line can include raw binary bytes around the match.' },
    ],
    alternatives: [
      "grep -a -o '=== [[:alnum:]]*' data.txt: ask grep to print only the matched part, so no binary bytes reach your terminal.",
      'strings -n 20 data.txt: only runs of 20 or more characters. The code line is long enough to survive, most accidental runs are not.',
      "strings data.txt | grep '^===' | awk '{print $2}': keep only the second word of each such line.",
    ],
    realWorld:
      'Malware analysts, forensic examiners and developers run `strings` on unknown binaries to find file paths, URLs, error messages and embedded passwords.',
    defensive:
      'Anything compiled into a program or stored in a data file can be read this way. A secret inside a binary is not hidden.',
    question:
      'In your own words: why did `grep === data.txt` not print the line, and what does that tell you about how `grep` treats binary files?',
  },
};
