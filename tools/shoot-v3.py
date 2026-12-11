"""Fresh v3 screenshots from the live build for the update message."""
from playwright.sync_api import sync_playwright

import os
URL = os.environ.get("DT_URL", "https://coleslaw510.github.io/dragon-tales-game/")
S = "/home/ubuntu/dragontales/shots"

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/chromium")
    pg = b.new_page(viewport={"width": 393, "height": 852}, device_scale_factor=2)
    pg.goto(URL, wait_until="networkidle")
    pg.evaluate("localStorage.clear()")
    pg.reload(wait_until="networkidle")
    pg.wait_for_timeout(1200)

    # a mid-game state so the shots show something
    pg.evaluate("""
      const s = DT.state;
      s.player.level = 6; s.player.xp = 40;
      s.gold = 4200; s.food = 260;
      const home = s.buildings[0];
      s.buildings.push({uid:'c1', type:'cave', x: home.x - 330, y: home.y, breed: null});
      s.buildings.push({uid:'f1', type:'farm', x: home.x + 330, y: home.y, crop: null});
      s.buildings.push({uid:'h1', type:'habitat-fire', x: home.x, y: home.y + 300, gold: 180});
      s.dragons.push({uid:'x1', species:'fire', level:7, xp:0, home:'h1', slot:0});
      s.dragons.push({uid:'x2', species:'water', level:6, xp:0, home:null, slot:null});
      s.dragons.push({uid:'x3', species:'plant', level:6, xp:0, home:null, slot:null});
      s.pending.push({uid:'e1', species:'fire-water-e', rarity:'Epic', readyAt: Date.now() + 240000});
      s.pending.push({uid:'e2', species:'earth', rarity:'Common', readyAt: Date.now() - 1000});
      DT.ui.refreshAll();
    """)
    pg.wait_for_timeout(500)
    pg.click("#gem-counter")
    pg.wait_for_timeout(400)
    pg.screenshot(path=f"{S}/show-gems.png")
    pg.click("#info-pop .ip-close")

    # codex with three filter rows
    pg.click('.tab[data-tab="codex"]')
    pg.wait_for_timeout(500)
    pg.click('#codex-filter3 [data-owned="unlocked"]')
    pg.wait_for_timeout(400)
    pg.screenshot(path=f"{S}/show-codex.png")

    # battle, two turns in
    pg.click('.tab[data-tab="battle"]')
    pg.wait_for_timeout(500)
    pg.click("[data-pickdragon] >> nth=0")
    pg.wait_for_timeout(200)
    pg.click("[data-pickdragon] >> nth=1")
    pg.wait_for_timeout(200)
    pg.screenshot(path=f"{S}/show-battle-pick.png")
    pg.click("#btn-fight")
    pg.wait_for_timeout(500)
    for _ in range(2):
        btn = pg.query_selector("[data-move]:not([disabled])")
        if btn:
            btn.click()
            pg.wait_for_timeout(400)
    pg.screenshot(path=f"{S}/show-battle.png")

    # build screen with gates
    pg.click('.tab[data-tab="build"]')
    pg.wait_for_timeout(500)
    pg.screenshot(path=f"{S}/show-build.png")
    b.close()
print("shots done")
