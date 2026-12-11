import asyncio
from playwright.async_api import async_playwright

URL = "http://localhost:8080/"
S = "/home/ubuntu/dragontales/shots"

async def tap_node(pg, selector, part=0.6):
    box = await pg.evaluate("""(sel) => {
        const n = document.querySelector(sel);
        if (!n) return null;
        const r = n.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height * 0.6 };
    }""", selector)
    if not box:
        print("missing", selector)
        return False
    await pg.mouse.click(box["x"], box["y"])
    return True

async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 393, "height": 852}, device_scale_factor=2)
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        await pg.goto(URL, wait_until="networkidle")
        await pg.evaluate("() => localStorage.clear()")
        await pg.reload(wait_until="networkidle")
        await pg.wait_for_timeout(900)

        nest = await pg.evaluate("""() => {
            const s = window.DT.state;
            return '.building[data-uid="' + s.buildings.find(b => b.type === 'nest').uid + '"]';
        }""")
        await tap_node(pg, nest)
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"{S}/flow-01-hatchery.png")

        await pg.click('[data-act="buy"]')
        await pg.wait_for_timeout(300)
        prices = await pg.evaluate("""() => [...document.querySelectorAll('.sheet-item')].map(n => n.innerText.replace(/\\n/g, ' | '))""")
        print("egg shop:", prices)
        await pg.screenshot(path=f"{S}/flow-02-eggs.png")
        await pg.click(".sheet-item")  # first egg (fire)
        await pg.wait_for_timeout(300)

        await pg.evaluate("() => { window.DT.state.pending[0].readyAt = 0; window.DT.ui.updateBubbles(); }")
        await tap_node(pg, nest)
        await pg.wait_for_timeout(250)
        await pg.click("[data-hatch]")
        await pg.wait_for_timeout(300)
        foot = await pg.evaluate("() => document.querySelector('#sheet-foot')?.innerText || ''")
        print("no habitat foot:", foot)
        await pg.screenshot(path=f"{S}/flow-03-nohabitat.png")
        await pg.click("#pick-build")
        await pg.wait_for_timeout(300)
        await pg.click('.build-tile[data-type="habitat-fire"]')
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=f"{S}/flow-04-built.png")

        await tap_node(pg, nest)
        await pg.wait_for_timeout(250)
        await pg.click("[data-hatch]")
        await pg.wait_for_timeout(300)
        await pg.click(".sheet-item")
        await pg.wait_for_timeout(600)
        await pg.screenshot(path=f"{S}/flow-05-reveal.png")
        await pg.click("#reveal-ok")
        await pg.wait_for_timeout(400)

        res = await pg.evaluate("""() => {
            const s = window.DT.state;
            const d = s.dragons[0];
            const hab = s.buildings.find(b => b.uid === d.home);
            const hn = document.querySelector('.building[data-uid="' + hab.uid + '"]').getBoundingClientRect();
            const dn = document.querySelector('.dragon[data-uid="' + d.uid + '"]').getBoundingClientRect();
            return { species: d.species, home: !!hab, slot: d.slot,
                     inside: dn.left >= hn.left - 8 && dn.right <= hn.right + 8 && dn.bottom <= hn.bottom + 10,
                     habX: hab.x, habY: hab.y };
        }""")
        print("hatch result:", res)
        await pg.screenshot(path=f"{S}/flow-06-placed.png")

        # drag the habitat and make sure the camera did not move with it
        cam0 = await pg.evaluate("() => [window.DT.camera.x, window.DT.camera.y]")
        box = await pg.evaluate("""() => {
            const s = window.DT.state;
            const hab = s.buildings.find(b => b.type === 'habitat-fire');
            const r = document.querySelector('.building[data-uid="' + hab.uid + '"]').getBoundingClientRect();
            return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        }""")
        await pg.mouse.move(box["x"], box["y"])
        await pg.mouse.down()
        for i in range(1, 9):
            await pg.mouse.move(box["x"] + i * 12, box["y"] + i * 6)
            await pg.wait_for_timeout(16)
        await pg.mouse.up()
        await pg.wait_for_timeout(400)
        cam1 = await pg.evaluate("() => [window.DT.camera.x, window.DT.camera.y]")
        moved = await pg.evaluate("""() => {
            const s = window.DT.state;
            const hab = s.buildings.find(b => b.type === 'habitat-fire');
            return [hab.x, hab.y];
        }""")
        print("camera moved:", cam0, cam1, "habitat moved to:", moved)
        await pg.screenshot(path=f"{S}/flow-07-dragged.png")

        # tree card on a wild island
        await pg.click(".island-chip.wild")
        await pg.wait_for_timeout(700)
        tid = await pg.evaluate("""() => {
            const s = window.DT.state;
            const t = s.trees.find(x => x.island === 'wild1');
            return '.tree[data-uid="' + t.uid + '"]';
        }""")
        ok = await tap_node(pg, tid, 0.7)
        await pg.wait_for_timeout(400)
        card = await pg.evaluate("() => document.querySelector('#obj-card')?.innerText.replace(/\\n/g, ' | ') || 'none'")
        print("tree tapped:", ok, "card:", card)
        await pg.screenshot(path=f"{S}/flow-08-treecard.png")

        # persistence
        await pg.wait_for_timeout(400)
        before = await pg.evaluate("() => JSON.stringify({d: window.DT.state.dragons.length, b: window.DT.state.buildings.length, g: window.DT.state.gold})")
        await pg.reload(wait_until="networkidle")
        await pg.wait_for_timeout(900)
        after = await pg.evaluate("() => JSON.stringify({d: window.DT.state.dragons.length, b: window.DT.state.buildings.length, g: window.DT.state.gold})")
        print("persist:", before, after)
        await pg.screenshot(path=f"{S}/flow-09-reload.png")

        print("errors:", errs[:8])
        await b.close()

asyncio.run(main())
