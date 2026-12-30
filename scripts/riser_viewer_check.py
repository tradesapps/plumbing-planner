"""Test both a held riser and a new cut in the browser."""
import sys
import json
from playwright.sync_api import sync_playwright
from riser_replay import extension, replay

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox","--enable-unsafe-swiftshader"])
    for w,h in [(390,844),(1440,900)]:
        page=b.new_page(viewport=dict(width=w,height=h),is_mobile=w==390,has_touch=w==390)
        page.set_default_timeout(12000)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        if sys.argv[1].startswith("/"):
            page.context.set_offline(True)
            page.set_content(open(sys.argv[1]).read())
        else:
            page.goto(sys.argv[1])
        def export():
            with page.expect_download() as dl:
                page.click("#save")
            rec=json.load(open(dl.value.path()))
            replay(rec,continuation=extension)
            return rec
        def shot(name):
            page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            page.screenshot(path=f"/tmp/riser-{name}-{w}.png")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        def check(msg):
            assert msg in page.inner_text("#result"),(page.inner_text("#result"),errors)
        check("Full length")
        assert not page.is_visible("#save")
        shot("held")
        page.click("#early")
        check("Earlier turn")
        shot("early")
        cut=export()
        assert cut["tip"]!=cut["extension"]["oldEnd"]
        page.fill("#cut","70")
        assert export()["cuts"][-1]!=cut["cuts"][-1]
        page.click('[data-lens="edge"]')
        shot("side")
        page.click("#plans button:first-child")
        assert not page.is_visible("#save")
        page.select_option("#case","40")
        check("original straight pipe hit")
        export()
        page.select_option("#case","45")
        check("Earlier turn")
        assert export()["extension"]["name"]=="321"
        shot("one")
        page.select_option("#case","22")
        check("conflict")
        assert not page.is_visible("#save")
        page.select_option("#case","37.5")
        page.click("#keep")
        check("Existing pipe fits")
        assert export()["extension"]["held"]
        if len(sys.argv)>2:
            page.get_by_text("Section and dimensions",exact=True).click()
            page.set_input_files("#file",sys.argv[2])
            page.wait_for_function("document.querySelector('#source').textContent.includes('Local job')")
            check("Full length")
            page.click("#early")
            export()
            page.click("#reset")
            check("Full length")
        assert not errors,errors
        print(w,"PASS",flush=True)
        page.close()
    b.close()
