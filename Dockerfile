FROM oven/bun:1.4.5 AS bun-runtime
FROM node:24-bookworm-slim AS build
COPY --from=bun-runtime /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY LICENSE ./
COPY public public
COPY client client
COPY shared shared
COPY scripts/build.ts scripts/build.ts
COPY server/config.ts server/config.ts
COPY scripts/docs.ts scripts/docs.ts
COPY docs docs
ARG BASE_PATH=/
ARG PUBLIC_DEFAULT_LOCALE=en
RUN bun run build

FROM oven/bun:1.4.5
WORKDIR /app
ARG PUBLIC_DEFAULT_LOCALE=en
ENV PUBLIC_DEFAULT_LOCALE=$PUBLIC_DEFAULT_LOCALE BIND_ADDRESS=0.0.0.0 BASE_PATH=/ PORT=3000 DATA_DIR=/data NODE_ENV=production
COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile && mkdir /data && chown bun:bun /data
COPY --from=build /app/dist dist
COPY server server
COPY shared shared
USER bun
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=20s --timeout=4s --start-period=3s --retries=3 CMD ["bun", "server/healthcheck.ts"]
CMD ["bun", "server/index.ts"]
