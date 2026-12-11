export default {
  id: 'L11',
  number: 11,
  kind: 'official',
  official: '11 → 12',
  title: 'Rotated letters',
  objective:
    'The access code for level 12 is in the file `data.txt`, where every letter (a–z and A–Z) has been rotated by 13 positions. Decode it and submit the code.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung11',
    start: '/home/rung11',
    note: 'ROT13 is a toy cipher. It protects nothing, but it teaches character mapping.',
  },
  commands: ['cat', 'tr', 'sed', 'man'],
  concepts: [
    'A substitution replaces each character by another according to a fixed rule. ROT13 replaces a letter by the one 13 places later in the alphabet, wrapping around.',
    'The alphabet has 26 letters, so applying ROT13 twice gives back the original. The same command encodes and decodes.',
    '`tr` translates characters from one set to another. It reads standard input only; it does not take file names.',
  ],
  docs: [
    { label: 'man tr', why: 'translating character sets and ranges' },
    { label: 'ROT13 on Wikipedia', why: 'the rule and why it is its own inverse' },
  ],
  hints: [
    'Write the alphabet on paper and shift it by 13. Which tool translates one set of characters into another?',
    '`tr SET1 SET2` replaces each character of SET1 with the character at the same position in SET2. Both letter cases need a range. `tr` reads standard input, so redirect the file in with `<`.',
    "tr 'A-Za-z' 'N-ZA-Mn-za-m' < data.txt",
  ],
  solution: {
    commands: ["tr 'A-Za-z' 'N-ZA-Mn-za-m' < data.txt"],
    text: "Run `tr 'A-Za-z' 'N-ZA-Mn-za-m' < data.txt`. The first set lists all letters; the second lists the same letters starting 13 later.",
  },
  debrief: {
    why:
      '`tr` pairs the characters of the first set with the characters of the second set, position by position. `A-Z` becomes `N-ZA-M` (N..Z, then wrap to A..M), and the same for lower case. Digits are not letters, so ROT13 leaves them unchanged.',
    breakdown: [
      { part: "'A-Za-z'", meaning: 'the characters to replace. Quotes stop the shell from treating the brackets or ranges as something else.' },
      { part: "'N-ZA-Mn-za-m'", meaning: 'the replacements, in the same order. A→N, B→O, … M→Z, N→A, … Z→M, and the same in lower case.' },
      { part: '< data.txt', meaning: 'the shell opens the file and feeds it to `tr` as standard input.' },
      { part: "tr 'a-z' 'n-za-m'", meaning: 'only the lower-case half. Upper-case letters stay rotated, so a code with mixed case comes out wrong.' },
    ],
    mistakes: [
      { attempt: "tr 'A-Za-z' 'N-ZA-Mn-za-m' data.txt", error: 'extra operand',
        meaning: '`tr` does not read files named on the command line. It only reads standard input, so use `< data.txt` or a pipe.' },
      { attempt: "tr A-Za-z N-ZA-Mn-za-m < nofile.txt", error: 'No such file or directory',
        meaning: 'The shell, not `tr`, opens the file for `<`. A missing file stops the command before `tr` runs.' },
      { attempt: 'rot13 data.txt', error: 'rot13: command not found',
        meaning: 'No program of that name is installed here. `tr` can do the job.' },
    ],
    alternatives: [
      "cat data.txt | tr 'A-Za-z' 'N-ZA-Mn-za-m': the same with a pipe.",
      "python3 -c \"import codecs,sys; print(codecs.decode(sys.stdin.read(), 'rot_13'), end='')\" < data.txt: Python has a built-in rot13 codec.",
      "sed 'y/ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz/NOPQRSTUVWXYZABCDEFGHIJKLMnopqrstuvwxyzabcdefghijklm/' data.txt: the `y` command of sed does the same translation.",
    ],
    realWorld:
      'ROT13 is used to hide spoilers and puzzle answers in forums. It has also been used in real malware to obscure strings, which is why analysts learn to spot it.',
    defensive:
      'Obfuscation is not encryption. If the only protection is a reversible rule that everyone knows, it is not protection.',
    question:
      'In your own words: why does running the same ROT13 command on the decoded text give you back the encoded text?',
  },
};
