"""Exercise the last straight and corner exclusion, including the counterexample."""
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
        p.locator("#turnTest>summary").click()
        expect("turnOutcome","Extra bends cannot")
        expect("turnGap","25.84152")
        expect("turnGap","overlap with B")
        assert p.is_disabled("#save")
        p.locator("#turnPlan").screenshot(path=f"/tmp/turn-{w}.png")
        p.locator("#turnPoint").focus()
        p.keyboard.press("Home")
        expect("turnGap","24.6″")
        expect("turnGap","outside the stud")
        p.select_option("#wye","b")
        expect("turnOutcome","rotated pin admits")
        with p.expect_download() as save:p.click("#save")
        packet=json.load(open(save.value.path()))
        assert inspect(packet,packet["crossingB"]["vent"])<1e-8
        p.click("#free")
        assert p.is_hidden("#turnTest")
        assert not errors,errors
        p.close()
        print(w,"last-turn passage checked")
    browser.close()
