"""Check the riser exception with the pinned wye."""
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
        p.locator("#lift>summary").click()
        expect("bound","No cut within")
        expect("liftValues","0.0006375″ fall short")
        assert p.is_disabled("#save")
        p.locator("#add").focus()
        p.keyboard.press("ArrowLeft")
        expect("liftValues","0.0001422″ overlap")
        expect("liftValues","meets fall")
        p.select_option("#wye","b")
        assert p.is_hidden("#lift")
        assert not errors,errors
        p.close()
        print(w,"lift comparison passed")
    browser.close()
