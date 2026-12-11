// Learning support that needs no lab access: the curated "explain this error" table, the paper cards and the
// review schedule. Pure functions, so they can be tested directly. Nothing here stores what a learner types.

// ---------------------------------------------------------------- explain this error
// Each entry matches one line of a message. `certainty` is 'specific' when the text points to one cause and
// 'several' when different causes print the same text. The table never claims more than the text shows.
const E = (id, re, title, explain, checks, certainty = 'specific') => ({ id, re, title, explain, checks, certainty });

export const ERROR_TABLE = [
  E('ssh-key-perms', /UNPROTECTED PRIVATE KEY FILE|Permissions [0-7]{3,4} for .* are too open/,
    'ssh refuses a private key that other users could read',
    'ssh will not use a private key file when group or other users have any access to it. The warning is about the file mode, not about the key itself, and ssh then falls back to other login methods, which usually ends in a "Permission denied" line. A mode such as 600 (or 400) is accepted.',
    ['ls -l keyfile   (look at the mode and the owner)', 'cp keyfile /tmp/mykey && chmod 600 /tmp/mykey   (chmod works only on files you own, so copy a file you do not own first)']),
  E('ssh-hostkey-changed', /REMOTE HOST IDENTIFICATION HAS CHANGED|Host key verification failed/,
    'ssh does not trust the host key it was shown',
    'ssh keeps the host keys it has accepted in ~/.ssh/known_hosts and compares them with what the server presents. This message means the stored key differs from the presented one, or the key is not known and ssh was not allowed to ask you (for example in batch mode), or you answered "no" when it asked. A changed key is normal after a server was rebuilt or reset, and it is also exactly what an impostor would cause, so the message is a prompt to check, not to ignore.',
    ['read the line number ssh prints: it names the entry in known_hosts', 'ssh-keygen -R hostname   (removes the old entry, only after you know why the key changed)']),
  E('ssh-too-many', /Too many authentication failures/,
    'The server stopped the login after too many offered keys',
    'ssh offers every key it knows one after another, and sshd counts each refused key as a failed attempt. After a few it hangs up before your password is tried. Naming the one key you mean to use, and telling ssh to offer only that, avoids the count.',
    ['ssh -o IdentitiesOnly=yes -i keyfile user@host']),
  E('ssh-auth-failed', /Permission denied \((publickey|password|keyboard-interactive|gssapi)[^)]*\)|Permission denied, please try again/,
    'The server was reached, but it rejected every way of logging in that you tried',
    'The words in the brackets are the methods the server is willing to accept. If it lists only publickey, a password will never work. The message does not say which part was wrong: a mistyped or truncated password (a pasted trailing space counts), the wrong user name, a key that is not authorised for that user, or a key file ssh refused to use.',
    ['ssh -v user@host   (shows which methods and keys were tried)', 'check the user name in front of the @', 'if you used a key: ls -l keyfile']),
  E('conn-refused', /Connection refused/,
    'Nothing accepted the connection on that address and port',
    'The machine answered, but no program is listening on that port, or something actively rejected the connection. A wrong port number and a service that has not started yet look the same from the client. A silent hang would mean something different (see "timed out").',
    ['check the port number you typed', 'nmap -p PORT host   (is the port open?)', 'wait a few seconds and try again if the service was just started']),
  E('conn-timeout', /Connection timed out|Operation timed out|No route to host/,
    'The packets got no answer',
    '"Timed out" means nothing replied at all: a wrong address, a host that is down, or a rule that drops packets silently. "No route to host" means the network layer could not find a way to that address. This differs from "Connection refused", where the machine did reply.',
    ['ping or nmap the address you meant', 'check that the address is the one the level gives']),
  E('dns', /Could not resolve hostname|Name or service not known|Temporary failure in name resolution|Unknown host/,
    'The name could not be turned into an address',
    'The lab network has no internet, so only names the lab knows (such as localhost) resolve. A typo in the name gives the same message.',
    ['check the spelling', 'try the address 127.0.0.1 if the level is on this machine']),
  E('conn-closed', /kex_exchange_identification|Connection closed by (remote host|[0-9a-fA-F.:]+)|Connection reset by peer/,
    'The other side closed the connection while it was being set up or used',
    'The server (or something in front of it) hung up. From the client side this cannot be told apart from a refused login rule, a service that crashed, or a limit on connections. The message alone does not show the reason.',
    ['try again once', 'ssh -v user@host   (shows how far the exchange got)'], 'several'),
  E('openssl-verify', /verify error|self[- ]signed certificate|unable to get local issuer certificate|unable to verify the first certificate/,
    'The certificate is not trusted by this client (this is about trust, not encryption)',
    'A TLS client checks that a certificate chains to an authority it trusts. A certificate a service signed for itself does not, so openssl reports a verify error but can still encrypt the connection. Trust and encryption are separate things: encryption without trust still protects against passive listeners, but you cannot know who is at the other end.',
    ['openssl s_client -connect host:port -quiet   (the connection still works)']),
  E('git-ignored', /ignored by one of your \.gitignore files|are ignored by one of your/,
    'A .gitignore rule matches the file, so git add skips it',
    'Ignore rules only stop untracked files from being added by accident. They do not remove anything already committed. To add an ignored file on purpose use `git add -f`, or change the rule in .gitignore.',
    ['git check-ignore -v FILE   (names the rule that matches)', 'git add -f FILE']),
  E('git-identity', /Please tell me who you are|Author identity unknown|unable to auto-detect email address/,
    'git does not know the name and email to put on the commit',
    'Every commit records an author. git takes it from configuration. None is set in this account, so git stops before it creates the commit. The values are only labels; git does not check them.',
    ['git config user.name "Your Name" ; git config user.email you@example.invalid   (this repository only)', 'git -c user.name=X -c user.email=y@z.invalid commit -m msg   (one command only)']),
  E('git-not-repo', /not a git repository/,
    'The current directory is not inside a git repository',
    'git looks for a .git directory in the current directory and then in each parent. None was found.',
    ['pwd', 'ls -a   (is there a .git here?)', 'cd into the folder that git clone created']),
  E('git-pathspec', /pathspec '.*' did not match|did not match any file\(s\) known to git/,
    'git has no file, path or branch by that name',
    'The name does not match anything git tracks in this checkout. A typo, a path from the wrong directory, or a remote branch that has no local branch yet all give this line.',
    ['git status', 'git branch -a   (shows local and remote branches)', 'ls']),
  E('git-hook-declined', /pre-receive hook declined|remote rejected|\[remote rejected\]|hook declined/,
    'The server accepted the connection but a rule on the server refused the push',
    'This is not a network or login problem. A hook on the repository server ran and said no. The reason, if there is one, is printed on the lines that start with `remote:`.',
    ['read the remote: lines above this one', 'git log -1 --stat   (is what you pushed what the rule asks for?)']),
  E('git-remote-read', /Could not read from remote repository/,
    'git could not talk to the remote repository',
    'git prints this after another error. Look at the line just above it: a failed login, a wrong repository path or an unreachable host would each be shown there.',
    ['read the line above this one', 'git remote -v   (shows the address in use)'], 'several'),
  E('perm-create', /(cannot create|cannot touch|cannot open [^\n]* for writing|cannot write|cannot remove|cannot rename|cannot move)[^\n]*Permission denied/,
    'You are not allowed to change that directory',
    'Creating, deleting or renaming a name needs write and search (x) permission on the directory that holds it, whatever the permissions of the file are. The directory is not writable for your user. Work in a directory you own instead (for example one made with `mktemp -d`).',
    ['ls -ld .   (owner, group and mode of the directory)', 'id   (your user and groups)', 'mktemp -d   (a private scratch directory)']),
  E('perm-read', /(cannot open directory|cannot access|cannot read|cannot stat|cat: [^\n]*|head: [^\n]*|tail: [^\n]*|grep: [^\n]*|ls: [^\n]*): Permission denied/,
    'Your user may not read or enter that path',
    'Reading a file needs read permission on it and search (x) permission on every directory in front of it. Listing a directory needs read permission on it, and entering it needs search permission. Any one of these missing gives this line, and the line does not say which one.',
    ['ls -ld path   (try each directory in front of it as well)', 'namei -l path   (shows the owner and mode of every part)', 'id   (your user and groups: compare them with the owner and group)'], 'several'),
  E('perm-cd', /\bcd: .*Permission denied/,
    'cd needs search permission on the directory',
    'Entering a directory needs the search (x) permission on it, and on every directory in front of it. Read permission alone lets you list names but not enter. The line does not say which directory in the path lacks it.',
    ['ls -ld the-directory', 'namei -l the-path   (shows every part of the path)', 'id'], 'several'),
  E('perm-denied-shell', /^(-?bash|sh|-sh): .*Permission denied/m,
    'bash was refused when it tried to run a file or write a redirect',
    'This form can mean two different things. If you typed a path to run, the file may lack the execute bit (or a directory in front of it cannot be searched). If you used `>` or `>>`, the file or its directory may not allow writing. The text is the same for both.',
    ['ls -l the-file-you-named', 'ls -ld its-directory', 'chmod +x file   (only for a file you own and mean to run)'], 'several'),
  E('op-not-permitted', /Operation not permitted/,
    'The operation is reserved for the owner or for root',
    'This differs from "Permission denied". Typical causes: changing the mode of a file you do not own (only its owner or root may), changing the owner (only root may), or a protected file attribute. Having read or write access to the file does not help here.',
    ['ls -l file   (who owns it?)', 'id']),
  E('perm-denied-generic', /Permission denied/,
    'Permission was refused, and the line alone does not show why',
    'Several different checks print this same text: a missing read, write or search permission, a file that is not executable, a directory you cannot enter, or a login that the server refused. I cannot tell which applies from this text. Find out with the commands below, then read the permission bits against your user and groups.',
    ['id', 'ls -ld the-path and each directory in front of it', 'namei -l the-path'], 'several'),
  E('cmd-not-found', /: command not found/,
    'bash found no command with that name',
    'bash looks for the first word of the line as a built-in, an alias, a function, and then in each directory listed in PATH. A program in the current directory is not found by name alone: write `./name`. The other usual causes are a typo and a program that is not installed in this lab image.',
    ['type -a name', 'echo $PATH', 'ls   (is it in this directory? then run ./name)']),
  E('script-interp', /required file not found|bad interpreter/,
    'The interpreter named on the first line of the script cannot be found',
    'The first line (#!...) names the program that should run the file. The kernel could not find it. The classic cause is a script saved with Windows line endings: the name then ends in a carriage return, which is part of the name. A wrong path in the first line does the same.',
    ['head -1 file | od -c   (look for \\r)', 'ls -l the-interpreter-path']),
  E('exec-format', /Exec format error/,
    'The file is marked executable but is not a program this system can run',
    'The kernel could not tell how to run the file. A text file without a #! line, or a binary built for a different CPU, gives this.',
    ['file name', 'head -c 4 name | od -c']),
  E('is-dir', /Is a directory/,
    'A directory was used where a file was expected',
    'cat, a redirect or a plain `cp` cannot handle a directory as a file. Use `ls` to look into it, `cp -r` to copy a tree, or give the name of a file inside it.',
    ['ls -la name']),
  E('not-dir', /Not a directory/,
    'Part of the path is a file, but it was used like a directory',
    'A path is read name by name from the left. One of the names before the last one is a regular file, so nothing can be below it.',
    ['ls -ld each part of the path', 'file name']),
  E('file-exists', /File exists/,
    'Something with that name already exists',
    'mkdir, ln and similar commands will not replace an existing name. Choose another name, or use the option that accepts an existing one (`mkdir -p`).',
    ['ls -ld name']),
  E('no-such-file', /No such file or directory|cannot access '[^']*': No such file/,
    'The path does not exist as you wrote it',
    'The name is looked up exactly as typed, relative to the current directory unless it starts with /. Typical causes: a typo, upper and lower case, the wrong directory, a hidden name that starts with a dot (use ls -a), or a name with spaces that was split into two words because it was not quoted.',
    ['pwd', 'ls -la', 'use Tab completion to let the shell finish the name'], 'several'),
  E('bad-option', /unrecognized option|invalid option --|illegal option/,
    'The command read a word that starts with - as an option',
    'Most commands treat every word beginning with - as an option. For a file whose name begins with -, put `--` before it to end option parsing, or write `./` in front of the name.',
    ['cmd -- -name', 'cmd ./-name', 'cmd --help']),
  E('ambiguous-redirect', /ambiguous redirect/,
    'The word after > (or <) did not expand to exactly one file name',
    'The shell expanded it to nothing, or to several words. An empty variable, a variable that holds spaces, or a glob that matches several files all do this. Quote the variable to keep it as one word, and check what it holds.',
    ['echo "[$name]"   (brackets show spaces and emptiness)', 'use "$name" in quotes']),
  E('syntax-error', /syntax error near unexpected token/,
    'The shell found a symbol where its grammar does not allow one',
    'The parser reports where it gave up, which is often later than the real mistake. Look for an unclosed quote or bracket, a missing `then`, `do` or `fi`, a stray `;` or `&`, or text pasted with typographic quotes or Windows line endings.',
    ['read the line the shell quotes, and the lines just before it', 'bash -n file   (parse a script without running it)']),
  E('unexpected-eof', /unexpected EOF while looking for matching/,
    'A quote or bracket was opened and never closed',
    'The shell reached the end of the input still waiting for the matching closing character that the message names. On a terminal you will see a `>` continuation prompt while this is happening; Ctrl+C leaves it.',
    ['count the quotes in the line', 'Ctrl+C at a > prompt']),
  E('not-compressed', /not in gzip format|is not a bzip2 file|does not look like a tar archive|not in xz format|End-of-central-directory signature not found|Not a valid zip|unsupported compression/,
    'The data is not in the format that tool reads',
    'Each unpacking tool reads one format. Identify the data first, then pick the tool. The data may also still be wrapped in a text encoding such as hex or base64 that has to be decoded before any archive tool can see the real bytes.',
    ['file name', 'head -c 16 name | xxd']),
  E('base64-invalid', /base64: invalid input/,
    'The input is not valid base64',
    'base64 -d stops at a character outside the base64 alphabet or at broken padding. Check whether the data is really base64 (it might be another encoding), and whether stray characters were copied with it.',
    ['file name', 'head name', 'base64 -d -i name   (ignore garbage characters, only if they are junk)']),
  E('binary-matches', /binary file matches|Binary file .* matches/,
    'grep found a match but will not print binary data',
    'When a file contains bytes that do not look like text, grep reports only that a match exists. `-a` treats the file as text, and `strings` extracts the readable runs.',
    ['grep -a pattern file', 'strings file | grep pattern']),
  E('broken-pipe', /Broken pipe/,
    'A program wrote to a pipe that the reader had already closed',
    'This happens when the command at the right of a pipe (such as `head`) exits before the one at the left has finished writing. It is normal and usually harmless.',
    []),
  E('su-failed', /su: Authentication failure/,
    'su did not accept the password',
    'The password for that account did not match, or the account may not be used with su. su does not say which.',
    ['check the account name', 'copy the password again without surrounding spaces'], 'several'),
  E('arg-too-long', /Argument list too long/,
    'The expanded command line is larger than the system allows',
    'The shell expanded a pattern into more names than one command can take. Let find or xargs hand the names over in groups.',
    ['find . -name PATTERN -print', 'find . -name PATTERN -exec cmd {} +']),
  E('read-only', /Read-only file system/,
    'That file system is mounted read-only',
    'No user may write there, whatever the file permissions say.',
    ['mount | grep PATH', 'use a different directory, for example one made with mktemp -d']),
  E('bad-substitution', /bad substitution/,
    'The shell does not understand that ${...} form',
    'Some expansions exist in bash but not in a plain sh, and typos in the braces give the same message.',
    ['check the braces', 'run it under bash if it uses bash-only syntax']),
];

const MAX_TEXT = 4000;

/** Look up the known messages in pasted text. Returns every distinct match, most specific first. The text is
 *  never stored. If nothing matches the answer says so and does not guess. */
export function explainError(text) {
  const raw = String(text ?? '').slice(0, MAX_TEXT);
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 40);
  const matches = [];
  const seen = new Set();
  let unmatched = 0;
  for (const line of lines) {
    let hit = false;
    // The first matching entry in table order wins, so specific entries beat the generic fallbacks.
    for (const e of ERROR_TABLE) {
      if (!e.re.test(line)) continue;
      hit = true;
      if (!seen.has(e.id)) {
        seen.add(e.id);
        matches.push({ id: e.id, line: line.slice(0, 200), title: e.title, explain: e.explain, checks: e.checks, certainty: e.certainty });
      }
      break;
    }
    if (!hit) unmatched++;
  }
  // A specific entry on one line makes the generic permission fallback on another line redundant.
  const specificPerm = matches.some((m) => ['perm-create', 'perm-read', 'op-not-permitted', 'ssh-auth-failed', 'ssh-key-perms'].includes(m.id));
  const out = matches.filter((m) => !(m.id === 'perm-denied-generic' && specificPerm));
  if (!out.length) {
    return {
      matches: [], unknown: true,
      note: 'I do not recognise this message, so I will not guess. Read it word by word, note the command and the directory you ran it in, and check the command\'s own help: `command --help` or `man command`.',
    };
  }
  return {
    matches: out, unknown: false, unmatchedLines: unmatched,
    note: 'These are known meanings of the message text. The text alone cannot prove which cause applies in your case; the checks listed under each one tell them apart.',
  };
}

// ---------------------------------------------------------------- paper cards
export const INVESTIGATION_CARD = [
  'INVESTIGATION CARD (copy onto paper)',
  '1. What am I trying to locate or change?',
  '2. What identity, host and directory am I working under?   (whoami, id, hostname, pwd)',
  '3. What have I observed?   (exact output, not what I expected)',
  '4. What is one plausible explanation?',
  '5. What small test would tell that explanation from another?',
  '6. What did the output tell me to try next?',
];

/** The reflection card for one level. The learner fills the blanks on paper; the app keeps nothing. */
export function buildCard(c) {
  const head = c.official ? `SHELLLADDER LEVEL ${c.number} (recreates official ${c.official})` : `SHELLLADDER ${c.id}`;
  const lines = [
    `REFLECTION CARD (copy onto paper) - ${head}: ${c.title}`,
    `Goal: ${String(c.objective).replace(/`/g, '')}`,
    'Evidence: what did I see that told me where to look?',
    'Command: what did I run, in which directory, as which user?',
    'Why it worked: which part belongs to the shell, which to the command, which to the file or service?',
    'Mistake: what went wrong first, and what did the error text say?',
    'Next test: one small change I could try to check my idea.',
    'Defensive lesson: how would an administrator prevent or notice this?',
    'Questions:',
    `1. ${String(c.debrief.question).replace(/`/g, '')}`,
    '2. Predict before you test: what changes if the same command runs as a different user, or on input of a different shape?',
  ];
  return lines.join('\n');
}

// ---------------------------------------------------------------- review suggestions
export const DAY = 86400;

/** Which solved levels are due for a look again?  firsts: [{level_id, ts}] (first solve of each level),
 *  done: [{level_id, step}], days: e.g. [1,3,7]. Pure; `now` is seconds. No notification is ever sent. */
export function computeReview({ firsts, done, days, now, enabled = true }) {
  if (!enabled) return { enabled: false, days, due: [], upcoming: [] };
  const doneSet = new Set(done.map((d) => `${d.level_id}:${d.step}`));
  const due = []; const upcoming = [];
  for (const f of firsts) {
    for (let step = 0; step < days.length; step++) {
      if (doneSet.has(`${f.level_id}:${step}`)) continue;
      const at = f.ts + days[step] * DAY;
      // Show the latest step that is already due; earlier undone steps are covered by it.
      const laterDue = step + 1 < days.length && f.ts + days[step + 1] * DAY <= now && !doneSet.has(`${f.level_id}:${step + 1}`);
      if (at <= now) { if (!laterDue) due.push({ id: f.level_id, step, afterDays: days[step], solvedAt: f.ts }); }
      else { upcoming.push({ id: f.level_id, step, afterDays: days[step], dueAt: at }); break; }
    }
  }
  due.sort((a, b) => a.id.localeCompare(b.id));
  upcoming.sort((a, b) => a.dueAt - b.dueAt);
  return { enabled: true, days, due, upcoming };
}
