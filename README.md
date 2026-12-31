# Mini-games

A collection of small browser games made with Claude. Each one is a single page that runs on a phone or a computer, with no build step.

| Game | Folder |
| --- | --- |
| Vector Grand Prix: turn-based racing on eleven circuits | [`vector-grand-prix/`](vector-grand-prix/) |
| Redline Ladder: one-button drag racing | [`redline-ladder/`](redline-ladder/) |
| Bubble Drop: parachute-timing race | [`bubble-drop/`](bubble-drop/) |
| Claw Snatch: spot-the-tile reaction game against the cats | [`claw-snatch/`](claw-snatch/) |
| Snake Tron: two snakes, growing tails, one arena | [`snake-tron/`](snake-tron/) |
| Slot Racer: throttle-only slot-car racing on two-lane tracks, with a track builder | [`slot-racer/`](slot-racer/) |
| Troll Trouble: match the number on each troll's tummy to the Fairy, Princess or Mermaid | [`troll-trouble/`](troll-trouble/) |
| Spider Snatch: tap the spiders before they steal the things on the floor | [`spider-snatch/`](spider-snatch/) |
| Gift Express: fire matching gifts into a train's wagons before it reaches the tunnel | [`gift-express/`](gift-express/) |
| Snowman Slalom: roll three snowballs down a mountain and stack them into a snowman | [`snowman-slalom/`](snowman-slalom/) |
| Howzat!: cricket batting, swipe to hit the ball into the gaps | [`howzat/`](howzat/) |
| Fleabag: put your fleas on an itchy dog, turn the tail, and take back any that jump | [`fleabag/`](fleabag/) |
| Potting Shed: snooker, English billiards and cricket with a pull-back cue, spin, and fifteen opponents to win trophies from | [`potting-shed/`](potting-shed/) |
| Flipping Burgers: grill, flip and serve burgers from a van before the queue loses patience | [`flipping-burgers/`](flipping-burgers/) |
| Pirate Broadside: secret orders, two ships or two fleets, every turn at once | [`pirate-broadside/`](pirate-broadside/) |
| Mastermind: crack the hidden colour code, set by the computer or a friend | [`mastermind/`](mastermind/) |
| Snooker Room Tycoon: run a snooker club in 3D, from one back room to a grand hall | [`snooker-room-tycoon/`](snooker-room-tycoon/) |

## How it fits together

- `index.html` is the home page. It builds the grid of game cards from `games.json`, with a search box (title, description and tags) and a choice of order.
- Each game lives in its own folder as `index.html`, with a `thumb.jpg` for its card.
- `back.js` adds the "← All games" link to the top of every game page, and notes when the game was opened for the home page's "Recently played" order. Each game loads it with `<script src="../back.js" defer></script>`. It also runs the folding "How to play" sections: wrap the instructions in `<details class="mg-fold" data-first><summary>How to play</summary>…</details>` and they are open on someone's first visit and folded after that.
- `net.js` lets browsers play each other online with a four-letter room code, and `lobby.js` is the online menu and waiting room built on it (Claw Snatch, Redline Ladder, Bubble Drop, Vector Grand Prix, Slot Racer, Fleabag, Potting Shed and Pirate Broadside use both). See below.
- Every game saves to the browser under its own key prefix (`vgp-`, `bd-`, `redline-ladder-`, `st-`, `cs-`, `sr-`, `tt-`, `ss-`, `ge-`, `sm-`, `hz-`, `fb-`, `ps-`, `bg-`, `pb-`, `mm-`, `srt-`), so they don't overwrite each other.

## Slot Racer's track builder

Players lay pieces (straights, turns, S-bends, a bridge, an X) on a 10 by 6 grid, and any single closed loop can be raced. The pieces are listed in `PIECES` in the `engine` script of `slot-racer/index.html`. A track is stored as a short code, two characters a piece, and a share link carries that code after the `#`, so nothing is stored on a server. The code numbers pieces by their place in `PIECES`, so add new pieces at the end or old links will break. `node --test slot-racer/tests.js` checks the pieces, codes and lots of random tracks.

## Snooker Room Tycoon

The rules are in the `engine` script of `snooker-room-tycoon/index.html`, with no drawing in them. The whole club is one plain object, `S`, which is also the save. All the prices, wages and customer types are in tables at the top of that script. `MODES` holds the difficulty: there is only `tough` so far, and a gentler one is another entry there plus a choice when a club is started (`newClub` already takes the mode). `node --test snooker-room-tycoon/tests.js` checks the rules and plays whole weeks to make sure sensible play survives and greedy pricing goes bust.

The 3D view uses three.js (0.188), bundled in `lib/three.min.js` as the global `THREE` so any other game can use it. Every model is built in code, and the view only reads `S`.

Frames are real. The rules roll the balls for every shot (`takeShot`, `roll`, `afterShot`), so winners, breaks and league results hold at any speed, and the view rolls the same shot again to show it. Regulars are in `S.regs`, the rival club in `S.rival` and the league in `S.league`. `update` brings a save from before those existed up to date, so add to it when `S` gains something new.

## Adding a game

1. Make a folder named after the game and put its page in it as `index.html`.
2. Add `<script src="../back.js" defer></script>` before `</head>`.
3. Add a `thumb.jpg` screenshot, about 16:10.
4. Add an entry to the end of `games.json`. The order there is the order the games were added, which "Newest first" relies on.
5. If the game saves anything in `localStorage`, give its keys a prefix of its own.

## Running it locally

Serve the folder with any static server, for example `python3 -m http.server`, and open http://localhost:8000. Opening `index.html` straight from disk won't load `games.json`.

## Online play

`net.js` connects browsers peer to peer, so the site stays static with no server of its own. One player hosts and gets a four-letter code (and an invite link, `?join=CODE`); the others join with it. Every guest connects to the host only. The free public PeerJS server only introduces the two browsers. After that, messages go directly between them, or through PeerJS's relay on networks that block direct connections. PeerJS itself is bundled in `lib/` and is loaded only when someone opens a room.

To add it to a game, load `<script src="../net.js"></script><script src="../lobby.js"></script>` and call `MGLobby.create({...})`. The lobby gives the game the online menu (your name, Host, Join with a code), the waiting room with who's in, the share link, player ids (`h0` is the host), people leaving, and "play again" once everyone is ready. The game passes its own words and CSS classes, so each lobby looks like the game it's in, and keeps only its own rules and messages. The comment at the top of `lobby.js` lists the options; Bubble Drop's is a compact example. Under it, `net.js` has the connection itself (`MGNet.host` and `MGNet.join`), which a game rarely needs directly. The pattern that works best is the one Claw Snatch uses: the host's browser is the referee and owns all randomness, and the guest sends only its inputs. For reaction games, each browser times its own player from when something appears on that screen, so lag doesn't decide who was quicker. Redline Ladder does it another way: each browser drives its own car and sends only the moments of its launch and shifts, along with the physics tick each was applied on. The other browser replays those on the rival car and gets exactly the same run. Bubble Drop works the same way: bubbles fall in fixed time steps, so a jump time and a parachute time are all another browser needs to replay a bubble exactly. The host plans the computer bubbles and sends the official result of each round. Vector Grand Prix is turn-based, so the host runs the race and checks every move: a guest sends the spot it picked, and the host sends back each change to the cars. A guest swaps its own car into slot 0 of its copy, so the race engine needs no changes for "you". If someone leaves mid-race, the AI drives their car. Fleabag is turn-based too: the host makes every random pick, guests send where their flea goes and how far round they have twisted the tail, and a computer player takes over from anyone who leaves. Potting Shed works out each shot in full on the browser of whoever played it, and sends the shot with where every ball ends up. The other browser plays the same shot and then takes those positions, so the two tables can't drift apart. Slot Racer is real-time, so it uses Redline Ladder's idea on every physics step: each browser drives its own car in fixed 4 ms steps and sends its throttle, tagged with the step, and the other browser replays it exactly. The rival is drawn a fraction of a second ahead of what has arrived, guessing the throttle stays put. Online races only use tracks with no X, so the cars can never touch, and each driver's own result is the official one. Pirate Broadside has secret, simultaneous turns: the host waits for every captain's orders, sends them out together, and each browser works out the same result from them and the shared map seed. Its rules are in the `engine` script of `pirate-broadside/index.html`, checked by `node --test pirate-broadside/tests.js`. Fleet battles (2v2 to 5v5) use the same rules with more ships. Online, either two players command a whole fleet each, or up to ten sail one ship each: the host deals out the ships, sails the empty ones and those of anyone who leaves, and gives a player whose ship sinks one the computer was sailing.

To test without the internet, run a PeerJS server locally (`npx -p peer peerjs --port 9000`) and set `window.MGNET_OPTS={host:'localhost',port:9000,path:'/',secure:false}` before `net.js` loads.
