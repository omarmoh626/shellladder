export default {
  id: 'L17',
  number: 17,
  kind: 'official',
  official: '17 → 18',
  title: 'What changed?',
  objective:
    'Your home directory has two files, `passwords.old` and `passwords.new`. The access code for level 18 is the only line that is different in `passwords.new`. Find it and submit the code.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung17',
    start: '/home/rung17',
    note: 'You arrived here with the key from the previous level. You are logged in as rung17 now.',
  },
  commands: ['ls', 'cat', 'diff', 'grep', 'sort', 'comm'],
  concepts: [
    'Two versions of a file can be compared line by line. A tool that does this is called a diff tool.',
    '`diff` prints only the differences. A line marked `<` comes from the first file, a line marked `>` from the second. A line like `42c42` means: line 42 of the first file was changed into line 42 of the second.',
    'The order of the arguments matters for what `<` and `>` mean.',
  ],
  docs: [
    { label: 'man diff', why: 'the normal output format and its line numbers' },
    { label: 'man comm', why: 'comparing two sorted files' },
  ],
  hints: [
    'Look at how many lines each file has (`wc -l`). Reading a hundred lines by eye is the wrong tool: is there a command that compares two files?',
    '`diff FILE1 FILE2` prints what differs. In its output, one marker belongs to the first file and one to the second. The code you want is in `passwords.new`.',
    'diff passwords.old passwords.new     (the line that starts with > is from passwords.new)',
  ],
  solution: {
    commands: ['diff passwords.old passwords.new'],
    text: 'Run `diff passwords.old passwords.new`. The line marked `>` (second file) is the new line, and it is the access code.',
  },
  debrief: {
    why:
      '`diff` compares two files and shows just the changed lines, so you do not have to read all of them. The arguments are ordered: the first file is the "before" (`<`), the second is the "after" (`>`).',
    breakdown: [
      { part: 'diff passwords.old passwords.new', meaning: 'prints something like `42c42`, then `< old line`, then `---`, then `> new line`. `c` means "changed".' },
      { part: 'diff passwords.new passwords.old', meaning: 'the same difference seen from the other side: now `<` is the new code and `>` is the old one. Read the marker, not the position.' },
      { part: 'diff ... | grep "^>"', meaning: 'keeps only the lines that belong to the second file.' },
      { part: 'wc -l', meaning: 'counts lines. Both files have the same number, which is why the difference is a changed line and not an added one.' },
    ],
    mistakes: [
      { attempt: 'diff passwords.old', error: "missing operand after 'passwords.old'",
        meaning: '`diff` needs two files to compare.' },
      { attempt: 'cat passwords.new', error: '(a hundred codes, one of which is right)', verify: 'skip',
        meaning: 'Every line looks like a valid code. Without comparing, you cannot know which one changed.' },
      { attempt: 'diff passwords.old passwords.nwe', error: 'No such file or directory',
        meaning: 'A typo in a file name. Use Tab completion so the shell finishes names for you.' },
    ],
    alternatives: [
      "grep -vxFf passwords.old passwords.new: print lines of the new file that are not a whole-line match of any line of the old file (-v invert, -x whole line, -F plain text, -f patterns from a file).",
      'comm -13 <(sort passwords.old) <(sort passwords.new): print lines only in the second file (comm needs sorted input).',
      "diff passwords.old passwords.new | grep '^>' | cut -c3-: only the new line, without the marker.",
    ],
    realWorld:
      '`diff` is the base of code review, patches and configuration audits. `git diff` shows changes the same way.',
    defensive:
      'Comparing a known-good copy of a file with the current one is a basic integrity check. The same idea is used by file-integrity monitoring tools.',
    question:
      'In your own words: what does the marker on each line of the output tell you, and what happens if you swap the two file names?',
  },
};
