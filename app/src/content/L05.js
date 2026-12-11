export default {
  id: 'L05',
  number: 5,
  kind: 'official',
  official: '5 → 6',
  title: 'Search by properties',
  objective:
    'The access code for level 6 is in a file somewhere under the `inhere` directory. The file is human-readable, exactly 1033 bytes in size, and not executable. Find it and submit the code.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung05',
    start: '/home/rung05',
    note: 'There are about a hundred files. Do not open them one by one.',
  },
  commands: ['find', 'ls', 'cat', 'file', 'du', 'cd'],
  concepts: [
    '`find` walks a directory tree and applies tests to each entry. Tests written one after another must all be true.',
    'A size without a unit is counted in 512-byte blocks and rounded up. A `c` suffix means bytes.',
    '"Executable" is a permission bit that applies to you through your user and groups. `!` in front of a test negates it.',
  ],
  docs: [
    { label: 'man find', why: 'tests -type, -size, -executable and the operator !' },
    { label: 'man file', why: 'how to ask what a file contains' },
    { label: 'man du', why: 'disk usage versus the size of the content (`du -b`)' },
  ],
  hints: [
    'Describe the file by its properties and let a tool search for you. Which properties can be tested without opening the file?',
    '`find` can test the type, size and permissions of every entry. Read in `man find` what the letter after the size number changes.',
    'cd inhere; find . -type f -size 1033c ! -executable    Several files may match: ask `file` which of them is text.',
  ],
  solution: {
    commands: ['cd inhere', 'find . -type f -size 1033c ! -executable', "file <each result, quoted>", 'cat <the text file, quoted>'],
    text: 'The size and permission tests leave a few candidates. Check each with `file`; exactly one is text. Quote names with spaces, and use `./` for names starting with a dash.',
  },
  debrief: {
    why:
      '`find` tests each file. `-type f` keeps regular files, `-size 1033c` keeps exactly 1033 bytes, `! -executable` removes files you could execute. Some binary files share the size, so `file` finishes the job.',
    breakdown: [
      { part: 'find .', meaning: 'starts in the current directory and walks everything below it.' },
      { part: '-type f', meaning: 'only regular files (not directories).' },
      { part: '-size 1033c', meaning: '`c` means bytes. Without it, `-size 1033` would mean 1033 blocks of 512 bytes, about half a megabyte.' },
      { part: '! -executable', meaning: 'keeps only files that are not executable for you. `!` negates the next test. Tests are joined with AND.' },
      { part: 'du -b file / du file', meaning: '`du -b` reports the content size in bytes (what `-size ...c` tests). Plain `du` reports disk space used, which is rounded up to filesystem blocks (usually a multiple of 4 KiB), so the two numbers differ.' },
    ],
    mistakes: [
      { attempt: 'find . -size 1033', error: '(no output at all)', verify: 'silent',
        meaning: 'No unit means 512-byte blocks, so this looks for files of about 500 KB. Nothing matches. This is not an error.' },
      { attempt: 'find . -type f -size 1033c', error: '(prints more than one name)', verify: 'skip',
        meaning: 'Executable files and binary files share the size. The remaining tests are what narrow the list.' },
      { attempt: 'cat ./maybe00/spaces file1', error: 'cat: ./maybe00/spaces: No such file or directory',
        meaning: 'The name has a space. Quote it: `cat "./maybe00/spaces file1"`.' },
    ],
    alternatives: [
      "find . -type f -size 1033c ! -executable -exec file {} +: ask `file` about every candidate in one command.",
      "find . -type f -size 1033c ! -executable -exec grep -Il . {} +: print the names of the candidates that are text.",
    ],
    realWorld:
      'The same approach audits systems: find files that are world-writable, owned by nobody, recently changed, or have the setuid bit.',
    defensive:
      'Searching by properties is how defenders look for unexpected files, for example `find / -perm -4000` lists setuid programs. The same tests help attackers, so file permissions matter.',
    question:
      'In your own words: why did `-size 1033c` alone still leave several files, and what extra step separated them?',
  },
};
