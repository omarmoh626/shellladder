export default {
  id: 'L02',
  number: 2,
  kind: 'official',
  official: '2 → 3',
  title: 'Spaces and dashes in one name',
  objective:
    'The access code for level 3 is stored in a file in your home directory. Its name contains spaces and starts with two dashes. Read it and submit the code.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung02',
    start: '/home/rung02',
    note: 'Two separate problems are hidden in this name. They have two separate causes.',
  },
  commands: ['ls', 'cat', 'cd', 'file', 'find'],
  concepts: [
    'The shell splits a command line into words at unquoted spaces before the program starts.',
    'Quotes (single or double) keep characters together as one word. The program never sees the quote characters.',
    'Quoting protects spaces. It does not stop a word that starts with `-` from looking like an option: that is a different problem with a different fix.',
  ],
  docs: [
    { label: 'man bash', why: 'section QUOTING, found with / then typing QUOTING and Enter' },
    { label: 'man cat', why: 'how options are written' },
    { label: 'help set', why: 'a built-in help page (shell built-ins have help, not man pages)' },
  ],
  hints: [
    'Two different things can go wrong here: what the shell does with the spaces, and what `cat` does with the first characters.',
    'Quotes make the shell pass one word. A path that begins with `./` is not an option. Tab completion can also write the right spelling for you: type the first letters of the name and press Tab.',
    "Quote the whole name and start it with `./`:  cat './--spaces in this filename--'",
  ],
  solution: {
    commands: ['ls', "cat './--spaces in this filename--'"],
    text: "Run `ls`; the name has spaces and begins with `--`. Give `cat` one word that starts with `./`: `cat './--spaces in this filename--'`. Tab completion after `cat ./--sp` writes the escaped name for you.",
  },
  debrief: {
    why:
      'The shell first splits your line into words. Unquoted spaces separate words, so the name must be quoted (or each space escaped with a backslash) to arrive as one word. Then `cat` looks at each word: a word starting with `--` is read as a long option. Starting the path with `./` removes that ambiguity.',
    breakdown: [
      { part: "'./--spaces in this filename--'", meaning: 'Single quotes keep everything inside as one word. The program receives `./--spaces in this filename--` without the quotes.' },
      { part: './', meaning: 'the current directory. It makes the word start with `.`, not `-`, so it is a path.' },
      { part: '--', meaning: 'a standalone `--` tells many programs "no more options". `cat -- "--spaces in this filename--"` also works for the same reason.' },
      { part: 'Tab completion', meaning: 'bash completes the name and adds the backslashes for the spaces, for example `./--spaces\\ in\\ this\\ filename--`. The backslash is removed by the shell, like quotes.' },
    ],
    mistakes: [
      { attempt: 'cat --spaces in this filename--', error: "cat: unrecognized option '--spaces'",
        meaning: 'No quotes: the shell split the line at the spaces, and the first word begins with `--`, so `cat` took it as an option.' },
      { attempt: 'cat spaces in this filename--', error: 'cat: spaces: No such file or directory',
        meaning: 'The shell split the name into four words; `cat` tried to open a file called `spaces`.' },
      { attempt: 'cat "--spaces in this filename--"', error: "cat: unrecognized option '--spaces in this filename--'",
        meaning: 'Quotes fixed the spaces, but the word still starts with `--`. That is the second problem.' },
    ],
    alternatives: [
      "cat -- '--spaces in this filename--': `--` ends option parsing, so the next word is a file name.",
      'cat ./--spaces<Tab>: let bash complete and escape it.',
      'cat ./*filename--: a glob that starts with `./`. It expands to the one matching name even though it contains spaces; the shell keeps each match as one word.',
      "cat < '--spaces in this filename--': after `<` the shell treats the word as a file name, not as an option.",
    ],
    realWorld:
      'Spaces and leading dashes are legal in Linux file names, and files from other systems often contain them. Quoting and `./` or `--` are two different fixes for two different problems.',
    defensive:
      'A script that writes `cat $file` without quotes breaks on names with spaces, and can be made to do other things if the name contains characters the shell treats specially. Quote variables: `cat -- "$file"`.',
    question:
      'In your own words: which part of the error message told you the problem came from `cat` and not from the shell?',
  },
};
