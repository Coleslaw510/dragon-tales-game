"""Reproduce: press and drag a building, capture any page errors."""
import os

from playwright.sync_api import sync_playwright

URL = os.environ.get("DT_URL", "http://localhost:8080/")

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/chromium")
    pg = b.new_page(viewport={"width": 393, "height": 852}, device_scale_factor=2, has_touch=True)
    errs = []
    pg.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)))
    pg.on("console", lambda m: errs.append("CONSOLE: " + m.text) if m.type == "error" else None)
    pg.goto(URL, wait_until="networkidle")
    pg.evaluate("localStorage.clear()")
    pg.reload(wait_until="networkidle")
    pg.wait_for_timeout(900)

    # give the island a farm and a habitat so there is something to drag
    pg.evaluate("""
      const s = DT.state;
      s.gold = 5000;
      s.buildings.push({uid:'f1', type:'farm', x: s.buildings[0].x + 300, y: s.buildings[0].y, crop: null});
      s.buildings.push({uid:'h1', type:'habitat-fire', x: s.buildings[0].x, y: s.buildings[0].y + 300, gold: 0});
      DT.ui.refreshAll();
    """)
    pg.wait_for_timeout(400)

    for uid in ["f1", "h1"]:
        box = pg.eval_on_selector(f'.building[data-uid="{uid}"]', """n => {
          const r = n.getBoundingClientRect();
          return {x: r.left + r.width/2, y: r.top + r.height/2};
        }""")
        print("drag", uid, box)
        pg.mouse.move(box["x"], box["y"])
        pg.mouse.down()
        pg.wait_for_timeout(350)          # long press to pick it up
        for step in range(1, 13):
            pg.mouse.move(box["x"] + step * 8, box["y"] - step * 6)
            pg.wait_for_timeout(40)
        pg.mouse.up()
        pg.wait_for_timeout(500)
        print("after drag errors:", errs[-3:])

    # also try the long-press then move with a touch pointer
    print("FINAL ERRORS:", errs)
    pg.screenshot(path="/home/ubuntu/dragontales/shots/repro-drag.png")
    b.close()
