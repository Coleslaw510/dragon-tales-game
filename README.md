# Dragon Tales — proof of concept v1.1

A cozy dragon collection game. No store, no ads, no energy, one currency.

## Run it

Static files, no build step. Any static server works:

```
python3 -m http.server 8080
```

Then open `http://localhost:8080` on a phone-sized screen.

## The first five minutes

You start with an empty island, 700 embers, and one hatchery. There are no dragons yet.

1. Tap the hatchery, choose **Buy egg**, and pick an element.
2. The egg shows up on the hatchery card as a timer. When it is ready, tap **Hatch**.
3. The hatchling has nowhere to live, so the Build tab gets a red dot. Open **Build** and place a habitat that matches its element.
4. The dragon moves into the habitat and starts dropping embers. Tap it, or tap **Collect**, to pick them up.

## What works

- **Island** — one large terrain plate. Drag to pan, pinch or scroll to zoom. You can pull back far enough to see the whole island at once.
- **Grid snap** — the island is divided into 80 × 70 tiles. Buildings always land on a tile, and a faint grid appears while you drag one. The camera is locked during the drag so the island never slides out from under your finger.
- **Build** — tray of habitats. Tapping a card buys it and drops it near the middle of the view. Placement is checked: no building off the grass, none on top of another building.
- **Homes** — dragons only live in habitats, two per habitat, and the habitat must match one of the dragon's elements. Dragons never roam: they stay in front of their habitat. Take the habitat away and they wait for a new one.
- **Hatchery** — the building on the island is where eggs are bought and hatched. Egg timers tick live on its card.
- **Breeding** — pick two parents in the Nest. The outcome is the union of both parents' elements, so the baby is never a plain base dragon unless both parents are the same base dragon. If no dragon exists for that pair yet, the screen says so and the breed button stays off.
- **Pity** — a new species is guaranteed within four breeds.
- **Codex** — twelve species, undiscovered ones shown as silhouettes.
- **Save** — automatic, in localStorage, survives a reload.

## Known gaps

- No combat. The duel screen from the concept pass is not built.
- Six of the twelve species have no sprite yet and fall back to a grey silhouette.
- Nine element pairs have no dragon: Fire + Nature, Fire + Air, Fire + Light, Water + Nature, Water + Dark, Water + Light, Air + Nature, Air + Dark, Light + Dark.
- Timers are short for testing (20 s eggs, 25 s breeds). Real values live in `CONFIG` in `js/data.js`.
- The tunnel link dies when the sandbox sleeps. The GitHub Pages link is the stable one.

## Layout

```
index.html          markup for island, HUD, dock, nest, codex
css/style.css       all UI chrome, no baked art
js/data.js          elements, species, buildings, tunables
js/state.js         save/load, economy, homes, placement rules, breeding
js/world.js         camera: pan, pinch zoom, world/screen conversion
js/ui.js            rendering, drag and tap handling, screens
js/main.js          boot and loops
art/build/          trimmed and compressed sprites used by the game
art/PROMPTS.md      art prompts for dragons and buildings
tools/optimize_art.py   trims and compresses art into art/build
tools/shoot.py          screenshots the game at iPhone size and reports errors
```

## Adding a dragon

Add an entry to `SPECIES` in `js/data.js` with a name, elements, tier, sprite, egg, and a rate, then drop the sprite into `art/build/`. Breeding is derived from elements, so nothing else needs to change: the game finds the species whose element set equals the parents' union.
