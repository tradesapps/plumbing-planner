"""Compare the same junction with and without installed B."""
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
            assert inspect(packet,packet["crossingB"]["vent"])<1e-8
            return packet
        expect("result","Pipes overlap")
        expect("inspect","-0.000142")
        assert p.is_disabled("#save")
        p.screenshot(path=f"/tmp/branch-{w}.png")
        expect("matches","18 of 21")
        p.click("#solve")
        expect("result","Both clear")
        expect("grade","0.257")
        expect("inspect","0.0063906")
        p.screenshot(path=f"/tmp/pitched-{w}.png")
        g=export()
        assert g["branch"]["pitch"]==g["upper"]["pitch"]==.257
        assert abs(g["branch"]["shift"])<1e-10 and g["pins"]["rigidOffset"]==g["crossingB"]["pipes"]
        p.click("#flat")
        expect("result","Pipes overlap")
        p.click("#free")
        expect("result","Both clear")
        a=export()
        assert "rigidOffset" not in a["pins"]
        p.click("#fixed")
        p.click("#nearest")
        expect("result","Both clear")
        b=export()
        assert b["branch"]["shift"]==-1/64 and b["pins"]["rigidOffset"]==b["crossingB"]["pipes"]
        assert a["pins"]["holes"]==b["pins"]["holes"]
        assert a["pins"]["riser"]==b["pins"]["riser"]
        p.click('[data-mode="fixed"][data-tick="-2"]')
        c=export()
        assert g["pins"]==b["pins"] and c["pins"]==b["pins"] and c["upper"]["link"]!=b["upper"]["link"]
        p.click('[data-mode="fixed"][data-tick="-4"]')
        expect("result","Allowance short")
        assert p.is_disabled("#save")
        p.click('[data-mode="free"][data-tick="-8"]')
        expect("result","Stud clash")
        p.click('[data-view="end"]')
        p.click("#original")
        expect("result","Both clear")
        assert not errors,errors
        print(w,"junction and holds passed")
        p.close()
    browser.close()
