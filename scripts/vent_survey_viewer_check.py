"""Verify keeping and reselecting the offset under site reading errors."""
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
        def change(selector,value):
            p.select_option("#"+selector,value)
            assert not errors,errors
        change("depth","1.59375")
        change("reading","64")
        p.check("#hold")
        expect("result","Allowance · one layout fits")
        expect("inspect","Both clear")
        assert p.is_hidden("#map") and p.is_disabled("#step")
        p.click("#drawn")
        expect("inspect","Blocked")
        expect("inspect","-0.004")
        assert p.is_disabled("#save")
        p.click("#robust")
        expect("inspect","0.003039")
        p.screenshot(path=f"/tmp/survey-{w}.png")
        q=export()
        assert q["survey"]["depth"]==1.59375 and q["survey"]["held"]
        assert q["crossingB"]["extra"]==1.578125
        assert q["pins"]["vent"]==q["crossingB"]["vent"]
        p.uncheck("#hold")
        change("depth","1.625")
        change("reading","32")
        expect("result","Allowance · no common layout")
        expect("inspect","Allowance short")
        assert p.is_disabled("#save")
        change("depth","1.571")
        expect("result","Wood clearance · no common layout")
        assert p.is_disabled("#save") and p.is_disabled("#robust")
        change("reading","0")
        expect("result","7 clear")
        assert p.is_visible("#map") and p.is_hidden("#survey")
        assert "survey" not in export()
        print(w,"survey replay ok")
        p.close()
    browser.close()
