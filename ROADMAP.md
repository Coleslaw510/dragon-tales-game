# Dragon Tales — roadmap

The long-term shape of the game, in the order I would build it. Each phase says what it needs: code, art, or both.

## Where it is now

Proof of concept v1.0 is playable. A large island you pan and pinch. Habitats and decorations you buy, drag, and remove, with placement checks. Dragons that live in a habitat matching their element, up to its capacity, and stay there. Gold accrues and collects with an animation. Breeding shows its odds, eggs incubate, hatch into real dragons, and fill a twelve-species codex. Progress saves to the device.

## Phase 1 — make the island a place

The point of this phase is that the island stops being a menu and starts being the game.

**Breeding cave as a building.** The Nest tab goes away. A cave on the island opens the breeding screen. Breeding should also require the two parents to be walked there, which makes moving dragons meaningful.

**Hatchery as a building.** Eggs incubate visibly inside it. Tap the hatchery to see what is close to hatching instead of checking a tab.

**Food farms and feeding.** Farms produce food on a timer. Dragons eat, and a fed dragon produces more gold. This creates the second resource the game currently lacks, and it is the natural sink for the economy.

**Habitat levels.** Each habitat has a level that raises capacity and income. Upgrading costs gold and food. Dragons living in a higher habitat earn more.

*Needs: two building sprites (prompts are ready), code for the food resource and habitat levels.*

## Phase 2 — battles

Turn-based, three dragons a side, the same six-element wheel. Each dragon gets two abilities and one bond move that charges over the fight. No arena ladder and no matchmaking, because both exist to sell power.

The mode is **expeditions**: pick three dragons, walk a five-node path, fight two or three encounters, end with an egg or a relic. Ten to fifteen minutes. Losing costs the run, not the dragons.

*Needs: code mostly. Ability icons are small enough to draw in CSS at first.*

## Phase 3 — the roster

150 dragons is a content problem, not a code problem. The honest math: at the quality of the current sprites, every dragon is one generation plus one cleanup pass, so 150 dragons is 150 pieces of art. The genre solves this by reusing bodies.

The approach I would take:

- **Twelve body archetypes** — stout, slender, serpentine, winged, horned, frilled, and so on.
- **Element palettes** applied per archetype, which gives immediate visual variety without new art.
- **Feature layers** — horns, crests, fins, armour plates, glowing markings — composited on top.
- **Twenty hand-drawn hero dragons** for the ones that matter: starters, legendaries, the ones on the app icon.

That yields a roster in the hundreds from roughly thirty pieces of art, and every dragon still reads as an individual in the codex. The data model already supports it: a dragon is one entry in `SPECIES` with elements, a sprite path, and a breeding tag.

## Phase 4 — the app

Capacitor wrap around the same build, an app icon, a splash screen, then an IPA. A paid Apple Developer account gets TestFlight installs that last ninety days. A free account gets seven-day installs through Xcode. AltStore or SideStore sidesteps the developer account entirely by re-signing weekly on the device.

Save export and import should land before the wrap, so an install that expires never takes the island with it.

## Things deliberately not in the plan

A store. A premium currency. Energy. Timers longer than a couple of hours. Ads. Battle passes. Popups on launch. Anything that interrupts a session to ask for money.

## Open questions

1. Should feeding be a chore you must do, or a bonus that decays gently? The first is a habit loop, the second respects your time.
2. Should expeditions be the only combat, or is there a practice duel with no stakes?
3. How large should the island grow? A second island to unlock is a good long-term goal and an easy content win.
4. Do you want two devices sharing one island? That is the only thing on this list that needs a server.
