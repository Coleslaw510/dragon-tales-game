# v3.0 plan — levels, gates, timers, gems, battles

## What the user asked for (2026-12-11 16:43)
1. Codex filters (more than the element chips).
2. A **leveling system** — XP from doing stuff.
3. **Farm with various crops**, some level-gated.
4. **Different dragons and habitats level-gated.**
5. Turn hatching times etc. **up** so it feels like a real game.
6. Breeding that finishes must **make an egg** which goes to the **hatchery** and spends time hatching.
7. **Gold and stuff clickable** to see what it is (info popovers).
8. **Gems system** to speed up timed tasks; give a big pile for testing.
9. **Battle system (unlocked)** — take dragons that reached a level; basic Pokémon-style, each dragon has moves + HP, turn based.

## Current code map (as of v2.6, commit 53a9820)
- `js/data.js` (~340 lines)
  - WORLD/ISLANDS/ISLAND_OVERLAP(120)/ISLAND_STEP(1480), ISLAND_W 1600, ISLAND_H 2844
  - ELEMENTS (10, with color/deep/hue), ELEMENT_ORDER [fire,water,earth,air,lightning,plant,ice,light,metal,star], ELEMENT_ICON, STROKE_ICONS
  - RARITY {Common,Rare,Epic,Legendary} with weight (1 / .16 / .04 / .012)
  - BASE dragons, COMBO_ART, pairKey, **PAIRS** (45 pairs → [[name,rarity],[name,rarity]], alphabetical keys, from user's combo sheets)
  - buildSpecies() → 100 species: id `fire` (base) or `fire-water-r` / `fire-water-e`; fields name, elements[], rarity, tier, sprite, egg, eggTint, rate, blurb, eggCost (base only)
  - STARTERS ['fire','plant']
  - BUILDINGS: nest(Hatchery), cave(Breeding Cave), farm(Food Farm), habitat-<element> (cost 180-360), tree
  - CROPS {sunberry 25s/8food, honeydew 70s/26, emberfruit 200s/80}
  - CONFIG {goldPerSecondPerRate .5, habitatGoldCap 200, +12/level, breedSeconds 25, eggSeconds 20, tickMs 400, pityBreeds 4, startGold 900, refundPct .5, feedFood 5, feedXp 12, xpBase 20, xpStep 10, maxLevel 20, levelRateStep .12, levelCapStep .08, treesPerWildIsland 24}
- `js/state.js` (~430 lines): SAVE_KEY 'dragontales.save.v5', ART_VERSION 3, LEGACY_ISLAND_STRIDE, islandAt (band per island), treesOnIsland, makeTrees, newGame, loadGame (+migrations), saveGame, wipeSave, levelRate, goldRate, habitatCap, isHabitatCollectable, xpNeed, tick, collectHabitat, collectAll, pendingTotal, feedDragon, plantCrop, cropReady, cropSecondsLeft, harvest, clearTree, treeBlocking, tooClose, inBounds, placementProblem, addBuilding, moveBuilding, removeBuilding, breedPreview/breedUnion/startBreed, hatch, eggReady, eggSecondsLeft, codexCount, totalSpecies, buyEgg, habitatLoad, compatibleHabitats, waitingCount, snapX/snapY, habitatOf, moveDragon, assignHomes, clearTree…
- `js/ui.js` (~1331 lines): renderIslands, renderHud, renderIslandBar, renderObjects, bubbles, collect, flyCoins, floatText, bindObjectGestures (drag), cards, sheets, screens (build/breed/codex), `DT.ui` exported, `renderCodex` at ~1181 with element filter chips (`codexFilter`), `setTab`.
- `js/world.js`: camera + gestures, viewScale() for page-zoom counter-scale, minScale=min(fit,.6), maxScale=max(fit*4.5,.75), resetView.
- `js/main.js`: boot, page-zoom guard (pinToVisibleArea counter-scale + touch blocks), tick interval 400ms, autosave 5s, preload.
- `index.html`: HUD (title, gold, food, eggs, settings), island bar, dock (Island/Build/Codex), build screen, breed screen, codex screen, sheet, modal.
- `css/style.css` (~1200 lines).
- Tests: tools/test-v2.py, test-flow.py, test-wild.py, test-zoom.py (DT_URL env for live), live-check.py, showcase.py.
- Live: https://coleslaw510.github.io/dragon-tales-game/ (repo Coleslaw510/dragon-tales-game, Pages main root, ~45-70s to publish).
- Git identity: -c user.name="Cole McClintock" -c user.email="coleslaw510@users.noreply.github.com"

## Design decisions (do these)
### Player level
- `state.player = { level, xp }`, `state.gems`.
- XP curve: `playerXpNeed(level) = 60 + (level-1)*40` (level 1→2 = 60).
- `addPlayerXp(state, n)` returns levels gained; sources: collect gold (1 xp / 25 gold), hatch (25), breed start (15), harvest (10), clear tree (20), battle win (40), feed (5).
- Cap: level 40.
- HUD: level badge with XP ring/bar, tap → info.

### Gates (data.js)
- species `unlockLevel`: Common 1, Rare 3, Epic 6, Legendary 10.
- habitats: fire 1, water 1, plant 1, earth 2, air 3, lightning 4, ice 5, light 7, metal 9, star 12.
- crops: sunberry 1, honeydew 3, emberfruit 5, + new: `moonmelon` (level 7, 90 food, 420s), `starfruit`? name clash with dragon "Starfruit" — use `starberry` (level 10, 160 food, 900s). Keep costs/times scaled.
- buildings: cave level 2, farm level 1, habitats per above.
- Gates enforced in buyEgg / addBuilding / plantCrop with `{ error: 'Reach level N' }`, UI shows lock.

### Timers (feel like a real game)
- breedSeconds by rarity: Common 60, Rare 180, Epic 600, Legendary 1800 (result rarity).
- eggSeconds (hatch) by rarity: 45 / 120 / 300 / 900.
- crop seconds: 60 / 180 / 480 / 900 / 1800.
- Habitat build is instant (keep).
- Use real timestamps (readyAt) so timers run while closed — already how crops/eggs work.

### Breeding → egg → hatchery
- startBreed sets cave.breed = { a, b, species, readyAt }.
- When ready, tap cave → "Egg ready" → `collectBreeding` creates `state.pending` egg { uid, species, readyAt: now + hatchSeconds, from: 'breed' }.
- Hatchery shows pending eggs with countdown; when ready, tap egg → choose habitat → hatch.
- Buying an egg also creates a pending egg with hatch time (already).

### Gems
- `state.gems` start 25000 (testing).
- `gemCost(secondsLeft) = max(1, ceil(secondsLeft / 60))` (1 gem per minute, min 1).
- `speedUp(state, kind, uid)`: kinds 'breed' (cave), 'egg' (pending), 'crop' (farm).
- UI: gem button with cost on each timer.
- Gems also from battles (5-15 per win).

### Info popovers
- Tap gold/food/eggs/gems/level in HUD → small sheet explaining the resource.

### Codex filters
- Keep element chips; add rarity chips (All/Common/Rare/Epic/Legendary) and an "Owned/All/Locked" toggle; count updates.

### Battles
- Unlock at player level 2 (so it's available almost immediately, "unlocked" per user).
- Requires dragons at level 5+.
- `js/battle.js`: pure logic — `makeTeam(state, uids)`, `startBattle(state, teamUids)` vs generated foe team of similar power, `battleTurn(b, moveIndex)`.
- Dragon combat stats: hp = 40 + level*8 + rarity bonus; atk/def from element; speed.
- Moves per dragon: element move (power 12, uses element), basic (power 8, neutral), special (power 18, 30% self-damage? no) — keep 3 moves: Tackle (neutral 8), <Element> Blast (14, element), Guard (heal 15% once? or raise def). Simpler: 3 moves per dragon derived from its elements: basic, element1, element2 (or a heal for single-element).
- Element effectiveness chart: fire>plant/ice/metal? Keep a small matrix: fire>plant,ice; water>fire,earth; earth>lightning,metal; air>plant,earth; lightning>water,air; plant>water,earth; ice>plant,air; light>star,metal? metal>ice,light; star>light,metal. 1.5x super, 0.75x resisted (reverse).
- Turn order: player dragon acts, then foe; auto-advance when a dragon faints; win when all foes faint.
- Rewards: gold 80 + 20*level, xp, gems.
- UI: battle screen with two rows of dragons (foe top, yours bottom), HP bars, log, move buttons, "Flee".

## Build order
1. data.js: gates, timers, crops, rarity stats, moves, battle config.
2. state.js: player xp/gems, gates in buy/plant/build, breed→egg→hatch pipeline, speedUp, battle rewards.
3. battle.js new.
4. index.html: gems + level in HUD, info popover, battle screen, filter chips, speed-up buttons.
5. ui.js: render everything, bind.
6. css: new styles.
7. Tests: extend test-v2/flow; new tools/test-v3.py covering gates, timers, gems speedup, breeding→egg→hatch, battle.
8. README/NOTES, commit, push, live check.
