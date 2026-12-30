"""Follow an empty center trial to a recovered hole and replay its export."""
import sys
import json
from playwright.sync_api import sync_playwright
from refit_replay import check

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox","--enable-unsafe-swiftshader"])
    for w,h in [(390,844),(1440,900)]:
        p=b.new_page(viewport=dict(width=w,height=h),is_mobile=w==390,has_touch=w==390)
        p.set_default_timeout(10000)
        errors=[]
        p.on("pageerror",lambda e:errors.append(str(e)))
        if sys.argv[1].startswith("/"):
            p.context.set_offline(True)
            p.set_content(open(sys.argv[1]).read())
            p.click("#tryFit")
            p.click("#example")
        else:
            p.goto(sys.argv[1])
        def export():
            with p.expect_download() as dl:
                p.click("#save")
            rec=json.load(open(dl.value.path()))
            check(rec)
            return rec
        def shot(name):
            p.evaluate("scrollTo(0,0)")
            p.screenshot(path=f"/tmp/refit-{name}-{w}.png")
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        def read(msg,elt="#verdict"):
            assert msg in p.inner_text(elt),(p.inner_text(elt),errors)
        def click(txt):
            p.get_by_role("button",name=txt,exact=True).click()
        read("Original pipe")
        read("intersects wood","#result")
        click("Center only")
        read("0.0059")
        shot("miss")
        click("25 aims")
        read("Allowance recovered")
        read("9 of 25")
        read("0.0254","#differences")
        shot("hit")
        click("±1⁄32″")
        read("No full margin")
        a=export()
        p.select_option("#newSource","print")
        read("No full margin")
        c=export()
        assert a["original"]==c["original"]
        assert a["alternative"]["route"]["cuts"]!=c["alternative"]["route"]["cuts"]
        click("Contact")
        read("Allowance recovered")
        click("Skew")
        read("No full margin")
        read("intersects wood","#result")
        click("¼″ skew")
        assert p.locator("#cells .excluded").count()==4
        shot("skew")
        d=export()
        assert d["bounds"]["results"][2]["why"]=="x"
        click("⅛″ skew")
        assert p.locator("#cells .excluded").count()==2
        assert p.locator("#cells .example").count()==2
        shot("allowance")
        click("Original")
        assert p.inner_text("#differences")==""
        if len(sys.argv)>2:
            p.get_by_text("Local section",exact=True).click()
            p.set_input_files("#file",sys.argv[2])
            p.wait_for_function("document.querySelector('#source').textContent.includes('Local job')")
            click("Contact")
            click("25 aims")
            export()
        click("Reset")
        assert not p.is_visible("#compare")
        assert "Example" in p.inner_text("#source")
        assert not errors,errors
        print(w,"PASS",flush=True)
        p.close()
    b.close()
