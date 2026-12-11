// What a learner would type, one line per level. Used by the batch tests and by the fresh-instance replays.
// These are TEST data. They live in tests/, which the lab and the learner never see.
export const SOLUTION = {
  1: 'cat ./-',
  2: "cat -- '--spaces in this filename--'",
  3: 'cat inhere/.unlisted',
  4: 'cat "$(grep -I -l . inhere/-file*)"',
  5: 'cat "$(find inhere -type f -size 1033c ! -executable -exec grep -Il . {} +)"',
  6: 'cat "$(find / -user rung07 -group rung06 -size 33c 2>/dev/null)"',
  7: 'grep millionth data.txt | cut -f2',
  8: 'sort data.txt | uniq -u',
  9: 'strings data.txt | grep === | grep -o "[[:alnum:]]\\{32\\}"',
  10: 'base64 -d data.txt',
  11: "tr 'A-Za-z' 'N-ZA-Mn-za-m' < data.txt",
  12: 'd=$(mktemp -d) && cd "$d" && xxd -r ~/data.txt > f && while :; do case "$(file -b f)" in gzip*) zcat f > g;; bzip2*) bzcat f > g;; POSIX\\ tar*) tar -xOf f > g;; *) break;; esac; mv g f; done; cat f; cd ~; rm -rf "$d"',
  13: 'ssh -i sshkey.private -o StrictHostKeyChecking=accept-new rung14@localhost cat /etc/ladder_pass/rung14',
  14: 'nc localhost 30000 < /etc/ladder_pass/rung14',
  15: 'openssl s_client -connect localhost:30001 -quiet < /etc/ladder_pass/rung15',
  16: `for p in $(nmap -p31000-32000 localhost -oG - | grep -o '3[12][0-9][0-9][0-9]/open' | cut -d/ -f1); do timeout 5 openssl s_client -connect localhost:$p -quiet < /etc/ladder_pass/rung16 2>/dev/null | grep -q BEGIN && { timeout 5 openssl s_client -connect localhost:$p -quiet < /etc/ladder_pass/rung16 2>/dev/null | sed 1d > ~/k17; chmod 600 ~/k17; ssh -i ~/k17 -o StrictHostKeyChecking=accept-new rung17@localhost cat /etc/ladder_pass/rung17; break; }; done`,
};
