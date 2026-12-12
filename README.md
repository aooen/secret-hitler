# Secret Hitler

English · [한국어](README.ko.md)

A mobile web game for 5–16 people around one table, with a Korean interface. Players see their own secret roles and policy cards on their phones. Once installed, the game runs on a local network without internet access.

[Enable MCP](https://ro.me.kr/hitler/docs/mcp/) for mixed games with people and AI players or for AI-only tables. An AI can host a room.

## Quick Start

Run these commands from the repository root with [Bun](https://bun.sh/) 1.4.5 and [Node.js](https://nodejs.org/) 24 installed. The build includes the documentation.

```sh
bun install --frozen-lockfile
bun run build
bun start
```

[Open the game](http://127.0.0.1:3000/), enter your name and create a room. The Bun server listens on all IPv4 interfaces. Use a trusted network and share the host's LAN address with other players. Tabs in the same browser profile share one seat.

## Play a round

The host can press and hold an avatar and drag it to another seat to swap places. Start when at least five players have joined. Check your secret role and wait for the host to choose the first president or draw one at random. Swipe a ballot up to vote. After resolving the policy and any executive powers, discuss the round in person. The host advances to the next round and the presidency moves clockwise.

The host can stop the game without a winner and reveal every role.

## Experimental balance modes

The host can combine these optional modes in the waiting room. All are off by default.

- **“Secret” Hitler** shows Hitler as a Fascist, even to Hitler, until the end of the game.
- **Public Liberal** reveals investigation results to everyone.
- **Secret Ballot** publishes only the totals. Individual choices stay private even after the game.
- **Audit Office** lets one Liberal secretly inspect a discard during discussion, once per government and twice per game.
- **Parliamentary Inquiry** reveals how many policies of each color the president drew if at least a fifth of living players request it. It can succeed twice per game.
- **Presidential Countersignature** requires the chancellor to sign executive orders. One refusal per government forces the president to choose another target.
- **Sealed Minutes** reveals the two officials’ claims about their hands together and flags contradictions. Players can lie about the cards they received.

## 11–16 player extension

For 5–10 players, follow the [original game](https://www.secrethitler.com/). Larger groups keep the 9–10 player powers and 17 policies, with the following [seat distribution](shared/rules.ts).

| Players | Liberals | Fascists | Hitler |
| ------: | -------: | -------: | -----: |
|      11 |        7 |        3 |      1 |
|      12 |        7 |        4 |      1 |
|      13 |        8 |        4 |      1 |
|      14 |        8 |        5 |      1 |
|      15 |        9 |        5 |      1 |
|      16 |       10 |        5 |      1 |

## Development and deployment

Use `bun lint`, `bun fmt`, `bun run check` and `bun run test` to check style, types and game logic. Run `bun run test:table` for an HTTP game simulation or `bun run test:mobile` with Chrome installed.

For Docker, configure `.env` using [.env.example](.env.example) and run `docker compose up -d --build --wait`. Set the same `BASE_PATH` at build time and runtime. See the [deployment guide](https://ro.me.kr/hitler/docs/deployment/).

## License and credits

The code and documentation in this repository are licensed under the [MIT License](LICENSE); the third-party assets below and external dependencies remain under their respective licenses.

The image assets in [public/art/](public/art/) (logo, character portraits, emblems, and ballot and policy cards) and the core game rules are derived from [Secret Hitler](https://www.secrethitler.com/) (Mike Boxleiter, Tommy Maranges, Max Temkin, and Mac Schubert / Goat, Wolf, & Cabbage LLC) under the [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) license. Any distribution or deployment that includes the assets in [public/art/](public/art/) remains subject to CC BY-NC-SA 4.0 (NonCommercial, Attribution, ShareAlike); to reuse only the MIT-licensed source code under MIT terms, remove or replace these assets and all _Secret Hitler_ branding.

The Korean assets are adapted from the Korean Print & Play edition translated and prepared by 백지훈, with outlines and colors retouched for the web.

Bundled fonts and icons remain under their respective licenses: [Pretendard](public/licenses/pretendard.txt) (SIL OFL 1.1), [Lucide](public/licenses/lucide.txt) (ISC/MIT), and [Boxicons](public/licenses/boxicons.txt) (MIT).

This is an unofficial, non-commercial open-source project adapted from the board game _Secret Hitler_ (Mike Boxleiter, Tommy Maranges, Max Temkin, and Mac Schubert / Goat, Wolf, & Cabbage LLC) and is not affiliated with or endorsed by its creators or publisher. We respect trademark rights in the United States and other jurisdictions; the repository name `secret-hitler` is used merely as a codename, and we are happy to rename the project upon request from the rights holder.
