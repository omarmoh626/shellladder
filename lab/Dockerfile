# ShellLadder lab: the learner-accessible Linux host. Ubuntu 24.04, real tools, real man pages.
FROM ubuntu:24.04 AS build
RUN apt-get update && apt-get install -y --no-install-recommends gcc libc6-dev \
    && rm -rf /var/lib/apt/lists/*
COPY helpers/ /src/
RUN mkdir /out && gcc -O2 -Wall -o /out/suid_probe /src/suid_probe.c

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
    && apt-get install -y --reinstall --no-install-recommends coreutils findutils grep sed diffutils \
        tar gzip bzip2 util-linux bash procps \
    && rm -rf /var/lib/apt/lists/* \
    && ln -sf /usr/bin/vi /usr/bin/vim.tiny 2>/dev/null || true

COPY create_users.sh /tmp/create_users.sh
# Fixed IDs: 11000+N for learners. 11900 is reserved for the app container (no lab user shares it).
RUN sed -i 's/\r$//' /tmp/create_users.sh && sh /tmp/create_users.sh && rm /tmp/create_users.sh \
    && mkdir -p /etc/ladder_pass /var/lib/ladder /work /run/ladder /opt/ladder-selftest \
    && chmod 755 /etc/ladder_pass /work && chmod 700 /var/lib/ladder

# Setuid self-test helper lives on the image filesystem (not tmpfs, not a volume: those can be nosuid).
COPY --from=build /out/suid_probe /opt/ladder-selftest/suid_probe
RUN chown rung01:rung00 /opt/ladder-selftest/suid_probe && chmod 4750 /opt/ladder-selftest/suid_probe \
    && chmod 755 /opt/ladder-selftest

# Control code and level sources: root only. Learners must not read how levels are built.
COPY agent/ /opt/ladder/
RUN find /opt/ladder -type f -name '*.py' -exec sed -i 's/\r$//' {} + \
    && chown -R root:root /opt/ladder && chmod -R go-rwx /opt/ladder && chmod 700 /opt/ladder

STOPSIGNAL SIGTERM
ENTRYPOINT ["python3", "/opt/ladder/labd.py"]
