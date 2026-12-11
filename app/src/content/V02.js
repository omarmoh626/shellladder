export default {
  id: 'V02',
  number: 202,
  kind: 'variation',
  label: 'Variation V02',
  title: 'Unwrapping layers (new data)',
  unlock: { after: 'L12', note: 'Opens when you finish Level 12.' },
  objective:
    'The same skill as the encoding and archive levels, with a different wrapping each time. `~/parcel.txt` is text that hides a message wrapped in three layers. Unwrap it, checking what each result is before choosing the next tool, and submit the confirmation code in the innermost text.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'var02',
    start: '/home/var02',
    note: 'Optional. Each time you ask for new data the order of the layers changes, so a memorised recipe will not work.',
  },
  commands: ['file', 'base64', 'gzip', 'bzip2', 'xz', 'tar', 'mktemp'],
  concepts: [
    'Look at the result of each step with `file` before you decide what to do next. The name tells you nothing; the content does.',
    'Base64 is an encoding, not encryption: it turns bytes into printable text and is undone with `base64 -d`.',
    'gzip, bzip2 and xz compress one stream; tar bundles files. `tar -xOf` prints members to standard output.',
    'Work in a scratch directory so the intermediate files do not mix with your own.',
  ],
  docs: [
    { label: 'man file', why: 'what the type names mean' },
    { label: 'man base64', why: 'decode with -d' },
    { label: 'man tar', why: 'extract and list' },
    { label: 'man xz', why: 'xz and unxz, xzcat' },
  ],
  hints: [
    'Start by asking what kind of text `parcel.txt` is. Base64 looks like a block of letters, digits, `+` and `/`.',
    'Decode it, then run `file` on the result and use the matching tool. Repeat until you see plain text.',
    'Make a scratch directory with `mktemp -d`; after each step run `file` on the new file. `zcat`, `bzcat`, `xzcat` and `tar -xOf` print without making files.',
  ],
  solution: {
    commands: ['d=$(mktemp -d); cd "$d"', 'base64 -d ~/parcel.txt > f1', 'file f1   # then the matching tool, again and again'],
    text: 'Decode the base64, then repeat: `file` the result, apply the matching decompressor or `tar -xOf`. The last step is plain text.',
  },
  debrief: {
    why:
      'Every layer announces itself to `file`: "gzip compressed data", "bzip2 compressed data", "XZ compressed data" or "POSIX tar archive". Checking at each step replaces guessing. The outer layer, base64, is only text, so you recognise it by its alphabet and by `base64 -d` succeeding.',
    breakdown: [
      { part: 'base64 -d', meaning: 'decodes base64 text back into bytes.' },
      { part: 'file f', meaning: 'names the type of f from its content.' },
      { part: 'zcat / bzcat / xzcat', meaning: 'decompress to standard output (gzip, bzip2, xz).' },
      { part: 'tar -xOf f', meaning: 'extract a member to standard output (`-O`), so no new file is created.' },
    ],
    mistakes: [
      { attempt: 'gunzip nothere.dat', error: 'gzip: nothere.dat.gz: No such file or directory',
        meaning: 'A missing file. When a tool complains about a name, check `ls` first.' },
      { attempt: 'echo hello | base64 -d', error: 'base64: invalid input',
        meaning: '`base64 -d` fails on text that is not valid base64; that tells you the layer is something else.' },
    ],
    alternatives: [
      'tar -xf f -C "$d": modern tar detects gzip, bzip2 and xz by itself.',
      'A loop that runs `file` and picks the tool is fine once you understand each step, but run the steps by hand first.',
    ],
    realWorld: 'Malware, data dumps and support bundles are often nested archives. Checking each layer before opening it keeps you in control of what you extract.',
    defensive: 'Unpack unknown archives in a scratch directory, list a tar before extracting it, and never run what you unpack.',
    question: 'What does `file` tell you that the file name does not, and why does that matter here?',
  },
};
