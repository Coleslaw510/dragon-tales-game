# Dragon Tales — proof of concept v1.0

A cozy dragon collection game. No store, no ads, no energy, one currency.

## Run it

Static files, no build step. Any static server works:

```
python3 -m http.server 8080
```

Then open `http://localhost:8080` on a phone-sized screen.

## What works

- **Island** — one large terrain plate you pan by dragging and zoom with a pinch. Buildings sit on it in world space, so the island is much bigger than the screen.
- **Build** — tray of habitats and decorations. Tapping a card buys it and drops it near the middle of the view, then you drag it where you want it. Placement is checked: you cannot build off the grass or on top of another building.
- **Collect** — dragons and habitats fill a gold bubble over time. Tap one to collect, or use Collect to sweep the whole island. Coins fly to the counter.
- **Nest** — pick two parents, see the element ring light up, and see every possible outcome with its odds before you commit. Breed, wait 25 seconds, tap the egg to hatch.
- **Pity** — a new species is guaranteed within four breeds, shown as a counter under the odds.
- **Codex** — six species, undiscovered ones shown as silhouettes.
- **Save** — automatic, in localStorage, survives a reload.

## Known gaps

- No combat. The duel screen from the concept pass is not built.
- Dragons wander freely; they are not assigned to a habitat slot, and habitat capacity is not enforced yet.
- Only two egg sprites exist. The other four species reuse them with a CSS hue shift.
- Breeding timers are 25 seconds for testing. Real values belong in `js/data.js` under `CONFIG`.
- The link is a sandbox tunnel and dies when the sandbox sleeps.

## Layout

```
index.html          markup for island, HUD, dock, nest, codex
css/style.css       all UI chrome, no baked art
js/data.js          elements, species, buildings, breeding table, tunables
js/state.js         save/load, economy, placement rules, breeding logic
js/world.js         camera: pan, pinch zoom, world/screen conversion
js/ui.js            rendering, drag and tap handling, screens
js/main.js          boot and loops
art/build/          trimmed and compressed sprites used by the game
art/sprites, art/buildings, art/terrain.png   full-resolution originals
tools/optimize_art.py   trims and compresses art into art/build
tools/shoot.py          screenshots the game at iPhone size and reports errors
```

## Adding a dragon

Add an entry to `SPECIES` in `js/data.js` with a name, elements, tier, sprite, egg, and a rate. Add the sprite to `art/build/`. Add breeding rules in `BREEDING_RULES` keyed by the two parent elements, sorted and joined with `+`. No code changes needed.
