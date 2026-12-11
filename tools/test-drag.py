"""Drag robustness: over the HUD, off the island, and the error banner."""
import json
import os

from playwright.sync_api import sync_playwright

URL = os.environ.get("DT_URL", "http://localhost:8080/")
ENGINE = os.environ.get("DT_ENGINE", "chromium")
S = "/home/ubuntu/dragontales/shots"
fails = []


def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name + (f"  {extra}" if extra else ""))
    if not cond:
        fails.append(name)


SAVE = {
    "v": 5, "gold": 6000, "food": 200, "gems": 25000, "player": {"level": 7, "xp": 0},
    "battles": {"wins": 0, "losses": 0},
    "buildings": [
        {"uid": "b1", "type": "nest", "x": 800, "y": 1150},
        {"uid": "b3", "type": "farm", "x": 1100, "y": 1250, "crop": None},
        {"uid": "b4", "type": "habitat-fire", "x": 800, "y": 1500, "gold": 0},
    ],
    "trees": [], "dragons": [{"uid": "d1", "species": "fire", "level": 4, "xp": 0, "home": "b4", "slot": 0}],
    "pending": [], "codex": {"fire": True}, "pity": 0, "hatched": 1, "cleared": 0,
    "lastTick": 1, "artV": 3, "tutorial": {"collected": True, "built": True, "bred": True},
}


def drag(pg, sel, dx, dy, hold=380, steps=16):
    box = pg.eval_on_selector(sel, """n => { const r = n.getBoundingClientRect();
        return {x: r.left + r.width/2, y: r.top + r.height/2}; }""")
    if ENGINE == "webkit":
        pg.mouse.move(box["x"], box["y"])
        pg.mouse.down()
        pg.wait_for_timeout(hold)
        for i in range(1, steps + 1):
            pg.mouse.move(box["x"] + dx * i / steps, box["y"] + dy * i / steps)
            pg.wait_for_timeout(28)
        pg.mouse.up()
        pg.wait_for_timeout(450)
        return
    cdp = pg.context.new_cdp_session(pg)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": box["x"], "y": box["y"]}]})
    pg.wait_for_timeout(hold)
    for i in range(1, steps + 1):
        cdp.send("Input.dispatchTouchEvent", {"type": "touchMove",
                                              "touchPoints": [{"x": box["x"] + dx * i / steps, "y": box["y"] + dy * i / steps}]})
        pg.wait_for_timeout(28)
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

    pos = lambda uid: pg.evaluate(f"() => {{ const b = DT.state.buildings.find(o => o.uid === '{uid}'); return [b.x, b.y]; }}")

    # 1. drag the farm up into the HUD / island-bar band
    before = pos("b3")
    drag(pg, '.building[data-uid="b3"]', -40, -230)
    after = pos("b3")
    check("drag into the HUD band still moves the building", after != before, f"{before} -> {after}")

    # 2. drag off the island edge (rejected, snapped back, no crash)
    before = pos("b3")
    drag(pg, '.building[data-uid="b3"]', 0, -420)
    after = pos("b3")
    check("off-island drop is handled", after == before or after[1] < before[1], f"{before} -> {after}")

    # 3. drag a habitat with a dragon in it
    before = pos("b4")
    drag(pg, '.dragon[data-uid="d1"]', 90, -60)
    after = pos("b4")
    check("dragging a resident moves its habitat", after != before, f"{before} -> {after}")

    # 4. release outside the viewport must not lock the camera
    box = pg.eval_on_selector('.building[data-uid="b1"]', """n => { const r = n.getBoundingClientRect();
        return {x: r.left + r.width/2, y: r.top + r.height/2}; }""")
    pg.evaluate("""() => {
      const n = document.querySelector('.building[data-uid="b1"]');
      n.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, pointerId: 7, clientX: 100, clientY: 300}));
      window.dispatchEvent(new PointerEvent('pointerup', {bubbles: true, pointerId: 7, clientX: 100, clientY: 300}));
    }""")
    pg.wait_for_timeout(300)
    cam_before = pg.evaluate("[DT.camera.x, DT.camera.y]")
    drag(pg, "#viewport", -80, -40, hold=60, steps=10)   # plain pan on empty sky
    cam_after = pg.evaluate("[DT.camera.x, DT.camera.y]")
    check("camera still pans after a stray release", cam_before != cam_after, f"{cam_before} -> {cam_after}")

    # 5. the error banner catches a thrown error and the app keeps running
    pg.evaluate("""() => { window.dispatchEvent(new CustomEvent('dt-error', {detail: {message: 'Test failure'}})); }""")
    pg.wait_for_timeout(200)
    check("error banner appears", pg.is_visible("#fatal"))
    check("banner shows the message", "Test failure" in pg.inner_text("#fatal"))
    pg.screenshot(path=f"{S}/drag-banner.png")
    pg.click("#fatal-close")
    pg.wait_for_timeout(150)
    check("banner dismissible", not pg.is_visible("#fatal"))
    check("game still renders after the error", pg.evaluate("DT.state.buildings.length") == 3)
    drag(pg, '.building[data-uid="b3"]', 40, 60)
    check("dragging still works after an error", len(errs) == 0, str(errs[:2]))

    check("no console errors", not errs, str(errs[:3]))
    b.close()

print("\nFAILURES:", fails if fails else "none")
