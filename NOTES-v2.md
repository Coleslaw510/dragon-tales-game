# v2.0 working notes (from the user, 2026-12-11)

Requirements given in one message, all still open unless marked done:

1. Remove the "110" from the Buy egg button; eggs have different prices. (done: per-species eggCost, button just says "Buy egg")
2. Dragons must be placed inside their habitat and only wander that small area. Screenshot IMG_4327 showed a water dragon standing outside its pool.
3. Several islands to scroll between; the extra ones are covered in trees you clear for gold. Framed as future expansion.
4. Ten main elements, taken from the attached base-dragon list: Fire, Water, Earth, Air, Lightning, Plant, Ice, Light, Metal, Star.
5. Do not name dragons with made-up names, use the type: "Metal Dragon", "Light Dragon". Combos likewise by their two elements.
6. Do NOT generate any images. Write prompts for the user's own AI instead (art/PROMPTS-v2.md).
7. Gold is collected from the habitat, not the dragon. Habitats hold more gold than a dragon did.
8. Breeding must be a building (Breeding Cave), not a bottom tab.
9. Combo list from the user's four screenshots: 45 element pairs, each with a Rare variant and an Epic/Legendary variant = 90 combo dragons, plus 10 base = 100 species.

Element order used everywhere: fire, water, earth, air, lightning, plant, ice, light, metal, star.

Existing art that maps to the new element set:
- dragon-fire.png -> Fire; dragon-water.png -> Water; dragon-nature.png -> Plant; dragon-air.png -> Air; dragon-light.png -> Light
- dragon-steam-drake.png -> Fire+Water (rare); dragon-mist-wyrm.png -> Water+Air (rare)
- dragon-bloom-drake.png -> Plant+Light (rare); dragon-gale-drake.png -> Air+Light (rare)
- dragon-cinder-wyrm.png and dragon-thornback.png no longer fit any pair (they were fire+dark and plant+dark). Left unused in art/sprites.
- Habitats on hand: fire, water, nature(plant), air, light, dark(star). earth/lightning/ice/metal habitats reuse another plate with a CSS tint until real art arrives.

---

# v2.1 (2026-12-11) — the delivered art is wired in

The user pushed 101 art files to the repo (commits 39ba29b, 10423cb, 4aa1635):
- 90 mixed dragons: `dragon-<a>-<b>-r.png` (Rare) and `-e.png` (Epic/Legendary), ~560px, transparent
- base dragons: fire, water, earth, air, lightning, ice, light, metal, star (plant still uses dragon-nature.png)
- habitats: earth, lightning, ice, metal (fire/water/air/light/nature/dark already existed)
- `tree-blocker.png` (508x620 palm), `island-plate-wild.jpg` (1080x1920 jungle plate, same 0.5625 aspect as terrain)

What changed to make it work:
- 40MB of PNGs was too heavy, so `tools/optimize_art.py` writes a `.webp` next to each PNG
  (dragons 360px, buildings/habitats 470, eggs 200, tree 380, plates 1600x2844 @q80). 39.8MB -> 4.2MB.
- `tools/make-art-map.mjs` scans art/build and writes `js/art.js` (key -> path, webp preferred).
  `js/data.js` resolves every sprite through `art('key', fallback)`, so a missing file falls back instead of 404.
- Per-island buildable bands: `BUILD_BOUNDS` (home) and `WILD_BOUNDS` y 1620-2260 in `js/data.js`,
  `boundsFor(island)` used by state.inBounds, tree generation, the grid overlay and the island chips.
- Wild islands: 24 tree blockers each, random 0.82-1.18 scale, grown only inside WILD_BOUNDS.
- Save migration `artV = 2`: regrows trees on wild islands with no buildings; keeps built ones.
- Preload trimmed to buildings/plates/owned dragons; codex and pickers use loading="lazy".
- Pressing a dragon that lives in a habitat drags the habitat; a tap without movement empties the
  habitat's gold pool and opens the dragon card.
- Cold load ~1.8MB, 26 requests, no 404s.

Commands:
```
python3 tools/optimize_art.py     # png -> webp + resize plates (slow, ~8 min, method=6)
node tools/make-art-map.mjs       # regenerate js/art.js
node make-prompts.mjs             # regenerate art/PROMPTS-v2.md
python3 tools/test-v2.py          # smoke: build, hatch, pool, collect, breed, codex, trees
python3 tools/test-flow.py        # click-only player flow + drag + persistence
python3 tools/test-wild.py        # wild island: trees block, build menu, codex, page weight
python3 tools/showcase.py         # populated-island screenshots into shots/
python3 tools/live-check.py       # live Pages smoke test
```

## Still open / next
- Eggs are still two images with CSS colour filters; per-element eggs would be nicer (prompts exist).
- No combat system yet (the user's longer-term wish list).
- Unused art left in art/build: dragon-cinder-wyrm, dragon-thornback, dragon-dark, habitat-dark, nest.png.

---

# v2.2 (2026-12-11) — zoom, one world, codex framing

- Stuck zoom: the pointer map could keep a dead finger (iOS drops `pointerup` when the chrome
  moves), so `pointers.size` stayed at 2 and the pinch baseline went stale — the camera froze.
  world.js now: clears the map on a new primary touch, trims to the two newest fingers, rebuilds the
  pinch baseline on every finger change, re-derives limits from the live viewport on every gesture
  and on resize/rotation/pageshow/visibilitychange/visualViewport resize, and clamps minScale to
  min(fitScale, 0.6). `gesturestart` is prevented so Safari can't page-zoom. Island chips now always
  frame the whole island, so they are a guaranteed escape from a deep zoom.
- One world: ISLAND_OVERLAP 120, ISLAND_STEP 1480, WORLD 4560 wide. Plates overlap and cross-fade
  (mask-image on .fade-r / .fade-l img). islandAt() uses step-sized bands. ART_VERSION 3 shifts old
  saves from stride 2200 onto the new positions.
- Codex: optimize_art.py crops dragons/eggs to the alpha bbox and pastes them centred on a square
  canvas (4% pad); .codex-card min-height 132, img 64px square, justify-content centre.
- New test: tools/test-zoom.py (CDP touch pinches, dropped touch, double-tap escape, square codex art).

---

# v2.3 (2026-12-11) — the page itself was zooming

Screenshot IMG_4330 showed the whole page pinch-zoomed: the building card cut off at the left edge
and the HUD above the visible area. That is Safari/WKWebView page zoom, not the game camera — iOS
ignores user-scalable=no, and touch-action:none is not honoured for page pinch in every iOS version.
- main.js: preventDefault on touchmove when e.touches.length > 1, on gesturestart/change/end and on
  dblclick. pinToVisibleArea() re-pins #app to visualViewport (left/top/width/height) whenever
  vv.scale > 1.01, so a zoom that slips through still leaves every button reachable.
- world.js: maxScale is now fitScale*4.5 (was *9 / 2.4 absolute) so a fast pinch can't lose the map.
- tools/test-zoom.py covers the pinning path with a faked visualViewport at scale 1.8.

## v2.4 follow-up — counter-scale, not resize

v2.3 pinned #app by *resizing* it to the visual viewport, so on a 1.8x page zoom the app laid out at
218 CSS px and the browser magnified that: every button looked 1.8x too big and the title wrapped.
Now #app keeps its 393px layout and gets `translate(offsetLeft,offsetTop) scale(1/z)`, which cancels
the browser zoom exactly — the game looks identical to an unzoomed phone. world.js `viewScale()`
divides pointer coords by that same factor (screenToWorld, worldToScreen, zoomAt pivot), so taps and
pinches land correctly. test-zoom.py now fakes visualViewport at scale 1.8 and asserts the app rect,
HUD/dock containment, natural font size, and that a double tap still zooms.

## v2.6 — the combo sheets' own names

The user pointed out the four combo sheets (upload/IMG_4097..4100.jpeg) already name all 90 dragons.
Those are now the source of truth: data.js `PAIRS` maps each element pair to [[name, rarity], [name,
rarity]] in sheet order, keyed alphabetically (`pairKey` sorts), and buildSpecies reads names and
rarities from it. Two pairs have no Rare (fire+star = Comet/Firework, plant+light = Bloom/Sunflower,
both Epic + Legendary), so LEGENDARY_PAIRS is gone. Species ids are unchanged (`fire-water-r` /
`fire-water-e`), so saves still resolve. Rarity spread: 42 Rare, 36 Epic, 12 Legendary.

## v3.0 — levels, gates, gems, real timers, battles

**Player level.** `state.player = { level, xp }`; `playerXpNeed(level) = 60 + (level-1)*40`, cap 40.
`addPlayerXp(state, n)` returns levels gained. XP sources (`PLAYER.xp` in data.js): collect 1 per 10
gold, hatch 25, breed 15, harvest 10, clear tree 20, feed 5, battle 40. Every source calls addPlayerXp
inside state.js so the UI never has to remember.

**Gates.** `SPECIES_UNLOCK` (Common 1, Rare 3, Epic 6, Legendary 10) is stamped onto every species as
`unlock`. Habitats: fire/water/plant 1, earth 2, air 3, lightning 4, ice 5, light 7, metal 9, star 12.
Cave 2, farm 1. Crops: sunberry 1, honeydew 3, emberfruit 5, moonmelon 7, starberry 10 (new crops).
Enforced in `buyEgg`, `addBuilding`, `plantCrop` (`{ error, locked }`); the UI shows a `Level N` chip
and a "Unlocks at keeper level N" line instead of a price.

**Timers.** `BREED_SECONDS` and `HATCH_SECONDS` are keyed by the *result's* rarity — 60/180/600/1800
to breed, 45/120/300/900 to hatch. Crops are 60s to 30min. All timers are absolute `readyAt`
timestamps, so they run while the app is closed.

**Breeding → egg → hatchery.** `startBreed` now writes `cave.breed = {a,b,species,rarity,startedAt,
readyAt}` instead of pushing an egg. When it finishes, `tick()` calls `collectFinishedBreeds` and the
egg slides into `state.pending` (the hatchery, 4 slots) with its own hatch timer; tapping the cave
collects it by hand too. `hatch()` is unchanged apart from the XP award. `CONFIG.breedSeconds` and
`CONFIG.eggSeconds` are gone.

**Gems.** `state.gems`, 25,000 on a new game for testing. `gemCost(sec) = max(1, ceil(sec/60))`.
`speedUp(state, 'egg'|'breed'|'crop', uid)` sets `readyAt = now` and charges gems. One delegated
capture-phase click handler in ui.js `bindMisc` serves every `[data-speed]` pill in the game.

**Info popovers.** Every HUD counter is a `<button data-info="...">`; `infoFor(kind)` builds the copy
and `#info-pop` renders it. The level badge shows a conic-gradient XP ring (`--p` percent).

**Codex filters.** Row 1 elements, row 2 rarity, row 3 ownership (Everything / Found / Missing /
Unlocked). Filters are independent and AND together; locked species get a `Lv N` chip.

**Battles** (`js/battle.js`, pure logic). Unlocks at keeper level 2; dragons must be level 5+; teams of
up to 3. HP = 60 + 12*level + rarity bonus (0/12/26/44). Moves: Tackle (8, neutral), one element move
per element (13–16), Guard (+18% HP, **one use per dragon** — without the cap two healers stalled a
fight forever, which the smoke test caught). Damage = (power + 2.2*level) * effectiveness * 0.9–1.1,
wild dragons swing at 0.78. `STRONG_AGAINST` gives 1.5x / 0.75x. Foes are drawn from species you could
have unlocked, at team-average-1 ±1, 2–3 of them. Player acts, then the foe's best move. Rewards:
gold 120+18*foeLevel, gems 8+foeLevel/2, xp 40+4*foeLevel (split across the team for dragons, full for
the keeper). `settleBattle` is idempotent via `battle.rewarded`.

**Tests.** `tools/battle-smoke.mjs` (node, 20 random fights, checks a 50% win rate and idempotent
settle), `tools/test-v3.py` (Playwright: popovers, gates at levels 1 and 6, codex filters, breed →
gem-skip → egg → hatch, crop table, a full battle, reload persistence). All v2 suites still pass.

**Open items.** Battle needs a difficulty slider or foe tiers; no type-resistances shown before you
commit a move (only "strong/weak" hints); codex cards could open a detail sheet.
