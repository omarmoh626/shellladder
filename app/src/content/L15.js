export default {
  id: 'L15',
  number: 15,
  kind: 'official',
  official: '15 → 16',
  title: 'The same, with TLS',
  objective:
    'The access code for level 16 is given by a service on port 30001 on localhost, which speaks TLS (encrypted). Send it this level\'s access code (in `/etc/ladder_pass/rung15`) and read the answer.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'rung15',
    start: '/home/rung15',
    note: 'If your client prints DONE, RENEGOTIATING or KEYUPDATE, read the section CONNECTED COMMANDS in `man s_client`.',
  },
  commands: ['openssl', 's_client', 'nc', 'ncat', 'socat', 'ss', 'nmap'],
  concepts: [
    'TLS wraps a TCP connection in encryption. A plain client such as `nc` cannot start the TLS handshake, so the service ignores it.',
    '`openssl s_client` is a TLS client for testing. It shows the certificate chain and then lets you type input, which goes through the encrypted channel.',
    'The server here uses a self-signed certificate. `s_client` prints a warning about it but still connects, because it is a test tool.',
    'Interactive mode of `s_client` treats a line that starts with certain letters as a command, not as data.',
  ],
  docs: [
    { label: 'man s_client', why: 'the -connect and -quiet options and the section CONNECTED COMMANDS' },
    { label: 'TLS on Wikipedia', why: 'what the handshake does' },
  ],
  hints: [
    'This service wants an encrypted connection. Which tool in your list can open one for you?',
    '`openssl s_client -connect HOST:PORT` opens the channel. It prints a lot of information. Add an option that quiets it and keeps the connection open until the answer arrives.',
    'openssl s_client -connect localhost:30001 -quiet < /etc/ladder_pass/rung15',
  ],
  solution: {
    commands: ['openssl s_client -connect localhost:30001 -quiet < /etc/ladder_pass/rung15'],
    text: 'Run `openssl s_client -connect localhost:30001 -quiet < /etc/ladder_pass/rung15`. `-quiet` hides the handshake report and also waits for the server to answer after the input ends.',
  },
  debrief: {
    why:
      'The protocol on port 30001 is the same as on port 30000, but it must be wrapped in TLS. `openssl s_client` does the handshake and then relays text. The service sees an ordinary line, the network sees ciphertext.',
    breakdown: [
      { part: 'openssl s_client -connect localhost:30001', meaning: 'open a TLS connection to that host and port and print the handshake details.' },
      { part: '-quiet', meaning: 'do not print the certificate and session details (warnings about the self-signed certificate still go to the error stream). It also keeps the connection open after the input ends, so the answer can arrive. It turns off the special line commands.' },
      { part: '< /etc/ladder_pass/rung15', meaning: 'supply the code as the single input line.' },
      { part: 'DONE', meaning: 'printed when the client closes the connection: because a line began with Q, or because the input ran out. If you give the input from a file without -quiet, the client closes right after sending it, and the answer is usually lost.' },
      { part: 'CONNECTED COMMANDS', meaning: 'in interactive mode, a line that starts with `Q` ends the session (it prints DONE), `R` asks for renegotiation and `k` or `K` for a key update. If your code starts with one of those letters and you did not use `-quiet`, the client acts on it instead of sending it.' },
    ],
    mistakes: [
      { attempt: 'nc localhost 30001 < /etc/ladder_pass/rung15', error: '(no output)', verify: 'silent',
        meaning: 'The server expects a TLS handshake first. Plain text is not a valid start, so it closes the connection without an answer.' },
      { attempt: 'openssl s_client -connect localhost:30001 < /etc/ladder_pass/rung15', error: 'DONE', alt: ['RENEGOTIATING', 'KEYUPDATE'],
        meaning: 'Without -quiet the client prints the handshake report, sends the line, reaches the end of the input and closes the connection at once. DONE appears; the answer usually does not. (If your code starts with R or k, the client treats the line as a command instead and prints RENEGOTIATING or KEYUPDATE.)' },
      { attempt: 'openssl s_client -connect localhost -quiet < /etc/ladder_pass/rung15', error: 'Connection refused',
        meaning: 'Without a port, s_client uses its own default (4433), where nothing listens. The error comes from the operating system.' },
    ],
    alternatives: [
      'openssl s_client -connect localhost:30001 -ign_eof < /etc/ladder_pass/rung15: keep the connection open after end of input, but print the handshake report as well.',
      'ncat --ssl localhost 30001 < /etc/ladder_pass/rung15: ncat can speak TLS.',
      'socat - OPENSSL:localhost:30001,verify=0 < /etc/ladder_pass/rung15: socat with a TLS address (verification off because the certificate is self-signed).',
    ],
    realWorld:
      '`openssl s_client` is how administrators check certificates, expiry dates and cipher suites of a live server.',
    defensive:
      'Turning off certificate verification, as we do here, is acceptable for a local lab and wrong for real systems. Without it, a man in the middle can pose as the server.',
    question:
      'In your own words: what does TLS protect, and what did it not change about how you ask the service?',
  },
};
