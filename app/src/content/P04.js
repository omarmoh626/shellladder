export default {
  id: 'P04',
  number: 104,
  kind: 'practice',
  label: 'Practice P04',
  title: 'Unpack an archive in a scratch folder',
  objective:
    '`~/bundle.dat` is an archive with an unhelpful name. Find out what it really is, unpack it in a temporary folder (not in your home), and find the one line that holds the confirmation code. Submit the code.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'prac04',
    start: '/home/prac04',
    note: 'Optional practice. It prepares you for the levels that unpack data several times over.',
  },
  commands: ['file', 'mktemp', 'tar', 'gzip', 'grep', 'cd'],
  concepts: [
    'A file name is only a label. `file` looks at the content and tells you what kind of data it is.',
    'A compressed tar archive is two things: tar bundles files together, gzip compresses the bundle.',
    '`mktemp -d` creates a new empty directory with an unpredictable name that you can throw away afterwards.',
    'Unpack archives somewhere separate. An archive can hold many files, and you may not want them mixed with your own.',
  ],
  docs: [
    { label: 'man file', why: 'how the type is detected' },
    { label: 'man tar', why: 'create, list, extract; the -C option' },
    { label: 'man mktemp', why: 'safe temporary directories' },
    { label: 'man grep', why: 'searching many files for a word' },
  ],
  hints: [
    'Ask `file` what `bundle.dat` really is before you try to open it.',
    'Make a scratch folder with `mktemp -d`, then extract with `tar -C` so that nothing lands in your home.',
    'After extracting, search every file for the word "code" with a recursive grep.',
  ],
  solution: {
    commands: ['file bundle.dat', 'd=$(mktemp -d)', 'tar -xzf bundle.dat -C "$d"', 'grep -r "confirmation code" "$d"'],
    text: '`file` says gzip. Extract it into a new temporary folder and search the extracted files for the line that starts with "confirmation code".',
  },
  debrief: {
    why:
      '`file` reports gzip data, and inside the gzip data is a tar archive. `tar -xzf` undoes both in one step (`z` for gzip, `x` extract, `f` file name). `-C` tells tar which directory to extract into. `grep -r` walks all extracted files.',
    breakdown: [
      { part: 'file bundle.dat', meaning: 'identifies the format from the first bytes, ignoring the name.' },
      { part: 'd=$(mktemp -d)', meaning: 'creates a new temporary directory and keeps its path in the variable `d`.' },
      { part: 'tar -xzf bundle.dat -C "$d"', meaning: 'extract (`x`), through gzip (`z`), from the file (`f`), into directory `$d` (`-C`).' },
      { part: 'grep -r "confirmation code" "$d"', meaning: 'search every file below the directory.' },
    ],
    mistakes: [
      { attempt: 'gunzip bundle.dat', error: 'gzip: bundle.dat: unknown suffix -- ignored',
        meaning: '`gunzip` expects a name ending in `.gz` and refuses an unknown suffix. `gunzip -c < bundle.dat` or `zcat bundle.dat` work on the content anyway.' },
      { attempt: 'tar -tf nothere.tar', error: 'tar: nothere.tar: Cannot open: No such file or directory',
        meaning: 'tar could not find the file. It also ends with "Error is not recoverable: exiting now".' },
    ],
    alternatives: [
      'zcat bundle.dat | tar -tf -: list the archive without extracting anything.',
      'tar -xf bundle.dat -C "$d": modern tar detects the compression itself.',
      'zcat bundle.dat | grep -a "confirmation code": search the decompressed bytes directly (it is one tar stream).',
    ],
    realWorld: 'Backups, logs and downloads arrive as archives. Listing before extracting tells you whether the archive will spill files all over the current directory.',
    defensive: 'Archives from outside can contain odd paths. List them with `tar -tf` first and extract into a scratch folder you can delete.',
    question: 'What would have happened if you had extracted into your home directory instead of a scratch folder?',
  },
};
