export default {
  id: 'P08',
  number: 108,
  kind: 'practice',
  label: 'Practice P08',
  title: 'A clone that is behind its remote',
  objective:
    '`~/proj` is a clone of `~/origin.git`, but the remote has moved on by one commit since you cloned. The new commit added `release/notes.txt`. Bring the news across, read that file and submit the confirmation code in it.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'prac08',
    start: '/home/prac08',
    note: 'Optional practice for the Git levels. The remote is a normal bare repository on the same disk, so no network is needed.',
  },
  commands: ['git', 'cd', 'cat', 'ls'],
  concepts: [
    'A clone keeps its own copy of history and a set of remote-tracking branches such as `origin/master`. They are updated only when you ask.',
    '`git fetch` downloads new commits and moves `origin/master`; it never touches your working files. `git pull` is `fetch` followed by merging into your branch.',
    '`git show REF:PATH` prints a file as it is in a commit or branch without checking it out.',
    '`git log --oneline REF` is the quickest way to see what a branch holds.',
  ],
  docs: [
    { label: 'man git-fetch', why: 'what fetch changes and what it leaves alone' },
    { label: 'man git-show', why: 'the REF:PATH form' },
    { label: 'man gittutorial', why: 'a short tour' },
  ],
  hints: [
    'Compare what `git log --oneline` shows in `proj` with what is in `origin.git`.',
    'The clone does not know about the new commit until you ask the remote.',
    'cd proj, git fetch, then git show origin/master:release/notes.txt (or git pull and cat the file).',
  ],
  solution: {
    commands: ['cd proj', 'git fetch', 'git show origin/master:release/notes.txt'],
    text: 'Fetch the new commit, then read the file from the remote-tracking branch. `git pull` and `cat release/notes.txt` also works.',
  },
  debrief: {
    why:
      'Before the fetch your clone\'s `origin/master` still points at the old commit, so `release/notes.txt` is not in it. `git fetch` asks the remote for new commits and moves `origin/master`. Your working directory is unchanged until you merge, so use `git show` or `git pull`.',
    breakdown: [
      { part: 'git fetch', meaning: 'downloads commits and updates the remote-tracking branches (`origin/...`). It does not change your files or your branch.' },
      { part: 'git show origin/master:release/notes.txt', meaning: 'prints that file as it is in the commit `origin/master` points to.' },
      { part: 'git pull', meaning: 'fetch plus merge. With nothing of yours to combine it simply moves your branch forward.' },
      { part: 'git -C ~/origin.git show master:release/notes.txt', meaning: 'reads straight from the remote repository, which is on the same disk here.' },
    ],
    mistakes: [
      { attempt: 'cat release/notes.txt', cwd: 'proj', error: 'cat: release/notes.txt: No such file or directory',
        meaning: 'The file is not in your working directory yet. It exists only in the new commit on the remote.' },
      { attempt: 'git show origin/master:release/notes.txt', cwd: 'proj', error: "does not exist in 'origin/master'",
        meaning: 'Your `origin/master` is still the old commit. Run `git fetch` first.' },
    ],
    alternatives: [
      'git pull, then cat release/notes.txt.',
      'git -C ~/origin.git show master:release/notes.txt: read from the remote without touching the clone.',
      'git log --oneline origin/master after the fetch shows the extra commit.',
    ],
    realWorld: 'Teams fetch often and look before they merge. `git fetch` is the safe first step.',
    defensive: 'Fetch and review before you merge or deploy. Changes you have not looked at should not run.',
    question: 'Why is `git fetch` safer than `git pull` when you are not sure what the remote contains?',
  },
};
