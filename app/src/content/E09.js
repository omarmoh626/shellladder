export default {
  id: 'E09',
  number: 309,
  kind: 'extra',
  label: 'Mission E09',
  unlock: { after: 'L16', note: 'Opens when you finish Level 16.' },
  title: 'Name, connection or certificate?',
  objective:
    'Three invented clinic sites do not open for the front desk. Each fails at a different layer: the name does not exist, nothing answers where people connect, or the certificate belongs to another name. Find which is which with `dig`, `curl`, `nc` and `openssl s_client` against the real lab services, write your findings in `~/diagnosis.txt`, then write `~/verified.sh` that makes a verified request to each site by its correct name. Turning verification off is not a fix. Then run `mission-check`.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'ex09',
    start: '/home/ex09',
    note: 'Original practical mission. The name server, the sites and the certificate authority are invented and live only in this lab. The lab\'s name server is on port 5353, so every `dig` needs `@127.0.0.1 -p 5353`.',
  },
  commands: ['dig', 'curl', 'nc', 'ss', 'openssl'],
  concepts: [
    'Opening a site takes three separate steps, and each can fail on its own: (1) turn the name into an address (DNS); (2) open a TCP connection to that address and port; (3) for HTTPS, run a TLS handshake and check that the certificate belongs to the name you asked for. Find the first step that fails; the later ones cannot be tested until it works.',
    '`dig @127.0.0.1 -p 5353 NAME` asks one name server directly. `status: NXDOMAIN` means that server says the name does not exist at all. `status: NOERROR` with an ANSWER section means it does. A CNAME is an alias that points one name at another.',
    'A refused connection (`Connection refused`) comes from the machine you reached: nothing listens on that port. It is different from "could not resolve host" (step 1) and from a certificate error (step 3).',
    'A certificate lists the names it is valid for (the subjectAltName). A client checks that the name it asked for is on that list, and that the certificate was issued by an authority it trusts. A hostname mismatch is not cured by a bypass flag; ask for the name the certificate really belongs to.',
    '`curl --cacert FILE` adds your own authority to what curl trusts for this one request. `curl --resolve NAME:PORT:ADDRESS` tells curl which address a name has for this request, without touching any system file. `-k` and `--insecure` switch verification off: they hide the problem and prove nothing.',
    '`openssl s_client -connect HOST:PORT -servername NAME -CAfile FILE -verify_hostname NAME` runs the handshake and reports `Verify return code`. Code 0 means the certificate checked out; 62 means the name did not match; 20 or 21 means the issuer is not trusted.',
  ],
  docs: [
    { label: 'man dig', why: '@server, -p and the status line' },
    { label: 'man curl', why: '--resolve, --cacert and the exit codes' },
    { label: 'man s_client', why: '-connect, -servername, -verify_hostname' },
    { label: 'man nc', why: '-z to test a port' },
  ],
  hints: [
    'Take the tickets one at a time and always start at the first step. Ask the lab name server about the name people typed: `dig @127.0.0.1 -p 5353 NAME`. Then compare with `~/inventory.txt`.',
    'If the name resolves, try the connection: `nc -vz 127.0.0.1 PORT`. If that works, run the handshake with the clinic CA: `curl --cacert ~/ca/clinic-ca.pem --resolve NAME:PORT:127.0.0.1 https://NAME:PORT/health` and read the error text.',
    'For the verified script, use the names and ports you found, one `curl --cacert ~/ca/clinic-ca.pem --resolve NAME:PORT:127.0.0.1 https://NAME:PORT/health` per site, no `-k`. Each answer contains a token that changes, so the script has to ask the servers every time.',
  ],
  solution: {
    commands: [
      'dig @127.0.0.1 -p 5353 TYPED-NAME            # NXDOMAIN: the name does not exist; the inventory has the real one',
      'curl -sS --cacert ~/ca/clinic-ca.pem --resolve NAME:PORT:127.0.0.1 https://NAME:PORT/health     # Connection refused: nothing on that port',
      'curl -sS --cacert ~/ca/clinic-ca.pem --resolve ALIAS:PORT:127.0.0.1 https://ALIAS:PORT/health   # no alternative certificate subject name matches',
      'write ~/diagnosis.txt (site, layer, cause, evidence, correct) and ~/verified.sh (one verified curl per site)',
      'mission-check',
    ],
    text: 'One ticket has a name that does not exist (dns), one has the right name and a port nobody listens on (reachability), and one uses an alias that resolves and connects but is not on the certificate (tls). The fix for each is to use the name and port the inventory and the certificate agree on, with the clinic CA trusted and verification left on.',
  },
  debrief: {
    why:
      'Most "the site is down" reports are one of three different problems, and the error text tells which: "could not resolve host" or NXDOMAIN is the name, "connection refused" is the port, and a certificate error is the identity. Testing them in that order saves time because each step depends on the one before. Bypassing certificate verification would turn an identity failure into a silent one: the request would work and you would no longer know who answered.',
    breakdown: [
      { part: 'dig @127.0.0.1 -p 5353 NAME', meaning: 'asks the lab name server directly; the status line says whether the name exists.' },
      { part: 'nc -vz 127.0.0.1 PORT', meaning: 'only tries to open a TCP connection: succeeded or refused, nothing else.' },
      { part: '--cacert ~/ca/clinic-ca.pem', meaning: 'trusts the clinic authority for this request, so a correct certificate verifies.' },
      { part: '--resolve NAME:PORT:127.0.0.1', meaning: 'curl uses this address for that name and port, so the URL keeps the real name that the certificate is checked against.' },
      { part: '/health', meaning: 'the page each site answers with its name and a token that changes.' },
    ],
    mistakes: [
      { attempt: 'curl -sS https://example.clinic.test/health', error: 'Could not resolve host',
        meaning: 'The system resolver does not know the lab\'s zone. The clinic names live on the lab name server (port 5353), so use --resolve or dig @127.0.0.1 -p 5353.' },
      { attempt: 'dig @127.0.0.1 -p 5353 nothing-here.clinic.test', error: 'NXDOMAIN',
        meaning: 'The lab name server answers that the name does not exist. That is a name problem, not a port or certificate problem.' },
      { attempt: 'curl -sS --cacert ~/ca/clinic-ca.pem https://127.0.0.1:1/health', error: 'Connection refused', verify: 'skip',
        meaning: 'Nothing listens on that port: the TCP connection is refused before any TLS happens.' },
    ],
    alternatives: [
      '`openssl s_client -connect 127.0.0.1:PORT -servername NAME -CAfile ~/ca/clinic-ca.pem -verify_hostname NAME < /dev/null` shows `Verify return code` and the names on the certificate.',
      '`getent hosts NAME` asks the system resolver, which in this lab does not know the clinic names; `dig @127.0.0.1 -p 5353 NAME +short` prints only the answer.',
    ],
    realWorld: 'Real incidents read the same way: DNS first, then the network path, then the certificate. A hostname mismatch usually means someone used an alias, an old name or an address instead of the name on the certificate.',
    defensive: 'Keep verification on in scripts and tools. If a certificate is wrong, the fix is to issue the right one or use the right name, not to stop checking.',
    question: 'Which of the three problems would a `-k` flag have hidden from you, and what would you have believed instead?',
  },
};
