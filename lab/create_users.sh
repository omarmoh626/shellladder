#!/bin/sh
# Fixed IDs, no password until a level provisions it.
#   rung00..rung34   learner accounts, UID/GID 11000+N (34 is the original capstone's account)
#   bench            neutral client terminal used by levels that need an outside starting point
#   ladsvc           unprivileged owner of the lab's background services
#   git27..git31     owners of the Git repositories served over SSH (levels 27-31)
#   prac00..prac08   optional practice exercises P00-P08, UID/GID 11200+k (prac05t, 11250: the SSH target of P05)
#   var01..var06     topic variations V01-V06, UID/GID 11300+k (var03t, var04t, var05t: ssh targets used by some)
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
# Optional practice exercises (milestone C): not part of the official progression.
k=0
while [ "$k" -le 8 ]; do
  name=$(printf 'prac%02d' "$k")
  id=$((11200 + k))
  groupadd -g "$id" "$name"
  useradd -m -u "$id" -g "$id" -s /bin/bash -c "ShellLadder practice P$k" "$name"
  chmod 750 "/home/$name"
  k=$((k + 1))
done
groupadd -g 11250 prac05t
useradd -m -u 11250 -g 11250 -s /bin/bash -c "ShellLadder practice P5 ssh target" prac05t
chmod 750 /home/prac05t
# Topic variations (milestone C).
k=1
while [ "$k" -le 6 ]; do
  name=$(printf 'var%02d' "$k")
  id=$((11300 + k))
  groupadd -g "$id" "$name"
  useradd -m -u "$id" -g "$id" -s /bin/bash -c "ShellLadder variation V$k" "$name"
  chmod 750 "/home/$name"
  k=$((k + 1))
done
for pair in var03t:11350 var04t:11351 var05t:11352; do
  name=${pair%%:*}
  id=${pair##*:}
  groupadd -g "$id" "$name"
  useradd -m -u "$id" -g "$id" -s /bin/bash -c "ShellLadder variation ssh target" "$name"
  chmod 750 "/home/$name"
done
