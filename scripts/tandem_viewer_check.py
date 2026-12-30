"""Try both pins, a measured collision and the profile screen."""
import sys
import json
from playwright.sync_api import sync_playwright


with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox","--enable-unsafe-swiftshader"])
    for w,h in [(390,844),(1440,900)]:
        page=browser.new_page(viewport=dict(width=w,height=h),is_mobile=w==390,has_touch=w==390)
        page.set_default_timeout(14000)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        if sys.argv[1].startswith("/"):
            page.context.set_offline(True)
            page.set_content(open(sys.argv[1]).read())
        else:
            page.goto(sys.argv[1])
        def shot(name):
            page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            page.screenshot(path=f"/tmp/tandem-{name}-{w}.png")
        def export(key):
            with page.expect_download() as d:
                page.click("#save")
            row=json.load(open(d.value.path()))
            assert row["pins"]["hold"]==key
            assert row["shared"][key]["diagonal"]==row["pins"]["initial"+key.upper()]
            with open(f"/tmp/tandem-{key}-{w}.json","w") as out:
                json.dump(row,out)
        assert "intersect" in page.inner_text("#result"), errors
        shot("start")
        page.click('[data-view="conflict"]')
        shot("clash")
        page.click('[data-view="joints"]')
        page.click("#solve")
        assert "clear the screen" in page.inner_text("#result")
        shot("clear")
        export("a")
        page.click('[data-pin="b"]')
        assert "0.37783" in page.inner_text("#progress") and not page.is_visible("#save")
        assert page.is_disabled("#solve")
        page.click("#combine")
        assert "One main tie" in page.inner_text("#result")
        shot("joined")
        with page.expect_download() as save:
            page.click("#save")
        combo=json.load(open(save.value.path()))
        assert combo["pins"]["initialB"]==combo["combined"]["b"]["diagonal"]
        with open(f"/tmp/combined-{w}.json","w") as out:
            json.dump(combo,out)
        page.check("#keep")
        assert "No separate" in page.inner_text("#proof")
        page.select_option("#lift",".125")
        assert "5.90235" in page.inner_text("#proof")
        page.locator("#proof").evaluate("e=>e.scrollIntoView({block:'center'})")
        shot("proof")
        page.select_option("#lift",".25")
        assert "remains open" in page.inner_text("#proof")
        assert page.is_disabled("#combine") and not page.is_visible("#save")
        page.click("#tolerance summary")
        assert "Downstream undecided" in page.inner_text("#uncertain")
        page.check("#relative")
        assert "Upstream undecided" in page.inner_text("#uncertain")
        page.check("#continuation")
        assert "Exclusion survives" in page.inner_text("#uncertain")
        assert "0.12778" in page.inner_text("#uncertain")
        page.click('[data-pin="a"]')
        assert page.is_disabled("#combine") and page.is_disabled("#solve")
        page.uncheck("#keep")
        assert not page.is_visible("#proof")
        assert page.is_disabled("#combine") and page.is_enabled("#solve")
        page.click('[data-pin="b"]')
        page.select_option("#preset","edge")
        assert "open" in page.inner_text("#progress")
        assert page.is_disabled("#solve")
        page.select_option("#preset","tight")
        assert "too close" in page.inner_text("#result")
        page.click("#solve")
        export("b")
        page.click('[data-view="whole"]')
        shot("both")
        page.locator("#b").press("End")
        assert not page.is_visible("#save")
        page.click("#reset")
        assert "intersect" in page.inner_text("#result")
        assert not errors,errors
        print(w,"PASS",flush=True)
        page.close()
    browser.close()
