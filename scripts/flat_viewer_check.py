"""Switch between the two profile assumptions without moving the feed."""
import json,sys
from playwright.sync_api import sync_playwright
from cross_b_check import inspect

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox","--enable-unsafe-swiftshader"])
    for w,h in [(1440,900),(390,844)]:
        p=b.new_page(viewport=dict(width=w,height=h),is_mobile=w==390,has_touch=w==390)
        errors=[]
        p.on("pageerror",lambda e:errors.append(str(e)))
        p.set_default_timeout(14000)
        if sys.argv[1].startswith("/"):
            p.context.set_offline(True)
            p.set_content(open(sys.argv[1]).read())
            p.select_option("#station","132")
            p.check("#flat")
        else:
            p.goto(sys.argv[1]+"?case=barrels")
        def expect(k,s):
            assert not errors,errors
            assert s in p.inner_text("#"+k),(s,p.inner_text("#"+k))
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        def packet():
            with p.expect_download() as d:p.click("#save")
            sample=json.load(open(d.value.path()))
            assert inspect(sample)<1e-8
            return sample
        expect("spacing","0.9363″")
        expect("result","5 screened")
        p.locator("#spacing").evaluate("e=>e.scrollIntoView({block:'center'})")
        p.screenshot(path=f"/tmp/lips-{w}.png")
        first=packet()
        p.uncheck("#flat")
        expect("result","undecided")
        assert not p.is_visible("#save")
        p.check("#flat")
        assert first==packet()
        p.select_option("#station","133.25")
        expect("result","5 screened")
        assert packet()["proposal"]["stationB"]==133.25
        p.select_option("#station","133.375")
        expect("result","undecided")
        p.select_option("#station","134")
        expect("result","ruled out")
        p.click("#reset")
        assert not p.is_checked("#flat")
        assert not errors,errors
        print(w,"passed",flush=True)
        p.close()
    b.close()
