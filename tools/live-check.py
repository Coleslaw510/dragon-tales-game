import asyncio
from playwright.async_api import async_playwright

async def main():
    errs, bad = [], []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 393, "height": 852}, device_scale_factor=2)
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        pg.on("response", lambda r: bad.append(f"{r.status} {r.url}") if r.status >= 400 else None)
        await pg.goto("https://coleslaw510.github.io/dragon-tales-game/", wait_until="networkidle")
        await pg.wait_for_timeout(1500)
        info = await pg.evaluate("""() => ({ trees: window.DT.state.trees.length,
            islands: document.querySelectorAll('.island-plate').length,
            species: document.querySelectorAll('.codex-card').length,
            dock: [...document.querySelectorAll('.tab')].map(t => t.innerText.trim()) })""")
        print(info)
        await pg.screenshot(path="/home/ubuntu/dragontales/shots/live-01.png")
        print("errors", errs[:5])
        print("bad", bad[:5])
        await b.close()

asyncio.run(main())
