"""Drag a building on a v2.6-shaped save with real touch events."""
import json
import os

from playwright.sync_api import sync_playwright

URL = os.environ.get("DT_URL", "http://localhost:8080/")

# a save as the v2.6 build left it: no player, no gems, cave without a breed slot
LEGACY = {
    "v": 5, "gold": 3200, "food": 140,
    "buildings": [
        {"uid": "o1", "type": "nest", "x": 800, "y": 1190},
        {"uid": "o2", "type": "cave", "x": 470, "y": 1190},
        {"uid": "o3", "type": "farm", "x": 1130, "y": 1190, "crop": None},
        {"uid": "o4", "type": "habitat-fire", "x": 800, "y": 1490, "gold": 40},
    ],
    "trees": [], "dragons": [{"uid": "o5", "species": "fire", "level": 3, "xp": 0, "home": "o4", "slot": 0}],
    "pending": [{"uid": "o6", "species": "water", "readyAt": 1, "bought": True}],
    "codex": {"fire": True}, "pity": 0, "hatched": 1, "cleared": 0,
    "lastTick": 1, "artV": 3, "tutorial": {"collected": True, "built": True, "bred": False},
}


def drag_touch(pg, x, y, dx, dy, hold=380):
    cdp = pg.context.new_cdp_session(pg)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
    pg.wait_for_timeout(hold)
    for i in range(1, 13):
        cdp.send("Input.dispatchTouchEvent", {
            "type": "touchMove",
            "touchPoints": [{"x": x + dx * i / 12, "y": y + dy * i / 12}],
        })
        pg.wait_for_timeout(35)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    pg.wait_for_timeout(500)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/chromium")
    pg = b.new_page(viewport={"width": 393, "height": 852}, device_scale_factor=2, has_touch=True, is_mobile=True)
    errs = []
    pg.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)))
    pg.on("console", lambda m: errs.append("CONSOLE: " + m.text) if m.type == "error" else None)
    pg.add_init_script("try { localStorage.setItem('dragontales.save.v5', %s); } catch (e) {}"
                       % json.dumps(json.dumps(LEGACY)))
    pg.goto(URL, wait_until="networkidle")
    pg.wait_for_timeout(1200)
    print("migrated:", pg.evaluate("({gold: DT.state.gold, player: DT.state.player, gems: DT.state.gems, cave: DT.state.buildings.find(b=>b.type==='cave')})"))

    for uid in ["o3", "o2", "o4"]:
        box = pg.eval_on_selector(f'.building[data-uid="{uid}"]', """n => {
          const r = n.getBoundingClientRect(); return {x: r.left + r.width/2, y: r.top + r.height/2};
        }""")
        print("touch drag", uid, box)
        drag_touch(pg, box["x"], box["y"], -70, -50)
        print("  errors so far:", errs[-2:])

    # and a plain tap on the cave, then drag again
    box = pg.eval_on_selector('.building[data-uid="o2"]', "n => { const r = n.getBoundingClientRect(); return {x: r.left + r.width/2, y: r.top + r.height/2}; }")
    drag_touch(pg, box["x"], box["y"], 60, 40)
    print("FINAL:", errs)
    pg.screenshot(path="/home/ubuntu/dragontales/shots/repro-drag2.png")
    b.close()
