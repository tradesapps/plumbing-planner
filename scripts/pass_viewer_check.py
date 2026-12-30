"""Exercise the release build including a user-supplied job in the local browser."""
import json
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox","--enable-unsafe-swiftshader"])
    for width,height in [(1440,900),(390,844)]:
        phone=width<800
        page=browser.new_page(viewport=dict(width=width,height=height),is_mobile=phone,has_touch=phone)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.set_default_timeout(12000)
        if len(sys.argv)>1 and sys.argv[1].endswith(".html") and sys.argv[1].startswith("/"):
            page.context.set_offline(True)
            page.set_content(open(sys.argv[1]).read())
        else:
            page.goto(sys.argv[1] if len(sys.argv)>1 else 'http://localhost:3000/crossing.html')
        click=page.tap if phone else page.click
        def check(expected):
            assert expected in page.inner_text('#result'),(expected,page.inner_text('#result'),errors)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        def shot(name):
            page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            page.screenshot(path=f"/tmp/pass-{name}-{width}.png")
        def export():
            with page.expect_download() as data:
                click("#save")
            return json.load(open(data.value.path()))
        check('0.5417')
        shot("initial")
        click('[data-view=side]')
        shot("side")
        click('[data-gate="2"]')
        assert "below center" in page.inner_text("#readout")
        click('[data-view=face]')
        shot("face")
        page.select_option("#error","0.125")
        check("0.2917")
        page.select_option("#error","0.3125")
        check("confirmation")
        page.select_option("#error","0")
        click("#pitched")
        check("Straight pipe clears")
        page.select_option("#extra","0.125")
        check("Allowance cannot fit")
        check("0.0318")
        click("#given")
        check("Not enough room")
        if len(sys.argv)>2:
            page.get_by_text("Load a saved job",exact=True).click()
            page.set_input_files("#file",sys.argv[2])
            page.wait_for_function("document.querySelector('#source').textContent.includes('Saved job')")
            check("0.5417")
            saved=export()
            assert saved["section"]["source"]=="job" and "project" not in saved
            assert [g["index"] for g in saved["section"]["gates"]]==[6,5,4]
            page.set_input_files("#file",dict(name="bad.json",mimeType="application/json",buffer=b"{}"))
            page.wait_for_selector("#errorMessage:text('retained')")
            assert saved==export()
        assert not errors,errors
        print(width,"PASS",flush=True)
        page.close()
    browser.close()
