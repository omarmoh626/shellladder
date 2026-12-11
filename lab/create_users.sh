#!/bin/sh
# Create rung00..rung33 with fixed IDs 11000+N. Passwords stay locked until provisioned.
set -eu
n=0
while [ "$n" -le 33 ]; do
  name=$(printf 'rung%02d' "$n")
  id=$((11000 + n))
  groupadd -g "$id" "$name"
  useradd -m -u "$id" -g "$id" -s /bin/bash -c "ShellLadder level $n" "$name"
  chmod 750 "/home/$name"
  n=$((n + 1))
done
