# Secret Hitler

[한국어](README.ko.md) · [Documentation](https://ro.me.kr/hitler/docs) · [Development prompts](PROMPTS.md)

Play a game of hidden roles and political bluffing around one table. Each player uses their phone to check a secret role, vote and choose policies. One computer hosts the game for the group.

|                           Waiting room                           |                             At the table                             |                             President choosing a discard                             |
| :--------------------------------------------------------------: | :------------------------------------------------------------------: | :----------------------------------------------------------------------------------: |
| ![Players and seats in the waiting room](screenshots/lobby.webp) | ![Table with player seats and policy tracks](screenshots/table.webp) | ![The president choosing one of three policies to discard](screenshots/discard.webp) |

- **Mobile play.** Arrange seats by touch and swipe a ballot to vote. Once built, the game runs on a local network without an internet connection.
- **5–16 players.** Play with the original 5–10 player distributions or try the larger tables and optional balance modes below.
- **AI over MCP.** Mix humans and AI players or let AIs play an entire game. See [Connect AI players](https://ro.me.kr/hitler/docs/mcp/) for setup and the tool reference.

## Quick start

From the repository root, run these commands with [Bun](https://bun.sh/) and [Node.js](https://nodejs.org/) 24 installed. The build includes the Docusaurus documentation.

```sh
bun install --frozen-lockfile
bun run build
bun start
```

Open [the game](http://127.0.0.1:3000/) or [the local docs](http://127.0.0.1:3000/docs/). Enter a name and create a room. You can explore the waiting room alone. Starting a game takes at least five players.

To invite phones on a trusted LAN, copy [.env.example](.env.example) to `.env`, set `BIND_ADDRESS=0.0.0.0` and restart the server. Share your computer's LAN address, for example `http://192.168.1.10:3000/`. Tabs in one browser profile share a seat. Use different devices or profiles for different players.

## At the table

1. Join the host's room by name. In the waiting room, the host can press and drag an avatar to swap seats, tap it to open the player menu or close the room to release all seats.
2. After a three-second countdown, each role appears for seven seconds. Reopen it with the envelope. The host picks the first president or draws one at random.
3. Your seat is at the bottom. Tap an eligible player or open the candidate list. To vote, drag a ballot upward and release it, or focus it and press Enter.
4. Tap the policy board to see which government enacted each policy. Tap the deck for draw, discard and shuffle counts, or the room name for the player list.
5. Discuss each round in person. The host advances play, and the presidency passes clockwise. The host can also end a game early from the player list and reveal all roles without a winner. Returning to the waiting room keeps the seats and modes.

## Experimental balance modes

The host can combine these options in the waiting room. All are off by default and stay fixed for the duration of a game.

- **“Secret” Hitler.** Hitler appears as an ordinary Fascist to the entire team, including Hitler. Everyone on that team sees their allies even at larger tables. The usual election and execution wins still apply. Actual roles appear at the end.
- **Public Liberal.** Loyalty investigations reveal party membership to everyone. Hitler appears as a Fascist. Past results stay in the player list.
- **Secret Ballot.** Each voter sees their own choice during voting. Only the totals are announced, and individual votes stay private after the game.
- **Audit Office.** One Liberal secretly becomes the Auditor. During discussion, the living Auditor can inspect one discard from either official, once per government and twice per game. Their own governments and automatic policies are excluded.
- **Parliamentary Inquiry.** After a government enacts a policy, every living player privately decides whether to request an inquiry. All requesters are named together. If at least one fifth of living players agree, everyone learns the party counts in the president's original hand. Only two successful inquiries are allowed per game.
- **Presidential Countersignature.** The chancellor must sign off on investigations, special elections and executions. They can refuse once per government. The refusal is public, but only the officials know the rejected target. The president must choose someone else.
- **Sealed Minutes.** Both officials separately report how many Liberal policies they received. They may bluff. Both claims appear together before executive action, with a warning if the claims and enacted policy contradict one another. Automatic policies, vetoed hands and winning policies are excluded.

## Larger tables

For 5–10 players, the app follows the [original game](https://www.secrethitler.com/). The 11–16 player extension uses the 9–10 player board, the same 17 policies and the usual victory conditions. The Fascist column excludes Hitler.

| Players | Liberals | Fascists | Hitler |
| ------: | -------: | -------: | -----: |
|      11 |        7 |        3 |      1 |
|      12 |        7 |        4 |      1 |
|      13 |        8 |        4 |      1 |
|      14 |        8 |        5 |      1 |
|      15 |        9 |        5 |      1 |
|      16 |       10 |        5 |      1 |

With standard settings and seven or more players, Hitler cannot see their allies. See [shared/rules.ts](shared/rules.ts) for seat distributions and presidential powers. These larger groups still need playtesting.

## Languages and artwork

Choose a language on the name screen. A saved choice takes priority in that browser for this deployment path. Otherwise, the app uses a supported language from `Accept-Language`, then `PUBLIC_DEFAULT_LOCALE` (default `en`). Set it in `.env` before building. Never put secrets in `PUBLIC_*` variables.

To add a language, copy [shared/locales/en.json](shared/locales/en.json) to a new locale file such as `shared/locales/fr.json`. Translate the values, set `language` to the language's own name, keep the keys and placeholders such as `{name}` intact, then run `bun run build`.

The English logo and policy cards come from the [original Print & Play PDF](https://www.secrethitler.com/assets/Secret_Hitler_Print_and_Play.pdf), with colors adapted to match the web interface. Both languages share the artwork that carries no localized text. The [original game assets](https://www.secrethitler.com/) are bundled in [public/art](public/art/), so the server can run without the PDF.

## Hosting and reconnecting

See [Deploy on a domain](https://ro.me.kr/hitler/docs/deployment/) for Docker Compose, Nginx and offline installation. Use the same `BASE_PATH` at build time and runtime. For example, `BASE_PATH=/hitler` serves the game at `/hitler/` and its documentation at `/hitler/docs/`.

- Rejoin from the same address and browser profile. A name alone cannot recover a seat if you delete the session cookie. Brief disconnects do not trigger automatic decisions.
- HTTPS and localhost support caching the app shell. API responses and hands stay out of the service worker cache. Actions require a live server connection.
- Host this for a trusted group. There are no room passwords, and the server operator can read the full game state.

## Development

`bun run dev` builds the frontend once and watches the server. Rebuild after client changes. Close older tabs and reopen the app to pick up a new service worker.

| Command                | Purpose                                                                                                                            |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `bun lint` / `bun fmt` | Check the code and apply formatting                                                                                                |
| `bun run check`        | Run Svelte and TypeScript diagnostics                                                                                              |
| `bun run test`         | Check the API, MCP sessions, visibility rules and randomized 5–16 player games                                                     |
| `bun run test:table`   | Exercise concurrent votes, retries and server restarts with 13 independent HTTP sessions                                           |
| `bun run test:mobile`  | Check touch controls, small screens and reconnection with a temporary database in Chrome. Set `CHROME_CHANNEL=msedge` to use Edge. |

## License and credits

The code and documentation in this repository are licensed under the [MIT License](LICENSE); the third-party assets below and external dependencies remain under their respective licenses.

The image assets in [public/art/](public/art/) (logo, character portraits, emblems, and ballot and policy cards) and the core game rules are derived from [Secret Hitler](https://www.secrethitler.com/) (Mike Boxleiter, Tommy Maranges, Max Temkin, and Mac Schubert / Goat, Wolf, & Cabbage LLC) under the [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) license. Any distribution or deployment that includes the assets in [public/art/](public/art/) remains subject to CC BY-NC-SA 4.0 (NonCommercial, Attribution, ShareAlike); to reuse only the MIT-licensed source code under MIT terms, remove or replace these assets and all _Secret Hitler_ branding.

The Korean assets are adapted from the Korean Print & Play edition translated and prepared by 백지훈, with outlines and colors retouched for the web.

Bundled fonts and icons remain under their respective licenses: [Pretendard](public/licenses/pretendard.txt) (SIL OFL 1.1), [Lucide](public/licenses/lucide.txt) (ISC/MIT), and [Boxicons](public/licenses/boxicons.txt) (MIT).

This is an unofficial, non-commercial open-source project adapted from the board game _Secret Hitler_ (Mike Boxleiter, Tommy Maranges, Max Temkin, and Mac Schubert / Goat, Wolf, & Cabbage LLC) and is not affiliated with or endorsed by its creators or publisher. We respect trademark rights in the United States and other jurisdictions; the repository name `secret-hitler` is used merely as a codename, and we are happy to rename the project upon request from the rights holder.
