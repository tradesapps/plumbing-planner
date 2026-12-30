"""Check the two face comparison and independently replay the exported reading."""
import sys
import json
from playwright.sync_api import sync_playwright
from gauge_replay import audit

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox","--enable-unsafe-swiftshader"])
    for w,h in [(390,844),(1440,900)]:
        p=b.new_page(viewport=dict(width=w,height=h),is_mobile=w==390,has_touch=w==390)
        p.set_default_timeout(7000)
        errors=[]
        p.on("pageerror",lambda e:errors.append(str(e)))
        if sys.argv[1].startswith("/"):
            p.context.set_offline(True)
            p.set_content(open(sys.argv[1]).read())
        else:
            p.goto(sys.argv[1])
        def export():
            with p.expect_download() as dl:
                p.click("#save")
            rec=json.load(open(dl.value.path()))
            audit(rec)
            return rec
        def shot(name):
            p.evaluate("scrollTo(0,0)")
            p.screenshot(path=f"/tmp/gauge-{name}-{w}.png")
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        def check(msg):
            assert msg in p.inner_text("#result"),(p.inner_text("#result"),errors)
        def click(txt):
            p.get_by_role("button",name=txt,exact=True).click()
        check("Opening clears")
        assert "0.0392" in p.inner_text("#numbers")
        assert p.locator("figure svg").count()==2
        shot("center")
        assert p.locator("#choices button").evaluate_all("bs=>new Set(bs.map(b=>b.offsetTop)).size")==1
        click("±1⁄16″")
        assert "allowance can be lost" in p.inner_text("#certainty")
        click("Offset")
        check("allowance falls short")
        a=export()
        click("Skew")
        check("intersects wood")
        shot("skew")
        c=export()
        assert a["route"]==c["route"]
        click("Contact")
        check("intersects wood")
        p.fill("#z","0.125")
        check("framing limit")
        if len(sys.argv)>2:
            p.get_by_text("Local section",exact=True).click()
            p.set_input_files("#file",sys.argv[2])
            p.wait_for_function("document.querySelector('#source').textContent.includes('Local job')")
            click("Skew")
            export()
            p.set_input_files("#file",dict(name="empty.json",mimeType="application/json",buffer=b'{}'))
            p.wait_for_function("document.querySelector('#error').textContent.includes('retained')")
        click("Reset")
        check("Opening clears")
        assert "Example" in p.inner_text("#source")
        assert not errors,errors
        print(w,"PASS",flush=True)
        p.close()
    b.close()
