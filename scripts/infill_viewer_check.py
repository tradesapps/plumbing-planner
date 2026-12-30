"""Installed top pipe and an open-front infill in the synthetic wall."""
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox","--enable-unsafe-swiftshader"])
    for w,h in [(1440,900),(390,844)]:
        p=b.new_page(viewport=dict(width=w,height=h),is_mobile=w==390,has_touch=w==390)
        errors=[]
        p.on("pageerror",lambda e:errors.append(str(e)))
        p.set_default_timeout(15000)
        if sys.argv[1].startswith("/"):
            p.context.set_offline(True)
            p.set_content(open(sys.argv[1]).read())
            p.click("#pinTop")
            p.select_option("#inlet","fixed")
            p.check("#installed")
        else:
            p.goto(sys.argv[1]+"?case=splice")
        def expect(k,s):
            assert not errors,errors
            assert s in p.inner_text("#"+k),(s,p.inner_text("#"+k))
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        def shot(k):
            p.locator("#stroke").evaluate("e=>e.scrollIntoView({block:'center'})")
            p.screenshot(path=f"/tmp/splice-{k}-{w}.png")
        expect("limits","1.8125″ – 7.94703″")
        expect("phase","Centered at both seams")
        assert not p.is_visible("#save")
        shot("finished")
        p.click("#strokeStart")
        expect("readout","Seat both end groups")
        p.locator("#stroke").fill("79")
        expect("phase","Bring insert")
        shot("enter")
        p.click("#strokeEnd")
        p.select_option("#park","inside")
        expect("limits","0.625″ outside range")
        assert not p.is_visible("#stroke")
        p.select_option("#length","9")
        expect("limits","Motion fits")
        p.select_option("#park","low")
        expect("limits","outside range")
        p.select_option("#length","8")
        expect("limits","Motion fits")
        p.select_option("#park","high")
        p.locator("#stroke").fill("32")
        expect("phase","Bring lower sleeve")
        p.uncheck("#installed")
        assert not p.is_visible("#splice") and p.is_enabled("#save")
        p.click("#reset")
        expect("result","5 screened")
        assert not errors,errors
        print(w,"passed",flush=True)
        p.close()
    b.close()
