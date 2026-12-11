export default {
  id: 'E02',
  number: 302,
  kind: 'extra',
  label: 'Mission E02',
  unlock: { after: 'L05', note: 'Opens when you finish Level 5.' },
  title: 'Arguments and file names',
  objective:
    '`~/inbox` holds documents with awkward names: spaces, a leading dash, `*`, `[ ]`, `$`, `;`. The first line of each says `status: approved`, `status: rejected` or `status: pending`. Move the approved ones into `~/approved`, delete the rejected ones, and leave the pending ones exactly where they are. Plain look-alikes such as `a.txt` are traps for careless wildcards. `mission-check` looks only at the end result and prints the code when it is exactly right.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'ex02',
    start: '/home/ex02',
    note: 'Original practical mission. Nothing is checked about how you did it, only what is left behind.',
  },
  commands: ['ls', 'cat', 'head', 'mv', 'rm', 'find', 'grep'],
  concepts: [
    'The shell expands wildcards and splits words before the program starts. The program never sees the quotes or the wildcard, only the result.',
    'A name that starts with `-` looks like an option. `--` ends the options, and `./name` makes it a path.',
    'A file really named `*.txt` is a plain name to the system. If you type `*.txt` unquoted the shell replaces it with every match, including that file and all its neighbours.',
    '`find ... -exec` and `xargs -0` with `-print0` hand names to a program without the shell re-splitting them.',
    'Before deleting, list what the command will touch. `echo rm ...` or `ls ...` with the same arguments shows what a wildcard expands to.',
  ],
  docs: [
    { label: 'man bash', why: 'section EXPANSION and Pathname Expansion' },
    { label: 'man find', why: '-exec, -print0 and the tests on names' },
    { label: 'man mv', why: 'the -- argument and the -t option' },
  ],
  hints: [
    'First read the status of every file in a way that keeps names intact: for example `head -n 1 -- ./*`. Which names are awkward and which are traps?',
    'Quote every name, put `./` or `--` in front of names that start with a dash, and move or delete by content, never with a wildcard on the name that also matches look-alikes.',
    '`find . -maxdepth 1 -type f -exec grep -q \'^status: approved\' {} \\; -exec mv -t ../approved -- {} +` moves one status without the shell ever splitting a name. Use the same shape with `rm --` for the rejected ones.',
  ],
  solution: {
    commands: [
      'cd ~/inbox',
      'find . -maxdepth 1 -type f -exec grep -q \'^status: approved\' {} \\; -exec mv -t ../approved -- {} +',
      'find . -maxdepth 1 -type f -exec grep -q \'^status: rejected\' {} \\; -exec rm -- {} +',
      'mission-check',
    ],
    text: 'Select by content, not by name: `find` hands each name to `grep -q` and then to `mv` or `rm` without the shell splitting it, and `--` stops a leading dash being read as an option. Quoting every awkward name by hand also works.',
  },
  debrief: {
    why:
      'Names are data from outside, and the shell treats several characters as syntax. The reliable habit is to keep names intact all the way to the program: quote them, mark the end of options, and prefer tools that pass names separated by NUL bytes.',
    breakdown: [
      { part: '--', meaning: 'tells the program that what follows are names, even if they start with a dash.' },
      { part: 'find . -maxdepth 1 -type f -exec grep -q PATTERN {} \\;', meaning: 'runs `grep -q` once per file, with the name as one argument; the next test of `find` runs only for files that matched.' },
      { part: 'mv -t ../approved -- {} +', meaning: 'moves many files into one directory, passing every name as a separate argument, with no shell splitting.' },
      { part: './-name', meaning: 'a leading `./` makes the name a path, so it is not read as an option.' },
    ],
    mistakes: [
      { attempt: 'cat -draft notes.txt', cwd: '~/inbox', error: "invalid option -- 'd'",
        meaning: 'The name starts with a dash, and the space splits it into two words. Use `cat -- "-draft notes.txt"`.' },
      { attempt: 'ls -l Report March.txt', cwd: '~/inbox', error: "cannot access 'Report'",
        meaning: 'The space made two words, `Report` and `March.txt`. Quote the name: `ls -l "Report March.txt"`.' },
      { attempt: 'mv *.txt ../approved', error: '*.txt', verify: 'skip',
        meaning: 'Never run it: `*.txt` also matches the pending and rejected documents and the look-alikes.' },
    ],
    alternatives: [
      'Move and delete by name, one at a time, with every name in quotes. Slower, but every step is visible.',
      'Use a loop: `for f in ./*; do ... done` (note the `./`), testing each file with `grep -q` and quoting `"$f"`.',
      'Print the names NUL-separated and hand them on: `grep -l -Z \'^status: approved\' -- * | xargs -0 mv -t ../approved --`. Same effect; the NUL separator keeps spaces and newlines in names safe.',
    ],
    realWorld: 'File names from downloads, mail attachments and other users can contain anything. Scripts that forget to quote them break, and some break dangerously.',
    defensive: 'Treat names as untrusted input. In scripts, always quote variables, use `--`, and prefer `find -print0 | xargs -0`.',
    question: 'What does `rm *` do in a directory that contains a file named `-rf`, and how do you stop that from being an option?',
  },
};
