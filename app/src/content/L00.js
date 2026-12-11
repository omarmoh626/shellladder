// L00 content: original wording. Hints and the solution are served only on explicit request.
export default {
  id: 'L00',
  number: 0,
  kind: 'official',
  official: '0 → 1',
  title: 'The first file',
  objective:
    'The access code for level 1 is stored in a file in your home directory. Find it, read it, and submit the code.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung00',
    start: '/home/rung00',
    note: 'The browser opens this shell for you. Real remote login (SSH) comes back as its own task later in the game.',
  },
  commands: ['pwd', 'ls', 'cd', 'cat', 'file', 'du', 'find'],
  concepts: [
    'Every shell has a current working directory. A new login shell starts in your home directory.',
    'A pathname can be relative (resolved from where you are) or absolute (starts at /).',
    'A file is readable only if its permission bits allow your user or one of your groups to read it.',
  ],
  docs: [
    { label: 'man ls', why: 'what the listing columns mean' },
    { label: 'man cat', why: 'what cat does with its arguments' },
    { label: 'help cd', why: 'shell built-ins have help, not man pages' },
    { label: 'man man', why: 'how to move around in a man page (q quits, / searches)' },
  ],
  hints: [
    'A fresh shell starts in your home directory. Look at what is there before you try to open anything.',
    'One small command lists the names in a directory and another prints a file. `man ls` and `man cat` explain them. Names are case-sensitive.',
    'Run `ls` and read the name of the file it shows. Then give that name to `cat`.',
  ],
  solution: {
    commands: ['ls', 'cat readme'],
    text: 'Run `ls`. It shows one file, `readme`. Run `cat readme`. The 32-character code on the page is the answer.',
  },
  debrief: {
    why:
      'The shell starts in your home directory. `ls` lists the entries there. `cat readme` prints the file because you are in group rung00, and the file allows group read (mode 0640, group rung00).',
    breakdown: [
      { part: 'pwd', meaning: 'prints the current working directory. You start in /home/rung00.' },
      { part: 'ls', meaning: 'lists names in the current directory. `-l` adds permissions, owner, group, size and time. `-a` also shows names that start with a dot.' },
      { part: 'cat readme', meaning: 'The shell splits the line into the command `cat` and one argument, `readme`. `cat` opens that file and writes its bytes to standard output, which is your terminal.' },
      { part: 'readme (a relative path)', meaning: 'It has no slash, so it is looked up in the current directory. `/home/rung00/readme` and `~/readme` name the same file. The shell turns `~` into your home directory before `cat` runs.' },
      { part: 'ls -l readme', meaning: 'shows `-rw-r-----`, owner rung01, group rung00. The group class has read, which is why you can read it.' },
    ],
    mistakes: [
      { attempt: 'cat Readme', error: 'cat: Readme: No such file or directory', meaning: 'File names are case-sensitive. `Readme` and `readme` are different names.' },
      { attempt: 'readme', error: 'readme: command not found', meaning: 'The first word of a command line is the program to run. The shell searched your PATH for a program named readme and found none. A file is not a command unless it is executable and found on PATH.' },
      { attempt: 'cd readme', error: 'bash: cd: readme: Not a directory', meaning: '`cd` changes directory. `readme` is a regular file.' },
      { attempt: 'cat /readme', error: 'cat: /readme: No such file or directory', meaning: 'A leading slash means the top of the filesystem, not your home directory.' },
    ],
    alternatives: [
      'less readme: a pager. Press q to quit.',
      'head readme or tail readme: print the start or end of a file.',
      'cat ~/readme or cat /home/rung00/readme: same file, different path spelling.',
      'cat < readme: the shell opens the file and gives it to cat on standard input.',
    ],
    realWorld:
      'Whether you can read a file depends on your user, your groups, and the file mode and ownership. That rule is the base of most access control on Linux.',
    defensive:
      'This is a toy: a code kept in a plain file that a group can read. Real systems limit who is in that group and avoid keeping secrets in readable files where possible.',
    question:
      'In your own words: in `cat readme`, how does the shell decide which word is the program and which word is a file name?',
  },
};
