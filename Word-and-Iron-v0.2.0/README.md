# Word & Iron · 0.2.0

A Wild West typing game by Camelot Studios for solo practice and private rooms with 2–6 players.

## Start a game

Run `npm start` with Node.js 20 or newer in the folder containing package.json. No runtime package installation or database is needed. Open **http://localhost:3000**. Try two browser windows with different player names to play a duel locally. Use separate browser profiles if you want independent local stats.

To play the range offline, open public/index.html. For a single portable file containing all the art, run `npm run practice` and open the resulting HTML in a browser. The export command leaves existing files untouched. To choose a new output name use `npm run practice -- MyPractice.html`.

## GitHub and Render

Upload the extracted contents to the root of your GitHub repository. Keep the public/art folder with its original filenames. Use a Node web service, with `npm install` for the build and `npm start` to start. A render.yaml is included. The server listens on PORT and exposes /health. Use one service instance since room state lives in memory. Everyone joins the same site URL and enters the room code. This archive contains the source and configuration. It does not publish a service.

## Play

- Click or tap anywhere on a painted target or a rival. Keyboard players can tab to a target and press Enter. A choice is final. Other players can see who has chosen, but the target stays private. After 12 seconds the server fills in any missing choices.
- At the range, your tap starts a three-second countdown. Online, the countdown begins when everyone chooses or the aiming period ends. Everyone in the room gets the same sentence and 30 seconds. The range has three difficulty and time settings.
- Type the complete line, including capitalization, spacing and punctuation. The last character fires. Each wrong character adds five percentage points of miss risk, up to 40%. Deleting a letter costs only time. Correcting a typo leaves its original risk in place. A perfect line guarantees a hit on a live target.
- In **First hit wins**, the first valid completion that lands wins the point. The server processes entries in arrival order. A miss spends the shot and leaves the round open. Two misses in a duel or a timeout without a hit award no points.
- In **Last standing**, each player has one shot. Being hit ends your turn. A shot at a fallen rival is spent. The lone survivor wins. If several survive, the earliest successful shot among them wins. No qualifying shot means no point.
- First to three wins the match. A range hit earns 4, 7 or 10 coins. A round win earns 15 and a match win adds another 45. All four finishes are cosmetic.

## Implementation and limits

The hand, sleeve and revolver are authored in Blender. Four finishes each have a shop render and nine poses. The canvas renderer uses these pre-rendered poses, illustrated character and location layers, projected hinged targets, shadows, dust, sparks and recoil. Characters use fixed poses. The game has no free camera or fully rigged 3D opponents. Artwork is included locally. Blender is only required if you rebuild the first-person art. In a separate working directory run `blender -b -t 6 -P /path/to/models/forge.py -- drifter`. Substitute copper, midnight or sunburst as needed. With sharp available to the optional packing script, run `node /path/to/models/pack.cjs` in that render directory.

The game server holds the prompt until the shared draw deadline. Network latency can still affect very close finishes. Upon completion the browser sends a record of edits to the phrase field, including corrected characters. The server replays that entry, checks the exact sentence, computes risk, and resolves one random roll. The edit list is not saved or sent to other players. This is a friendly game with client-reported input, not a tamper-proof competitive system. Paste and drop are blocked in the game field.

Records, coins and gear use the previous browser storage key. Opening a new file or a different site may use separate storage. A tab closed without using Leave can leave a seat occupied until the room expires. Rooms expire after 45 minutes of inactivity and clear on service restart. On phones, tap the entry field if the keyboard does not appear automatically.

## Tests

Run `npm test`. The suite covers two simulated clients, different viewport widths, one-click selection, early typing, miss probability boundaries, correction handling, a shared draw deadline over HTTP, late submissions, both win conditions, rewards, resets and rematches. It uses a lightweight test DOM and is independent of a browser installation.
