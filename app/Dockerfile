# syntax=docker/dockerfile:1
# ShellLadder app: web UI, API, terminal bridge. No Docker access, no lab filesystem access.
FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
# Optional: behind a TLS-inspecting proxy (some corporate networks, some antivirus) pass that proxy's
# CA bundle as a BuildKit secret so npm trusts it. See docker-compose.build-ca.yml. Not needed on a normal network.
RUN --mount=type=secret,id=extra_ca,required=false \
    set -e; \
    if [ -s /run/secrets/extra_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/extra_ca; fi; \
    npm ci --omit=dev --ignore-scripts; npm cache clean --force
COPY src ./src
COPY public ./public
# Fixed IDs. No lab user has uid/gid 11900, so lab learners cannot open the control socket.
RUN groupadd -g 11900 ladderapp && useradd -u 11900 -g 11900 -M -s /usr/sbin/nologin ladderapp \
    && mkdir -p /data /run/ladder && chown ladderapp:ladderapp /data /run/ladder
USER 11900:11900
EXPOSE 8470
CMD ["node", "--disable-warning=ExperimentalWarning", "src/server.js"]
