export default {
  id: 'L08',
  number: 8,
  kind: 'official',
  official: '8 → 9',
  title: 'The line that occurs once',
  objective:
    'The access code for level 9 is in the file `data.txt`. It is the only line of text that occurs exactly once. Find it and submit the code.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung08',
    start: '/home/rung08',
    note: 'Every other line appears several times, but identical lines are not next to each other.',
  },
  commands: ['sort', 'uniq', 'wc', 'grep', 'cat', 'head'],
  concepts: [
    '`uniq` compares each line only with the line directly before it. It cannot see repeats that are far apart.',
    '`sort` puts equal lines next to each other, so `uniq` can work on its output.',
    'Commands in a pipeline start together and pass data along as it is produced.',
  ],
  docs: [
    { label: 'man sort', why: 'how lines are ordered and which options exist' },
    { label: 'man uniq', why: 'options -c (count), -d (duplicates), -u (unique)' },
    { label: 'man bash', why: 'section Pipelines' },
  ],
  hints: [
    'Which tools put equal lines together? Which tools filter repeated lines?',
    '`uniq` can show only lines that appear once, but it compares neighbours only. Check what must happen to the data first.',
    'sort data.txt | uniq -u',
  ],
  solution: {
    commands: ['sort data.txt | uniq -u'],
    text: 'Sort the file so equal lines become neighbours, then keep only the lines that have no equal neighbour.',
  },
  debrief: {
    why:
      '`uniq` only recognises a repeat if the equal lines are adjacent. `sort` makes them adjacent. `uniq -u` then prints only the lines that occur once.',
    breakdown: [
      { part: 'sort data.txt', meaning: 'writes the lines of the file in sorted order. Equal lines end up next to each other.' },
      { part: '|', meaning: 'connects the standard output of `sort` to the standard input of `uniq`.' },
      { part: 'uniq -u', meaning: 'prints only lines that are not repeated (unique).' },
      { part: 'uniq -c', meaning: 'prefixes each distinct line with how many times it occurred. `sort data.txt | uniq -c | sort -n | head -n 1` shows the least frequent line.' },
    ],
    mistakes: [
      { attempt: 'uniq -u data.txt | wc -l', error: '(a very large number, not 1)', verify: 'skip',
        meaning: 'Equal lines are far apart, so `uniq` sees almost every line as different from its neighbour. Sort first.' },
      { attempt: 'sort data.txt | uniq', error: '(prints one copy of every line)', verify: 'skip',
        meaning: 'Without an option, `uniq` collapses repeats and prints each distinct line once, which includes the repeated ones.' },
      { attempt: 'sort data.txt > data.txt', error: '(the file is emptied)', verify: 'skip',
        meaning: 'The shell truncates the output file before `sort` reads it. Never read and write the same file in one redirection. This is why the level asks you to use a pipeline.' },
    ],
    alternatives: [
      'sort data.txt | uniq -c | sort -n | head -n 1: count each line, order by count, show the lowest.',
      "sort data.txt | uniq -c | grep -E '^ *1 ': keep only lines whose count is 1.",
      "awk '{c[$0]++} END {for (l in c) if (c[l]==1) print l}' data.txt: count in one pass, no sorting needed.",
    ],
    realWorld:
      'Counting how often each value appears is a common way to spot the odd one out in logs, for example one IP address that appears once among thousands.',
    defensive:
      'Rare events can matter more than common ones in logs. A single unusual login among thousands of normal ones is easy to miss by eye.',
    question:
      'In your own words: why does `uniq` need sorted input, and what would you lose if the file were too large to sort?',
  },
};
