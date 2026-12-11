import asyncio
from playwright.async_api import async_playwright

S = "/home/ubuntu/dragontales/shots"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 393, "height": 852}, device_scale_factor=2)
        pg.on("pageerror", lambda e: print("ERR", e))
        await pg.goto("http://localhost:8080/", wait_until="networkidle")
        await pg.evaluate("() => localStorage.clear()")
        await pg.reload(wait_until="networkidle")
        await pg.wait_for_timeout(800)

        await pg.evaluate("""async () => {
            const m = await import('./js/state.js');
            const s = window.DT.state;
            s.gold = 9000;
            const plan = [
              ['habitat-fire', 560, 980, ['fire', 'fire']],
              ['habitat-water', 1040, 980, ['water', 'water']],
              ['habitat-plant', 560, 1440, ['plant', 'plant']],
              ['habitat-light', 1040, 1440, ['light', 'light']],
            ];
            for (const [type, x, y, dragons] of plan) {
                const r = m.addBuilding(s, type, x, y);
                if (r.error) { console.log('build', type, r.error); continue; }
                for (const sp of dragons) {
                    const buy = m.buyEgg(s, sp);
                    s.pending[0].readyAt = 0;
                    m.hatch(s, s.pending[0].uid, r.building.uid);
                }
            }
            m.addBuilding(s, 'cave', 800, 1440);
            m.addBuilding(s, 'farm', 300, 1240);
            s.gold = 1240;
            const hab = s.buildings.find(b => b.type === 'habitat-fire');
            hab.gold = 260;
            s.lastTick = Date.now();
            window.DT.ui.refreshAll();
            const cam = window.DT.camera;
            window.DT.ui.renderHud();
            const mod = await import('./js/world.js');
            mod.centerOn(800, 1200, cam.fitScale * 1.9);
        }""")
        await pg.wait_for_timeout(1200)
        await pg.screenshot(path=f"{S}/show-01-island.png")

        await pg.evaluate("""async () => {
            const s = window.DT.state;
            const hab = s.buildings.find(b => b.type === 'habitat-fire');
            const d = s.dragons[0];
            window.DT.ui.selectDragon(d.uid);
        }""")
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=f"{S}/show-02-dragon-card.png")

        await pg.evaluate("() => window.DT.ui.setTab('island')")
        await pg.click(".island-chip.wild")
        await pg.wait_for_timeout(900)
        await pg.screenshot(path=f"{S}/show-03-wild.png")

        await pg.evaluate("""async () => {
            const mod = await import('./js/world.js');
            const s = window.DT.state;
            const cave = s.buildings.find(b => b.type === 'cave');
            mod.centerOn(cave.x, cave.y - 60, window.DT.camera.fitScale * 2);
        }""")
        await pg.wait_for_timeout(700)
        box = await pg.evaluate("""() => {
            const s = window.DT.state;
            const cave = s.buildings.find(b => b.type === 'cave');
            const r = document.querySelector('.building[data-uid="' + cave.uid + '"]').getBoundingClientRect();
            return { x: r.left + r.width / 2, y: r.top + r.height * 0.6 };
        }""")
        await pg.mouse.click(box["x"], box["y"])
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=f"{S}/show-04-cave-card.png")
        await b.close()

asyncio.run(main())
