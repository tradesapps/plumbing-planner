"""Inspect source sensitivity without changing the strict result."""
import sys
from playwright.sync_api import sync_playwright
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
            p.select_option("#station","133.375")
            p.check("#flat")
            p.select_option("#tailSpace","0")
            p.click("#refs summary")
        else:
            p.goto(sys.argv[1]+"?case=source")
        def expect(s):
            assert not errors,errors
            assert p.is_visible("#sourceResult")
            assert s in p.inner_text("#sourceResult"),p.inner_text("#sourceResult")
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        expect("0.02625″")
        expect("blocked")
        p.check("#recutB")
        expect("0.064806″ above reserve")
        assert p.is_disabled("#save")
        p.locator("#sourceResult").evaluate("e=>e.scrollIntoView({block:'center'})")
        p.screenshot(path=f"/tmp/wye-source-{w}.png")
        p.select_option("#tailSpace","0.03125")
        expect("0.033556″ above reserve")
        p.select_option("#station","134")
        expect("0.31033″ seats short")
        assert not p.is_visible("#save")
        p.click("#reset")
        assert not p.is_visible("#refs") and not p.is_checked("#recutB")
        assert not errors,errors
        p.close()
        print(w,"passed",flush=True)
    b.close()
