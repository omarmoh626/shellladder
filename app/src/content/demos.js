// "Pipelines, stage by stage" for the practice area (P00). The commands and their real output come from the lab: they are
// run for real on the sample files each time the practice area is set up (lab/agent/levels/m100.py, DEMOS). This file only
// holds the wording: one question per pipeline and one explanation per stage. The stage count must match the lab's.
export default [
  {
    id: 'top-clients',
    question: 'Which addresses asked most often?',
    stages: [
      'Takes the first space-separated column of every line of the log: the address that made the request. One line in, one address out.',
      'Puts equal addresses next to each other. `uniq` only compares neighbouring lines, so it needs sorted input.',
      'Collapses each run of equal lines into one and puts the size of the run in front (`-c`).',
      'Orders by that count: `-n` compares numbers, not text, and `-r` puts the largest first.',
      'Keeps only the first three lines of what it receives.',
    ],
  },
  {
    id: 'status-counts',
    question: 'Which status codes appear, and how many of each?',
    stages: [
      'Splits each line at the double quote character and keeps the third piece: what follows the request, which is the status code and the size.',
      'Splits that piece at spaces. It starts with a space, so the first field is empty and the second is the status code.',
      'Groups equal status codes next to each other.',
      'Collapses each group of equal lines into one line and puts the number of lines in the group in front (`-c`).',
    ],
  },
  {
    id: 'people-per-department',
    question: 'How many people work in each department?',
    stages: [
      'Prints the file from its second line on (`-n +2`), which skips the header line `name,department,role,ext`.',
      'Splits each line at commas and keeps the second field: the department.',
      'Groups equal departments next to each other.',
      'Collapses each group of equal lines into one line and puts the number of lines in the group in front (`-c`).',
      'Orders the counts from the largest to the smallest.',
    ],
  },
  {
    id: 'repeated-lines',
    question: 'Which line of the notes appears more than once?',
    stages: [
      'Sorts the lines, so that equal lines end up next to each other.',
      'Prints one copy of each line that occurs more than once (`-d`) and nothing else.',
    ],
  },
  {
    id: 'largest-numbers',
    question: 'What are the three largest numbers?',
    stages: [
      'Sorts as numbers (`-n`), smallest first. Without `-n` the text "100" would sort before "9".',
      'Keeps the last three lines: the three largest.',
    ],
  },
  {
    id: 'archive-peek',
    question: 'How many entries does the archive hold?',
    stages: [
      'Lists the names inside the compressed archive (`t` list, `z` gzip, `f` file) without unpacking anything.',
      'Counts the lines it receives: one per entry.',
    ],
  },
];
