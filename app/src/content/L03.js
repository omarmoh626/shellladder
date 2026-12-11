export default {
  id: 'L03',
  number: 3,
  kind: 'official',
  official: '3 → 4',
  title: 'A hidden file',
  objective:
    'The access code for level 4 is stored in a hidden file in the `inhere` directory. Find it, read it and submit the code.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung03',
    start: '/home/rung03',
    note: 'Nothing is protected here. The file is simply not shown by default.',
  },
  commands: ['ls', 'cd', 'cat', 'file', 'find'],
  concepts: [
    'A name that starts with a dot is left out of normal directory listings. This is a display convention, not a permission.',
    'The shell does not match dot names with `*` unless the pattern itself starts with a dot.',
    'Permission bits decide who can read a file. A hidden name does not change them.',
  ],
  docs: [
    { label: 'man ls', why: 'options -a and -A, and what -l shows' },
    { label: 'man bash', why: 'section Pathname Expansion' },
    { label: 'man find', why: 'listing files without caring about dots' },
  ],
  hints: [
    'A directory can hold more than a plain listing shows.',
    '`ls` has an option that includes names starting with a dot. Use it inside the `inhere` directory.',
    'cd inhere, run `ls -la`, then cat the name that starts with a dot.',
  ],
  solution: {
    commands: ['cd inhere', 'ls -la', 'cat .unlisted'],
    text: 'Go into `inhere`. `ls` alone shows nothing; `ls -a` shows a file whose name starts with a dot. `cat` it.',
  },
  debrief: {
    why:
      '`ls` skips names that begin with a dot unless you ask for them. The file is an ordinary file with ordinary permissions; only the listing hides it. `ls -a` includes every name; `ls -A` includes every name except `.` and `..`.',
    breakdown: [
      { part: 'cd inhere', meaning: 'changes the current directory to `inhere`, a relative path from where you are.' },
      { part: 'ls -a', meaning: 'lists all entries, including `.` (this directory) and `..` (the parent) and dot files.' },
      { part: 'ls -A', meaning: 'like `-a`, but leaves out `.` and `..`.' },
      { part: 'ls -l', meaning: 'long format: permissions, owner, group, size, time and name. `-la` combines the two.' },
      { part: 'cat .unlisted', meaning: 'prints the file. A name that starts with a dot is still just a name.' },
    ],
    mistakes: [
      { attempt: 'ls inhere', error: '(no output at all)', verify: 'silent',
        meaning: 'Not an error. The directory is not empty, but its only entry begins with a dot, so plain `ls` leaves it out.' },
      { attempt: 'cat inhere/*', error: "cat: 'inhere/*': No such file or directory",
        meaning: 'The pattern `*` does not match names that start with a dot. When nothing matches, bash leaves the pattern unchanged and `cat` reports it as a missing file.' },
      { attempt: 'cat inhere', error: 'cat: inhere: Is a directory',
        meaning: '`cat` reads files. A directory is not a file you can print.' },
    ],
    alternatives: [
      'ls -A inhere: list without cd.',
      'find inhere -type f: `find` does not hide dot names.',
      'cat inhere/.unlisted: use the path from where you are.',
      'cat inhere/.*: the pattern also matches `.` and `..`, so `cat` prints the file and also complains that those two are directories.',
    ],
    realWorld:
      'Configuration files in your home directory (`.bashrc`, `.ssh`) are hidden the same way, only to keep listings tidy.',
    defensive:
      'A hidden name is not access control. Anyone who can list the directory can list it with `-a`. Secrets need permissions, not unusual names.',
    question:
      'In your own words: what is the difference between a file being hidden and a file being protected?',
  },
};
