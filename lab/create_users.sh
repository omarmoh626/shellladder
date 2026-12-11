#!/bin/sh
# Fixed IDs, no password until a level provisions it.
#   rung00..rung34   learner accounts, UID/GID 11000+N (34 is the original capstone's account)
#   bench            neutral client terminal used by levels that need an outside starting point
#   ladsvc           unprivileged owner of the lab's background services
#   git27..git31     owners of the Git repositories served over SSH (levels 27-31)
# 11900 is reserved for the app container; no lab user may share it.
set -eu
n=0
while [ "$n" -le 34 ]; do
  name=$(printf 'rung%02d' "$n")
  id=$((11000 + n))
  groupadd -g "$id" "$name"
  useradd -m -u "$id" -g "$id" -s /bin/bash -c "ShellLadder level $n" "$name"
  chmod 750 "/home/$name"
  n=$((n + 1))
done
groupadd -g 11500 bench
useradd -m -u 11500 -g 11500 -s /bin/bash -c "ShellLadder client workbench" bench
chmod 750 /home/bench
groupadd -g 11800 ladsvc
useradd -r -M -u 11800 -g 11800 -s /usr/sbin/nologin -c "ShellLadder services" ladsvc
n=27
while [ "$n" -le 31 ]; do
  name="git$n"
  id=$((11100 + n))
  groupadd -g "$id" "$name"
  useradd -m -u "$id" -g "$id" -s /usr/bin/git-shell -c "ShellLadder git level $n" "$name"
  chmod 750 "/home/$name"
  n=$((n + 1))
done
