"""A tiny missing allowance must not look like a missing socket."""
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
        else:
            p.goto(sys.argv[1]+"?case=reserve")
        def expect(k,s):
            assert not errors,errors
            assert s in p.inner_text("#"+k),(s,p.inner_text("#"+k))
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        expect("result","0 strict · 5 allowance only")
        expect("choice","0.00269″")
        expect("choice","left overhead")
        assert p.is_disabled("#save") and p.is_disabled("#pinTop")
        p.screenshot(path=f"/tmp/reserve-{w}.png")
        p.select_option("#tailSpace","0.03125")
        expect("choice","0.03394″")
        p.select_option("#station","133.5")
        p.select_option("#tailSpace","0.125")
        expect("exceptionNote","0.00272″ short of seating")
        assert not p.is_visible("#save")
        p.select_option("#tailSpace","0")
        expect("choice","0.12772″")
        p.select_option("#limit","1")
        expect("result","Search unfinished")
        p.select_option("#station","134")
        expect("result","ruled out")
        p.click("#reset")
        expect("result","5 screened")
        assert p.is_enabled("#save")
        assert not errors,errors
        p.close()
        print(w,"passed",flush=True)
    b.close()
