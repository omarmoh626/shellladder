// L01 content: original wording. Hints and the solution are served only on explicit request.
export default {
  id: 'L01',
  number: 1,
  kind: 'official',
  official: '1 → 2',
  title: 'A file named with a dash',
  objective:
    'The access code for level 2 is stored in a file called `-` (a single dash) in your home directory. Read it and submit the code.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung01',
    start: '/home/rung01',
    note: 'The browser opens this shell for you. The code from level 0 is already how you got here; this level is only about the file name.',
  },
  commands: ['ls', 'cat', 'cd', 'file', 'find'],
  concepts: [
    'Many programs treat an argument that starts with `-` as an option, not as a file name.',
    'A path that starts with `./` names a file in the current directory and can never be mistaken for an option.',
    'For `cat`, a lone `-` is special: it means "read standard input", not "open a file called -".',
  ],
  docs: [
    { label: 'man cat', why: 'what cat does with `-` in its list of files' },
    { label: 'cat --help', why: 'the short option summary' },
    { label: 'man 3 getopt', why: 'how programs decide what is an option (advanced, optional)' },
  ],
  hints: [
    'The shell passes your word to `cat` unchanged. Ask what `cat` itself does with a word that is only a dash.',
    '`man cat` describes the special meaning of `-`. A path is not a lone dash, so one way out is to give the file as a path.',
    'Put `./` in front of the name, so the argument is `./-`, and give that to `cat`.',
  ],
  solution: {
    commands: ['ls', 'cat ./-'],
    text: 'Run `ls`. You see one file named `-`. Run `cat ./-`. The path `./-` is not the special single dash, so `cat` opens the file and prints the 32-character code.',
  },
  debrief: {
    why:
      '`cat` has a rule: a file operand that is exactly `-` means standard input. `cat -` therefore waits for you to type. The file you want is *named* `-`, so you must give `cat` a spelling that is not exactly `-`. `./-` is a relative path to the same file.',
    breakdown: [
      { part: 'ls', meaning: 'lists the names in the current directory. The only entry is a file named `-`.' },
      { part: 'cat -', meaning: 'is a special case inside `cat`. The shell does nothing special with `-`; `cat` receives it as its argument and reads standard input. It waits until you press Ctrl+D (end of input) or Ctrl+C.' },
      { part: 'cat ./-', meaning: 'the shell passes the word `./-`. It does not equal `-`, so `cat` opens a file with that path. `.` is the current directory.' },
      { part: 'cat -- -', meaning: '`--` ends option parsing, but `cat` still reads a lone `-` as standard input. So this also waits. `--` is the right tool for names like `-n` or `--help`, not for the single dash.' },
      { part: 'file ./-', meaning: 'asks what kind of data a file holds, using its content, not its name.' },
    ],
    mistakes: [
      { attempt: 'cat -', error: '(no error: the terminal just waits)', verify: 'hang',
        meaning: '`cat` is reading standard input, which is your keyboard. Press Ctrl+D to end the input, or Ctrl+C to stop the program.' },
      { attempt: 'cat -- -', error: '(no error: the terminal just waits)', verify: 'hang',
        meaning: 'Even after `--`, `cat` treats a lone `-` as standard input.' },
      { attempt: "cat '-'", error: '(no error: the terminal just waits)', verify: 'hang',
        meaning: 'Quotes are removed by the shell before `cat` starts. `cat` still receives `-`.' },
      { attempt: 'cat nofile', error: 'cat: nofile: No such file or directory',
        meaning: 'A wrong or misspelled name. Compare it with `ls` output; names are case-sensitive.' },
    ],
    alternatives: [
      'cat < ./- or cat < -: the shell opens the file and gives it to cat on standard input. After `<` the shell treats the word as a file name.',
      'cat /home/rung01/-: an absolute path also cannot be mistaken for an option or for the single dash.',
      'head ./- or less ./-: other programs that read a file; the same `./` trick applies.',
    ],
    realWorld:
      'Commands such as `rm`, `mv` and `ls` also read leading dashes as options. Writing `./name`, or `--` before the names when the program supports it, is the usual way to be safe with unusual file names.',
    defensive:
      'Scripts that pass file names they did not choose to commands should use `./` or `--`. A file called `-r` in a directory where someone runs `rm *` is read as an option by `rm`, because the shell expands the `*` before `rm` starts.',
    question:
      'In your own words: who decides that `-` means "standard input": the shell, or the `cat` program? How could you find out?',
  },
};
