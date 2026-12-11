export default {
  id: 'L10',
  number: 10,
  kind: 'official',
  official: '10 → 11',
  title: 'Base64',
  objective:
    'The access code for level 11 is in the file `data.txt`, which contains base64-encoded data. Decode it and submit the code.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung10',
    start: '/home/rung10',
    note: 'Base64 is an encoding, not encryption. Anyone can reverse it.',
  },
  commands: ['cat', 'base64', 'file', 'wc'],
  concepts: [
    'Base64 represents any bytes using 64 safe characters: A–Z, a–z, 0–9, `+` and `/`, with `=` as padding at the end.',
    'Encoding changes the form of data so it survives channels that only carry text (email, JSON, URLs). It adds no secrecy.',
    'The same tool both encodes and decodes. A flag chooses the direction.',
  ],
  docs: [
    { label: 'man base64', why: 'the -d (decode) option and the line-wrapping behaviour' },
    { label: 'Base64 on Wikipedia', why: 'the alphabet and the padding rule' },
  ],
  hints: [
    'Look at the file first. Does it look like words, or like a long run of letters and digits?',
    '`base64` encodes by default. One option turns it around. `man base64` lists it.',
    'base64 -d data.txt',
  ],
  solution: {
    commands: ['base64 -d data.txt'],
    text: 'Run `base64 -d data.txt`. The decoded text contains the code.',
  },
  debrief: {
    why:
      'Base64 turns every 3 bytes into 4 printable characters. `base64 -d` (long form `--decode`) reverses that. The file ends with the padding character `=` only when the byte count is not a multiple of 3.',
    breakdown: [
      { part: 'base64 -d data.txt', meaning: 'reads the file, treats it as base64 and writes the original bytes to the screen.' },
      { part: 'base64 data.txt', meaning: 'without `-d` the tool encodes: it would encode the base64 text a second time.' },
      { part: 'cat data.txt | base64 -d', meaning: 'the same result with a pipe. The file name form is shorter and avoids an extra process.' },
      { part: 'base64 -w 0', meaning: 'when encoding, `-w 0` turns off the line wrapping at 76 columns.' },
    ],
    mistakes: [
      { attempt: 'base64 data.txt', error: '(no error, but the output is longer and unreadable)', verify: 'skip',
        meaning: 'You encoded the text again instead of decoding it. Add `-d`.' },
      { attempt: 'base64 -d data.txt extra.txt', error: 'extra operand',
        meaning: '`base64` takes one input file. A second name is rejected.' },
      { attempt: 'decode data.txt', error: 'decode: command not found',
        meaning: 'There is no command called `decode`. The tool is `base64` with the `-d` option.' },
    ],
    alternatives: [
      "openssl base64 -d -in data.txt: the same decoding through OpenSSL.",
      "python3 -m base64 -d data.txt: Python's standard library has a base64 command-line mode.",
      'tr -d "\\n" < data.txt | base64 -d: remove the line breaks first, which helps if a copy has odd wrapping.',
    ],
    realWorld:
      'Base64 appears in email attachments, JSON web tokens, HTTP basic authentication headers and certificates (PEM files).',
    defensive:
      'A password sent as `Authorization: Basic ...` is only base64. Anyone who sees the request can decode it, so it must travel over TLS.',
    question:
      'In your own words: why is base64 not a way to protect a secret?',
  },
};
