// Batch 2: levels 9-16, each solved through the real mechanic from its own user's terminal (real PTY over WebSocket).
// Levels 13 and 16 end with a real key login against the real sshd. Levels 14-16 talk to real TCP/TLS services.
import { newClient, check, finish, stripAnsi, sleep } from './lib.mjs';
import { fastForward, term, levelRunner, codeIn, flagOf, lid, PROMPT } from './levelkit.mjs';
import { SOLUTION } from './solutions.mjs';

const c = await newClient();
await fastForward(c, 9);
const level = levelRunner(c);
const S = (r) => stripAnsi(r.out);
const num = async (t, cmd) => Number(S(await t.sh(cmd)).trim().split('\n').pop());

await level(9, async (t) => {
  check('L9: file reports plain "data" (not text)', S(await t.sh('file -b data.txt')).trim() === 'data');
  check('L9: strings prints very many accidental lines', (await num(t, 'strings data.txt | wc -l')) > 50);
  check('L9: exactly three lines start with ===: the target and two decoys', (await num(t, "strings data.txt | grep -c '^==='")) === 3);
  const g = await t.sh('grep === data.txt');
  check('L9: grep on the binary file only says "binary file matches"', /binary file matches/.test(S(g)) && S(g).split('\n').length <= 2, JSON.stringify(S(g)));
  const code = codeIn((await t.sh(SOLUTION[9])).out);
  for (const alt of ["grep -a -o '=== [[:alnum:]]*' data.txt", 'strings -n 20 data.txt', "strings data.txt | grep '^===' | awk '{print $2}'"]) {
    check(`L9: alternative \`${alt}\` shows the code`, codeIn((await t.sh(alt)).out) === code);
  }
  check('L9: the hint line "strings data.txt | grep ===" shows several lines starting with =', (await num(t, 'strings data.txt | grep === | wc -l')) >= 3);
  return code;
}, { copies: 1 });

await level(10, async (t) => {
  check('L10: data.txt is only base64 characters', (await num(t, "grep -c -v -E '^[A-Za-z0-9+/=]+$' data.txt")) === 0);
  check('L10: the plain text is not in the file (base64 only)', !/access code/.test(S(await t.sh('cat data.txt'))));
  const r = await t.sh(SOLUTION[10]);
  check('L10: base64 -d prints a readable sentence with the code', /^The access code for the next level is [A-Za-z0-9]{32}$/m.test(S(r)), S(r));
  const code = codeIn(r.out);
  check('L10: encoding again (no -d) is reversible but not the answer', (await t.sh('base64 data.txt | base64 -d | cmp - data.txt')).status === 0);
  for (const alt of ['openssl base64 -d -in data.txt', 'python3 -m base64 -d data.txt', 'tr -d "\\n" < data.txt | base64 -d']) {
    check(`L10: alternative \`${alt}\` gives the code`, codeIn((await t.sh(alt)).out) === code, S(await t.sh(alt)).slice(0, 80));
  }
  return code;
}, { copies: 0 });

await level(11, async (t) => {
  check('L11: the plain text is not in the file', !/access code/.test(S(await t.sh('cat data.txt'))) && /^Gur npprff pbqr/.test(S(await t.sh('cat data.txt'))));
  const r = await t.sh(SOLUTION[11]);
  check('L11: tr prints the sentence with the code', /^The access code for the next level is [A-Za-z0-9]{32}$/m.test(S(r)));
  const code = codeIn(r.out);
  const half = await t.sh("tr 'a-z' 'n-za-m' < data.txt");
  check('L11: rotating only lower case leaves the code wrong', codeIn(half.out) !== code);
  check('L11: applying ROT13 twice returns the original file', (await t.sh("tr 'A-Za-z' 'N-ZA-Mn-za-m' < data.txt | tr 'A-Za-z' 'N-ZA-Mn-za-m' | cmp - data.txt")).status === 0);
  for (const alt of ["cat data.txt | tr 'A-Za-z' 'N-ZA-Mn-za-m'", "python3 -c \"import codecs,sys; print(codecs.decode(sys.stdin.read(), 'rot_13'), end='')\" < data.txt",
    "sed 'y/ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz/NOPQRSTUVWXYZABCDEFGHIJKLMnopqrstuvwxyzabcdefghijklm/' data.txt"]) {
    check(`L11: alternative \`${alt.slice(0, 50)}...\` gives the code`, codeIn((await t.sh(alt)).out) === code);
  }
  return code;
}, { copies: 0 });

await level(12, async (t) => {
  check('L12: data.txt is an xxd-style hexdump', (await num(t, "grep -c -v -E '^[0-9a-f]{8}: ' data.txt")) === 0);
  const tmp = await t.sh('d=$(mktemp -d); stat -c "%U %a" "$d"; rmdir "$d"');
  check('L12: mktemp -d makes a private (700) directory owned by the learner', /^rung12 700$/m.test(S(tmp)), S(tmp));
  // the layer walk, the way a learner does it by hand: rename for gzip/bzip2, extract tar
  const walk = await t.sh(`d=$(mktemp -d) && cd "$d" && xxd -r ~/data.txt > f && n=0 && while :; do k=$(file -b f); case "$k" in gzip*) echo gzip; mv f f.gz; gzip -d f.gz;; bzip2*) echo bzip2; mv f f.bz2; bzip2 -d f.bz2;; POSIX\\ tar*) echo tar; m=$(tar -tf f | head -n 1); tar -xf f; rm f; mv "$m" f;; *) echo "end: $k"; break;; esac; n=$((n+1)); [ $n -gt 30 ] && break; done; cat f; cd ~; rm -rf "$d"`, 60000);
  const lines = S(walk).split('\n').map((x) => x.trim()).filter(Boolean);
  const kinds = lines.filter((x) => /^(gzip|bzip2|tar)$/.test(x));
  check('L12: seven layers, all three formats appear', kinds.length === 7 && new Set(kinds).size === 3, JSON.stringify(kinds));
  check('L12: the innermost file is ASCII text', lines.some((x) => /^end: ASCII text/.test(x)), JSON.stringify(lines));
  const r = await t.sh(SOLUTION[12], 60000);
  const code = codeIn(r.out);
  check('L12: the by-hand walk reaches the same code', codeIn(walk.out) === code);
  check('L12: gzip -d on a file without a known suffix is refused', /unknown suffix/.test(S(await t.sh('cp data.txt f12; gzip -d f12 2>&1; rm -f f12'))));
  const first = await t.sh('xxd -r data.txt > f12b; file -b f12b; rm -f f12b');
  check('L12: the first layer is one of gzip, bzip2 or tar', /^(gzip compressed|bzip2 compressed|POSIX tar)/.test(S(first)), S(first));
  return code;
}, { copies: 0 });

// reset must also remove what the learner left in /tmp
{
  console.log('\nLevel 12: reset removes the learner\'s files in /tmp');
  const t = await term(c, 12);
  const mk = await t.sh('d=$(mktemp -d); echo x > "$d/keep"; echo "$d"');
  const dir = S(mk).trim().split('\n').pop();
  await t.close();
  const r = await c.post('/levels/L12/reset', { confirm: true });
  check('L12: reset accepted', r.status === 200, JSON.stringify(r.json));
  const t2 = await term(c, 12);
  const gone = await t2.sh(`[ -e "${dir}" ] && echo exists || echo gone`);
  check('L12: the temporary directory is gone after reset', S(gone).trim() === 'gone', S(gone));
  const again = await t2.sh(SOLUTION[12], 60000);
  check('L12: after reset the same code is still reachable', codeIn(again.out) === flagOf(12));
  await t2.close();
}

await level(13, async (t) => {
  const ls = await t.sh('ls -l sshkey.private');
  check('L13: the key is owned by rung14 and group-readable by rung13 (mode 640)', /^-rw-r----- 1 rung14 rung13 /.test(S(ls)), S(ls));
  const deny = await t.sh('cat /etc/ladder_pass/rung14');
  check('L13: reading the next password directly is denied', deny.status !== 0 && /Permission denied/.test(S(deny)));
  // interactive path, as a learner does it: the fingerprint question, then a real login shell
  t.buf = ''; t.send('ssh -i sshkey.private rung14@localhost\n');
  const q = await t.waitFor(/\(yes\/no(\/\[fingerprint\])?\)\?/, 10000).then(() => true).catch(() => false);
  check('L13: first connection asks whether to trust the server key', q, JSON.stringify(stripAnsi(t.buf).slice(-200)));
  if (!q) throw new Error('no fingerprint question: cannot continue the interactive login');
  t.send('yes\n');
  await t.waitFor(/rung14@lab:/, 15000);
  const who = await t.sh('id -un; echo $0; shopt -q login_shell && echo login-shell; hostname -s');
  check('L13: the remote shell is a login shell of rung14', /^rung14$/m.test(S(who)) && /^-bash$/m.test(S(who)) && /login-shell/.test(S(who)), S(who));
  const code = codeIn((await t.sh('cat /etc/ladder_pass/rung14')).out);
  t.send('exit\n');
  await t.waitFor(/rung13@lab:/, 10000);
  const back = await t.sh('id -un');
  check('L13: exit returns to the rung13 shell', S(back).trim() === 'rung13');
  const w = await t.sh('ssh -i sshkey.private -o BatchMode=yes -o StrictHostKeyChecking=accept-new rung15@localhost id -un 2>&1');
  check('L13: the key does not open any other account (rung15)', /Permission denied/.test(S(w)) && !/rung15\s*$/.test(S(w).trim()), S(w));
  await t.sh('rm -f /tmp/ownkey /tmp/ownkey.pub; ssh-keygen -q -t ed25519 -N "" -f /tmp/ownkey');
  const own = await t.sh('ssh -i /tmp/ownkey -o BatchMode=yes rung14@localhost id -un 2>&1');
  check('L13: a key of your own is refused (the server checks the exact key)', /Permission denied/.test(S(own)), S(own));
  const wk = await t.sh('head -n 2 sshkey.private > /tmp/k13 && chmod 600 /tmp/k13; ssh -i /tmp/k13 -o BatchMode=yes rung14@localhost id -un 2>&1; rm -f /tmp/k13');
  check('L13: a damaged copy of the key is refused', /(Permission denied|invalid format|error in libcrypto)/.test(S(wk)), S(wk));

  const nokey = await t.sh('ssh -i nokey -o BatchMode=yes rung14@localhost id -un 2>&1');
  check('L13: a missing identity file only gives a warning, then the login fails without a password', /Identity file nokey not accessible/.test(S(nokey)) && /Permission denied/.test(S(nokey)), S(nokey));
  const one = codeIn((await t.sh(SOLUTION[13])).out);
  check('L13: the one-line form (command after the host) gives the same code', one === code);
  const scp = await t.sh('scp -q -i sshkey.private -o StrictHostKeyChecking=accept-new rung14@localhost:/etc/ladder_pass/rung14 /tmp/t13code && cat /tmp/t13code; rm -f /tmp/t13code', 20000);
  check('L13: scp alternative copies the file over the same login', codeIn(scp.out) === code, S(scp));
  return code;
}, { copies: 0 });

// reset gives a new key pair: the old key stops working, the new one works
{
  console.log('\nLevel 13: reset replaces the key pair');
  const t = await term(c, 13);
  await t.sh('cp sshkey.private /tmp/oldkey13 && chmod 600 /tmp/oldkey13');
  const keep = S(await t.sh('cat /tmp/oldkey13 | md5sum')).trim();
  await t.close();
  const r = await c.post('/levels/L13/reset', { confirm: true });
  check('L13: reset accepted', r.status === 200);
  const t2 = await term(c, 13);
  // /tmp was cleaned by the reset, so the copy is gone: that is the point of cleaning /tmp. Use a fresh pair of facts.
  const gone = await t2.sh('[ -e /tmp/oldkey13 ] && echo exists || echo gone');
  check('L13: reset also removed the learner\'s copy in /tmp', S(gone).trim() === 'gone');
  const fresh = await t2.sh('md5sum < sshkey.private');
  check('L13: the key file in the home is a new key (different from the one before reset)', S(fresh).trim() !== keep && /^[0-9a-f]{32}/.test(S(fresh)));
  const ok = await t2.sh(SOLUTION[13]);
  check('L13: the new key logs in and reaches the same code', codeIn(ok.out) === flagOf(13));
  await t2.close();
}

await level(14, async (t) => {
  const ss = await t.sh('ss -ltn');
  check('L14: ss lists port 30000 listening on 127.0.0.1 only', /127\.0\.0\.1:30000\s/.test(S(ss)) && !/(0\.0\.0\.0|\*|\[::\]):30000\s/.test(S(ss)), S(ss));
  const wrong = await t.sh('echo wrongcode | nc localhost 30000');
  check('L14: a wrong code gets a refusal line', /That is not the code for this level\./.test(S(wrong)), S(wrong));
  const r = await t.sh(SOLUTION[14]);
  const code = codeIn(r.out);
  check('L14: the service answers with one line of text and the code', /^Accepted\./m.test(S(r)), S(r));
  const none = await t.sh('nc localhost 30009; echo status=$?');
  check('L14: a closed port is refused (status 1, nothing printed)', /^status=1$/m.test(S(none)) && S(none).trim() === 'status=1', S(none));
  check('L14: pipe form works', codeIn((await t.sh('cat /etc/ladder_pass/rung14 | nc localhost 30000')).out) === code);
  check('L14: ncat works', codeIn((await t.sh('ncat localhost 30000 < /etc/ladder_pass/rung14')).out) === code);
  check('L14: bash /dev/tcp works', codeIn((await t.sh('( exec 3<>/dev/tcp/localhost/30000; cat /etc/ladder_pass/rung14 >&3; cat <&3 )')).out) === code);
  const ps = await t.sh("ps -eo user:12,args | grep '[p]ortsvc'");
  check('L14: the service runs as the unprivileged ladsvc user and shows no secret in its command line', /^ladsvc\s/m.test(S(ps)) && !S(ps).includes(flagOf(14)) && !S(ps).includes(S(await t.sh('cat /etc/ladder_pass/rung14')).trim()), S(ps));
  const cfg = await t.sh('cat /var/lib/ladder/svc/l14.json');
  check('L14: the service configuration (which holds the codes) is not readable by the learner', cfg.status !== 0 && /Permission denied/.test(S(cfg)));
  const mem = await t.sh('grep -c "^[0-9]" /dev/null; for p in $(pgrep -f portsvc); do cat /proc/$p/environ 2>&1 | head -c 0; head -c 16 /proc/$p/mem 2>&1; done | head -n 3');
  check('L14: the service process memory is not readable', !/[A-Za-z0-9]{32}/.test(S(mem)) && /Permission denied|Input\/output|No such/.test(S(mem)), S(mem));
  return code;
}, { copies: 0 });

await level(15, async (t) => {
  const plain = await t.sh('nc localhost 30001 < /etc/ladder_pass/rung15; echo status=$?');
  check('L15: plain nc gets no answer from the TLS port', /^status=0$/m.test(S(plain)) && !codeIn(plain.out), S(plain));
  const r = await t.sh(SOLUTION[15]);
  const code = codeIn(r.out);
  const rq = await t.sh(`${SOLUTION[15]} 2>/dev/null`);
  check('L15: s_client -quiet prints only the answer (stdout)', /^Accepted\./m.test(S(rq)) && !/CONNECTED|depth=/.test(S(rq)), S(rq).slice(0, 200));
  const rerr = await t.sh(`${SOLUTION[15]} 2>&1 >/dev/null`);
  check('L15: the self-signed certificate warning still goes to the error stream', /self-signed certificate/.test(S(rerr)), S(rerr));
  const verbose = await t.sh('openssl s_client -connect localhost:30001 < /etc/ladder_pass/rung15 2>&1 | head -n 30');
  check('L15: without -quiet the handshake report is printed (certificate, protocol)', /CONNECTED|Certificate chain|depth=0/.test(S(verbose)), S(verbose).slice(0, 200));
  const q = await t.sh("printf 'Q\\n' | openssl s_client -connect localhost:30001 2>&1 | tail -n 3");
  check('L15: a line starting with Q ends an interactive s_client with DONE (CONNECTED COMMANDS)', /DONE/.test(S(q)), S(q));
  const k = await t.sh("printf 'k\\n' | openssl s_client -connect localhost:30001 2>&1 | grep -c KEYUPDATE");
  check('L15: a line starting with k sends KEYUPDATE (and is not data)', Number(S(k).trim()) >= 1, S(k));
  const qq = await t.sh("printf 'Qwerty\\n' | openssl s_client -connect localhost:30001 -quiet 2>&1");
  check('L15: with -quiet the same line is data: the service answers with its refusal', /That is not the code for this level\./.test(S(qq)), S(qq));
  const ign = await t.sh('openssl s_client -connect localhost:30001 -ign_eof < /etc/ladder_pass/rung15 2>/dev/null');
  check('L15: -ign_eof alternative also returns the code', codeIn(ign.out) === code);
  check('L15: ncat --ssl alternative', codeIn((await t.sh('ncat --ssl localhost 30001 < /etc/ladder_pass/rung15 2>&1')).out) === code);
  check('L15: socat alternative', codeIn((await t.sh('socat - OPENSSL:localhost:30001,verify=0 < /etc/ladder_pass/rung15 2>&1')).out) === code);
  const closed = await t.sh('openssl s_client -connect localhost:30009 -quiet < /dev/null 2>&1');
  check('L15: a closed port shows a connect error from the OS', /errno=111|refused/i.test(S(closed)), S(closed));
  return code;
}, { copies: 0 });

await level(16, async (t) => {
  const scan = await t.sh('nmap -p 31000-32000 localhost 2>&1', 60000);
  const open = [...S(scan).matchAll(/^(\d+)\/tcp\s+open/gm)].map((m) => m[1]);
  check('L16: nmap finds exactly five open ports in the range', open.length === 5, S(scan));
  const sv = await t.sh('nmap -sV -p 31000-32000 localhost 2>&1', 300000);
  const ssl = [...S(sv).matchAll(/^(\d+)\/tcp\s+open\s+ssl/gm)].length;
  const echoLabels = [...S(sv).matchAll(/^(\d+)\/tcp\s+open\s+echo/gm)].length;
  check('L16: nmap -sV labels two of them as ssl (ssl/unknown, ssl/echo) and three as plain echo', ssl === 2 && echoLabels === 3, S(sv));
  const nonetgt = await t.sh('nmap -p 31000-32000 2>&1');
  check('L16: nmap without a target says so', /No targets were specified/.test(S(nonetgt)), S(nonetgt));
  const cls = { plainEcho: 0, tlsEcho: 0, tlsKey: 0, other: [] };
  for (const p of open) {
    const viaNc = S(await t.sh(`printf 'hello\\n' | timeout 5 nc localhost ${p}`)).trim();
    const viaTls = S(await t.sh(`printf 'hello\\n' | timeout 5 openssl s_client -connect localhost:${p} -quiet 2>/dev/null`)).trim();
    const key = S(await t.sh(`timeout 5 openssl s_client -connect localhost:${p} -quiet < /etc/ladder_pass/rung16 2>/dev/null | head -n 2`)).trim();
    if (viaNc === 'hello') cls.plainEcho++;
    else if (viaTls === 'hello' && /BEGIN OPENSSH PRIVATE KEY/.test(key)) cls.other.push(`both ${p}`);
    else if (/BEGIN OPENSSH PRIVATE KEY/.test(key)) cls.tlsKey++;
    else if (viaTls === 'hello') { cls.tlsEcho++; cls.tlsEchoPort = p; }
    else cls.other.push(`${p}:${viaNc}|${viaTls}`);
  }
  check('L16: three plain echo ports, one TLS echo port, one TLS port that returns a key', cls.plainEcho === 3 && cls.tlsEcho === 1 && cls.tlsKey === 1 && cls.other.length === 0, JSON.stringify(cls));
  const echo = await t.sh(`timeout 3 openssl s_client -connect localhost:${cls.tlsEchoPort} -quiet < /etc/ladder_pass/rung16 2>/dev/null`);
  check('L16: the TLS echo port sends the code straight back and never closes (timeout ends it with status 124)', echo.status === 124 && codeIn(echo.out) === S(await t.sh('cat /etc/ladder_pass/rung16')).trim(), `${echo.status} ${S(echo)}`);
  // save the key the way a learner would: the file is the learner's own, so ssh insists on mode 600
  const raw = await t.sh(`for p in ${open.join(' ')}; do timeout 5 openssl s_client -connect localhost:$p -quiet < /etc/ladder_pass/rung16 2>/dev/null | grep -q BEGIN && timeout 5 openssl s_client -connect localhost:$p -quiet < /etc/ladder_pass/rung16 2>/dev/null > ~/k17raw; done; head -n 1 ~/k17raw; sed 1d ~/k17raw > ~/k17b; ls -l ~/k17b | cut -c1-10; umask`);
  check('L16: the answer starts with a sentence before the key', /^Accepted\. Credentials for the next account follow\.$/m.test(S(raw)), S(raw));
  const loose = await t.sh('ssh -i ~/k17b -o BatchMode=yes -o StrictHostKeyChecking=accept-new rung17@localhost id -un 2>&1');
  check('L16: a key file readable by others is refused ("UNPROTECTED PRIVATE KEY FILE")', /UNPROTECTED PRIVATE KEY FILE|too open/.test(S(loose)), S(raw) + '\n' + S(loose));
  const withSentence = await t.sh('chmod 600 ~/k17raw; ssh -i ~/k17raw -o BatchMode=yes rung17@localhost id -un 2>&1');
  check('L16: the key file with the sentence still on top is not a valid key', /invalid format|Load key|Permission denied/.test(S(withSentence)), S(withSentence));
  await t.sh('chmod 600 ~/k17b');
  const fine = await t.sh('ssh -i ~/k17b -o BatchMode=yes -o StrictHostKeyChecking=accept-new rung17@localhost id -un 2>&1');
  check('L16: after chmod 600 the key logs in as rung17', S(fine).trim().endsWith('rung17'), S(fine));
  const wrongUser = await t.sh('ssh -i ~/k17b -o BatchMode=yes rung16@localhost id -un 2>&1');
  check('L16: the key does not open the own account', /Permission denied/.test(S(wrongUser)), S(wrongUser));
  const r = await t.sh(SOLUTION[16], 120000);
  const code = codeIn(r.out);
  check('L16: the one-line search finds the port, saves the key and reads the code', code === flagOf(16), S(r).slice(-200));
  const ssn = await t.sh('ss -ltn | grep -c ":3[12][0-9][0-9][0-9] "');
  check('L16: ss shows the same five listeners', Number(S(ssn).trim()) === 5, S(ssn));
  return code;
}, { copies: 0 });

console.log('\nAfter level 16 the next level is open');
const st = (await c.get('/state')).json;
check('after level 16 the next level (17) is unlocked and not completed', st.levels.find((l) => l.id === 'L17')?.state === 'available');
check('opening it works (200), and the level after it is not unlocked yet', (await c.get('/levels/L17')).status === 200 && (await c.get('/levels/L18')).status !== 200);

console.log('\nFresh instances: reset everything twice and solve levels 9-16 again with the same one-line solutions');
for (let round = 1; round <= 2; round++) {
  const before = flagOf(9);
  const r = await c.post('/reset-all', { confirm: 'RESET ALL PROGRESS' });
  check(`replay ${round}: reset-all accepted`, r.status === 200);
  await fastForward(c, 9);
  check(`replay ${round}: new instance gives a new code for level 9`, flagOf(9) !== before);
  for (let n = 9; n <= 16; n++) {
    const t = await term(c, n);
    try {
      const out = await t.sh(SOLUTION[n], 120000);
      const found = codeIn(out.out);
      check(`replay ${round}: level ${n} is solvable on the fresh instance and yields the expected code`, found === flagOf(n), `got ${found}`);
      const r2 = await c.post(`/levels/${lid(n)}/submit`, { flag: found });
      check(`replay ${round}: level ${n} accepted`, r2.json?.correct === true);
    } finally { await t.close(); }
  }
}
finish('t11_batch2');
