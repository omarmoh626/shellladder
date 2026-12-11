export default {
  id: 'L04',
  number: 4,
  kind: 'official',
  official: '4 → 5',
  title: 'Which file is text?',
  objective:
    'The access code for level 5 is in the only human-readable file in the `inhere` directory. Find it, read it and submit the code.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung04',
    start: '/home/rung04',
    note: 'If your terminal ever shows garbage or odd symbols after printing a file, the command `reset` repairs it. Nothing is damaged.',
  },
  commands: ['ls', 'cd', 'cat', 'file', 'find', 'reset'],
  concepts: [
    'A file name says nothing reliable about the content. The `file` command inspects the first bytes and reports its best guess.',
    'Printing binary data to a terminal can send control sequences that change how the terminal draws text. That affects only the display.',
    'The names here start with a dash again, so the `./` habit from level 1 applies.',
  ],
  docs: [
    { label: 'man file', why: 'how file decides what a file contains' },
    { label: 'reset', why: 'the command that restores a confused terminal. This lab has no manual page for it: type it, press Enter and wait a moment' },
    { label: 'man bash', why: 'section Pathname Expansion, for matching several names at once' },
  ],
  hints: [
    'Ten files, one holds text. Printing every file blindly can scramble the terminal. Is there a way to ask what a file is before printing it?',
    '`file` prints a type for each name you give it. A pattern can supply all ten names, but remember how these names begin.',
    'file ./*   lists a type for every file. Then cat the one reported as ASCII text, using a name that starts with ./',
  ],
  solution: {
    commands: ['cd inhere', 'file ./*', 'cat ./-file07   (use the name that file reports as ASCII text)'],
    text: 'In `inhere`, run `file ./*`. Nine files say `data`; one says `ASCII text`. Print that file with a `./` path.',
  },
  debrief: {
    why:
      '`file` reads the content and reports a type, so you never have to print an unknown file. The `./*` pattern expands to all ten names with a safe prefix, so none of them can be read as an option.',
    breakdown: [
      { part: 'file ./*', meaning: 'The shell expands `./*` into ten words like `./-file00`. `file` prints one line per file: its name and the type it recognised.' },
      { part: 'ASCII text', meaning: 'the type `file` gives to plain readable text. Binary content appears as `data` or a more specific type.' },
      { part: 'reset', meaning: 'sends the terminal a full reset. It restores the character set and modes that stray control sequences changed.' },
      { part: 'cat ./-fileNN', meaning: 'prints the chosen file. The `./` stops a name starting with `-` from being read as options.' },
    ],
    mistakes: [
      { attempt: 'cat -file00', error: "cat: invalid option -- 'f'",
        meaning: 'The name starts with a dash, so `cat` read `-file00` as a bundle of short options and complained about the first letter it does not know.' },
      { attempt: 'file *', cwd: 'inhere', error: "Cannot open `ile00'",
        meaning: 'Without `./`, the shell expands `*` into names that begin with `-`. `file` read `-file00` as the option `-f` followed by the value `ile00`, and tried to open a file called `ile00`.' },
      { attempt: 'cat ./-file00 ./-file03', error: '(the terminal may show odd symbols afterwards)', verify: 'skip',
        meaning: 'Some of these files contain control bytes, such as one that switches to a line-drawing character set. Run `reset` and the terminal is normal again.' },
    ],
    alternatives: [
      'file ./* | grep text: show only the lines that mention text.',
      'grep -I . ./*: `-I` makes grep skip binary files, so only the text file prints (with its name in front).',
      'find . -type f -exec file {} +: `find` runs `file` on every file it finds.',
      'strings ./-file03: prints runs of printable characters from any file, but it does not tell you the type.',
    ],
    realWorld:
      'Analysts look at a file type before opening an unknown file. `file` is one of the first tools used for that.',
    defensive:
      'A file name or extension is only a label. A document called `report.pdf` can contain anything. Check the type from the content.',
    question:
      'In your own words: why is checking a file type before printing it safer than printing and looking?',
  },
};
