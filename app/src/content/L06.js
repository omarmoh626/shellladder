export default {
  id: 'L06',
  number: 6,
  kind: 'official',
  official: '6 → 7',
  title: 'Search the whole machine',
  objective:
    'The access code for level 7 is in a file somewhere on this server. The file is owned by user `rung07`, belongs to group `rung06`, and is exactly 33 bytes in size. Find it and submit the code.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung06',
    start: '/home/rung06',
    note: 'You do not know where the file is. You know its owner, group and size.',
  },
  commands: ['find', 'ls', 'id', 'cat', 'grep'],
  concepts: [
    'Every file has an owner and a group, shown by `ls -l`. `find` can test them without opening the file.',
    'A search from `/` meets directories you may not enter. Each refusal is printed on standard error (stream 2).',
    'Standard output (1) and standard error (2) are separate streams. `2>/dev/null` throws away only the second.',
  ],
  docs: [
    { label: 'man find', why: 'tests -user, -group and -size' },
    { label: 'man bash', why: 'section REDIRECTION' },
    { label: 'man id', why: 'what your own user and groups are' },
  ],
  hints: [
    'You know three properties and not the location. Which tool can check properties for every file?',
    '`find` can start at `/` and test owner, group and size. The long list of complaints is standard error, which can be redirected elsewhere.',
    'find / -user rung07 -group rung06 -size 33c 2>/dev/null',
  ],
  solution: {
    commands: ['find / -user rung07 -group rung06 -size 33c 2>/dev/null', 'cat <the path it prints>'],
    text: 'Run the `find` command. Without `2>/dev/null` the result is hidden between permission errors. Print the file it names.',
  },
  debrief: {
    why:
      '`find /` visits every directory you are allowed to enter. For each file it checks owner, group and size. Directories you may not enter produce "Permission denied" on stderr; those messages are not part of the answer.',
    breakdown: [
      { part: 'find /', meaning: 'start at the root of the file system and walk everything below it.' },
      { part: '-user rung07 -group rung06', meaning: 'the owner must be `rung07` and the group `rung06`. Both tests must be true.' },
      { part: '-size 33c', meaning: '33 bytes. A 32-character code plus a newline is 33 bytes.' },
      { part: '2>/dev/null', meaning: 'file descriptor 2 is standard error. `/dev/null` discards whatever is written to it. Standard output, where matches are printed, is untouched.' },
      { part: 'ls -l', meaning: 'shows owner and group of a file in the third and fourth columns.' },
    ],
    mistakes: [
      { attempt: 'find / -user rung07 -group rung06 -size 33c', error: 'Permission denied',
        meaning: 'The match is in the output, mixed with many messages about directories you may not enter. Add `2>/dev/null` to hide only the messages.' },
      { attempt: 'find / -user rung07 -group rung06 -size 33c > /dev/null', error: 'Permission denied',
        meaning: 'This discards standard output (the matches) and leaves the errors: the wrong stream. `>` alone means `1>`.' },
      { attempt: 'find / -name rung07', error: '(not the file you want)', verify: 'skip',
        meaning: 'The file name is unknown. Search by the properties you were given.' },
    ],
    alternatives: [
      'find / -size 33c -user rung07 2>/dev/null, then check the group with `ls -l`: fewer tests, one manual check.',
      'find / -type f -user rung07 -group rung06 -size 33c 2>/dev/null: adding `-type f` also works. Test order does not change the result.',
      'find / -user rung07 -group rung06 -size 33c -exec cat {} + 2>/dev/null: print the file directly.',
    ],
    realWorld:
      'Finding files by owner, group or permission is routine in administration and incident response, for example files left behind by a departed user.',
    defensive:
      'Files owned by one account but readable by another group show how access is shared. Reviewing owners and groups is a basic access review.',
    question:
      'In your own words: what is the difference between `2>/dev/null` and `>/dev/null`, and which one did you need?',
  },
};
