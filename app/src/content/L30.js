export default {
  id: 'L30',
  number: 30,
  kind: 'official',
  official: '30 → 31',
  title: 'The answer hangs off a tag',
  objective:
    'The repository of the account `git30` is at `ssh://git30@localhost/home/git30/repo`. Your terminal is the workbench. The password of `git30` is the code you earned in level 29 (copy it from the box). Clone the repository and find the access code of level 31. The branch itself holds nothing of interest.',
  context: {
    where: 'Terminal: workbench (the Git client)',
    host: 'lab',
    user: 'bench',
    start: '/home/bench',
    note: 'Work in a scratch directory, for example `cd $(mktemp -d)`. Branches are not the only names a repository keeps.',
  },
  earned: { label: 'Password for git30' },
  terminals: [{ role: 'target', label: 'Workbench: bench@lab (the Git client)' }],
  commands: ['git', 'cat', 'cd'],
  concepts: [
    'A tag is a fixed name for an object. Unlike a branch, it does not move when you commit. It usually names a commit (a release), but it can name any Git object.',
    'An annotated tag is an object of its own, with a message and an author. `git show TAGNAME` prints the tag and then the object it points to.',
    'Git stores four kinds of objects: commits, trees (folders), blobs (file contents) and tags. `git cat-file -t NAME` tells you which kind a name points to.',
  ],
  docs: [
    { label: 'man git-tag', why: 'listing tags and what an annotated tag is' },
    { label: 'man git-show', why: 'printing a commit, a tag or a blob' },
    { label: 'man git-cat-file', why: 'asking what kind of object a name points to' },
  ],
  hints: [
    'Clone, then look for names other than branches: `git tag` lists the tags of the repository.',
    'There are several tags. Try `git show TAGNAME` on each. One of them does not point to a commit at all.',
    'Run `git show secret`.',
  ],
  solution: {
    commands: ['cd $(mktemp -d)', 'git clone ssh://git30@localhost/home/git30/repo', 'cd repo', 'git tag', 'git show secret'],
    text: 'List the tags with `git tag`. The tag `secret` points to a file content (a blob), not to a commit. `git show secret` prints the tag and the content.',
  },
  debrief: {
    why:
      'Tags are names for objects, and a tag can point to something that is not part of any branch. A clone brings all tags, and `git show` prints whatever a tag points to, whether it is a commit, a tree or just the contents of a file.',
    breakdown: [
      { part: 'git tag', meaning: 'lists the tag names (`secret`, `v0.1` and `v1.0` here).' },
      { part: 'git show secret', meaning: 'prints the tag (tagger, date, message) and then the object it points to.' },
      { part: 'git cat-file -t secret', meaning: 'prints `tag`: the name points to a tag object. `git cat-file -p secret` prints that object, which names a `blob` as its target.' },
    ],
    mistakes: [
      { attempt: 'git show nosuchtag', cwd: 'repo', error: 'unknown revision',
        meaning: 'The name does not exist. List the tags with `git tag` and spell the name exactly.' },
      { attempt: 'git log --oneline', cwd: 'repo', error: 'Add the project readme',
        meaning: 'The history of the branch has only ordinary commits. The content you want is not reachable from the branch.' },
    ],
    alternatives: [
      'git show secret: the quick way.',
      'git cat-file -p secret and then git cat-file -p BLOB_ID: the same in two steps, following the object id the tag shows.',
      'git tag -n lists each tag with the first line of its message.',
    ],
    realWorld:
      'Release tags, deploy tags and notes tags are common. Because a tag can point at anything, scanning only branch history can miss data.',
    defensive:
      'Include tags and other refs when you scan a repository for secrets (`git for-each-ref` lists them all), and clean up refs you do not need.',
    question:
      'In your own words: how is a tag different from a branch, and why could a scan of all branches still miss this answer?',
  },
};
