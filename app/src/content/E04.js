export default {
  id: 'E04',
  number: 304,
  kind: 'extra',
  label: 'Mission E04',
  unlock: { after: 'L19', note: 'Opens when you finish Level 19.' },
  title: 'Who can open the dispensing log?',
  objective:
    'A shared log `/srv/clinic/e04/dispensing/log.csv` must be readable and writable by the pharmacist `ph_amira`, readable but not writable by the technician `ph_boris`, and closed to the nurse `nu_dalia` and the help-desk worker `hd_goran`. Something in the permissions or ACLs is wrong, and it is different each time. Find it, repair the smallest thing, prove each person can or cannot do what they should, then run `mission-check`.',
  context: {
    where: 'Terminal: target',
    host: 'lab',
    user: 'ex04',
    start: '/home/ex04',
    note: 'Original practical mission. The staff are invented. You own the folders, so you may change their ACLs. A warm-up folder, `/srv/clinic/e04w`, is there to practise `setfacl` before the real thing.',
  },
  commands: ['getfacl', 'setfacl', 'ls', 'stat', 'sudo', 'namei'],
  concepts: [
    'Ordinary permissions give three sets: owner, group, other. An ACL adds entries for named users and groups, so one person can have access without changing the others.',
    'A person can open a file only if they can also search (execute, `x`) every directory on the way to it. `namei -l PATH` lists the permissions along a path.',
    'With ACLs, the group digit of `ls -l` shows the mask. The mask limits every named-user entry and the owning group. `getfacl` prints `#effective:` where the mask cuts an entry down.',
    '`setfacl -m u:NAME:rw FILE` adds or changes an entry. `-x` removes one entry, `-b` removes all extended entries. Setting named entries does not change what `other` can do.',
    '`sudo -u NAME CMD` runs a command as that person. Here only `id`, `ls`, `cat`, `test`, `touch` and `tee` are allowed that way: enough to test access, not to change anything as them.',
    'The smallest repair is the one that removes the fault and nothing more. `chmod 777` also "fixes" it by giving access to everyone.',
  ],
  docs: [
    { label: 'man acl', why: 'how permission checks run, including the mask' },
    { label: 'man getfacl', why: 'reading ACLs and the effective permissions' },
    { label: 'man setfacl', why: '-m, -x, -b and the mask option -n' },
    { label: 'man namei', why: 'permissions along a path' },
  ],
  hints: [
    'Test as the people, not as yourself: `sudo -u ph_amira cat /srv/clinic/e04/dispensing/log.csv`. Which of the four tests does not behave as it should?',
    'Look at `getfacl` on the file and on both folders above it, and at `namei -l`. Check the `#effective:` comments and whether the person needs `x` on every folder.',
    'Three different faults are possible: a mask that cuts an entry down, a folder on the path where the person has no `x`, or the right access given to the wrong person. Fix the one you found, then re-run all four tests.',
  ],
  solution: {
    commands: [
      'getfacl /srv/clinic/e04/dispensing/log.csv; namei -l /srv/clinic/e04/dispensing/log.csv',
      'setfacl -m m::rw /srv/clinic/e04/dispensing/log.csv        # if the mask was the fault',
      'setfacl -m u:ph_amira:x /srv/clinic/e04 /srv/clinic/e04/dispensing   # if she could not traverse',
      'setfacl -x u:nu_dalia /srv/clinic/e04 /srv/clinic/e04/dispensing /srv/clinic/e04/dispensing/log.csv; setfacl -m u:ph_amira:rw /srv/clinic/e04/dispensing/log.csv   # if the wrong person had it',
      'mission-check',
    ],
    text: 'Read the effective permissions, fix only the entry or mask that is wrong, and test the four people again. Only one of the three faults is present each time.',
  },
  debrief: {
    why:
      'Access to a file is the result of several layers: the permissions of every folder on the path, the file\'s own owner/group/other bits, the named ACL entries and the mask that caps them. The wrong layer can be hidden behind a right-looking entry. Testing as the real person is what shows the outcome.',
    breakdown: [
      { part: 'getfacl FILE', meaning: 'prints owner, group, named entries, the mask, and `#effective:` for any entry the mask reduces.' },
      { part: 'namei -l PATH', meaning: 'shows owner and mode of each directory in turn, so a missing search right stands out.' },
      { part: 'setfacl -m m::rw FILE', meaning: 'sets the mask. It is the upper limit for named users and the owning group.' },
      { part: 'setfacl -x u:NAME FILE', meaning: 'removes one person\'s entry and leaves the rest untouched.' },
      { part: 'sudo -u ph_amira cat FILE', meaning: 'tries the read as that person, with their real access, and reports success or failure.' },
    ],
    mistakes: [
      { attempt: 'sudo -n -u ph_amira /bin/bash', error: 'password is required',
        meaning: 'The rule lets you run only a short list of test commands as the staff, not a shell. Anything else would need a password, and you have none.' },
      { attempt: 'sudo -n -u root id', error: 'password is required',
        meaning: 'Only the eight invented staff accounts can be tried. Root is not one of them.' },
      { attempt: 'setfacl -m u:ph_amira:rw /nonexistent/file', error: 'No such file or directory',
        meaning: 'The path must exist; `setfacl` changes nothing and says so.' },
    ],
    alternatives: [
      'Replace the whole ACL in one go with `setfacl --set` (list every entry). Powerful, but one forgotten entry removes someone\'s access.',
      'Use a group instead of named users: make a department group and give the group access. Better for many people, and the usual choice outside a lab.',
    ],
    realWorld: 'Access complaints are almost always one of three things: the person cannot reach the folder, an entry is cut down by a mask, or the permission went to the wrong person. Checking as the person settles which.',
    defensive: 'Prefer groups to named users, never use `chmod 777` as a repair, and test both that the right person succeeds and that the wrong person fails.',
    question: 'A named entry says `rw-` but `getfacl` prints `#effective:r--`. What causes this, and what would you change?',
  },
};
