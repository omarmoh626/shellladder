export default {
  id: 'V06',
  number: 206,
  kind: 'variation',
  label: 'Variation V06',
  title: 'A deleted file in Git history (new data)',
  unlock: { after: 'L31', note: 'Opens when you finish Level 31.' },
  objective:
    'The same skill as the Git levels, on a different repository each time. `~/records` is a Git repository. A file with a confirmation code in it used to be there and was deleted. Find it in the history, read the code and submit it. A file that is still in the project is not the one.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'var06',
    start: '/home/var06',
    note: 'Optional. A real repository on this disk. Everything is local; nothing needs a network.',
  },
  commands: ['git', 'cd', 'ls', 'grep'],
  concepts: [
    'Git keeps every committed version. Deleting a file only means the newest commit no longer contains it.',
    '`git log --diff-filter=D --name-only` lists the commits that deleted something, with the file names.',
    '`git show COMMIT:PATH` prints a file as it was in COMMIT. The version just before a deletion is `COMMIT^:PATH`.',
    'Searching only the working directory finds what exists now, not what existed before.',
  ],
  docs: [
    { label: 'man git-log', why: '--diff-filter, --name-only, --stat' },
    { label: 'man git-show', why: 'the COMMIT:PATH form' },
    { label: 'man gitrevisions', why: 'what ^ and ~ mean' },
  ],
  hints: [
    'The file is gone from the project but not from history. Which command lists past commits?',
    'Ask the log only for commits that deleted files and show their names.',
    'cd records, git log --diff-filter=D --name-only, then git show COMMIT^:PATH (the ^ means "the commit before").',
  ],
  solution: {
    commands: ['cd records', 'git log --diff-filter=D --name-only', 'git show COMMIT^:PATH'],
    text: 'Find the commit that deleted the file, then print the file as it was in that commit\'s parent.',
  },
  debrief: {
    why:
      'History is the list of snapshots. The deleting commit shows which path was removed, and its parent still contains the file, so `COMMIT^:PATH` prints it. A decoy file that is still in the project holds a different code, which is why the question says "deleted".',
    breakdown: [
      { part: 'git log --diff-filter=D --name-only', meaning: 'commits that deleted a file (D), with the names of the files.' },
      { part: 'COMMIT^', meaning: 'the parent of COMMIT; the state just before the deletion.' },
      { part: 'git show REF:PATH', meaning: 'print PATH as it is in REF.' },
      { part: 'git log -p -- PATH', meaning: 'every change to one path, including the deletion.' },
    ],
    mistakes: [
      { attempt: 'git log', error: 'fatal: not a git repository',
        meaning: 'You are not inside the repository. `cd records` first.' },
      { attempt: 'grep -r "confirmation code" .', error: 'confirmation code', verify: 'skip',
        meaning: 'This searches the files that exist now and finds the decoy. It also searches `.git` (compressed, so nothing useful).' },
    ],
    alternatives: [
      'git log --all --oneline: see every commit, then inspect those that mention a draft or a removal.',
      'git log -p | grep -n "confirmation code": search the whole history for the line.',
      'git rev-list --all | xargs -I{} git --no-pager grep "confirmation code" {}: search every commit. (`--no-pager` stops git from starting `less` for each commit when the output goes to your screen.)',
    ],
    realWorld: 'Secrets committed by accident and then deleted stay in history. Anyone with the repository can read them.',
    defensive: 'If a secret ever reached a repository, treat it as exposed and change it; deleting the file does not remove it from history.',
    question: 'Why is deleting a file in a new commit not enough to remove a secret from a repository?',
  },
};
