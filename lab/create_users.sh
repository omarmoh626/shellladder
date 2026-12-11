#!/bin/sh
# Fixed IDs, no password until a level provisions it.
#   rung00..rung34   learner accounts, UID/GID 11000+N (rung34 has no mission: the official chain ends at 33 and the capstone has its own
#                    account, cap34; rung34 exists only because level 33's bookkeeping names a "next account")
#   bench            neutral client terminal used by levels that need an outside starting point
#   ladsvc           unprivileged owner of the lab's background services
#   git27..git31     owners of the Git repositories served over SSH (levels 27-31)
#   prac00..prac08   optional practice exercises P00-P08, UID/GID 11200+k (prac05t, 11250: the SSH target of P05)
#   var01..var06     topic variations V01-V06, UID/GID 11300+k (var03t, var04t, var05t: ssh targets used by some)
#   ex01..ex12       original practical missions E01-E12, UID/GID 11400+k; fictional staff (ph_*, nu_*, hd_*, rec_*, fac_*) UID/GID 11600+
#                    without a login shell, and the department groups pharmacy, nursing, helpdesk, records, facilities (GID 11700+)
#   ex03adm, ex05adm  the SEPARATE administrator accounts of missions E03 and E05 (UID/GID 11453, 11455): the second terminal, opened only
#                    after the mission's investigation phase passes; the mission account itself never gets admin access
#   jml_*            E03's eight fictional people (UID/GID 11620+), groups jml-pharmacy ... jml-facilities (GID 11720+)
#   sc_*, svc_clinic E05's fictional people (UID/GID 11630+), the service account svc_clinic (11640) and the group sc-helpdesk (11730)
#   cap34, cap34adm  the ORIGINAL capstone (C34, the 34th playable mission, not an official level): mission account (UID/GID 11434) and its
#                    SEPARATE administrator account (11484), opened only after the investigation phase passes
#   cap_*, svc_docexport  the capstone's seven fictional people (UID/GID 11650+), the export job's account (11660), groups cap-referrals,
#                    cap-results, cap-billing (GID 11740+)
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
# Original practical missions (milestone D): not part of the official progression.
k=1
while [ "$k" -le 12 ]; do
  name=$(printf 'ex%02d' "$k")
  id=$((11400 + k))
  groupadd -g "$id" "$name"
  useradd -m -u "$id" -g "$id" -s /bin/bash -c "ShellLadder mission E$k" "$name"
  chmod 750 "/home/$name"
  k=$((k + 1))
done
# Fictional staff of a fictional clinic. No login shell, no password: only the lab (or a mission's own sudo rule) acts as them.
i=0
for who in ph_amira ph_boris nu_dalia nu_emeka hd_farah hd_goran rec_hana fac_ivo; do
  id=$((11600 + i))
  groupadd -g "$id" "$who"
  useradd -M -d /nonexistent -u "$id" -g "$id" -s /usr/sbin/nologin -c "fictional clinic staff" "$who"
  i=$((i + 1))
done
i=0
for dept in pharmacy nursing helpdesk records facilities; do
  groupadd -g $((11700 + i)) "$dept"
  i=$((i + 1))
done
# Mission-specific administrator accounts (second terminal of E03 and E05). Ordinary bash accounts; their only extra right is the
# one validated tool `ladm`, which works only for them and only after the mission's investigation phase passed.
for pair in ex03adm:11453 ex05adm:11455; do
  name=${pair%%:*}
  id=${pair##*:}
  groupadd -g "$id" "$name"
  useradd -m -u "$id" -g "$id" -s /bin/bash -c "ShellLadder mission administrator" "$name"
  chmod 750 "/home/$name"
done
# E03: eight fictional people and five department groups of their own (so nothing here touches E04's staff accounts).
i=0
for who in jml_amira jml_boris jml_dalia jml_emeka jml_farah jml_goran jml_hana jml_ivo; do
  id=$((11620 + i))
  groupadd -g "$id" "$who"
  useradd -M -d /nonexistent -u "$id" -g "$id" -s /usr/sbin/nologin -c "fictional clinic staff (E03)" "$who"
  i=$((i + 1))
done
i=0
for dept in pharmacy nursing helpdesk records facilities; do
  groupadd -g $((11720 + i)) "jml-$dept"
  i=$((i + 1))
done
# E05: fictional people, the service account the help desk may act as, and the help-desk group.
i=0
for who in sc_amira sc_dalia sc_farah sc_goran sc_hana; do
  id=$((11630 + i))
  groupadd -g "$id" "$who"
  useradd -M -d /nonexistent -u "$id" -g "$id" -s /usr/sbin/nologin -c "fictional clinic staff (E05)" "$who"
  i=$((i + 1))
done
groupadd -g 11640 svc_clinic
useradd -r -M -d /nonexistent -u 11640 -g 11640 -s /usr/sbin/nologin -c "fictional clinic service account (E05)" svc_clinic
groupadd -g 11730 sc-helpdesk
# Capstone C34 (original, not an official level): the mission account, its separate administrator account, seven fictional people,
# the account the nightly export job runs as, and the three folder groups. The people have no login shell and no password; their home
# directory is a folder every account can enter, because cron changes into the home directory before it runs a job.
for pair in cap34:11434 cap34adm:11484; do
  name=${pair%%:*}
  id=${pair##*:}
  groupadd -g "$id" "$name"
  useradd -m -u "$id" -g "$id" -s /bin/bash -c "ShellLadder capstone" "$name"
  chmod 750 "/home/$name"
done
i=0
for who in cap_amira cap_boris cap_dalia cap_hana cap_vera cap_wim cap_yara; do
  id=$((11650 + i))
  groupadd -g "$id" "$who"
  useradd -M -d /srv/clinic/cap -u "$id" -g "$id" -s /usr/sbin/nologin -c "fictional clinic staff (capstone)" "$who"
  i=$((i + 1))
done
groupadd -g 11660 svc_docexport
useradd -M -d /srv/clinic/cap/export -u 11660 -g 11660 -s /usr/sbin/nologin -c "fictional export job account (capstone)" svc_docexport
i=0
for folder in referrals results billing; do
  groupadd -g $((11740 + i)) "cap-$folder"
  i=$((i + 1))
done
