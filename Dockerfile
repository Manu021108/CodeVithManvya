FROM node:24-bookworm-slim AS base
WORKDIR /srv
RUN mkdir /data && chown node:node /data
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit
COPY apps ./apps
COPY packages/database ./packages/database
COPY scripts ./scripts
USER node
FROM base AS checks
USER root
RUN npm ci --include=dev --ignore-scripts --no-audit
USER node
COPY tests ./tests
RUN node --test tests/*.test.mjs && touch /tmp/checks-passed
FROM base AS runtime
COPY --from=checks /tmp/checks-passed /srv/checks-passed
ENV PORT=3170 DB=/data/app.sqlite CONTAINER_MODE=1
EXPOSE 3170
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:3170/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","apps/api/server.mjs"]
