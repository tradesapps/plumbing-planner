"""Compare the possible terminal fitting orders at both fixed pins."""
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
        p.select_option("#wye","a")
        p.locator("#profiles>summary").click()
        expect("profileReport","Excluded for these parts")
        p.select_option("#profileSize","1.15625")
        expect("profileReport","remains unresolved")
        expect("profileReport","Two or more turns need")
        assert p.is_disabled("#save")
        p.select_option("#profileSize","1.125")
        expect("profileReport","chain also remains open")
        p.locator("#profileReport").screenshot(path=f"/tmp/profiles-{w}.png")
        p.select_option("#profileSize","1.25")
        expect("profileReport","Excluded for these parts")
        p.locator("#orders>summary").click()
        expect("orderStatus","No arrangement with these four parts")
        expect("partWhy","0.00646")
        expect("moreTurns","3.739")
        assert p.is_disabled("#save")
        p.locator("#orders").screenshot(path=f"/tmp/order-{w}.png")
        p.click('[data-part="1"]')
        expect("partWhy","seats directly")
        p.click('[data-part="2"]')
        expect("partWhy","0.22348")
        p.select_option("#wye","b")
        expect("profileReport","A route survives")
        expect("orderStatus","direct 323 works")
        expect("moreTurns","verified at 0.257")
        with p.expect_download() as save:p.click("#save")
        packet=json.load(open(save.value.path()))
        assert inspect(packet,packet["crossingB"]["vent"])<1e-8
        p.click("#free")
        assert p.is_hidden("#profiles")
        assert p.is_hidden("#orders") and not errors,errors
        p.close()
        print(w,"terminal order comparison passed")
    browser.close()
