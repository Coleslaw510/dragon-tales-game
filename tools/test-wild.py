import asyncio
from playwright.async_api import async_playwright

S = "/home/ubuntu/dragontales/shots"

async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 393, "height": 852}, device_scale_factor=2)
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        await pg.goto("http://localhost:8080/", wait_until="networkidle")
        await pg.evaluate("() => localStorage.clear()")
        await pg.reload(wait_until="networkidle")
        await pg.wait_for_timeout(800)
        await pg.click(".island-chip.wild")
        await pg.wait_for_timeout(900)
        await pg.screenshot(path=f"{S}/wild-01-arrive.png")

        # try to build straight into the jungle: should be refused
        res = await pg.evaluate("""async () => {
            const m = await import('./js/state.js');
            const s = window.DT.state;
            s.gold = 5000;
            const t = s.trees.find(x => x.island === 'wild1');
            const blocked = m.placementProblem(s, 'habitat-earth', t.x, t.y);
            const sky = m.placementProblem(s, 'habitat-earth', 2400, 400);
            // clear the tree and try again
            // clear the tree and its close neighbours, like a player would
            for (const near of s.trees.filter(x => x.island === 'wild1'
                 && Math.hypot(x.x - t.x, (x.y - t.y) * 0.72) < 240)) m.clearTree(s, near.uid);
            const after = m.placementProblem(s, 'habitat-earth', t.x, t.y);
            const built = m.addBuilding(s, 'habitat-earth', t.x, t.y);
            window.DT.ui.refreshAll();
            return { blocked, sky, after, built: built.error || 'ok', at: t.x + ',' + t.y };
        }""")
        print("wild build:", res)
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=f"{S}/wild-02-cleared.png")

        # build menu with real habitat art
        await pg.click(".tab[data-tab='build']")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=f"{S}/wild-03-build.png")

        # codex with the new art
        await pg.click(".tab[data-tab='codex']")
        await pg.wait_for_timeout(600)
        await pg.screenshot(path=f"{S}/wild-04-codex.png")

        # page weight on a cold load
        sizes = await pg.evaluate("""() => performance.getEntriesByType('resource')
            .filter(r => /art\\//.test(r.name))
            .reduce((a, r) => ({ n: a.n + 1, bytes: a.bytes + (r.encodedBodySize || 0) }), { n: 0, bytes: 0 })""")
        print("art requests:", sizes["n"], round(sizes["bytes"] / 1e6, 2), "MB")
        print("errors:", errs[:5])
        await b.close()

asyncio.run(main())
