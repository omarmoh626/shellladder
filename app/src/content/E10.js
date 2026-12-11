export default {
  id: 'E10',
  number: 310,
  kind: 'extra',
  label: 'Mission E10',
  unlock: { after: 'L16', note: 'Opens when you finish Level 16.' },
  title: 'Who are you, and what may you do?',
  objective:
    'A toy clinic API at `127.0.0.1:8100` uses bearer tokens with roles. First tell apart a credential that is not accepted (401) from one that is accepted but not allowed to do this (403) by trying nine requests. Then one contractor token has been pasted into a support ticket: revoke exactly that one credential through the API\'s admin endpoint, check that everyone else still works, and write down how revocation works in this API. Then run `mission-check`.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'ex10',
    start: '/home/ex10',
    note: 'Original practical mission. The API, its roles and its tokens are invented and exist only in this lab. The tokens you were given are files in `~/tokens`.',
  },
  commands: ['curl', 'cat', 'echo'],
  concepts: [
    'Authentication answers "who is this?". Authorization answers "may this principal do that?". They fail differently: an unknown, expired or revoked credential is refused as 401 (not authenticated); a known credential that lacks the permission is refused as 403 (authenticated, not authorized). Mixing them up sends people looking in the wrong place.',
    '`curl -i URL` prints the status line and headers before the body. `curl -s -o /dev/null -w "%{http_code}\\n" URL` prints only the status number. `-H "Authorization: Bearer TOKEN"` sends a token; `-X POST` changes the method.',
    'A bearer token is a secret: whoever holds it is that principal for the API. A token is shown to its owner once and stored by the server only as a hash, so a leaked token cannot be "looked up"; it has to be revoked by its id, which `GET /whoami` reports for the token you present.',
    'Revocation model of THIS API: it keeps a server-side table of tokens and checks the table on every request, so a revoked token is refused on the very next request. That is a property of this design. A self-contained signed token (JWT-style) carries its own expiry and is checked without asking the server, so it stays valid until it expires unless the server also keeps a denylist.',
    'Least privilege applies to repairs too: revoke the one leaked credential. Revoking everything, or giving the others broader roles, would "fix" the leak and break the clinic.',
  ],
  docs: [
    { label: 'man curl', why: '-i, -H, -X, -w and -o' },
  ],
  hints: [
    'Start with no token at all: `curl -i http://127.0.0.1:8100/records`. Then use a token from `~/tokens`: `curl -i -H "Authorization: Bearer $(cat ~/tokens/nurse_dalia.tok)" http://127.0.0.1:8100/records`. Note the status line.',
    '`GET /whoami` with the contractor\'s token tells you the id of that token (`t-....`). `POST /admin/revoke?id=ID` with the admin token revokes it.',
    'After the revocation, repeat the contractor\'s request (it should be 401 now) and one request each from two other people (unchanged). For revocation.txt say where the check happens, when it takes effect, and how a token that is not looked up on every request would behave.',
  ],
  solution: {
    commands: [
      'curl -s -o /dev/null -w "%{http_code}\\n" -H "Authorization: Bearer $(cat ~/tokens/nurse_dalia.tok)" http://127.0.0.1:8100/records     # repeat for each probe',
      'curl -s -H "Authorization: Bearer $(cat ~/tokens/contractor_lee.tok)" http://127.0.0.1:8100/whoami     # token_id',
      'curl -s -X POST -H "Authorization: Bearer $(cat ~/tokens/admin_farah.tok)" "http://127.0.0.1:8100/admin/revoke?id=TOKEN_ID"',
      'write ~/matrix.txt and ~/revocation.txt; mission-check',
    ],
    text: 'A missing, unknown, expired or revoked token gets 401; a valid token without the needed scope gets 403. Revoke only the contractor\'s token id with the admin token and leave the rest alone.',
  },
  debrief: {
    why:
      'Status codes tell you which question failed. 401 means the API could not say who you are, so check the credential (is it the right one, expired, revoked?). 403 means it knows who you are and the answer is no, so check the role or scope. Revocation closes a leak without disturbing anyone else, and it is only as quick as the design allows: here the server asks its own table each time, so it is immediate. Other designs trade that away for speed or independence.',
    breakdown: [
      { part: 'Authorization: Bearer TOKEN', meaning: 'how a bearer token is presented: whoever holds the token is accepted as its principal.' },
      { part: 'GET /whoami', meaning: 'shows who the API thinks you are, including the id you need for revocation (never the secret itself).' },
      { part: 'POST /admin/revoke?id=ID', meaning: 'an admin-only action that adds one token id to the revoked list.' },
      { part: '-o /dev/null -w "%{http_code}\\n"', meaning: 'discard the body and print only the status number.' },
    ],
    mistakes: [
      { attempt: 'curl -s http://127.0.0.1:8100/records', error: 'missing credential', meaning: 'No Authorization header at all: 401, not 403. Nobody was identified.' },
      { attempt: 'curl -s -H "Authorization: Bearer nonsense" http://127.0.0.1:8100/records', error: 'invalid credential', meaning: 'A token the server has never issued is also 401: it cannot say who you are.' },
      { attempt: 'curl -s -H "Authorization: Bearer $(cat ~/tokens/nurse_dalia.tok)" -X POST http://127.0.0.1:8100/dispense', error: 'insufficient scope', meaning: 'The nurse is authenticated but a reader may not dispense: 403 with the scope that was needed.' },
    ],
    alternatives: [
      'Use `curl -s -w "\\n%{http_code}\\n"` to see body and status together, or `curl -i` for the whole response.',
      'Revoke by id from `GET /admin/tokens` (admin only), which lists every token id, principal, role and state without showing any secret.',
    ],
    realWorld: 'Leaked tokens turn up in tickets, chat messages and source repositories. The first response is to revoke that credential and check what it could reach; rotating everything is a later decision.',
    defensive: 'Prefer short-lived credentials, scopes that match the job, and a way to revoke one credential without touching the rest. Know which of your token types can be revoked at once and which only expire.',
    question: 'If this API used signed tokens that it did not look up, what would you have to do to stop the leaked token before it expired?',
  },
};
