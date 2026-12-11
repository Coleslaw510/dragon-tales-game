"""Drag every kind of object on a busy island and catch anything that throws."""
import json
import os

from playwright.sync_api import sync_playwright

URL = os.environ.get("DT_URL", "http://localhost:8080/")

BUILDINGS = [
    {"uid": "b1", "type": "nest", "x": 800, "y": 1150},
    {"uid": "b2", "type": "cave", "x": 500, "y": 1150,
     "breed": {"a": "fire", "b": "water", "species": "fire-water-r", "rarity": "Rare",
               "startedAt": 0, "readyAt": 9999999999999}},
    {"uid": "b3", "type": "farm", "x": 1100, "y": 1150, "crop": {"id": "sunberry", "readyAt": 9999999999999}},
    {"uid": "b4", "type": "habitat-fire", "x": 800, "y": 1450, "gold": 120},
    {"uid": "b5", "type": "habitat-water", "x": 500, "y": 1450, "gold": 0},
    {"uid": "b6", "type": "tree", "x": 1100, "y": 1450},
    {"uid": "b7", "type": "habitat-star", "x": 800, "y": 1700, "gold": 0},
]
SAVE = {
    "v": 5, "gold": 9000, "food": 300, "gems": 25000, "player": {"level": 8, "xp": 30},
    "battles": {"wins": 2, "losses": 1},
    "buildings": BUILDINGS,
    "trees": [{"uid": "t1", "island": "wild1", "x": 1600, "y": 1800, "s": 1}],
    "dragons": [
        {"uid": "d1", "species": "fire", "level": 4, "xp": 0, "home": "b4", "slot": 0},
        {"uid": "d2", "species": "water", "level": 3, "xp": 0, "home": "b5", "slot": 0},
        {"uid": "d3", "species": "star", "level": 2, "xp": 0, "home": "b7", "slot": 0},
    ],
    "pending": [{"uid": "e1", "species": "earth", "rarity": "Common", "readyAt": 1}],
    "codex": {"fire": True, "water": True}, "pity": 0, "hatched": 2, "cleared": 0,
    "lastTick": 1, "artV": 3, "tutorial": {"collected": True, "built": True, "bred": True},
}


ENGINE = os.environ.get("DT_ENGINE", "chromium")


def drag(pg, sel, dx, dy, hold=380):
    box = pg.eval_on_selector(sel, """n => {
      const r = n.getBoundingClientRect(); return {x: r.left + r.width/2, y: r.top + r.height/2};
    }""")
    if ENGINE == "webkit":
        pg.mouse.move(box["x"], box["y"])
        pg.mouse.down()
        pg.wait_for_timeout(hold)
        for i in range(1, 13):
            pg.mouse.move(box["x"] + dx * i / 12, box["y"] + dy * i / 12)
            pg.wait_for_timeout(30)
        pg.mouse.up()
        pg.wait_for_timeout(450)
        return
    cdp = pg.context.new_cdp_session(pg)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": box["x"], "y": box["y"]}]})
    pg.wait_for_timeout(hold)
    for i in range(1, 13):
        cdp.send("Input.dispatchTouchEvent", {"type": "touchMove",
                                              "touchPoints": [{"x": box["x"] + dx * i / 12, "y": box["y"] + dy * i / 12}]})
        pg.wait_for_timeout(30)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    pg.wait_for_timeout(450)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/chromium") if ENGINE == "chromium" else p.webkit.launch()
    pg = b.new_page(viewport={"width": 393, "height": 852}, device_scale_factor=2,
                    has_touch=ENGINE == "chromium", is_mobile=ENGINE == "chromium")
    errs = []
    pg.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)))
    pg.on("console", lambda m: errs.append("CONSOLE: " + m.text) if m.type == "error" else None)
    pg.add_init_script("try { localStorage.setItem('dragontales.save.v5', %s); } catch (e) {}"
                       % json.dumps(json.dumps(SAVE)))
    pg.goto(URL, wait_until="networkidle")
    pg.wait_for_timeout(1200)
    print("state ok:", pg.evaluate("DT.state.buildings.length"), "buildings")

    for uid in ["b3", "b2", "b4", "b6", "b1", "b7", "b5"]:
        sel = f'.building[data-uid="{uid}"]'
        if not pg.query_selector(sel):
            print("missing node", uid)
            continue
        for dx, dy in ((-70, -50), (60, 40), (0, -90)):
            before = pg.evaluate(f"() => {{ const b = DT.state.buildings.find(o => o.uid === '{uid}'); return [b.x, b.y]; }}")
            drag(pg, sel, dx, dy)
            after = pg.evaluate(f"() => {{ const b = DT.state.buildings.find(o => o.uid === '{uid}'); return [b.x, b.y]; }}")
            print("   moved", uid, before, "->", after)
            if errs:
                print("ERROR after", uid, dx, dy, "->", errs[-2:])
                break
        print(uid, "done", len(errs))

    # a dragon inside a habitat
    drag(pg, '.dragon[data-uid="d1"]', 50, 30)
    print("dragon drag errors:", errs[-3:])
    # a tree on the wild island: bring the view there first
    pg.evaluate("DT.camera && DT.ui.setTab('island')")
    print("FINAL:", errs[:6])
    pg.screenshot(path="/home/ubuntu/dragontales/shots/repro-drag3.png")
    b.close()
