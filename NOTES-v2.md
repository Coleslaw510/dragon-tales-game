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
