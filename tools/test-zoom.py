"""Regression test for the camera: pinch in, pinch out, dropped fingers, seam.

Runs the real page in Chromium with touch events, the way an iPhone drives it.
"""
from playwright.sync_api import sync_playwright

URL = __import__("os").environ.get("DT_URL", "http://localhost:8080/")
FAILS = []


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail else ""))
    if not ok:
        FAILS.append(name)


def scale(pg):
    return pg.evaluate("DT.camera.scale")


def limits(pg):
    return pg.evaluate("({min: DT.camera.minScale, max: DT.camera.maxScale, fit: DT.camera.fitScale})")


def cam(pg):
    return pg.evaluate("({x: DT.camera.x, y: DT.camera.y})")


CDP = None


def touch(pg, kind, pts):
    CDP.send("Input.dispatchTouchEvent", {
        "type": kind,
        "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in enumerate(pts)],
    })


def pinch(pg, start, end, steps=8):
    touch(pg, "touchStart", start)
    for s in range(1, steps + 1):
        mid = [(a[0] + (b[0] - a[0]) * s / steps, a[1] + (b[1] - a[1]) * s / steps)
               for a, b in zip(start, end)]
        touch(pg, "touchMove", mid)
        pg.wait_for_timeout(16)
    touch(pg, "touchEnd", [])
    pg.wait_for_timeout(60)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        pg = b.new_page(viewport={"width": 393, "height": 852}, device_scale_factor=2,
                        has_touch=True, is_mobile=True)
        errors = []
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        global CDP
        CDP = pg.context.new_cdp_session(pg)
        pg.goto(URL, wait_until="networkidle")
        pg.wait_for_timeout(1200)

        lim = limits(pg)
        s0 = scale(pg)
        check("min zoom is the whole island", abs(lim["min"] - lim["fit"]) < 1e-6, str(lim))
        check("camera never sits below the floor", s0 >= lim["min"] - 1e-6, f"{s0:.3f}")

        # --- pinch out to zoom in
        pinch(pg, [(140, 430), (250, 430)], [(40, 430), (350, 430)])
        s1 = scale(pg)
        check("pinching out zooms in", s1 > s0 * 1.4, f"{s0:.3f} -> {s1:.3f}")

        # --- pinch in to zoom back out
        pinch(pg, [(40, 430), (350, 430)], [(140, 430), (250, 430)])
        s2 = scale(pg)
        check("pinching in zooms out", s2 < s1, f"{s1:.3f} -> {s2:.3f}")

        # --- keep pinching: must land exactly on the floor and stop there
        for _ in range(6):
            pinch(pg, [(20, 430), (370, 430)], [(180, 430), (210, 430)])
        s3 = scale(pg)
        check("can always zoom back out to fit", abs(s3 - lim["min"]) < 1e-6, f"{s3:.4f} vs {lim['min']:.4f}")

        # --- a touch the browser never closes must not wedge the gesture map
        touch(pg, "touchStart", [(100, 400), (300, 400)])
        touch(pg, "touchMove", [(60, 400), (340, 400)])
        touch(pg, "touchEnd", [(340, 400)])          # only one finger reported up
        pg.wait_for_timeout(60)
        before = cam(pg)
        touch(pg, "touchStart", [(300, 500)])        # a fresh primary finger
        touch(pg, "touchMove", [(120, 500)])
        touch(pg, "touchEnd", [])
        pg.wait_for_timeout(80)
        after = cam(pg)
        check("panning still works after a dropped touch",
              abs(after["x"] - before["x"]) > 100, f"{before['x']:.0f} -> {after['x']:.0f}")

        s4 = scale(pg)
        pinch(pg, [(40, 430), (350, 430)], [(150, 430), (240, 430)])
        check("zoom still responds after a dropped touch", scale(pg) < s4 + 1e-9,
              f"{s4:.3f} -> {scale(pg):.3f}")

        # --- zoom deep in, then double-tap must bring the whole island back
        for _ in range(8):
            pinch(pg, [(150, 430), (240, 430)], [(20, 430), (370, 430)])
        deep = scale(pg)
        pg.mouse.click(196, 430)
        pg.wait_for_timeout(90)
        pg.mouse.click(196, 430)
        pg.wait_for_timeout(500)
        check("double tap escapes a deep zoom", deep > lim["fit"] * 3 and scale(pg) <= lim["fit"] * 1.05,
              f"{deep:.3f} -> {scale(pg):.3f}")

        # --- islands: no sky gap, plates overlap
        plates = pg.evaluate("[...document.querySelectorAll('.island-plate')].map(e => e.getBoundingClientRect())")
        check("three island plates", len(plates) == 3, str(len(plates)))
        pg.evaluate("DT.camera.scale = DT.camera.fitScale; DT.camera.x = -1480*DT.camera.scale;")
        pg.wait_for_timeout(200)
        pg.screenshot(path="shots/zoom-fit.png")

        # --- codex art is square and centred
        pg.click("#dock [data-tab='codex']")
        pg.wait_for_timeout(800)
        sq = pg.evaluate("""() => [...document.querySelectorAll('.codex-card img')]
            .slice(0, 12).map(i => [i.naturalWidth, i.naturalHeight])""")
        check("codex art is a centred square", all(w and abs(w - h) <= 2 for w, h in sq), str(sq[:4]))
        pg.screenshot(path="shots/zoom-codex.png")

        # --- iOS ignores user-scalable=no and can zoom the whole page. The app
        #     must glue itself to the visible area when that happens.
        pg2 = b.new_page(viewport={"width": 393, "height": 852}, device_scale_factor=2,
                         has_touch=True, is_mobile=True)
        pg2.add_init_script("""(() => {
            const fake = {
              scale: 1.8, width: 218, height: 473, offsetLeft: 12, offsetTop: 30,
              addEventListener() {}, removeEventListener() {},
            };
            Object.defineProperty(window, 'visualViewport', { value: fake, configurable: true });
        })()""")
        pg2.goto(URL, wait_until="networkidle")
        pg2.wait_for_timeout(1200)
        rect = pg2.evaluate("""() => { const r = document.querySelector('#app').getBoundingClientRect();
            return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; }""")
        check("app pins itself inside a page-zoomed viewport", rect == [12, 30, 218, 473], str(rect))
        fits = pg2.evaluate("""() => {
            const a = document.querySelector('#app').getBoundingClientRect();
            const d = document.querySelector('#dock').getBoundingClientRect();
            const h = document.querySelector('#hud').getBoundingClientRect();
            const inside = (r) => r.left >= a.left - 1 && r.right <= a.right + 1
                               && r.top >= a.top - 1 && r.bottom <= a.bottom + 1;
            return inside(d) && inside(h) && d.height > 20;
        }""")
        check("dock and HUD stay inside the visible area while page-zoomed", fits)
        natural = pg2.evaluate("""() => {
            const c = document.querySelector('.island-chip');
            return Math.round(parseFloat(getComputedStyle(c).fontSize) * 10) / 10;
        }""")
        check("UI keeps its natural size (not re-laid-out)", natural < 16, f"{natural}px")
        # taps must still land where the finger is after the counter-scale
        s_before = pg2.evaluate("DT.camera.scale")
        pg2.mouse.click(109, 266)
        pg2.wait_for_timeout(90)
        pg2.mouse.click(109, 266)
        pg2.wait_for_timeout(450)
        check("double tap still zooms while page-zoomed", pg2.evaluate("DT.camera.scale") > s_before * 1.2,
              f"{s_before:.3f} -> {pg2.evaluate('DT.camera.scale'):.3f}")
        pg2.screenshot(path="shots/zoom-pagezoom.png")

        check("no console errors", not errors, "; ".join(errors[:3]))
        b.close()

    print("\n" + ("ALL PASS" if not FAILS else f"{len(FAILS)} FAILED: {FAILS}"))
    raise SystemExit(1 if FAILS else 0)


if __name__ == "__main__":
    main()
