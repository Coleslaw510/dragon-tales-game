"""Screenshot Dragon Tales at iPhone size, including a real drag-to-place test."""
from playwright.sync_api import sync_playwright

OUT = "/home/ubuntu/dragontales/shots"
URL = "http://localhost:8080/"
errors = []


def launch(p):
    for opts in ({}, {"executable_path": "/usr/bin/chromium"}, {"channel": "chrome"}):
        try:
            return p.chromium.launch(**opts)
        except Exception:
            continue
    raise RuntimeError("no chromium")


def drag(page, x1, y1, x2, y2, steps=18):
    page.mouse.move(x1, y1)
    page.mouse.down()
    for i in range(1, steps + 1):
        page.mouse.move(x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps)
        page.wait_for_timeout(12)
    page.mouse.up()


with sync_playwright() as p:
    browser = launch(p)
    ctx = browser.new_context(
        viewport={"width": 393, "height": 852}, device_scale_factor=2,
        is_mobile=True, has_touch=True,
    )
    page = ctx.new_page()
    page.on("console", lambda m: errors.append(f"[{m.type}] {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(f"[pageerror] {e}"))
    page.goto(URL, wait_until="networkidle")
    page.wait_for_timeout(2500)
    page.screenshot(path=f"{OUT}/01-island.png")

    # ---- build a habitat and drag it into place
    page.click('[data-tab="build"]')
    page.wait_for_timeout(600)
    page.screenshot(path=f"{OUT}/02-build-tray.png")
    page.click('.build-card[data-type="habitat-fire"]')
    page.wait_for_timeout(600)
    page.screenshot(path=f"{OUT}/03-placed.png")
    box = page.evaluate("() => { const n=document.querySelector('.building.is-selected'); const r=n.getBoundingClientRect(); return [r.left+r.width/2, r.bottom-24]; }")
    drag(page, box[0], box[1], 120, 330)
    page.wait_for_timeout(500)

    # second habitat, water, dragged lower right
    page.click('[data-tab="build"]')
    page.wait_for_timeout(400)
    page.click('.build-card[data-type="habitat-water"]')
    page.wait_for_timeout(500)
    box = page.evaluate("() => { const n=document.querySelector('.building.is-selected'); const r=n.getBoundingClientRect(); return [r.left+r.width/2, r.bottom-24]; }")
    drag(page, box[0], box[1], 300, 520)
    page.wait_for_timeout(500)

    # a palm
    page.click('[data-tab="build"]')
    page.wait_for_timeout(400)
    page.click('.build-card[data-type="tree"]')
    page.wait_for_timeout(500)
    box = page.evaluate("() => { const n=document.querySelector('.building.is-selected'); const r=n.getBoundingClientRect(); return [r.left+r.width/2, r.bottom-24]; }")
    drag(page, box[0], box[1], 320, 300)
    page.wait_for_timeout(600)
    page.click('[data-tab="island"]')
    page.wait_for_timeout(800)
    page.screenshot(path=f"{OUT}/04-island-built.png")

    # ---- collect from a dragon
    page.evaluate("""() => {
      const d = window.DT.state.dragons[0];
      d.gold = 42;
      window.DT.ui.updateBubbles();
    }""")
    page.wait_for_timeout(400)
    page.screenshot(path=f"{OUT}/05-bubble.png")

    # ---- nest
    page.click('[data-tab="nest"]')
    page.wait_for_timeout(600)
    page.click("#slot-a")
    page.wait_for_timeout(500)
    page.screenshot(path=f"{OUT}/06-sheet.png")
    page.click('.sheet-item[data-species="ember_drake"]')
    page.wait_for_timeout(300)
    page.click("#slot-b")
    page.wait_for_timeout(400)
    page.click('.sheet-item[data-species="verdant_wyrm"]')
    page.wait_for_timeout(400)
    page.screenshot(path=f"{OUT}/07-nest-ready.png")
    page.click("#btn-breed")
    page.wait_for_timeout(600)
    page.screenshot(path=f"{OUT}/08-egg.png")

    # fast-forward the egg and hatch it
    page.evaluate("""() => { window.DT.state.pending.forEach(e => e.readyAt = Date.now() - 1000); }""")
    page.wait_for_timeout(1200)
    page.click(".egg-card.ready")
    page.wait_for_timeout(700)
    page.screenshot(path=f"{OUT}/09-hatch.png")

    page.click("#reveal-ok")
    page.wait_for_timeout(300)
    page.click('[data-tab="codex"]')
    page.wait_for_timeout(600)
    page.screenshot(path=f"{OUT}/10-codex.png")

    # reload to prove the save persists
    page.reload(wait_until="networkidle")
    page.wait_for_timeout(2000)
    print("after reload:", page.evaluate("() => ({gold: window.DT.state.gold, dragons: window.DT.state.dragons.length, buildings: window.DT.state.buildings.length})"))
    page.screenshot(path=f"{OUT}/11-reloaded.png")

    print("\n".join(errors) if errors else "no console errors")
    browser.close()
