# ShellLadder lab: the learner-accessible Linux host. Ubuntu 24.04, real tools, real man pages.
FROM ubuntu:24.04 AS build
RUN apt-get update && apt-get install -y --no-install-recommends gcc libc6-dev \
    && rm -rf /var/lib/apt/lists/*
COPY helpers/ /src/
RUN mkdir /out \
    && gcc -O2 -Wall -o /out/suid_probe /src/suid_probe.c \
    && gcc -O2 -Wall -o /out/do_as /src/do_as.c \
    && gcc -O2 -Wall -o /out/uppershell /src/uppershell.c \
    && gcc -O2 -Wall -o /out/noisy /src/noisy.c \
    && gcc -O2 -Wall -DCUR_PASS='"/etc/ladder_pass/rung20"' -DNEXT_PASS='"/etc/ladder_pass/rung21"' -o /out/suconnect /src/suconnect.c

FROM ubuntu:24.04
ENV DEBIAN_FRONTEND=noninteractive LANG=C.UTF-8
# The stock image strips man pages. Undo that, then install tools and their documentation.
RUN rm -f /etc/dpkg/dpkg.cfg.d/excludes \
    && (dpkg-divert --remove --rename /usr/bin/man 2>/dev/null || true) \
    && apt-get update \
    && apt-get install -y --no-install-recommends \
        man-db manpages manpages-dev less file xxd bsdextrautils diffutils findutils grep sed gawk \
        coreutils tar gzip bzip2 xz-utils netcat-openbsd openssl openssh-server openssh-client git \
        cron procps psmisc iproute2 vim-tiny nano tmux curl ca-certificates python3 sudo acl binutils \
        nmap ncat socat telnet net-tools lsof tree jq bc zip unzip dnsutils ncurses-bin \
    && apt-get install -y --reinstall --no-install-recommends coreutils findutils grep sed diffutils \
        tar gzip bzip2 util-linux bash procps passwd login sudo \
    && rm -rf /var/lib/apt/lists/*

COPY create_users.sh /tmp/create_users.sh
# Fixed IDs: 11000+N for learners. 11900 is reserved for the app container (no lab user shares it).
RUN sed -i 's/\r$//' /tmp/create_users.sh && sh /tmp/create_users.sh && rm /tmp/create_users.sh \
    && mkdir -p /etc/ladder_pass /etc/ssh/ladder_keys /var/lib/ladder /work /run/ladder /opt/ladder-selftest \
    && chmod 755 /etc/ladder_pass /etc/ssh/ladder_keys /work && chmod 700 /var/lib/ladder

# Mission checkers (milestone D): a mission account may run only its own checker as root (and read-only-ish commands as the
# fictional staff). The checker lives in /opt/ladder, which learners cannot enter.
COPY etc/ladder-missions.sudoers /etc/sudoers.d/ladder-missions
COPY etc/mission-check /usr/local/bin/mission-check
COPY etc/ladm /usr/local/bin/ladm
RUN sed -i 's/\r$//' /etc/sudoers.d/ladder-missions /usr/local/bin/mission-check /usr/local/bin/ladm \
    && chmod 440 /etc/sudoers.d/ladder-missions && chmod 755 /usr/local/bin/mission-check /usr/local/bin/ladm \
    && visudo -c -f /etc/sudoers.d/ladder-missions && mkdir -p /srv/clinic && chmod 755 /srv/clinic

# A real OpenSSH server for the levels that need one, and the login shells of levels 25-26 (a pager) and 32 (an uppercase
# wrapper, installed by that level) as the passwd shells of rung26 and rung32.
COPY etc/sshd_ladder.conf /etc/ssh/sshd_config.d/10-ladder.conf
COPY etc/showtext /usr/local/bin/showtext
RUN sed -i 's/\r$//' /etc/ssh/sshd_config.d/10-ladder.conf /usr/local/bin/showtext \
    && chmod 755 /usr/local/bin/showtext \
    && sed -E -i 's/^session[[:space:]]+required[[:space:]]+pam_loginuid.so/session optional pam_loginuid.so/' /etc/pam.d/sshd /etc/pam.d/cron \
    && sed -i '/pam_motd/d' /etc/pam.d/sshd \
    && sed -E -i 's#^(rung26:([^:]*:){5})/bin/bash$#\1/usr/local/bin/showtext#; s#^(rung32:([^:]*:){5})/bin/bash$#\1/usr/local/bin/uppershell#' /etc/passwd \
    && [ "$(getent passwd rung26 | awk -F: '{print $7}')" = /usr/local/bin/showtext ] \
    && [ "$(getent passwd rung32 | awk -F: '{print $7}')" = /usr/local/bin/uppershell ] \
    && mkdir -p /run/sshd \
    && sshd -t

# Setuid self-test helper lives on the image filesystem (not tmpfs, not a volume: those can be nosuid).
COPY --from=build /out/suid_probe /opt/ladder-selftest/suid_probe
RUN chown rung01:rung00 /opt/ladder-selftest/suid_probe && chmod 4750 /opt/ladder-selftest/suid_probe \
    && chmod 755 /opt/ladder-selftest

# Control code, level sources and the helper programs levels copy into place: root only.
# Learners must not read how levels are built.
COPY agent/ /opt/ladder/
COPY --from=build /out/do_as /out/suconnect /out/uppershell /out/noisy /opt/ladder/bin/
RUN find /opt/ladder -type f -name '*.py' -exec sed -i 's/\r$//' {} + \
    && chown -R root:root /opt/ladder && chmod -R go-rwx /opt/ladder && chmod 700 /opt/ladder && chmod 700 /opt/ladder/verify_run.py /opt/ladder/ladm.py

STOPSIGNAL SIGTERM
ENTRYPOINT ["python3", "/opt/ladder/labd.py"]
