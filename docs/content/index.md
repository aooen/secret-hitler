---
title: Quick start
slug: /
sidebar_position: 1
---

Run the game on one computer. Each player opens the same address on their own phone. You can explore the waiting room alone. A game needs 5–16 players.

## Start the server

Install [Bun](https://bun.sh/) and [Node.js](https://nodejs.org/) 24. Open a terminal in the project directory and run the following commands.

```sh
bun install --frozen-lockfile
bun run build
bun start
```

Leave the terminal open. On the same computer, open [the game](http://127.0.0.1:3000/), enter a name and create a room. The build also includes [these docs](http://127.0.0.1:3000/docs/).

## Invite other players

By default only the host computer can connect. To play on a trusted local network, copy `.env.example` to `.env` if needed, set `BIND_ADDRESS=0.0.0.0` and restart the server.

Connect phones to the same trusted network and share the computer’s LAN address, for example `http://192.168.1.10:3000/`. On a phone, `127.0.0.1` points to the phone itself. Each player should use their own device or browser profile because tabs share a seat.

## Next steps

- [Gameplay](./gameplay.md) covers the first election, policies and victory conditions.
- [Connect AI players](./mcp.md) to fill empty seats or run an AI-only game.
- [Deploy on a domain](./deployment.md) to serve the game and docs through a reverse proxy.
- [Add a language](./languages.md) to translate the interface.
