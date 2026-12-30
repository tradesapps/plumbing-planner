"""Exercise the fixed wye and installed offset together."""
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
        p.select_option("#wye","a")
        expect("result","Pipes overlap")
        expect("wyeInfo","0.25″/ft")
        assert p.is_disabled("#save") and p.is_hidden("#pitch") and p.is_hidden("#nearest")
        p.screenshot(path=f"/tmp/lock-{w}.png")
        p.click("#free")
        expect("result","Both clear")
        a=export()
        p.click("#fixed")
        expect("result","Pipes overlap")
        p.select_option("#wye","b")
        expect("wyeInfo","0.257″/ft")
        expect("result","Both clear")
        b=export()
        assert b["pins"]["rigidOffset"]==b["crossingB"]["pipes"]
        assert a["pins"]["wye"]["stop"]!=b["pins"]["wye"]["stop"]
        assert a["pins"]["riser"]==b["pins"]["riser"]
        assert all(abs(b["pins"]["wye"]["center"][k]-a["pins"]["wye"]["center"][k])<1e-9 for k in "xyz")
        p.select_option("#wye","free")
        expect("grade","0.257")
        assert p.is_visible("#pitch")
        p.click("#flat")
        expect("result","Pipes overlap")
        print(w,"fixed wye check passed")
        p.close()
    browser.close()
