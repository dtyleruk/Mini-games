# Mini-games

A collection of small browser games made with Claude. Each one is a single page that runs on a phone or a computer, with no build step.

| Game | Folder |
| --- | --- |
| Vector Grand Prix: turn-based racing on eleven circuits | [`vector-grand-prix/`](vector-grand-prix/) |
| Redline Ladder: one-button drag racing | [`redline-ladder/`](redline-ladder/) |
| Bubble Drop: parachute-timing race | [`bubble-drop/`](bubble-drop/) |
| Claw Snatch: spot-the-tile reaction game against the cats | [`claw-snatch/`](claw-snatch/) |
| Snake Tron: two snakes, growing tails, one arena | [`snake-tron/`](snake-tron/) |

## How it fits together

- `index.html` is the home page. It builds the grid of game cards from `games.json`.
- Each game lives in its own folder as `index.html`, with a `thumb.jpg` for its card.
- `back.js` adds the "← All games" link to the top of every game page. Each game loads it with `<script src="../back.js" defer></script>`.
- Every game saves to the browser under its own key prefix (`vgp-`, `bd-`, `redline-ladder-`, `st-`), so they don't overwrite each other.

## Adding a game

1. Make a folder named after the game and put its page in it as `index.html`.
2. Add `<script src="../back.js" defer></script>` before `</head>`.
3. Add a `thumb.jpg` screenshot, about 16:10.
4. Add an entry to `games.json`.
5. If the game saves anything in `localStorage`, give its keys a prefix of its own.

## Running it locally

Serve the folder with any static server, for example `python3 -m http.server`, and open http://localhost:8000. Opening `index.html` straight from disk won't load `games.json`.
