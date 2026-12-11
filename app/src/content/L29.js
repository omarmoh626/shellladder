export default {
  id: 'L29',
  number: 29,
  kind: 'official',
  official: '29 → 30',
  title: 'The answer is on another branch',
  objective:
    'The repository of the account `git29` is at `ssh://git29@localhost/home/git29/repo`. Your terminal is the workbench. The password of `git29` is the code you earned in level 28 (copy it from the box). Clone the repository and find the access code of level 30. The branch you get by default says nothing sensitive is kept on it.',
  context: {
    where: 'Terminal: workbench (the Git client)',
    host: 'lab',
    user: 'bench',
    start: '/home/bench',
    note: 'Work in a scratch directory, for example `cd $(mktemp -d)`. A clone checks out one branch, but it knows about the others.',
  },
  earned: { label: 'Password for git29' },
  terminals: [{ role: 'target', label: 'Workbench: bench@lab (the Git client)' }],
  commands: ['git', 'cat', 'cd'],
  concepts: [
    'A branch is a movable name for a commit. A repository can hold many branches; a clone checks out only one of them (usually the default).',
    'The branches of the server show up in your clone as remote-tracking names such as `origin/dev`. They are read-only copies of where the server\'s branches were when you last fetched.',
    '`git branch` lists your local branches. `git branch -a` also lists the remote-tracking ones. `git checkout NAME` switches; `git show origin/NAME:FILE` prints a file from another branch without switching.',
  ],
  docs: [
    { label: 'man git-branch', why: 'listing local and remote-tracking branches (-a, -r)' },
    { label: 'man git-checkout', why: 'switching to another branch' },
    { label: 'man gitglossary', why: 'what a branch, a remote and a remote-tracking branch are' },
  ],
  hints: [
    'Clone as before and read the readme. Then list all branches, including the ones from the server: `git branch -a`.',
    'There are several branches. Their names and the last commit message of each tell you which one is for developers. Use `git log origin/NAME` to see the commits of a branch.',
    'Switch with `git checkout dev`, then `cat README.md`. Or print the file without switching: `git show origin/dev:README.md`.',
  ],
  solution: {
    commands: ['cd $(mktemp -d)', 'git clone ssh://git29@localhost/home/git29/repo', 'cd repo', 'git branch -a', 'git show origin/dev:README.md'],
    text: 'List the branches with `git branch -a`. The branch `dev` holds a readme with the developer test login. Show it with `git show origin/dev:README.md`.',
  },
  debrief: {
    why:
      'A clone brings every branch of the repository, but it checks out only the default one. The code was in the readme of the `dev` branch, which `git branch` alone does not list: remote-tracking branches need `-a` or `-r`.',
    breakdown: [
      { part: 'git branch -a', meaning: 'lists local branches and, under `remotes/origin/`, the branches of the server.' },
      { part: 'git checkout dev', meaning: 'creates a local branch `dev` that tracks `origin/dev` and checks it out.' },
      { part: 'git show origin/dev:README.md', meaning: 'prints the file `README.md` as it is on that branch, without changing your work tree.' },
    ],
    mistakes: [
      { attempt: 'git branch', cwd: 'repo', error: '* master',
        meaning: 'Without `-a` only your local branches are listed, and a fresh clone has just one. The others are remote-tracking branches.' },
      { attempt: 'git checkout nosuchbranch', cwd: 'repo', error: 'did not match any file',
        meaning: 'The name has to be an existing branch (or a file). Check the exact spelling with `git branch -a`.' },
    ],
    alternatives: [
      'git checkout dev, then cat README.md: switch and read.',
      'git show origin/dev:README.md: read one file from another branch.',
      'git log --all --oneline lists the commits of every branch at once.',
    ],
    realWorld:
      'Secrets are often committed on a short-lived branch and forgotten there. Branches that look unused are still part of what a clone brings.',
    defensive:
      'Scan all branches for secrets, not only the default one. Delete stale branches, and remember that a deleted branch may still exist in someone\'s clone.',
    question:
      'In your own words: why did `git branch` show only one branch, and where do the other branches live in your clone?',
  },
};
