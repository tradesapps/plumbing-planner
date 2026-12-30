"""Verify the loose vent, fixed stops and allowance-only results in Chromium."""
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
        expect("result","7 clear · 47 allowance only")
        expect("inspect","Below 0.001")
        p.screenshot(path=f"/tmp/share-{w}.png")
        first=export()
        assert first["samples"]["cut"]==4.580078125 and "vent" not in first["pins"]
        p.click("#allowance")
        expect("inspect","Allowance short")
        assert p.is_disabled("#save")
        p.click("#original")
        expect("inspect","B blocked")
        p.click("#closest")
        expect("inspect","Both clear")
        p.focus("#index")
        p.keyboard.press("Home")
        expect("inspect","A blocked")
        p.click("#strip")
        expect("inspect","B blocked")
        change("step","16")
        expect("result","0 clear · 2 allowance only")
        expect("inspect","Between marks · Both clear")
        p.click("#pause")
        expect("coverage","unfinished")
        assert p.is_disabled("#save")
        p.click("#pause")
        expect("coverage","Allowance target · cut found")
        assert p.is_enabled("#save")
        p.check("#hold")
        expect("result","Original vent blocks B")
        assert p.is_hidden("#map") and p.is_disabled("#step")
        change("depth","1.59375")
        expect("result","Original vent clears")
        kept=export()
        assert kept["pins"].pop("vent")==kept["crossingB"]["vent"]
        assert kept["pins"]==first["pins"]
        assert kept["samples"]["station"]["y"]!=first["samples"]["station"]["y"]
        p.uncheck("#hold")
        change("step","512")
        change("depth","1.57")
        expect("result","0 clear · 36 allowance only")
        assert p.is_disabled("#save")
        expect("coverage","Allowance target · excluded")
        change("depth","1.567856")
        expect("coverage","Physical clearance · excluded")
        change("depth","1.567857")
        expect("inspect","Between marks · Allowance short")
        assert p.is_disabled("#save")
        change("depth","1.570608")
        expect("coverage","Allowance target · excluded")
        change("depth","1.570609")
        expect("result","Found between marks")
        expect("inspect","Between marks · Both clear")
        chosen=export()
        assert chosen["continuous"]["cut"]==4.578857421875
        assert first["pins"]==chosen["pins"]
        p.click("#original")
        assert p.is_disabled("#save")
        p.click("#recover")
        expect("inspect","Between marks · Both clear")
        for c in ["turn","post","wall","whole","bridge"]:
            p.click(f'[data-view="{c}"]')
        for b in ["wood","tags","plus","minus"]:
            p.click("#"+b)
        assert not errors, errors
        print(w,"shared vent, replay and holds passed")
        p.close()
    browser.close()
