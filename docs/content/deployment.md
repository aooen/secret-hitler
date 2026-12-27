---
title: Deploy on a domain
sidebar_position: 4
---

Hono serves the game, the API and these Docusaurus pages from one origin. The examples below use a reverse proxy on the same host to provide HTTPS at `https://example.com/hitler/`.

## Start with Docker Compose

Copy `.env.example` to `.env` at the repository root. For a subpath deployment, set these values before building.

```dotenv
BASE_PATH=/hitler
PORT=3000
BIND_ADDRESS=127.0.0.1
PUBLIC_DEFAULT_LOCALE=en
```

```sh
docker compose up -d --build --wait
```

Check the game at `http://127.0.0.1:3000/hitler/`, the docs at `/hitler/docs/` and the health endpoint at `/hitler/health`. The game redirects `/hitler` to `/hitler/`.

| Setting                 | Effect                                                                                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `BASE_PATH`             | Supply a path only. Use `/` for the root or a nested path like `/games/hitler`. Keep it identical at build time and runtime so the documentation links resolve.                |
| `PUBLIC_DEFAULT_LOCALE` | Fallback if neither a saved choice nor a supported browser language is available. Defaults to `en`. The browser bundle can expose `PUBLIC_*` values. Keep secrets out of them. |
| `PORT`                  | Defaults to `3000`. Compose uses the same port on the host and inside the container.                                                                                           |
| `BIND_ADDRESS`          | Compose publishes the port on this host address, defaulting to `127.0.0.1`. Running Bun directly always listens on `0.0.0.0`.                                                  |
| `DATA_DIR`              | Stores SQLite data in `./data` with local Bun. Compose mounts the `table-data` volume at `/data`.                                                                              |

Rebuild with `docker compose up -d --build --wait` after changing `BASE_PATH` or a public build variable. For runtime-only changes use `docker compose up -d --wait`. Use `docker compose stop` and `docker compose start` to pause and resume the same installation.

For direct access from a trusted LAN, set `BIND_ADDRESS=0.0.0.0` and share the host's LAN address, for example `http://192.168.1.10:3000/hitler/`. This exposes the port on all IPv4 interfaces. Limit access to the intended network.

## Nginx

In the HTTPS `server` block, forward the entire path. Keep the upstream address in `proxy_pass` free of a trailing slash so that Nginx preserves `/hitler/`.

```nginx
location = /hitler {
    return 308 /hitler/$is_args$args;
}

location ^~ /hitler/ {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $http_host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_cache off;
}
```

If the proxy runs in another container on the same Docker network, use `http://table:3000` as the upstream. Update the proxy when changing ports or paths. Session cookies are scoped to `/hitler/api` and static caches are isolated by deployment path. Avoid caching API responses at the proxy.

## Run without Compose

```sh
docker build --build-arg BASE_PATH=/hitler -t secret-hitler:local .
docker run -d --name secret-hitler -e BASE_PATH=/hitler -p 127.0.0.1:3000:3000 -v table-data:/data secret-hitler:local
```

To take the game to an offline network, run `docker save -o secret-hitler.tar secret-hitler:local` on the build machine. Transfer the archive, run `docker load -i secret-hitler.tar` on the target and use the same `docker run` command.

## Data and access

Use a single server instance per SQLite volume. Deleting the volume removes all rooms, seats, roles and session credentials. The app assumes a trusted group. Rooms have no accounts or passwords, and the server and database administrators can read the complete game state. Restrict access at the proxy for private gatherings.

Each action, deck update, room change and request receipt is committed together. If a response is lost, the client retries with the same key. The server checks the room version, game and phase before applying a delayed action.

## Retention

Cleanup runs on startup and hourly. Rooms close after 24 hours without a poll or action from their human or AI host, even if guests keep polling. The server retains request receipts for 24 hours and removes unseated browser and AI sessions after 30 days of inactivity. Visiting the name screen alone creates no player row. On the first upgrade existing records receive a full retention period.
