export default {
  id: 'L28',
  number: 28,
  kind: 'official',
  official: '28 → 29',
  title: 'A secret that was taken out, but not from history',
  objective:
    'The repository of the account `git28` is at `ssh://git28@localhost/home/git28/repo`. Your terminal is the workbench. The password of `git28` is the code you earned in level 27 (copy it from the box). Clone the repository and find the access code of level 29. The latest readme no longer shows it.',
  context: {
    where: 'Terminal: workbench (the Git client)',
    host: 'lab',
    user: 'bench',
    start: '/home/bench',
    note: 'Work in a scratch directory, for example `cd $(mktemp -d)`. A repository keeps every earlier version of every file. Long Git output opens in a pager: press `q` to leave it.',
  },
  earned: { label: 'Password for git28' },
  terminals: [{ role: 'target', label: 'Workbench: bench@lab (the Git client)' }],
  commands: ['git', 'cat', 'cd'],
  concepts: [
    'Every commit stores a snapshot of the files. Deleting or changing a line in a new commit does not remove it from the older commits.',
    '`git log` lists commits, newest first. `git show COMMIT` prints what that commit changed; `git diff A B` compares two commits.',
    'A commit can be named by its hash, or relative to another one: `HEAD` is the latest, `HEAD~1` the one before it.',
  ],
  docs: [
    { label: 'man git-log', why: 'reading the history, with -p to see each change' },
    { label: 'man git-show', why: 'looking at one commit' },
    { label: 'man gitrevisions', why: 'HEAD~1, hashes and other ways to name a commit' },
  ],
  hints: [
    'Clone as in the last level. Then read the history instead of the files: `git log`.',
    'Look at the commit messages. One of them sounds like it added something to the readme; another one like it took it away again.',
    'Show the commit that added the login: `git show COMMIT` (use its hash from `git log`), or run `git log -p` and read the whole history.',
  ],
  solution: {
    commands: ['cd $(mktemp -d)', 'git clone ssh://git28@localhost/home/git28/repo', 'cd repo', 'git log -p'],
    text: 'Clone, then run `git log -p`. The second commit added the staging login with the code; the last commit replaced the value with `xxxxxxxx`.',
  },
  debrief: {
    why:
      'The newest readme hides the value, but the commit that added it is still in the history, and a clone brings the whole history. Removing a secret from the latest files does not remove it from the repository.',
    breakdown: [
      { part: 'git log', meaning: 'lists commits with author, date and message, newest first.' },
      { part: 'git log -p', meaning: 'adds the change of every commit (a patch). Lines starting with `+` were added, with `-` removed.' },
      { part: 'git show COMMIT', meaning: 'prints one commit and its change.' },
    ],
    mistakes: [
      { attempt: 'git log', error: 'not a git repository',
        meaning: 'You ran it outside the clone. Change into the folder that `git clone` created (`cd repo`) first.' },
    ],
    alternatives: [
      'git log -p and read it: the full story.',
      'git show HEAD~1 or the hash of the commit that added the login.',
      'git diff HEAD~3 HEAD~2 compares two older versions; `git log -S` searches the history for a changed string.',
    ],
    realWorld:
      'Leaked keys found in old commits are one of the most common findings in code audits. Public repositories are scanned for them all the time.',
    defensive:
      'If a secret was ever committed, assume it is public and replace it. Rewriting history helps only if nobody has a copy; the replaced secret is the real fix. Scan commits for secrets before they are pushed.',
    question:
      'In your own words: why was taking the line out of the readme not enough, and what is the right fix once a secret was committed?',
  },
};
