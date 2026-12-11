"""v3 checks: HUD info popovers, level gates, gems speed-ups, breeding->egg->hatch, battles."""
import json
import os
import sys

from playwright.sync_api import sync_playwright

URL = os.environ.get("DT_URL", "http://localhost:8080/")
SHOTS = "/home/ubuntu/dragontales/shots"
fails = []


def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name + (f"  {extra}" if extra else ""))
    if not cond:
        fails.append(name)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path="/usr/bin/chromium")
    page = browser.new_page(viewport={"width": 393, "height": 852}, device_scale_factor=2)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.goto(URL, wait_until="networkidle")
    page.evaluate("localStorage.clear()")
    page.reload(wait_until="networkidle")
    page.wait_for_timeout(900)

    # ---------- HUD
    check("level badge shows 1", page.inner_text("#lvl-num").strip() == "1")
    check("gems counter has the testing pile", page.inner_text("#gem-value").strip() != "0",
          page.inner_text("#gem-value"))
    page.screenshot(path=f"{SHOTS}/v3-hud.png")

    page.click("#gold-counter")
    page.wait_for_timeout(250)
    check("gold popover opens", page.is_visible("#info-pop"))
    check("gold popover explains habitats", "habitat" in page.inner_text("#info-pop").lower())
    page.screenshot(path=f"{SHOTS}/v3-info-gold.png")
    page.click("#info-pop .ip-close")
    page.wait_for_timeout(150)
    check("popover closes", not page.is_visible("#info-pop"))

    page.click("#lvl-badge")
    page.wait_for_timeout(250)
    check("level popover shows xp", "xp" in page.inner_text("#info-pop").lower())
    page.screenshot(path=f"{SHOTS}/v3-info-level.png")
    page.click("#info-pop .ip-close")

    # ---------- gates at level 1
    state = page.evaluate("JSON.parse(JSON.stringify(DT.state))")
    check("new game has gems", state.get("gems", 0) > 1000, str(state.get("gems")))
    check("new game has player level", state.get("player", {}).get("level") == 1)

    page.click('.tab[data-tab="build"]')
    page.wait_for_timeout(400)
    locked_tiles = page.eval_on_selector_all(".build-tile.locked", "els => els.map(e => e.dataset.type)")
    check("star habitat is level-gated", "habitat-star" in locked_tiles, str(locked_tiles))
    check("cave gated at level 1", "cave" in locked_tiles)
    page.screenshot(path=f"{SHOTS}/v3-build-locks.png")

    # ---------- battle tab is reachable
    page.click('.tab[data-tab="battle"]')
    page.wait_for_timeout(400)
    check("battle screen opens", page.is_visible("#screen-battle"))
    hint = page.inner_text("#battle-hint")
    check("battle explains the gate", "level" in hint.lower(), hint)
    page.screenshot(path=f"{SHOTS}/v3-battle-empty.png")

    # ---------- codex filters
    page.click('.tab[data-tab="codex"]')
    page.wait_for_timeout(400)
    total = len(page.query_selector_all(".codex-card"))
    page.click('#codex-filter2 [data-rarity="Legendary"]')
    page.wait_for_timeout(250)
    leg = len(page.query_selector_all(".codex-card"))
    check("rarity filter narrows the codex", 0 < leg < total, f"{leg}/{total}")
    page.click('#codex-filter3 [data-owned="missing"]')
    page.wait_for_timeout(250)
    check("undiscovered filter works", len(page.query_selector_all(".codex-card")) == leg)
    page.screenshot(path=f"{SHOTS}/v3-codex-filters.png")
    page.click('#codex-filter2 [data-rarity="all"]')
    page.click('#codex-filter3 [data-owned="all"]')
    page.wait_for_timeout(200)

    # ---------- level up + gates open
    page.evaluate("DT.state.player.level = 6; DT.state.player.xp = 0; DT.ui.renderHud()")
    page.click('.tab[data-tab="build"]')
    page.wait_for_timeout(300)
    locked6 = page.eval_on_selector_all(".build-tile.locked", "els => els.map(e => e.dataset.type)")
    check("cave unlocked at level 6", "cave" not in locked6, str(locked6))
    check("star still locked at 6", "habitat-star" in locked6)

    # ---------- seed a cave, dragons, farm, gold and exercise the loop
    page.evaluate("""
      const s = DT.state;
      s.gold = 9000; s.food = 500;
      s.buildings.push({uid:'cave1', type:'cave', x: s.buildings[0].x - 320, y: s.buildings[0].y, breed: null});
      s.buildings.push({uid:'farm1', type:'farm', x: s.buildings[0].x + 320, y: s.buildings[0].y, crop: null});
      s.buildings.push({uid:'hab1', type:'habitat-fire', x: s.buildings[0].x, y: s.buildings[0].y + 300, gold: 0});
      s.dragons.push({uid:'d1', species:'fire', level:6, xp:0, home:'hab1', slot:0});
      s.dragons.push({uid:'d2', species:'plant', level:6, xp:0, home:null, slot:null});
      DT.ui.refreshAll();
    """)
    page.wait_for_timeout(300)

    breed = page.evaluate("""
      const r = DT.state; const res = DT.battle ? null : null;
      const out = (window.DT.state, null);
      out;
    """)
    # start a breed through the state API
    res = page.evaluate("""async () => {
      const st = await import('./js/state.js');
      const r = st.startBreed(DT.state, 'fire', 'plant');
      DT.ui.refreshAll();
      return { err: r.error || null, secs: r.breed ? Math.round((r.breed.readyAt - Date.now())/1000) : 0, rarity: r.breed?.rarity };
    }""")
    check("breeding starts and takes real time", res["err"] is None and res["secs"] >= 55, json.dumps(res))
    page.click('.tab[data-tab="island"]')
    page.wait_for_timeout(300)
    page.evaluate("DT.ui.setTab && DT.ui.setTab('island')")

    # cave card + gem skip
    page.evaluate("DT.ui.selectBuilding ? DT.ui.selectBuilding('cave1') : null")
    page.wait_for_timeout(200)
    page.evaluate("""() => {
      // selectBuilding is internal: click the cave node instead
      document.querySelector('.building[data-uid="cave1"]')?.dispatchEvent(new PointerEvent('pointerdown', {bubbles:true, clientX: 10, clientY: 10}));
    }""")
    page.wait_for_timeout(150)
    page.evaluate("""() => {
      const n = document.querySelector('.building[data-uid="cave1"]');
      const r = n.getBoundingClientRect();
      n.dispatchEvent(new PointerEvent('pointerup', {bubbles:true, clientX: r.left + 5, clientY: r.top + 5}));
    }""")
    page.wait_for_timeout(400)
    check("cave card shows breeding", "Breeding" in page.inner_text("#obj-card") or "egg" in page.inner_text("#obj-card").lower(),
          page.inner_text("#obj-card")[:120])

    gems_before = page.evaluate("DT.state.gems")
    skipped = page.evaluate("""async () => {
      const st = await import('./js/state.js');
      const cave = DT.state.buildings.find(b => b.uid === 'cave1');
      const left = st.breedSecondsLeft(cave);
      const r = st.speedUp(DT.state, 'breed', 'cave1');
      return { cost: r.cost, err: r.error || null, left };
    }""")
    check("gem speed-up on breeding", skipped["err"] is None and skipped["cost"] > 0, json.dumps(skipped))
    page.evaluate("DT.state.tick ? null : null")

    egg = page.evaluate("""async () => {
      const st = await import('./js/state.js');
      const r = st.collectBreeding(DT.state, 'cave1');
      DT.ui.refreshAll();
      return { err: r.error || null, species: r.egg?.species, hatchSecs: r.egg ? Math.round((r.egg.readyAt - Date.now())/1000) : 0 };
    }""")
    check("bred egg lands in the hatchery with its own timer",
          egg["err"] is None and egg["hatchSecs"] > 0, json.dumps(egg))
    page.screenshot(path=f"{SHOTS}/v3-hatchery.png")

    # hatch it after a gem skip
    hatched = page.evaluate("""async () => {
      const st = await import('./js/state.js');
      const e = DT.state.pending[0];
      st.speedUp(DT.state, 'egg', e.uid);
      const r = st.hatch(DT.state, e.uid, 'hab1');
      DT.ui.refreshAll();
      return { ok: !!r, species: r?.species, housed: r?.housed };
    }""")
    check("egg hatches into a dragon", hatched["ok"], json.dumps(hatched))

    # farm gate + crop timers
    crops = page.evaluate("""async () => {
      const d = await import('./js/data.js');
      return Object.entries(d.CROPS).map(([k, c]) => [k, c.unlock, c.seconds]);
    }""")
    check("crops have unlock levels and real timers",
          len(crops) == 5 and all(c[2] >= 60 for c in crops), json.dumps(crops))

    # ---------- battle
    page.evaluate("DT.state.player.level = 6")
    page.click('.tab[data-tab="battle"]')
    page.wait_for_timeout(400)
    picks = page.query_selector_all("[data-pickdragon]")
    check("battle offers eligible dragons", len(picks) >= 1, str(len(picks)))
    page.click("[data-pickdragon]")
    page.wait_for_timeout(200)
    check("fight button enabled", not page.is_disabled("#btn-fight"))
    page.click("#btn-fight")
    page.wait_for_timeout(400)
    check("battle field appears", page.is_visible("#battle-field"))
    check("foes rendered", len(page.query_selector_all("#battle-foes .fighter")) >= 2)
    check("moves rendered", len(page.query_selector_all("[data-move]")) >= 2)
    page.screenshot(path=f"{SHOTS}/v3-battle.png")

    turns = 0
    while page.is_visible("#battle-field") and turns < 60:
        btn = page.query_selector("[data-move]:not([disabled])")
        if not btn:
            break
        btn.click()
        page.wait_for_timeout(120)
        turns += 1
    check("battle resolves", turns > 0, f"{turns} turns")
    page.screenshot(path=f"{SHOTS}/v3-battle-end.png")
    done = page.query_selector("#btn-done")
    if done:
        done.click()
        page.wait_for_timeout(300)
    rec = page.inner_text("#battle-record")
    check("record updated", rec.strip() not in ("", "0W · 0L"), rec)

    # ---------- persistence
    page.evaluate("DT.save(DT.state)")
    page.reload(wait_until="networkidle")
    page.wait_for_timeout(700)
    check("gems survive reload", page.inner_text("#gem-value").strip() != "0")
    check("level survives reload", page.inner_text("#lvl-num").strip() == "6", page.inner_text("#lvl-num"))

    real_errors = [e for e in errors
                   if "favicon" not in e.lower() and "setPointerCapture" not in e]
    check("no console errors", not real_errors, str(real_errors[:3]))
    browser.close()

print("\nFAILURES:", fails if fails else "none")
sys.exit(1 if fails else 0)
