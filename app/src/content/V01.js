export default {
  id: 'V01',
  number: 201,
  kind: 'variation',
  label: 'Variation V01',
  title: 'Search by properties (new data)',
  unlock: { after: 'L08', note: 'Opens when you finish Level 8.' },
  objective:
    'The same skill as the early levels, on different files each time. Read `~/QUESTION.txt`: under `~/depot` exactly one file has a given extension, an exact size and a given executable setting. Find it and submit the confirmation code on its first line.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'var01',
    start: '/home/var01',
    note: 'Optional. Each time you ask for new data the files, names and numbers change; the task and its difficulty stay the same.',
  },
  commands: ['find', 'ls', 'cat', 'file', 'stat'],
  concepts: [
    '`find` can combine tests: name pattern, type, exact size, permission. All tests joined side by side must be true for a file to match.',
    'Sizes: `-size 123c` means exactly 123 bytes. Without the `c` the unit is a 512-byte block, which is a common trap.',
    '`-executable` tests whether the current user could execute the file; `!` in front negates a test (quote or escape it in some shells).',
    'Several decoys match two of the three properties. Checking all three is the point.',
  ],
  docs: [
    { label: 'man find', why: 'sections on -name, -type, -size, -executable and operators' },
    { label: 'man ls', why: 'long format to check size and permissions by eye' },
  ],
  hints: [
    'Which single command can search a whole directory tree and test several properties at once?',
    'Use `find ~/depot -type f` with a `-name` pattern for the extension, `-size` in bytes (with the `c` suffix) and `-executable` or `! -executable`.',
    'Example shape: find ~/depot -type f -name "*.EXT" -size SIZEc -executable   (swap `-executable` for `! -executable` when the question says NOT executable).',
  ],
  solution: {
    commands: ['find ~/depot -type f -name "*.EXT" -size SIZEc [!] -executable', 'cat the file it prints'],
    text: 'Combine the three tests in one `find`; it prints exactly one path. `cat` it.',
  },
  debrief: {
    why:
      'One `find` with the extension, the exact byte size and the executable test selects a single file out of dozens. The decoys each match some of the properties, so using only one or two tests returns several files.',
    breakdown: [
      { part: '-type f', meaning: 'regular files only, not directories.' },
      { part: '-name "*.log"', meaning: 'name pattern, quoted so the shell does not expand it first.' },
      { part: '-size 1234c', meaning: 'exactly 1234 bytes (`c` = bytes).' },
      { part: '-executable / ! -executable', meaning: 'executable by you, or its negation.' },
    ],
    mistakes: [
      { attempt: 'find depot -size 100', error: 'depot', verify: 'skip',
        meaning: 'Without a `c` the size is counted in 512-byte blocks, rounded up. It rarely means what you think.' },
      { attempt: 'find ~/depot -type f -executable -name', error: "find: missing argument to `-name'",
        meaning: '`-name` needs a pattern right after it. Quote the pattern so the shell does not expand it before `find` sees it.' },
    ],
    alternatives: [
      'find ~/depot -type f -size SIZEc | xargs ls -l: narrow by size, then judge the rest by eye.',
      'ls -lR ~/depot | grep SIZE: works but is clumsy and loses the path.',
    ],
    realWorld: 'Finding the one odd file among thousands is routine in incident response and housekeeping. Narrowing by several properties beats reading file after file.',
    defensive: 'Unexpected executable files, or files with unusual sizes in data folders, are things worth searching for on purpose.',
    question: 'Which of the three properties would you test first if the tree had a million files, and why?',
  },
};
