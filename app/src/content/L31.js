export default {
  id: 'L31',
  number: 31,
  kind: 'official',
  official: '31 → 32',
  title: 'Push a file and let the server answer',
  objective:
    'The repository of the account `git31` is at `ssh://git31@localhost/home/git31/repo`. Your terminal is the workbench. The password of `git31` is the code you earned in level 30 (copy it from the box). This time there is nothing to find in the repository: its readme gives you a task. Do the task, push your work, and read what the server says back. Submit the code of level 32.',
  context: {
    where: 'Terminal: workbench (the Git client)',
    host: 'lab',
    user: 'bench',
    start: '/home/bench',
    note: 'Work in a scratch directory, for example `cd $(mktemp -d)`. The server runs a check when you push. Read every line of its answer: lines that start with `remote:` come from the server.',
  },
  earned: { label: 'Password for git31' },
  terminals: [{ role: 'target', label: 'Workbench: bench@lab (the Git client)' }],
  commands: ['git', 'echo', 'cat', 'cd'],
  concepts: [
    'Pushing sends your new commits to the server and moves a branch there. The server can run a hook program at that moment and accept or refuse the push. Whatever the hook prints is shown to you with the prefix `remote:`.',
    'A commit needs a name and an email address. If Git does not know yours, it stops and tells you how to set them (`git config user.name` and `git config user.email`).',
    'A `.gitignore` file lists names that Git should not add by accident. `git add` refuses an ignored file unless you force it with `-f`; that is a safety net, not a lock.',
  ],
  docs: [
    { label: 'man git-push', why: 'sending commits and what the output lines mean' },
    { label: 'man gitignore', why: 'how ignore rules work and how to override them' },
    { label: 'man githooks', why: 'what a server-side hook is and when it runs' },
    { label: 'man git-config', why: 'setting your name and email for commits' },
  ],
  hints: [
    'Clone the repository and read the readme. It names a file and the line it must contain.',
    'Create the file, then `git add`. If Git refuses, read why: something in the repository ignores that kind of file. After that Git may also ask who you are before it will commit. Both messages say what to do.',
    'git add -f key.txt, set your name and email with `git config`, `git commit -m "..."`, then `git push origin master` and read the `remote:` lines.',
  ],
  solution: {
    commands: ['cd $(mktemp -d)', 'git clone ssh://git31@localhost/home/git31/repo', 'cd repo', 'cat README.md', 'echo \'May I come in?\' > key.txt', 'git add -f key.txt', 'git config user.name "Your Name"', 'git config user.email you@example.invalid', 'git commit -m "Add key"', 'git push origin master'],
    text: 'Create `key.txt` with the requested line, add it with `git add -f` because `*.txt` is ignored, set a name and email, commit, and push to `master`. The hook prints the access code in a `remote:` line.',
  },
  debrief: {
    why:
      'The server checks what you push, with a hook program that only the server can change. When the pushed `master` contains `key.txt` with the right line, the hook accepts the push and prints the code. The task also had two small traps that real work has too: an ignore rule that stops `git add`, and a commit that needs an identity.',
    breakdown: [
      { part: 'git add -f key.txt', meaning: '`-f` overrides the ignore rule `*.txt` for this file.' },
      { part: 'git config user.name / user.email', meaning: 'tells Git who is making the commit. Without it `git commit` stops with "Please tell me who you are".' },
      { part: 'git push origin master', meaning: 'sends your commit to the remote named `origin` and moves its branch `master`. Lines with `remote:` are written by the server\'s hook.' },
    ],
    mistakes: [
      { attempt: 'git add key.txt', cwd: 'repo', error: 'ignored by one of your .gitignore files',
        meaning: 'The repository ignores `*.txt`. Git says so and shows `-f` as the way to add the file anyway.', },
      { attempt: 'git commit -m test', cwd: 'repo', error: 'Please tell me who you are',
        meaning: 'No name and email are set on this client. Set them with `git config user.name` and `git config user.email`.' },
    ],
    alternatives: [
      'git add -f key.txt: forces the file past the ignore rule.',
      'Edit `.gitignore` first (remove or change the `*.txt` line), commit that too, and add normally.',
      'git -c user.name=X -c user.email=x@example.invalid commit -m ...: gives the identity for one command only.',
    ],
    realWorld:
      'Servers use hooks to enforce rules: checks on commit messages, secret scanners, tests that must pass before a branch moves. A hook that refuses is the server saying no, in your terminal.',
    defensive:
      'Enforce important rules on the server, not only on the client: client-side checks can be skipped. Keep hooks owned by an account the pushers do not control.',
    question:
      'In your own words: who ran the check that printed the code, where did it run, and why could you not simply change it?',
  },
};
