export default {
  id: 'L27',
  number: 27,
  kind: 'official',
  official: '27 → 28',
  title: 'Clone a repository over SSH',
  objective:
    'A Git repository is kept on the lab server, in the account `git27`, at `/home/git27/repo`. Your terminal is the workbench, a neutral local client with `git` installed. Clone the repository over SSH, look through what you get, and find the access code of level 28. The password of the account `git27` is the code you earned in level 26: copy it from the box below. Submit the code of level 28.',
  context: {
    where: 'Terminal: workbench (the Git client)',
    host: 'lab',
    user: 'bench',
    start: '/home/bench',
    note: 'The address of the repository is `ssh://git27@localhost/home/git27/repo`. Work in a scratch directory, for example one made with `cd $(mktemp -d)`. The clone and the server are separate: the server side is not readable from here.',
  },
  earned: { label: 'Password for git27' },
  terminals: [{ role: 'target', label: 'Workbench: bench@lab (the Git client)' }],
  commands: ['git', 'ssh', 'ls', 'cat', 'cd'],
  concepts: [
    'A Git repository on a server is normally a bare repository: it holds the history, but no checked-out files. `git clone` copies the whole history and then checks out one branch into a work tree.',
    'Git can talk to a server through SSH. The URL form `ssh://USER@HOST/PATH` names the account, the machine and the path on that machine. The account\'s login shell for such use is often `git-shell`, which allows Git commands and nothing else.',
    'Commands that work on a clone (`git log`, `git status`, `git show`) run on your copy. Only `clone`, `fetch`, `pull` and `push` talk to the server.',
  ],
  docs: [
    { label: 'man git-clone', why: 'how a repository is copied and which URL forms exist' },
    { label: 'man git-shell', why: 'the restricted login shell of the git account' },
    { label: 'man gittutorial', why: 'a short tour of the everyday commands' },
  ],
  hints: [
    'The first connection asks whether you trust the server (the host key). Answer `yes`. Then it asks for the password of `git27`.',
    '`git clone ssh://git27@localhost/home/git27/repo` creates a folder named `repo`. Go in and look at the files that were checked out.',
    'Run `cat README.md` inside the clone.',
  ],
  solution: {
    commands: ['cd $(mktemp -d)', 'git clone ssh://git27@localhost/home/git27/repo', 'cd repo', 'cat README.md'],
    text: 'Clone with `git clone ssh://git27@localhost/home/git27/repo`, give the password of `git27`, then read the readme in the clone with `cat README.md`.',
  },
  debrief: {
    why:
      'The repository lives in another account\'s home. You cannot read it directly, but SSH lets the `git` program on the server serve it to you, and `git clone` stores a full copy on your side. After that you look at your own copy. The code was in a file of the latest version, so a plain `cat` was enough.',
    breakdown: [
      { part: 'git clone ssh://git27@localhost/home/git27/repo', meaning: 'connects as `git27`, asks the server\'s Git for the repository at that path and copies it into a new `repo` folder.' },
      { part: 'host key question', meaning: 'the first time you connect, SSH shows the fingerprint of the server and asks you to confirm it. It is then saved in `~/.ssh/known_hosts`.' },
      { part: 'cat README.md', meaning: 'reads a file from your checked-out copy, not from the server.' },
    ],
    mistakes: [
      { attempt: 'ssh git27@localhost', error: 'Interactive git shell is not enabled', verify: 'hang',
        meaning: 'This account only runs Git commands. A plain `ssh` asks for the password and, once you are in, the account\'s `git-shell` refuses an interactive session. Press Ctrl+C at the password prompt.' },
      { attempt: 'cat /home/git27/repo/README.md', error: 'Permission denied',
        meaning: 'The server side is closed to you. You get the content only through Git over SSH.' },
    ],
    alternatives: [
      'git clone ssh://git27@localhost/home/git27/repo and then cat or grep the files: the usual way.',
      'git ls-remote ssh://git27@localhost/home/git27/repo lists the branches and tags on the server without cloning (it shows no file contents).',
    ],
    realWorld:
      'Most teams share code through a Git server over SSH or HTTPS. Credentials in a repository are a common cause of leaks, because a clone brings the whole history, not only the latest files.',
    defensive:
      'Keep secrets out of repositories: use a secret store and environment variables. If a secret was committed, treat it as exposed and replace it.',
    question:
      'In your own words: what is the difference between the server\'s copy of the repository and your clone, and which commands cross between them?',
  },
};
