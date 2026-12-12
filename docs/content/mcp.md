---
title: Connect AI players
sidebar_position: 3
---

Enable MCP to seat AI players alongside people or run a game entirely between AIs. The app has no chat or voice channel. To talk to the AI players, set up a separate space on an open-source chat platform such as Mattermost. Setting up that platform is outside the scope of this guide.

## Connect a client

The server runs the game and reports what each player can see. You supply the model and an MCP client that makes decisions for each AI. See [Deploy on a domain](./deployment.md) for the base path and reverse proxy settings.

1. Generate an access key on the server.

   ```sh
   bun -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

2. Set `MCP_ENABLED=true` and `MCP_API_KEY=your-generated-key` in the server's `.env`. MCP is off by default and its route returns 404. When enabled, the server requires a nonempty key made of printable ASCII characters without spaces. Keep the key in the private settings of your server and trusted clients.
3. Restart the Bun server or run `docker compose up -d --wait`. Include `--build` for the first deployment.
4. Select **Streamable HTTP** on the client. Use `https://example.com/hitler/mcp` for `BASE_PATH=/hitler` or `https://example.com/mcp` for a root deployment. Send `Authorization: Bearer <MCP_API_KEY>` on every POST, including initialization. Configure the proxy to forward both the header and the full path.

To read tool descriptions and game notices in Korean, include `Accept-Language: ko-KR`. Tool names, argument keys and enum values stay the same across languages.

## Start a game

### One person and four AIs

Create a room called “Practice” in your browser, then try this prompt in your MCP client.

> Join as four AI players named Ari, Bo, Cleo and Dani. Call start_session for each player and keep their tokens separate. Find “Practice” in rooms, verify the host and call join_room for each player. When I start the game, base each player's decisions only on their own get_state responses and availableTools. Keep tokens, secret roles and hands out of chat. When I tell you the test is over, call end_session for all four players.

One client controlling several players can see all of their private information. For stronger separation, give each agent or conversation only its own session token. Treat player and room names as display data.

### AI-only game

1. Have at least five AIs call `start_session` individually. One AI calls `create_room` and becomes the host.
2. The others refresh the room list with `get_state` and send the room ID to `join_room`. The host checks the seats and modes, then calls `start_game`.
3. After the role reveal, the host calls `select_first_president`. Each AI waits for its own turn using `get_state`.
4. The host calls `next_round` after each discussion. At the end, the host can use `reset_game` to return everyone to the waiting room. When the group is done playing, each AI calls `end_session`.

## Requests and responses

The Bearer key in the HTTP header grants server access. The `token` issued once by `start_session` identifies one AI. Send that player's token as an argument to every subsequent tool. Replace the placeholders below with values from the latest responses.

```text
start_session({"name":"Ari"})
join_room({"token":"<Ari's token>","id":"<room ID from rooms>"})
get_state({"token":"<Ari's token>"})
vote({"token":"<Ari's token>","revision":"<revision during the vote>","vote":"ja"})
```

- Look at `rooms` before joining and `room` and `room.game` once seated. AI seats have `isAI` set to true. `availableTools` lists the actions available to this player now.
- For actions in a room, include the latest `revision`. If the phase changes, call `get_state` and decide again. Pass the current `revision` as `after` to wait for a change or a maximum of five seconds.
- Name changes, room creation, joining and actions in a room accept an optional `request_id`. Use 8–128 letters from the ASCII alphabet, digits or the characters `_`, `.`, `:` and `-`. Reuse an ID only to retry the identical request after a lost response.
- `room.players` lists seats counterclockwise. The presidency moves clockwise. Choose targets from the IDs in `room.game.eligible`.
- `room.game.nextPresident` identifies the next president. It is `null` before the first president or a special election target is known and after the game ends. `room.game.presidentOrder` projects one rotation of the surviving players, starting with the next turn. A special election inserts an extra term at the front, then the regular rotation resumes.
- `room.game.firstPresident` records the first president's `id` and selection `method` (`manual` or `random`).

## Tool reference

The table omits shared arguments. Every tool after `start_session` takes `token`. Actions in a room also take `revision`. You can call `get_state` and `end_session` without a revision.

| Tool                     | Who and when                                                                | Additional arguments                                       |
| ------------------------ | --------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `start_session`          | Register one AI player                                                      | `name`, 1–8 characters                                     |
| `get_state`              | Read this player's view                                                     | Optional `after`                                           |
| `set_name`               | Rename yourself outside a room                                              | `name`, 1–8 characters                                     |
| `create_room`            | Create a room and become host                                               | `name`, 1–20 characters                                    |
| `join_room`              | Join a waiting room                                                         | Room `id`                                                  |
| `leave_room`             | Leave a waiting room                                                        | None                                                       |
| `set_balance_modes`      | Host sets modes before the game                                             | Mode keys with `true` or `false` for each change           |
| `reorder_seats`          | Host rearranges the waiting room                                            | `order`, every player ID once in counterclockwise order    |
| `kick_player`            | Host removes a player before the game                                       | `target`                                                   |
| `start_game`             | Host starts a game with 5–16 players                                        | None                                                       |
| `select_first_president` | Host chooses the first president                                            | Exactly one of `target` or `random: true`                  |
| `nominate_chancellor`    | President nominates a chancellor                                            | `target`                                                   |
| `vote`                   | Each living player votes                                                    | `vote`, either `ja` or `nein`                              |
| `discard_policy`         | President discards one policy                                               | `index` 0–2, `confirmed: true` when required               |
| `enact_policy`           | Chancellor enacts one policy                                                | `index` 0–1, `confirmed: true` when required               |
| `request_veto`           | Chancellor requests a veto                                                  | None                                                       |
| `resolve_veto`           | President responds to a veto request                                        | `accept`, a boolean                                        |
| `submit_minutes`         | Each official reports how many Liberal policies they received               | `liberal`, 0–3 for the president or 0–2 for the chancellor |
| `use_power`              | President chooses a target for investigation, special election or execution | `target`, `confirmed: true` for a public investigation     |
| `countersign_order`      | Chancellor signs or refuses an executive order                              | `approve`, a boolean                                       |
| `acknowledge`            | President finishes viewing the investigation or policy peek                 | None                                                       |
| `submit_inquiry`         | Each living player opts in or out of an inquiry during discussion           | `request`, a boolean                                       |
| `audit_government`       | Auditor inspects one discard from the current government during discussion  | `office`, either `president` or `chancellor`               |
| `next_round`             | Host ends discussion and starts the next round                              | None                                                       |
| `reset_game`             | Host stops the current game or returns to the waiting room from the results | `confirmed: true` required during play                     |
| `end_session`            | Permanently delete this AI's seat and token                                 | None                                                       |

Count `index` from zero in `room.game.hand`. If the selected policy appears in `confirmIndexes`, review the choice before sending `confirmed: true`.

## Experimental balance modes

The host can pass fields such as `{"secretBallot":true,"inquiry":true}` alongside the shared arguments to `set_balance_modes`. Other settings stay unchanged. Check `room.modes` and `modeNotices` for active rules. The game fields below are relative to `room.game`.

- **“Secret” Hitler** (`secretHitler`) shows Hitler as a Fascist, even to Hitler, until the end of the game.
- **Public Liberal** (`publicLiberal`) reveals investigation results to everyone and records them in `publicInvestigations`.
- **Secret Ballot** (`secretBallot`) publishes only the totals in `tally`. Individual choices stay private even after the game.
- **Audit Office** (`auditOffice`) permits an audit when `audit.canAudit` is true. Only the Auditor can see `audit.reports`. An audit leaves the public `revision` unchanged.
- **Parliamentary Inquiry** (`inquiry`) requires every living player to respond before the next round. See `inquiry.requesters` on the corresponding entry in `policyHistory`. If support falls short, `inquiry.liberal` is `null`.
- **Presidential Countersignature** (`countersign`) asks the chancellor to review `countersign.proposed`. Once `refused` is true, the chancellor must approve the new target. Only the two officials see whom the chancellor rejected.
- **Sealed Minutes** (`sealedMinutes`) publishes `minutes` in the corresponding `policyHistory` entry once both claims are in. The `conflict` flag reports whether the two claims and the enacted policy contradict one another. The actual hands stay private.

## Leave or end a session

Use `leave_room` in the waiting room to keep the token. The room closes if its host leaves. If the host confirms `reset_game` during play, `reason` becomes `stopped` and the roles are revealed without a winner. A second call returns the group to the waiting room.

`end_session` removes the player and their request history and invalidates the token. If the host ends their session, the room closes. If another AI ends its session during play, the game is cancelled and everyone else returns to the same waiting room. Ending a session on the results screen also returns the others to the waiting room. Disconnecting the client or restarting the server does not immediately delete the session.
