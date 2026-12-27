# Development prompts

[한국어](PROMPTS.ko.md) · [Back to the README](README.md)

I built this project by vibe coding with GPT-6.3 Astra. These are English translations of the prompts I used, with the original Korean lightly edited to make the wording more polite.

I made further changes after playtesting, including adjustments to game balance, so some of the initial requests differ from the current implementation.

---

### 1. Initial build

> Please build a web app for a group of people to play Secret Hitler together in person. Use Bun.js as the backend runtime and to transpile the frontend, Hono for the backend, and Svelte with Tailwind CSS for the frontend. Package everything in a single Docker image for easy deployment. Get the Pretendard web font from npm and use Iconify so the build includes only the icons we actually use.
>
> Use the game rules and original board game design as references. Keep the interface uncluttered even on a phone. Please use this palette: `--dark: #363835; --darker: #2b2c2a; --cream: #fff7d6; --paper: #fbf7ea; --ink: #2b2c2a; --muted: #6d6b61; --orange: #e8813a; --fas: #c0391b; --fas-dark: #c62f2a; --line: #e2dccb;`. Make the President's placard jade green and the Chancellor's orange. The main game screen should fit on a phone without scrolling. Let players tap to zoom in on details so it feels more like an app than a website. If you think this requires Canvas instead of the DOM, please let me know first.
>
> Everyone will connect on their phones and talk in person. Connections may be unreliable, for example when a phone goes to sleep. Make sure play continues and nobody sees incorrect information. The same goes for the waiting room. Refreshing the page should restore the current state of play. (There should be no concept of a disconnected player.)
>
> I'm expecting about 13 players, so please raise the original limit of 10 to 16. For 13 players, I think eight Liberals, four Fascists and one Hitler would work well.
>
> Please leave out in-game rules help. A game master will explain the details. Focus on helping them run the game, preventing illegal moves through the interface and showing things that are hard to explain in words. There's no need to list every rule. Please leave out all audio, including sound effects.
>
> Always ask players to choose a name first, then show the existing rooms. Whoever creates a room can name it. List each room's name, player count and host, and let players tap a room to join it directly. In the waiting room, arrange the players around a tall rectangular table with rounded corners. Seat them counterclockwise in order of arrival by default. Let the host press and hold to drag players into their real-life seating order. Inside the table, use small, color-coded `boxicons:user-filled` icons in place of text to show the total player count and the Liberal and Fascist counts. Put a `lucide:chess-king` icon for Hitler in front of the Fascists, in the Fascist color. The host can kick players and start the game. Ask for confirmation when the host taps Start, then show everyone a 3-2-1 countdown before play begins.
>
> Once the game starts, show each player their role. Fascists should also see the names of their fellow Fascists and Hitler. As the rules specify, Hitler can't see the other Fascists' names. (In games with five or six players, they can see each other's names.) Keep colors and icons off the role reveal screen so someone glancing over from the next seat can't tell which side you're on. After a moment, animate the reveal shrinking into the My role button so it's clear you can check it again at any time. An envelope icon would be nice since the physical game uses envelopes.
>
> For the game screen, adapt the policy board to mobile with five or six horizontal rows, each a few dozen pixels high. Write each Fascist power across its row. When a policy fills a space, blur the row (`blur`) and overlay an icon like `boxicons:check-circle-filled`. Use a colored background and white text to highlight the spaces where electing Hitler as Chancellor would give the Fascists the win.
>
> At the start of the game, ask the host who the first President is. Display the President's placard below that player's avatar. Ask the President to nominate a Chancellor. Disable ineligible candidates, such as the previous Chancellor.
>
> Let players vote by dragging a Ja or Nein card forward, as in _Slay the Spire_. Show each player's ballot under their avatar for the duration of that government. Show how many cards are in the policy draw pile and the discard pile. When the discards are shuffled back into the draw pile, add a subtle animation of small cards flying across.
>
> Have the President choose one of three randomly drawn cards to discard, then let the Chancellor choose which of the remaining two policies to enact. Ask for confirmation if a Liberal President tries to discard the only Liberal card or a Fascist President tries to discard the only Fascist card. Also ask for confirmation if the Chancellor tries to enact a policy for the opposing side.
>
> After a policy passes, move to a discussion round. The host should be able to tap Next to move on to the next President without any extra steps. Implement the Fascist policy powers too. Take visual cues from _Among Us_ or _Goose Goose Duck_ so everyone can tell at a glance who's doing what and which policy triggered it. When an election fails, move the election tracker and build suspense with a message like `If n more elections fail, the top card of the policy deck will be drawn and enacted.` Once the veto power is available, show the Chancellor a yellow `Discard policies` button with a `boxicons:stamp` icon. When they tap it, tell everyone the Chancellor has requested a veto and ask the President whether to accept it.

---

### 2. Deployment settings and what happens when the host leaves

> I'll deploy the project on its own domain, so please remove the QR code feature.
> Support deployment under a subpath like `https://example.com/hitler` through an environment variable. Please also create an `.env.example` file listing all the environment variables.
> When the host leaves, close the room instead of transferring the host role to someone else.

---

### 3. Adding MCP for testing with AI

> I'd like to test the game myself, but I don't have enough players. Please build an MCP server so I can test with AI players. Put a robot icon next to their names in the player list so people can tell them apart from human players. Make every action available to humans accessible through MCP as well. Add an `end_session` tool that ends the session completely without leaving the player in the waiting room. Use `MCP_ENABLED` in `.env` to turn MCP on or off (default `false`), and set the Bearer token with `MCP_API_KEY`. When an AI first connects to the MCP server and chooses a name, issue it a token. Have it send that token with subsequent MCP calls so multiple AI players can participate at the same time.

---

### 4. Interface improvements and bug fixes

> Please address the following issues.
>
> - Keep the `0/20` character counter in the room name field from wrapping when creating a room.
> - It's fine to orient the waiting room table with the host at the top. During play, always put the player using the device at the bottom center.
> - Overlay the President and Chancellor badges on the avatars above the players' names. Put ballots in the same place. Feel free to remove the `나` (Me) label.
> - Keep the same seating positions on the final role reveal and victory screen that players saw during the game.
> - Give the draw and discard piles different tap actions from the policy board. Tapping the board should show which government passed the selected policy. You can leave out the magnifying glass icon.
> - Add the Korean labels `찬성` (Yes) and `반대` (No) below Ja and Nein when voting.
> - Remember a player's name after a browser refresh so they don't land back on the name entry screen. Tapping the pencil icon in the lobby should return to that screen instead of opening a modal.
> - Show my role on my avatar so I don't have to open a separate screen. For players whose affiliations I know, such as fellow Fascists, show the same small `자유` (Liberal), `파시` (Fascist) or `히틀` (Hitler) badge in the lower-right corner of the avatar.

---

### 5. Checking seat rotation and the AI's understanding of presidential order

> When the game puts me at the bottom center, does it rotate the table so I keep the same clockwise and counterclockwise neighbors?
> The presidency moves clockwise, but an AI said it would investigate the next player and then investigated the player in the counterclockwise direction. Please check whether the MCP instructions are unclear or the AI is misinterpreting `order`. I think it would be better to send the player list in presidential succession order instead of sending `order`.

---

### 6. Experimental balance modes

(After three games with 13 AI players, I noticed some balance issues.)

> Let the host enable experimental balance adjustments in the waiting room. Give each option below its own toggle so the host can combine them. Let MCP clients know which modes are active when the game starts. Add a tappable `ⓘ` icon next to each option to show a detailed explanation.
>
> - **`"Secret" Hitler`**: Even Hitler is told they're a Fascist and doesn't know they're Hitler. The victory condition for electing Hitler stays the same. The other Fascists don't know who Hitler is either. Everyone on their team appears as a fellow Fascist. Explain on the role reveal screen that this experimental mode hides Hitler's identity.
> - **`Public Liberal`**: When the President investigates a player's loyalty, reveal that player's party membership to everyone. Warn the President that the result will be public. If a Fascist tries to investigate another Fascist, ask them to confirm that they really want to proceed.

---

### 7. Discussing balance ideas unique to online play

> Are there any other balance adjustments that would be hard to implement in person but possible online? It would be even more fun if they had a historical basis. I thought about a role like the Auditor in Mafia that could audit the President or Chancellor (working title `Audit Office`). I put it on hold because I wasn't sure whether it fit the history of the Weimar Republic. Please let me know if there are any historical precedents worth looking into.

(I received five suggestions and asked for all five to be added.)

---

### 8. Making the host's job easier

> Please add two features for the host.
>
> - Add a large yellow button at the bottom of the first President selection screen so the host can draw a name at random.
> - During play, let the host tap the player list button in the upper left and use a button in the resulting modal to end the game and return to the waiting room.

---

### 9. Showing a random selection and refining the end of the game

> If the first President was drawn at random, make that clear to the other players too, including those using MCP.
> When the host ends the game, show a results screen where everyone can see the players' roles before returning to the waiting room.
