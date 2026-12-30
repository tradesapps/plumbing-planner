"""Exercise the proposal picker and replay downloaded geometry with both pins."""
from playwright.sync_api import sync_playwright
from cross_b_check import inspect
import sys,json

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox","--enable-unsafe-swiftshader"])
    for w,h in [(1440,900),(390,844)]:
        p=browser.new_page(viewport=dict(width=w,height=h),is_mobile=w==390,has_touch=w==390)
        p.set_default_timeout(16000)
        errors=[]
        p.on("pageerror",lambda e:errors.append(str(e)))
        if sys.argv[1].startswith("/"):
            p.context.set_offline(True)
            p.set_content(open(sys.argv[1]).read())
        else:
            p.goto(sys.argv[1])
        def expect(selector,s):
            assert not errors,errors
            assert s in p.inner_text("#"+selector),(w,s,p.inner_text("#"+selector))
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        def export():
            with p.expect_download() as save:
                p.click("#save")
            packet=json.load(open(save.value.path()))
            assert inspect(packet)<1e-8
            return packet
        def change(selector,value):
            p.select_option("#"+selector,value)
            assert not errors,errors
        expect("result","5 screened · 20 of 20")
        p.screenshot(path=f"/tmp/propose-{w}.png")
        start=export()
        assert start["proposal"]["id"]==8
        p.click("#pinTop")
        expect("pinNote","Design pin")
        change("inlet","fixed")
        expect("choice","0.04688″ sideways")
        pinned=export()
        assert pinned["pins"]["fixedTop"]==start["crossingB"]["pipes"][4]
        assert pinned["pins"]["fixedFeed"]==start["pins"]["fixedFeed"]
        assert pinned["wallB"]["wall"]!=start["wallB"]["wall"]
        assert pinned["crossingB"]["pipes"][1]["length"]!=pinned["crossingB"]["pipes"][3]["length"]
        p.screenshot(path=f"/tmp/propose-pin-{w}.png")
        p.check("#installed")
        expect("result","3 finished shapes fit")
        expect("choice","No aligned start")
        assert p.is_disabled("#save")
        p.uncheck("#installed")
        change("depth","1.75")
        assert export()["pins"]["fixedTop"]==pinned["pins"]["fixedTop"]
        p.click("#pinTop")
        expect("pinNote","Pin the final")
        p.click("#reset")
        for key in ("drop","joints","whole","bridge"):
            p.click(f'[data-view="{key}"]')
        change("option","7")
        expect("choice","Overhead short by 0.03125")
        assert p.is_disabled("#save")
        change("option","6")
        expect("choice","Vent overlap")
        change("inlet","fixed")
        expect("result","3 screened · 12")
        other=export()
        assert other["pins"]==start["pins"]
        assert start["crossingB"]["vent"]==other["crossingB"]["vent"]
        assert other["wallB"]["wall"]!=start["wallB"]["wall"]
        change("depth","1.75")
        change("capRoom",".875")
        expect("result","12 screened · 12")
        change("station","126")
        assert export()["proposal"]["stationA"]>136
        change("station","132")
        expect("result","undecided")
        assert not p.is_visible("#save")
        change("station","134")
        expect("result","ruled out")
        change("depth","0")
        expect("result","Blocked inside this bay")
        p.click("#reset")
        change("limit","1")
        expect("result","unfinished")
        assert p.is_disabled("#save")
        change("limit","0")
        expect("result","0 of 20")
        assert not p.is_visible("#save")
        change("limit","8")
        assert export()["proposal"]["complete"] is False
        change("limit","20")
        change("depth","1.5")
        expect("result","exhausted")
        assert p.is_disabled("#save")
        assert not errors,errors
        print(w,"passed",flush=True)
        p.close()
    browser.close()
