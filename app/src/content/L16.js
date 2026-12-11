export default {
  id: 'L16',
  number: 16,
  kind: 'official',
  official: '16 → 17',
  title: 'Find the right port',
  objective:
    'The credentials for level 17 are given by a service on one port between 31000 and 32000 on localhost, when you send it this level\'s access code (in `/etc/ladder_pass/rung16`). First find out which ports have a server, then which of them speak TLS. Only one gives the next credentials; the others send back what you send. The result is a private SSH key for `rung17`: use it to log in and read `/etc/ladder_pass/rung17`.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung16',
    start: '/home/rung16',
    note: 'If your client prints DONE, RENEGOTIATING or KEYUPDATE, read the section CONNECTED COMMANDS in `man s_client`. A private key file must not be readable by others, or the SSH client refuses it. `nmap -sV` is thorough and can take a minute or two here: be patient. An echo service never closes the connection, so a client can wait forever: press Ctrl+C, or start the command with `timeout 5`.',
  },
  commands: ['nmap', 'ss', 'nc', 'openssl', 's_client', 'ssh', 'chmod', 'mktemp'],
  concepts: [
    'A port scanner connects to many ports and reports which ones accept connections. This is the first step of recon.',
    'To tell a TLS port from a plain one, try a TLS handshake. A plain service does not understand it. A TLS service ignores plain text.',
    'A service that "echoes" returns what it receives. It is easy to mistake for a wrong password.',
    'SSH refuses a private key that other users can read. The file must be owned by you, with mode 600 (read and write for you only).',
  ],
  docs: [
    { label: 'man nmap', why: 'scanning a port range, and -sV to identify services' },
    { label: 'man ss', why: 'another way to list listening ports on this machine' },
    { label: 'man s_client', why: 'testing a TLS handshake' },
    { label: 'man chmod', why: 'setting file permissions' },
  ],
  hints: [
    'Start with the list of ports. A scanner takes a range and a host. Then you have to test each open port in turn: some speak TLS, some do not.',
    '`nmap -p 31000-32000 localhost` lists open ports. `nmap -sV` adds service detection. For each TLS port, send the code with `openssl s_client -quiet`. The right one answers with a key, after a line of text.',
    'Save only the key (from the line `-----BEGIN` to `-----END`) into a file, `chmod 600` the file, then `ssh -i FILE rung17@localhost`.',
  ],
  solution: {
    commands: [
      'nmap -p 31000-32000 localhost',
      'openssl s_client -connect localhost:PORT -quiet < /etc/ladder_pass/rung16     (try each open port; one answers with a key)',
      'save the key into a file and run chmod 600 on it',
      'ssh -i FILE rung17@localhost cat /etc/ladder_pass/rung17',
    ],
    text: 'Scan the range, try the code on each open TLS port until one returns a key, save the key (without the first line of text), set its mode to 600, then log in as `rung17` and read the code.',
  },
  debrief: {
    why:
      'Real systems rarely tell you which port to use. You find the open ports, identify what answers on each, and test carefully. The last step repeats level 13, but this time the key file belongs to you, so the permission rule applies and you must fix the mode yourself.',
    breakdown: [
      { part: 'nmap -p 31000-32000 localhost', meaning: 'tries every port in the range and lists those that accept a connection.' },
      { part: 'nmap -sV -p 31000-32000 localhost', meaning: 'also probes each open port to guess the service. TLS ports are labelled `ssl`.' },
      { part: 'openssl s_client -quiet', meaning: 'connects with TLS and sends your input. A plain port will fail the handshake. An echo port will repeat the code back to you.' },
      { part: 'timeout 5 COMMAND', meaning: 'stops the command after 5 seconds. An echo server never closes the connection, and `s_client -quiet` waits for it to do so. Without a time limit you would have to press Ctrl+C.' },
      { part: 'sed 1d', meaning: 'deletes the first line of the stream. Useful to drop the sentence before the key.' },
      { part: 'chmod 600 FILE', meaning: 'read and write for the owner, nothing for anyone else. SSH insists on this for private keys.' },
    ],
    mistakes: [
      { attempt: 'nmap -p 31000-32000', error: 'No targets were specified',
        meaning: 'nmap needs a host after the options.' },
      { attempt: 'ssh -i /dev/null rung17@localhost', error: '(asks for a password)', verify: 'hang',
        meaning: 'An unusable key means the client falls back to a password, which you do not have. Press Ctrl+C.' },
      { attempt: 'chmod 600', error: 'missing operand',
        meaning: '`chmod` needs a mode and at least one file.' },
    ],
    alternatives: [
      'ss -ltn: lists listening ports without scanning (works only on the machine itself).',
      'for p in $(seq 31000 32000); do nc -z localhost $p && echo $p; done: a plain shell loop with `nc -z` as a scanner (slower).',
      'umask 077 before creating the file with a redirect: the file is then created with mode 600 from the start.',
    ],
    realWorld:
      'Port scanning and service identification are standard in penetration tests and in checking that a firewall exposes only what you meant to expose.',
    defensive:
      'A service on an unusual port is not hidden. Scanning finds it in seconds. Protect what is behind the port, not the port number.',
    question:
      'In your own words: how did you tell the TLS ports from the plain ports, and why does an echo service not confirm that your code was right?',
  },
};
