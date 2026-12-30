# Word & Iron · 0.4.0

Camelot Studios’ Western typing game for one player at the range or 2–6 players in a private room.

## What changed in this build

- Riders fall toward the dirt. Each final pose has its own shadow under the body, hands, heels and hat. Dust lifts from the landing.
- Each hit leaves a visible mark. Body and leg hits tear clothing, hand shots leave a graze, and a surviving headshot leaves a cheek mark and a damaged hat. Select **Inspect battle wear** in the report to examine the outfit and individual hits. Pick a name to view another rider.
- In Last Standing, gear damage persists with health until the rematch. In First Hit, the marks are cosmetic and reset on rematch. At the range, a rider returns with fresh gear after a knockout.
- The gunsmith has five rebuilt original revolver silhouettes with wider, curved grips. Tap a revolver to enlarge it and compare models.
- Everyone with standard gear gets the same sentence and deadline, regardless of wounds. The existing Wayfarer assist still supplies shorter lines. A leg hit affects shot odds only.
- The room shuffles 120 standard lines of 31–34 characters, with 120 corresponding Wayfarer lines of 18–23 characters. Both use one initial capital and a period. Each room cycles through the deck before repeating. Practice also includes 48 warm-ups, 24 shorter warm-ups and 48 longer lines. Practice decks are shuffled separately on this page.

## Run and deploy

Use Node.js 20 or newer. Run `npm start` in the folder containing package.json and open http://localhost:3000. For a quick duel, open a second window and join with the room code. Separate browser profiles give each player a separate coin balance.

For a GitHub update, extract this archive at the root of the game repository. Include public/lines.js, public/art and public/music and update the server and client together. The included render.yaml uses a single Node web service with build command `npm install`, start command `npm start` and health check `/health`. The server reads PORT and keeps room state in memory. Redeploying closes active rooms. No database, third-party audio host or build-time graphics tools are required.

For the standalone range, run `npm run practice` and open the exported HTML. The file includes all art, scripts, styles and three music tracks. The export command leaves existing files untouched. To choose a new filename, run `npm run practice -- MyPractice.html`. Multiplayer requires the server.

## Play

1. Select a revolver in Gunsmith. The Drifter and Wayfarer are free. Change gear in the lobby or between rounds.
2. Tap a body part once to commit. Hover to check your odds. On phones you can choose a zone below the scene first and then tap anywhere on the rider. Tap the preset again to clear it. Keyboard players can select a preset, then tab to the rider and press Enter. A direct keyboard selection defaults to the body.
3. Aiming is private. After 12 seconds the server assigns a body shot to any active player still choosing. The countdown starts when everyone has selected or the clock runs out.
4. At the bell, type the exact line including capitalization, spaces and punctuation. Each player has 30 seconds in multiplayer. The last correct character fires automatically. All players share the same start time. Wayfarer gets a shorter line.
5. Watch the draw and the hit in the scene. Results appear next to the replay on wide screens and underneath it on phones. Each shot has one server-selected draw variation and outcome. Replay slows the exchange and never changes the roll, score or rewards. The host advances the round.

### First hit wins

The server checks completed sentences in arrival order. The first hit scores a point. A miss spends the shot and gives rivals a chance to finish. No hit means no point. Every zone scores equally. The first player to three points wins. Only a match-winning hit produces the final fall.

### Last standing

Everyone starts with 6 HP. Each surviving rider gets one shot per round. Wounds carry over. A player with positive HP can still finish the line unless disarmed. An eliminated player watches until the rematch. A shot aimed at a player who already fell is spent. A round ends when every survivor has fired or been disarmed, time expires or only one remains. The last survivor wins the match.

| Zone | Clean Drifter hit chance | Effect on hit |
| --- | ---: | --- |
| Body | 100% | 2 damage |
| Leg | 75% | 2 damage and −15 percentage points of aim next round. Multiple leg hits in one round apply the penalty once. |
| Hand | 55% | 1 damage and cancels an unused shot that round |
| Head | 45% | 4 damage |

### Range and rewards

Choose one of the two groups of three riders or the classic steel plates. Range riders retain their HP until knocked out, then return at full health on the next attempt. They demonstrate wound effects without shooting back. Plates use body odds. The three difficulties award 4, 7 or 10 coins per range hit. A round win pays 15 coins, plus 45 for a match win. Last Standing awards the combined 60 coins to the final survivor.

Each wrong character beyond your allowance costs five percentage points, capped at 40 points of typing penalty. Backspace costs time only. Fixing a typo leaves its original penalty in place. The lowest hit chance is 5%.

| Revolver | Cost | Body | Leg | Hand | Head | Typing assistance |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| The Drifter | Free | 100% | 75% | 55% | 45% | Standard line |
| Wayfarer | Free | 85% | 65% | 45% | 35% | Shorter line and one forgiven typo |
| Copperhead | 45 | 95% | 70% | 50% | 40% | Two forgiven typos |
| Midnight Trail | 90 | 95% | 90% | 75% | 45% | Standard line |
| Sunburst | 160 | 95% | 75% | 55% | 65% | One forgiven typo |

## Jukebox

The first click or keypress starts music unless you previously paused it. Open the music note for Play, Pause, track selection, previous, next and volume. The three original instrumentals play in sequence and repeat. The game turns music down during the countdown and typing. FX controls the bell and shots independently. If a browser blocks startup, open the jukebox and press Play. Some mobile browsers use the device volume control. Music preferences are stored locally.

## Artwork and implementation

The game uses original, unbranded Western designs. The Blender-authored hand and five detailed revolvers use nine pre-rendered first-person views each. Riders use separate illustrated poses for their draw, reaction, fall and final position. Canvas draws the scene, lighting effects, projected shadows, dropped revolvers, dust, sparks, recoil and hinged plates. The camera is fixed. The characters use pose animation without a live 3D skeleton.

Rebuilding the revolver art is optional. From a separate working directory run `blender -b -t 6 -P /path/to/models/forge.py -- drifter`. Repeat for wayfarer, copper, midnight and sunburst. With sharp available to the packing script, run `node /path/to/models/pack.cjs` in that render directory. Each full render also writes a JSON file of projected muzzle coordinates. If the camera or prop profile changes, update the corresponding nine pairs in the tips object in public/scene.js.

## Local data and limits

The browser keeps the previous profile key, gear, coins and records when the site address and browser profile stay the same. Different file locations may use separate storage. There are no accounts. The server checks gear identifiers and calculates odds, damage and timing. The browser holds unlocks and reports typing edits, so use private rooms with friends. On completion the server checks edits including corrected characters, then discards the edit history. Other players receive shot results and totals. Paste and drop are blocked in the typing field. Network latency can affect very close races and the moment players see a shot.

Use Leave before closing a tab to release the seat. Rooms expire after 45 minutes of inactivity and clear on server restart. On phones, tap the input field if the keyboard does not appear automatically.

## Tests

Run `npm test`. Tests use a lightweight simulated DOM, an audio test double, deterministic shot rolls and real HTTP requests. They cover targeting, timing, health, disarms, spectator rules, gear, rewards, practice, rematches, music controls, byte ranges standalone export, deck rotation and wound persistence.
