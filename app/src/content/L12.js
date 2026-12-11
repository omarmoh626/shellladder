export default {
  id: 'L12',
  number: 12,
  kind: 'official',
  official: '12 → 13',
  title: 'Unpacking layers',
  objective:
    'The access code for level 13 is in `data.txt`, which is a hexdump of a file that was compressed many times, in different formats. Rebuild the original file, unpack every layer and submit the code.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung12',
    start: '/home/rung12',
    note: 'Work in a private temporary directory: `mktemp -d` creates one under /tmp and prints its name. Copy the file there before you change anything.',
  },
  commands: ['xxd', 'file', 'gzip', 'bzip2', 'tar', 'mktemp', 'cp', 'mv', 'cat'],
  concepts: [
    'A hexdump writes each byte as two hexadecimal digits so that binary data can be shown and stored as text. `xxd -r` turns it back into the original bytes.',
    'A file name says little. `file` reads the first bytes (the "magic number") and tells you the real format: gzip, bzip2, tar and so on.',
    'Archives and compressors are different: `tar` bundles files, `gzip` and `bzip2` compress one stream. They can be stacked in any order.',
    '`gzip` refuses to decompress a file whose name does not end in a suffix it knows, such as `.gz`. Rename the file or read from standard input.',
  ],
  docs: [
    { label: 'man xxd', why: 'the -r (reverse) option' },
    { label: 'man file', why: 'how the format is detected' },
    { label: 'man gzip / man bzip2 / man tar', why: 'decompressing and extracting; the -d, -x and -f options' },
    { label: 'man mktemp', why: 'creating a directory with a name nobody can guess' },
  ],
  hints: [
    'First make a directory of your own under /tmp and copy `data.txt` into it. Then work out what `data.txt` really is: it is text that describes bytes.',
    '`xxd -r data.txt > data` rebuilds the bytes. After that, repeat: run `file data`, see the format, undo exactly that layer, and look again. Rename with `mv` when `gzip` or `bzip2` insists on a suffix.',
    'The loop is: file → decompress or extract (gzip -d, bzip2 -d, tar -xf) → file again, until `file` says ASCII text. A shell loop can do it too: see the alternatives after you finish.',
  ],
  solution: {
    commands: [
      'cd "$(mktemp -d)"',
      'xxd -r ~/data.txt > f',
      'file f           # name the layer, then undo it, for example:',
      'mv f f.gz && gzip -d f.gz',
      '# repeat file / undo until the text appears; then:  cat f',
    ],
    text: 'Create a work directory, rebuild the binary with `xxd -r`, then peel one layer at a time. After each step, `file` tells you which tool to use next. The innermost file is plain text with the code.',
  },
  debrief: {
    why:
      'The data is a stack: hex text → some bytes → compressed or archived data → … → text. Each layer needs its own tool, and `file` is how you know which. Working in a throw-away directory keeps your home clean and shows good habits for shared servers.',
    breakdown: [
      { part: 'mktemp -d', meaning: 'creates a new directory with a random name under /tmp and prints it. Other users cannot guess it.' },
      { part: 'xxd -r data.txt > f', meaning: 'reverses the hexdump and writes the original bytes into the file `f`.' },
      { part: 'file f', meaning: 'prints the detected format, for example `gzip compressed data`, `bzip2 compressed data` or `POSIX tar archive`.' },
      { part: 'mv f f.gz; gzip -d f.gz', meaning: 'gives the file a suffix that `gzip` accepts, then decompresses it. The result is named `f`.' },
      { part: 'bzip2 -d f.bz2', meaning: 'the same idea for bzip2.' },
      { part: 'tar -xf f', meaning: 'extracts the archive. The member keeps the name stored in the archive, such as `data5.bin`.' },
      { part: 'zcat / bzcat', meaning: 'decompress to standard output, so no renaming is needed: `zcat f > g`.' },
    ],
    mistakes: [
      { attempt: 'xxd data.txt', error: '(a dump of the dump)', verify: 'skip',
        meaning: 'Without `-r` the tool writes a hexdump. You dumped a text file that already was a dump.' },
      { attempt: 'cp data.txt f; gzip -d f', error: 'unknown suffix',
        meaning: '`gzip` refuses to guess the output name when the file has no known suffix. Rename it (`mv f f.gz`) or use `zcat f`.' },
      { attempt: 'cd /tmp/nothere', error: 'No such file or directory',
        meaning: 'Typing a directory name from memory is how this goes wrong. Use `cd "$(mktemp -d)"` so the shell supplies the name.' },
    ],
    alternatives: [
      'xxd -r data.txt | zcat | bzcat | ...: a pipeline decompresses without writing files, but you need to know the order of layers (use `file -` on each stage to look).',
      'tar -xOf f: extract the archive member to standard output instead of to a file.',
      "A loop that asks `file` each time: while :; do case \"$(file -b f)\" in gzip*) zcat f > g;; bzip2*) bzcat f > g;; POSIX\\ tar*) tar -xOf f > g;; *) break;; esac; mv g f; done; cat f",
    ],
    realWorld:
      'Nested archives are common in malware samples and in downloads from unknown sources. `file` is the safe first look before extracting anything.',
    defensive:
      'Automated scanners that only look at the outer layer can miss what is inside. Unpacking to a temporary, restricted directory is standard practice, and so is never trusting a file name.',
    question:
      'In your own words: why is `file` more reliable than looking at the name of the file?',
  },
};
