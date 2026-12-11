export default {
  id: 'L32',
  number: 32,
  kind: 'official',
  official: '32 → 33',
  title: 'A shell that shouts',
  objective:
    'The login shell of `rung32` changes every line you type to capital letters before it runs it, and every command you know is lower case. This terminal starts through that real shell. Get a normal shell, read the access code of level 33 from `/etc/ladder_pass/rung33`, and submit it.',
  context: {
    where: 'Terminal: target (opens through the "uppercase" login shell)',
    host: 'lab',
    user: 'rung32',
    start: '/home/rung32',
    note: 'The shell is a small program, `/usr/local/bin/uppershell`, owned by `rung33` with the setuid bit. Everything you type is turned into capital letters. Think about which characters capital letters do not change.',
  },
  commands: ['man', 'sh'],
  concepts: [
    'Case conversion changes letters only. Digits and symbols stay as they are. Shell commands are case sensitive, but some special parameters are not letters at all.',
    '`$0` is a special parameter: inside a shell it holds the name of that shell or script. When a command line is just `$0`, the shell expands it and runs the result.',
    'The uppercase shell hands each line to `sh -c`. That program runs with the identity the shell was started with. Here the shell is setuid, so that identity is `rung33`.',
  ],
  docs: [
    { label: 'man bash', why: 'the section "Special Parameters" explains `$0`' },
    { label: 'man chmod', why: 'the setuid bit and why the helper runs as `rung33`' },
  ],
  hints: [
    'Type a command such as `ls` and watch what happens. Why does it fail? Which part of what you type survives the conversion?',
    'Digits and symbols survive. `man bash` describes special parameters, among them one that expands to the name of the shell.',
    'Type `$0`. It expands to `sh` and starts a shell. Then run `id` and `cat /etc/ladder_pass/rung33` (lower case works in the new shell).',
  ],
  solution: {
    commands: ['$0', 'id', 'cat /etc/ladder_pass/rung33'],
    text: 'Type `$0` at the prompt. The line stays `$0` after conversion, expands to `sh`, and starts a shell that runs as `rung33`. In it, `cat /etc/ladder_pass/rung33` prints the code.',
  },
  debrief: {
    why:
      'The wrapper only changes letters. A command line made of a symbol and a digit passes through unchanged, and the shell that receives it expands `$0` to its own name, `sh`, and runs it. That gives you an ordinary shell with the wrapper\'s identity. A filter that changes characters is not a barrier unless it also controls what the receiving shell can do.',
    breakdown: [
      { part: '$0', meaning: 'unchanged by the conversion; the shell expands it to `sh`, the program that runs the line.' },
      { part: 'id', meaning: 'in the new shell shows `uid=11033(rung33)`: the helper made its real and effective user the same, so the new shell fully is `rung33`.' },
      { part: 'cat /etc/ladder_pass/rung33', meaning: 'now allowed: you are the owner of the file.' },
    ],
    mistakes: [
      { attempt: 'ls', error: 'not found', verify: 'skip',
        meaning: 'The line becomes `LS`, and there is no such command. Letters are the only thing that was changed, so use something that is not a letter.' },
    ],
    alternatives: [
      '$0 is the shortest way.',
      'Any command line made only of characters that case conversion does not change would pass through.',
    ],
    realWorld:
      'Wrappers that filter or rewrite input are a common way to "restrict" a shell, and they fail whenever the shell behind them has features the filter forgot.',
    defensive:
      'Do not give a user a shell and then try to filter the input. If an account should do one thing, give it a program that does only that.',
    question:
      'In your own words: why did the conversion not stop `$0`, and what would a safer design for this account look like?',
  },
};
