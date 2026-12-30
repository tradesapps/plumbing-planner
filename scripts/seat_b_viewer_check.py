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
            page.select_option("#bridge","seat")
        else:
            page.goto(sys.argv[1]+"?case=clean&feed=held&pin=b&drop=bridge&space=seat")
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
        assert "0.03125″ short" in page.inner_text("#bridgeMap"),errors
        assert not page.is_visible("#save")
        shot("blocked")
        page.locator("#stroke").press("End")
        assert not page.is_visible("#save")
        page.select_option("#seatOrder","staged")
        assert "0.0625″ left" in page.inner_text("#bridgeMap")
        assert not page.is_visible("#save")
        page.locator("#stroke").press("End")
        a=export()
        assert a["crossingB"]["seating"]["plan"]=="staged"
        shot("seated")
        page.select_option("#ceiling",".6875")
        assert "blocked" in page.inner_text("#bridgeMap")
        page.select_option("#ceiling",".875")
        page.select_option("#seatOrder","whole")
        page.locator("#stroke").press("End")
        b=export()
        assert b["crossingB"]["seating"]["plan"]=="whole" and a["wallB"]==b["wallB"]
        assert a["crossingB"]["pipes"]==b["crossingB"]["pipes"]
        assert not errors,errors
        print(w,"pass",flush=True)
        page.close()
    browser.close()
