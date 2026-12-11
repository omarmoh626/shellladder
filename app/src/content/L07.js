export default {
  id: 'L07',
  number: 7,
  kind: 'official',
  official: '7 → 8',
  title: 'A word in a large file',
  objective:
    'The access code for level 8 is in the file `data.txt`, on the same line as the word `millionth`. Find it and submit the code.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung07',
    start: '/home/rung07',
    note: 'The file has thousands of lines. Reading it by eye is the wrong tool.',
  },
  commands: ['grep', 'cat', 'less', 'wc', 'cut', 'sort'],
  concepts: [
    '`grep` prints the lines of its input that match a pattern. A plain word matches itself.',
    'A line can have fields. Here a tab character separates the word from the value.',
    'A pipeline connects the output of one command to the input of the next.',
  ],
  docs: [
    { label: 'man grep', why: 'patterns, -i (ignore case), -F (fixed text)' },
    { label: 'man wc', why: 'counting lines to see how large the file is' },
    { label: 'man cut', why: 'selecting one field from each line' },
  ],
  hints: [
    'The file is too long to read. Which tool prints only the lines containing something you name?',
    '`grep` takes a pattern and a file. The code is on the same line as the word.',
    'grep millionth data.txt',
  ],
  solution: {
    commands: ['grep millionth data.txt'],
    text: 'Run `grep millionth data.txt`. The line has the word, a tab, and the code.',
  },
  debrief: {
    why:
      '`grep PATTERN FILE` prints each line of FILE that contains PATTERN. The word `millionth` occurs on one line; the code is the other field on that line.',
    breakdown: [
      { part: 'grep millionth data.txt', meaning: 'the first argument is the pattern, the second is the file. Output is every matching line.' },
      { part: 'grep -i', meaning: 'ignore case. Without it, `Millionth` does not match `millionth`.' },
      { part: 'grep -F', meaning: 'treat the pattern as plain text, not as a regular expression. Useful when the pattern contains characters like `.` or `*`.' },
      { part: '| cut -f2', meaning: 'a pipeline stage. `cut -f2` keeps the second tab-separated field of each line, so only the code remains.' },
      { part: 'wc -l data.txt', meaning: 'counts lines. It tells you how big the job would be by hand.' },
    ],
    mistakes: [
      { attempt: 'grep millionth', error: '(no error: the terminal just waits)', verify: 'hang',
        meaning: 'With no file, `grep` reads standard input (your keyboard). Press Ctrl+D or Ctrl+C.' },
      { attempt: 'grep Millionth data.txt', error: '(no output at all)', verify: 'silent',
        meaning: 'Patterns are case-sensitive. `grep` finding nothing is not an error; it exits with status 1, which you can see with `echo $?`.' },
      { attempt: 'millionth data.txt', error: 'millionth: command not found',
        meaning: 'The first word of a command line is the program. Nothing on your PATH is called `millionth`.' },
    ],
    alternatives: [
      "grep millionth data.txt | cut -f2: print only the code.",
      "awk '$1==\"millionth\" {print $2}' data.txt: select by the first field exactly.",
      "sed -n '/millionth/p' data.txt: print only lines that match.",
      'grep -w millionth data.txt: match whole words only. (Compare `grep million data.txt`, which also matches `millions` and `millionth`.)',
    ],
    realWorld:
      'Searching logs and configuration files for a word is a daily task. `grep` is the first tool most people reach for.',
    defensive:
      'Secrets in plain text files can be found with one command. Searching for them on your own systems (before someone else does) is a common check.',
    question:
      'In your own words: why did `grep million data.txt` give you several lines, and how could you narrow it?',
  },
};
