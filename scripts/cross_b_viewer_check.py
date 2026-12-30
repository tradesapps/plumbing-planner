"""Crossing above the wall plate. Return to the unchanged lower feed."""
from playwright.sync_api import sync_playwright
from cross_b_check import inspect
import sys,json
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox","--enable-unsafe-swiftshader"])
    for w,h in [(1440,900),(390,844)]:
        page=browser.new_page(viewport=dict(width=w,height=h),is_mobile=w==390,has_touch=w==390)
        page.set_default_timeout(16000)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        if sys.argv[1].startswith("/"):
            page.context.set_offline(True)
            page.set_content(open(sys.argv[1]).read())
            page.select_option("#preset","clean")
            page.click('[data-pin="b"]')
            page.check("#keep")
            page.select_option("#drop","bridge")
        else:
            page.goto(sys.argv[1]+"?case=clean&feed=held&pin=b&drop=bridge")
        def shot(key):
            page.locator("#bridgeMap").evaluate("e=>e.scrollIntoView({block:'center'})")
            page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            page.screenshot(path=f"/tmp/crossB-{key}-{w}.png")
        def export():
            with page.expect_download() as save:
                page.click("#save")
            packet=json.load(open(save.value.path()))
            assert inspect(packet)<1e-8
            return packet
        assert "Too shallow" in page.inner_text("#bridgeMap"),errors
        assert not page.is_visible("#save")
        shot("before")
        for key,phrase in [("thin","outside wall"),("short","overlap"),("inside","Too shallow")]:
            page.select_option("#bridge",key)
            assert phrase in page.inner_text("#bridgeMap")
            assert not page.is_visible("#save")
        page.select_option("#bridge","tight")
        first=export()
        page.select_option("#bridge","chase")
        assert "0.1489" in page.inner_text("#bridgeMap")
        shot("after")
        second=export()
        assert first["pins"]["fixedFeed"] and first["pins"]==second["pins"]
        assert first["wallB"]==second["wallB"]
        assert first["crossingB"]["vent"]==second["crossingB"]["vent"]
        page.select_option("#bridge","flat")
        assert "0.0074" in page.inner_text("#bridgeMap") and not page.is_visible("#save")
        page.select_option("#bridge","rolled")
        assert "0.0108" in page.inner_text("#bridgeMap")
        shot("rolled")
        third=export()
        assert third["wallB"]==second["wallB"]
        assert third["crossingB"]["upper"]==second["crossingB"]["upper"]
        page.select_option("#bridge","shallow")
        assert "0.0095" in page.inner_text("#bridgeMap") and not page.is_visible("#save")
        page.select_option("#bridge","roomy")
        assert "0.0881" in page.inner_text("#bridgeMap") and page.is_visible("#save")
        page.select_option("#bridge","tape")
        assert "33.081" in page.inner_text("#bridgeMap") and not page.is_visible("#save")
        page.select_option("#offsetMark","halves")
        assert "33.5000°" in page.inner_text("#bridgeMap")
        saved=export()
        assert saved["crossingB"]["tape"]["ticks"]==76
        shot("marks")
        page.locator("#offsetCut").press("Home")
        assert "No common angle" in page.inner_text("#bridgeMap") and not page.is_visible("#save")
        page.locator("#offsetCut").press("ArrowRight")
        assert "12.634" in page.inner_text("#bridgeMap") and not page.is_visible("#save")
        page.select_option("#offsetMark","middle")
        assert page.is_visible("#save")
        page.click('[data-view="drop"]')
        page.click('[data-view="bridge"]')
        page.select_option("#bridge","straight")
        assert not page.is_visible("#save")
        page.select_option("#drop","shift")
        assert page.is_visible("#save") and not page.is_visible("#bridgeControl")
        assert not errors,errors
        print(w,"pass",flush=True)
        page.close()
    browser.close()
