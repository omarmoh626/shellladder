export default {
  id: 'P03',
  number: 103,
  kind: 'practice',
  label: 'Practice P03',
  title: 'Names the shell treats specially',
  objective:
    '`~/files` holds four files. Their names contain things the shell treats specially: a dollar sign, a space and a leading dash. The confirmation code is in the file whose name begins with `$`. Print it and submit the code.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'prac03',
    start: '/home/prac03',
    note: 'Optional practice for quoting. It prepares you for levels where a file has an awkward name.',
  },
  commands: ['ls', 'cat', 'cd', 'echo'],
  concepts: [
    'The shell rewrites your command line before the program runs. `$name` is replaced by the value of a variable, a word ends at a space, and `*` is expanded to file names.',
    'Single quotes keep every character literally. Double quotes still expand `$`. A backslash protects the next character.',
    'A name that starts with `-` looks like an option to most programs. `--` ends the options, and `./name` makes it a path.',
    'The program never sees the quotes. It only sees what is left after the shell has finished.',
  ],
  docs: [
    { label: 'man bash', why: 'section QUOTING' },
    { label: 'man cat', why: 'see how it treats arguments that look like options' },
  ],
  hints: [
    '`ls files` shows the four names. The shell does something to a `$` before `cat` ever runs.',
    'Quote the name so that nothing in it is expanded. Single quotes are the safest.',
    'cat \'files/$report.txt\'',
  ],
  solution: {
    commands: ["cat 'files/$report.txt'"],
    text: 'Put the name in single quotes so the shell leaves the dollar sign alone.',
  },
  debrief: {
    why:
      'In `cat $report.txt`, the shell sees `$report`, a variable that is not set, replaces it with nothing and runs `cat .txt`. Single quotes stop that. A space would split one name into two words, and a leading dash makes `cat` read the name as an option; `./` in front or `--` before the name fixes that.',
    breakdown: [
      { part: "'files/$report.txt'", meaning: 'single quotes: every character is literal, so the `$` is part of the name.' },
      { part: 'files/\\$report.txt', meaning: 'a backslash protects only the next character; an alternative to quotes.' },
      { part: 'cat -- -draft.txt', meaning: '`--` marks the end of options, so the dash is part of a name.' },
      { part: "cat 'my notes.txt'", meaning: 'quotes keep the space inside one word.' },
    ],
    mistakes: [
      { attempt: 'cat $report.txt', cwd: 'files', error: 'cat: .txt: No such file or directory',
        meaning: '`$report` is an unset variable and expands to nothing. `cat` was handed `.txt`.' },
      { attempt: 'cat my notes.txt', cwd: 'files', error: 'cat: my: No such file or directory',
        meaning: 'Without quotes the shell makes two words, `my` and `notes.txt`. `cat` complains about each one.' },
      { attempt: 'cat -draft.txt', cwd: 'files', error: "cat: invalid option -- 'd'",
        meaning: 'The name starts with a dash, so `cat` takes it for options. Use `cat ./-draft.txt` or `cat -- -draft.txt`.' },
    ],
    alternatives: [
      'cat files/\\$report.txt: backslash instead of quotes.',
      "cd files; cat ./'$report.txt': work from inside the folder.",
      'cat files/*report.txt: a pattern also matches, but it prints the other report too, so you must read carefully.',
    ],
    realWorld: 'File names from downloads, mail attachments and other users can contain anything. Scripts that forget to quote them break, and sometimes do something worse.',
    defensive: 'Unquoted variables in shell scripts are a classic source of bugs and injection. Quote `"$name"` unless you really want splitting and expansion.',
    question: 'Why does `echo $HOME` print a path while `echo \'$HOME\'` prints the six characters `$HOME`?',
  },
};
