# Dragon Tales — proof of concept v1.2

A cozy dragon collection game. No store, no ads, no energy, one currency.

## Run it

Static files, no build step. Any static server works:

```
python3 -m http.server 8080
```

Then open `http://localhost:8080` on a phone-sized screen.

## The first ten minutes

You start with an empty island, 700 gold, and one hatchery. There are no dragons yet.

1. Tap the hatchery, tap **Buy egg**, and pick an element for 110 gold.
2. The egg sits on the hatchery card as a timer. When it says **Hatch**, tap it.
3. A sheet asks which habitat the hatchling should move into. If you have none, it offers **Build a habitat**.
4. Build a habitat that matches the dragon's element, then hatch again and pick it. The dragon moves in and starts earning gold.
5. Tap a dragon when a coin bubble is over it to collect. Tap a dragon with no bubble to see its card.
6. Build a **Food Farm**, plant a crop, harvest it, then feed the dragon on its card to level it up.

## What works

- **Island** — a big terrain plate (1600 × 2844 world pixels). Drag to pan, pinch or scroll to zoom, double-tap to jump in or back out. The furthest out shows the whole island.
- **Grid snap** — the island is divided into 80 × 70 tiles. Buildings always land on a tile, and a faint grid appears while you drag one. The camera locks during the drag so the island never slides under your finger.
- **Build menu** — a full-screen grid of everything you can place, with art, description and price. Tap a tile to buy and drop it in view. Tap empty space in the menu to close it.
- **Homes** — dragons live in habitats or nowhere. Two per habitat, and the habitat must match one of the dragon's elements. They never roam: each one stands in its own slot in front of its home and moves with the building.
- **Hatching** — eggs never hatch on their own. You choose the habitat, and the dragon goes there.
- **Gold** — only dragons earn, and only while housed. Each dragon fills to its own cap; the coin bubble appears at half full and stays until you collect it. Buildings and the hatchery earn nothing.
- **Food** — farms grow sunberries, honeydew or emberfruit for gold. Harvest to add food to your pantry.
- **Feeding** — five food per feed, twelve xp. Levels raise a dragon's earning rate and its gold cap.
- **Breeding** — pick two parents in the Nest. The baby is the union of both parents' elements, so it is never a plain base dragon unless both parents are the same base dragon.
- **Pity** — a new species is guaranteed within four breeds.
- **Codex** — twelve species, undiscovered ones shown as silhouettes.
- **Save** — automatic, in localStorage, survives a reload.

## Known gaps

- No combat. The duel screen from the concept pass is not built.
- Nine element pairs have no dragon: Fire + Nature, Fire + Air, Fire + Light, Water + Nature, Water + Dark, Water + Light, Air + Nature, Air + Dark, Light + Dark.
- The breeding cave art exists but breeding still happens on the Nest tab.
- Farms have one plot each; there is no upgrade path yet.
- Timers are short for testing (20 s eggs, 25 s breeds, 25 s sunberries). Real values live in `CONFIG` and `CROPS` in `js/data.js`.

## Layout

```
index.html          markup for island, HUD, dock, build, nest, codex
css/style.css       all UI chrome, no baked art
js/data.js          world, elements, species, buildings, crops, tunables
js/state.js         save/load, gold, food, homes, farms, placement, breeding
js/world.js         camera: pan, pinch, double-tap zoom, conversions
js/ui.js            rendering, cards, sheets, drag and tap handling, screens
js/main.js          boot and loops
art/build/          trimmed and compressed sprites used by the game
art/PROMPTS.md      art prompts for dragons and buildings
tools/optimize_art.py   trims and compresses art into art/build
tools/shoot.py          screenshots the game at iPhone size and reports errors
```

## Adding a dragon

Add an entry to `SPECIES` in `js/data.js` with a name, elements, tier, sprite, egg, and a rate, then drop the sprite into `art/build/`. Breeding is derived from elements, so nothing else needs to change: the game finds the species whose element set equals the parents' union.
