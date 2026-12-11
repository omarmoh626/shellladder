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
};
