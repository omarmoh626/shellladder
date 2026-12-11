export default {
  id: 'L33',
  number: 33,
  kind: 'ending',
  official: '33 → 34',
  title: 'The end of the official chain',
  objective:
    'You have reached the last official level. The official page that follows says that level 34 does not exist. ShellLadder keeps that ending as it is. This is not a puzzle: read the note in your home directory, which carries a local completion code, and submit that code to record that you finished the official chain.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung33',
    start: '/home/rung33',
    note: 'There is no hidden step. The code in the note is a local completion marker made for your copy of ShellLadder. It opens nothing on any real server.',
  },
  commands: ['ls', 'cat'],
  concepts: [
    'The official chain ends at level 33. There is no official level 34, and ShellLadder does not pretend there is one.',
    'ShellLadder\'s own capstone and the extension missions (E01 to E12) are original work. They are labelled that way and are separate from the official levels.',
  ],
  docs: [
    { label: 'man ls', why: 'listing files in your home directory' },
  ],
  hints: [
    'List your home directory.',
    'There is one file in it: `ENDING.txt`.',
    'Run `cat ENDING.txt` and copy the code from the line that starts with "Local completion code".',
  ],
  solution: {
    commands: ['ls', 'cat ENDING.txt'],
    text: 'Read `ENDING.txt` in your home directory and submit the local completion code from it.',
  },
  debrief: {
    why:
      'There is nothing left to break. The official page says level 34 does not exist yet, and this level only records that you got here. One solved level is a start, not mastery: skills stay with you when you use them again, in different situations.',
    breakdown: [
      { part: 'ls', meaning: 'lists the one file in your home directory.' },
      { part: 'cat ENDING.txt', meaning: 'prints the note, including the local completion code.' },
    ],
    mistakes: [
      { attempt: 'cat README', error: 'No such file or directory',
        meaning: 'The note in this level is called `ENDING.txt`. `ls` shows the exact name.' },
    ],
    alternatives: [
      'less ENDING.txt or head ENDING.txt show the same file.',
    ],
    realWorld:
      'Training games end. Real systems do not: the practical next step is to use these tools on your own systems and to practise the topics that felt weakest.',
    defensive:
      'Review the lessons that applied directly to defending systems: least privilege, setuid risk, secrets in history, logged-in shells and cron scripts.',
    question:
      'In your own words: which three levels gave you the most trouble, and what would you practise to be quicker at them next time?',
  },
};
