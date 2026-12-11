import asyncio, json
from playwright.async_api import async_playwright

URL = "http://localhost:8080/"
SHOTS = "/home/ubuntu/dragontales/shots"

async def main():
    errors, failed = [], []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 393, "height": 852}, device_scale_factor=2)
        pg.on("console", lambda m: errors.append(f"{m.type}: {m.text}") if m.type in ("error", "warning") else None)
        pg.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        pg.on("requestfailed", lambda r: failed.append(r.url))
        pg.on("response", lambda r: failed.append(f"{r.status} {r.url}") if r.status >= 400 else None)

        await pg.goto(URL, wait_until="networkidle")
        await pg.wait_for_timeout(1200)
        await pg.screenshot(path=f"{SHOTS}/v2-01-start.png")

        st = await pg.evaluate("""() => {
            const s = window.DT.state;
            return { gold: s.gold, buildings: s.buildings.length, trees: s.trees.length,
                     dragons: s.dragons.length, world: document.querySelector('#world').style.width,
                     plates: document.querySelectorAll('.island-plate').length };
        }""")
        print("initial:", st)

        # build a fire habitat + farm + cave through the real state API
        built = await pg.evaluate("""async () => {
            const m = await import('./js/state.js');
            const s = window.DT.state;
            const out = [];
            for (const [type, x, y] of [['habitat-fire', 400, 900], ['habitat-plant', 800, 900],
                                        ['farm', 400, 1250], ['cave', 800, 1250]]) {
                const r = m.addBuilding(s, type, x, y);
                out.push([type, r.error || 'ok']);
            }
            s.gold = 2000;
            return out;
        }""")
        print("build:", built)

        # buy an egg, hatch it, check the dragon sits inside the habitat
        hatch = await pg.evaluate("""async () => {
            const m = await import('./js/state.js');
            const s = window.DT.state;
            const buy = m.buyEgg(s, 'fire');
            if (buy.error) return buy;
            s.pending[0].readyAt = 0;
            const hab = s.buildings.find(b => b.type === 'habitat-fire');
            const res = m.hatch(s, s.pending[0].uid, hab.uid);
            window.DT.ui.refreshAll();
            return { housed: res.housed, home: res.dragon.home, slot: res.dragon.slot };
        }""")
        print("hatch:", hatch)

        await pg.wait_for_timeout(600)
        await pg.screenshot(path=f"{SHOTS}/v2-02-habitat.png")

        # dragon position vs habitat rect
        geom = await pg.evaluate("""() => {
            const s = window.DT.state;
            const hab = s.buildings.find(b => b.type === 'habitat-fire');
            const d = s.dragons[0];
            const hn = document.querySelector(`.building[data-uid="${hab.uid}"]`).getBoundingClientRect();
            const dn = document.querySelector(`.dragon[data-uid="${d.uid}"]`).getBoundingClientRect();
            return { hab: [hn.left, hn.right, hn.top, hn.bottom], dragon: [dn.left, dn.right, dn.top, dn.bottom] };
        }""")
        print("geom:", geom)
        h, d = geom["hab"], geom["dragon"]
        inside = d[0] >= h[0] - 6 and d[1] <= h[1] + 6 and d[3] <= h[3] + 8
        print("dragon inside habitat:", inside)

        # gold pools in the habitat and the bubble appears
        pool = await pg.evaluate("""async () => {
            const m = await import('./js/state.js');
            const s = window.DT.state;
            s.lastTick = Date.now() - 120000;
            m.tick(s);
            const hab = s.buildings.find(b => b.type === 'habitat-fire');
            window.DT.ui.updateBubbles();
            return { gold: Math.floor(hab.gold), cap: m.habitatCap(s, hab),
                     collectable: m.isHabitatCollectable(s, hab),
                     bubble: !!document.querySelector(`.building[data-uid="${hab.uid}"] .bubble`) };
        }""")
        print("pool:", pool)
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=f"{SHOTS}/v2-03-bubble.png")

        # tap the habitat: gold should move to the counter
        box = await pg.evaluate("""() => {
            const s = window.DT.state;
            const hab = s.buildings.find(b => b.type === 'habitat-fire');
            const n = document.querySelector(`.building[data-uid="${hab.uid}"]`).getBoundingClientRect();
            return { x: n.left + n.width / 2, y: n.top + n.height * 0.6 };
        }""")
        before = await pg.evaluate("() => window.DT.state.gold")
        await pg.mouse.click(box["x"], box["y"])
        await pg.wait_for_timeout(500)
        after = await pg.evaluate("() => window.DT.state.gold")
        print("collect:", before, "->", after)
        await pg.screenshot(path=f"{SHOTS}/v2-04-collected.png")

        # breeding from the cave
        await pg.evaluate("""async () => {
            const m = await import('./js/state.js');
            const s = window.DT.state;
            const hab = s.buildings.find(b => b.type === 'habitat-fire');
            const buy = m.buyEgg(s, 'fire');
            s.pending[0].readyAt = 0;
            m.hatch(s, s.pending[0].uid, hab.uid);
            window.DT.ui.refreshAll();
        }""")
        await pg.evaluate("() => window.DT.ui.setTab('breed')")
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"{SHOTS}/v2-05-breed.png")
        await pg.click("#slot-a")
        await pg.wait_for_timeout(200)
        await pg.click(".sheet-item")
        await pg.wait_for_timeout(200)
        await pg.click("#slot-b")
        await pg.wait_for_timeout(200)
        await pg.click(".sheet-item")
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"{SHOTS}/v2-06-preview.png")
        await pg.click("#btn-breed")
        await pg.wait_for_timeout(500)
        eggs = await pg.evaluate("() => window.DT.state.pending.length")
        print("eggs after breed:", eggs)

        # codex
        await pg.evaluate("() => window.DT.ui.setTab('codex')")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=f"{SHOTS}/v2-07-codex.png")
        cards = await pg.evaluate("() => document.querySelectorAll('.codex-card').length")
        print("codex cards:", cards)

        # wild island: trees block building, clearing works
        await pg.evaluate("() => window.DT.ui.setTab('island')")
        tree = await pg.evaluate("""async () => {
            const m = await import('./js/state.js');
            const s = window.DT.state;
            const t = s.trees.find(x => x.island === 'wild1');
            const blocked = m.placementProblem(s, 'habitat-fire', t.x, t.y);
            s.gold = 500;
            const before = s.trees.length;
            const r = m.clearTree(s, t.uid);
            return { blocked, cleared: !r.error, trees: before + '->' + s.trees.length };
        }""")
        print("trees:", tree)

        # island switcher
        await pg.click(".island-chip.wild")
        await pg.wait_for_timeout(700)
        await pg.screenshot(path=f"{SHOTS}/v2-08-wild.png")

        # build menu
        await pg.click(".tab[data-tab='build']")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=f"{SHOTS}/v2-09-build.png")

        print("\nconsole:", json.dumps(errors[:12], indent=1))
        print("failed:", json.dumps(failed[:12], indent=1))
        await b.close()

asyncio.run(main())
