export default {
  id: 'P01',
  number: 101,
  kind: 'practice',
  label: 'Practice P01',
  title: 'Find the right options in the manual',
  objective:
    '`~/inventory.csv` lists stock: `id,item,qty,code`. Find the row with the largest `qty` and submit the code in its last column. The file is not sorted by quantity.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'prac01',
    start: '/home/prac01',
    note: 'Optional practice. It prepares you for the early levels, where you have to find the right option yourself.',
  },
  commands: ['sort', 'head', 'tail', 'cut', 'man', 'apropos'],
  concepts: [
    'Manuals are meant to be searched, not memorised. `man sort` then `/` and a word finds the part you need.',
    '`sort` compares whole lines as text unless you tell it which column and which kind of order to use.',
    'Text order and number order differ: as text, 9 comes after 100. A numeric option changes that.',
  ],
  docs: [
    { label: 'man sort', why: 'options for the field separator, the key, numeric order and reverse order' },
    { label: 'man cut', why: 'picking one field out of each line' },
    { label: 'man apropos', why: 'searching manual page descriptions when you do not know the command name' },
  ],
  hints: [
    'You want the line with the biggest number in column 3. Which tool puts lines in order?',
    'In `man sort`, look for the options that set the field separator, choose the sort key, ask for numeric order and reverse the order.',
    'Combine them: sort with a comma separator, key 3, numeric, reversed; keep the first line; then cut the last field.',
  ],
  solution: {
    commands: ['sort -t, -k3,3 -nr inventory.csv | head -1 | cut -d, -f4'],
    text: 'Sort numerically on column 3 from the largest down (`-t,` field separator, `-k3,3` key, `-n` numeric, `-r` reverse), keep the first line and cut its fourth field.',
  },
  debrief: {
    why:
      'By default `sort` orders whole lines as text. `-t,` makes the comma the separator, `-k3,3` restricts the key to field 3 (from field 3 to field 3), `-n` compares the key as a number and `-r` reverses so the largest comes first. `head -1` keeps one line and `cut -d, -f4` takes the fourth field.',
    breakdown: [
      { part: '-t,', meaning: 'the field separator is a comma instead of the change from blank to non-blank.' },
      { part: '-k3,3', meaning: 'sort on field 3 only. A key like `-k3` alone would run to the end of the line.' },
      { part: '-n', meaning: 'compare numerically, so 100 is larger than 9.' },
      { part: '-r', meaning: 'reverse, so the largest value comes first.' },
      { part: 'head -1', meaning: 'keep only the first line.' },
      { part: 'cut -d, -f4', meaning: 'print field 4, using a comma as the delimiter.' },
    ],
    mistakes: [
      { attempt: 'man sorting', error: 'No manual entry for sorting',
        meaning: 'Manual pages are named after commands. To search by topic use `man -k sort` or `apropos sort`, then open the page that fits.' },
      { attempt: 'sort -n inventory.csv | tail -1 | cut -d, -f4', verify: 'skip',
        meaning: 'This sorts by the start of each line, which is the id, not the quantity, so it returns the row with the highest id. Look at the line you get: its qty is not the largest.' },
    ],
    alternatives: [
      'sort -t, -k3,3 -n inventory.csv | tail -1 | cut -d, -f4: sort upward and take the last line.',
      'awk -F, \'NR>1 && $3>m {m=$3; c=$4} END {print c}\' inventory.csv: one pass, no sorting.',
    ],
    realWorld: 'Finding the largest or most frequent item in a table or a log is a daily job. Knowing how to look the options up beats remembering them.',
    defensive: 'When you pipe data between tools, check the middle of the pipeline, not only the end. A wrong sort key can look right for a long time.',
    question: 'What would `sort -n` have done differently if the quantity were in the first column?',
  },
};
