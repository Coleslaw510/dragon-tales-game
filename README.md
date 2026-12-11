# Dragon Tales

A private, personal dragon-collecting game. No store, no ads, no energy timers, no pay-to-win.
Runs as a web app on an iPhone now; wraps into an IPA later.

Play: https://coleslaw510.github.io/dragon-tales-game/

## Keeper levels and unlocks (v3.0)

Doing things earns keeper XP: collecting gold, hatching eggs, breeding, harvesting, clearing trees,
feeding and winning battles. Your level opens up the island.

| Level | What opens |
| --- | --- |
| 1 | Fire, water and plant habitats, the farm, sunberries |
| 2 | Breeding cave, earth habitat, battles |
| 3 | Air habitat, honeydew |
| 4 | Lightning habitat |
| 5 | Ice habitat, emberfruit |
| 6 | Epic dragons |
| 7 | Light habitat, moonmelon |
| 9 | Metal habitat |
| 10 | Legendary dragons, starberries |
| 12 | Star habitat |

Common dragons are available from level 1, Rare from 3, Epic from 6, Legendary from 10.

## Timers, eggs and gems

Breeding takes 1 minute for a Common egg up to 30 minutes for a Legendary one, and the egg that comes
out goes into the hatchery and hatches on its own clock (45 seconds to 15 minutes). Crops run from one
minute to half an hour. Everything keeps counting while the app is closed.

Gems buy time: one gem per remaining minute on any egg, breeding pair or crop. This build starts you
with 25,000 gems so timers never block testing. Tap any counter in the top bar to see what it does.

## Battles

The Training Grounds unlock at keeper level 2. Pick up to three dragons that have reached level 5 and
fight a wild group of two or three. Each dragon has HP, a Tackle, one move per element it carries, and
Guard (heals 18%, once per fight). Elements are strong against a small set of others (fire beats plant
and ice, water beats fire and earth, and so on), which shows on the move buttons as strong or weak.
Winning pays gold, gems and XP.

## v2.3 — iOS cannot page-zoom the game

iOS ignores `user-scalable=no`, so a two-finger pinch could zoom the whole page instead of the
island: the HUD slid off screen and the bottom cards ended up half behind the browser bar. The page
gesture is now blocked outright (`touchstart`/`touchmove` with more than one finger,
`gesturestart/change/end`, `dblclick`), and if a zoom still lands in an in-app browser that ignores
all of that, `#app` cancels it exactly: it keeps its real layout size and is scaled by `1/zoom` onto
the visible area (`visualViewport`), so the browser's magnification lands back on natural size.
Pointer coordinates are converted back through that scale in `js/world.js` (`viewScale()`), so taps
and drags stay where the finger is. The camera's maximum zoom is also capped at 4.5x the island
instead of ~10x, so a fast pinch can't lose the map.

## v2.2 — camera you cannot get stuck in, one continuous world

**Zoom cannot wedge.** The gesture map is rebuilt whenever the set of fingers changes, a new primary
touch clears anything stale (iOS sometimes swallows a `pointerup`), three fingers are trimmed to the
two newest, and the zoom floor is re-derived from the live viewport on every gesture, resize,
rotation, `visualViewport` change and tab return. `gesturestart` is swallowed so Safari cannot
page-zoom underneath the game. Three ways out of a deep zoom: pinch in, double-tap, or tap any
island chip (which now always frames that whole island).

**One continuous world.** The 600px of sky between islands is gone: plates overlap by 120px and
cross-fade over that band, so panning from Home Island into Wildwood reads as one landscape with a
soft haze at the join instead of a wall of blue. Saves from the old spacing slide their buildings
and trees onto the new island positions (`ART_VERSION` 3).

**Codex framing.** The art AI frames every dragon differently, which left some silhouettes sitting
high in their card. `tools/optimize_art.py` now crops each dragon and egg to its visible pixels and
re-pastes it centred on a square canvas, so every card is framed identically.

## v2.0 — ten elements, three islands, breeding cave

**Elements.** Fire, Water, Earth, Air, Lightning, Plant, Ice, Light, Metal, Star. Dragons are named
after their type only — "Metal Dragon", "Light Dragon", "Fire + Water Dragon". No invented names.

**100 species.** 10 base dragons plus 90 mixed dragons: every one of the 45 element pairs has two
named dragons, taken straight from the combo sheets — fire + water makes Steam (Rare) and Fizz
(Epic), earth + plant makes Moss and Cactus, light + metal makes Coin and Gold. Rarities also come
from the sheets, so a few pairs skip Rare entirely (fire + star is Comet / Firework, plant + light is
Bloom / Sunflower). Breeding two dragons gives the union of their elements, so fire + fire returns the
Fire Dragon, while fire + water can only ever produce a Steam or Fizz dragon.

**Three islands.** Home Island plus Wildwood and Tangleroot, a swipe apart. The wild islands have
their own jungle plate, 24 palm thickets each, and their own buildable band lower down the island;
clearing a thicket costs 150 gold. Use the island chips under the title to jump between them.

**Gold comes from habitats.** A habitat holds gold for the dragons living in it: base 200, plus 12 per
resident level. A coin bubble appears once it is half full, and tapping the habitat collects it. No
more gold on individual dragons.

**Breeding is a building.** The Breeding Cave (500 gold, one per island) opens the pair-picking screen:
two parent slots, the element ring, the odds for each possible egg, and a pity counter that guarantees a
new species within four breeds. Eggs land in the hatchery and wait for you to pick a habitat.

**Dragons stay home.** A dragon is tied to a habitat slot and only wanders within a couple of steps of
it. Two dragons per habitat, matching element required.

**Everything else.** Hatchery (buy eggs at per-element prices, hatch into a chosen habitat), Food Farm
(three crops, feed dragons to level them, levels raise income and the habitat's gold cap), grid snapping
while dragging, drag-to-move buildings without the camera fighting you, codex with element and rarity
filters, offline gold accrual capped at 8 hours.

## The first ten minutes

1. Tap the hatchery, tap **Buy egg**, pick an element (prices run 100 gold for Fire to 235 for Star).
2. When the egg says **Hatch**, tap it. A sheet asks which habitat it should live in; if you have none it
   offers **Build a habitat**.
3. Build a matching habitat, hatch, and the dragon moves in and starts filling the habitat's gold pool.
4. Tap the habitat to collect. Tap a dragon to see its card, feed it, or move it.
5. Build the **Breeding Cave** (500 gold), tap it, and pair two dragons to make a mixed dragon.

## Running it

Plain HTML/CSS/ES modules, no build step. Serve the folder:

```sh
python3 -m http.server 8080
```

Then open `http://localhost:8080`. On the iPhone, open the GitHub Pages URL and use Share → Add to Home
Screen for a full-screen app.

## Files

```
index.html          markup for the islands, HUD, dock and the three screens
css/style.css       all UI styling; no baked UI art
js/data.js          content: elements, 100 species, buildings, crops, islands, trees, tuning
js/art.js           generated sprite map (art/build file name -> path)
js/state.js         save/load (localStorage key dragontales.save.v5), economy, homes, breeding, farms
js/ui.js            rendering, cards, sheets, screens, gestures
js/world.js         camera: pan, pinch, wheel, double-tap zoom, screen/world conversion
js/main.js          boot, tick loop, autosave, preload
art/build/          sprites (dragons, habitats, buildings, eggs, terrain, trees)
art/PROMPTS-v2.md   prompts for the art AI — current
art/PROMPTS.md      prompts for the art AI — v1, superseded
make-prompts.mjs    regenerates art/PROMPTS-v2.md from js/data.js so file names always match
tools/              art optimizer, art map builder, Playwright smoke tests
```

## Art pipeline

Art arrives from an outside AI using the prompts in `art/PROMPTS-v2.md`; nothing in this repo is
generated. All 100 dragons, all 10 habitats, the tree blocker and the wild island plate are in.

- Drop the delivered PNG into `art/build/` with the name the prompt asked for.
- `python3 tools/optimize_art.py` writes the `.webp` the game loads (max 360 px dragons, 470 px
  buildings, 200 px eggs, plates at 1600 × 2844). The PNG stays as the source of truth.
- `node tools/make-art-map.mjs` regenerates `js/art.js`, the file-name → sprite map.

`js/data.js` looks every sprite up through that map, so a missing file falls back (tinted placeholder,
or the older art) instead of a 404. A cold load is about 1.8 MB; the codex lazy-loads the rest.

## Adding a dragon

Add an entry to `SPECIES` in `js/data.js` with a name, elements, rarity, sprite, egg, egg cost and rate,
then drop the sprite into `art/build/`. Breeding is derived from elements, so nothing else changes: the
game finds the species whose element set equals the parents' union.

## Rules the game is built by

- Private and personal: no accounts, no cloud, saves live on the device.
- No pay-to-win, no store, no ads, no energy.
- Keep the interface quiet: one dock with three tabs, cards that open on tap, menus that close when you
  tap empty space.
