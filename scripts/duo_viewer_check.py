"""Check the two-roll control against the release viewer or an offline copy."""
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
            page.goto(sys.argv[1] if len(sys.argv)>1 else 'http://localhost:3000/landing.html?case=two')
        click=page.tap if phone else page.click
        def check(expected):
            assert expected in page.inner_text('#proof'),(expected,page.inner_text('#result'),errors)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        def shot(name):
            page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            page.screenshot(path=f"/tmp/duo-{name}-{width}.png")
        def export():
            with page.expect_download() as data:
                click("#saveDuo")
            return json.load(open(data.value.path()))
        if page.is_visible("#try3"):
            click("#try3")
            click("[data-set=duo]")
        check("Two bends connect")
        assert "0.2557" in page.inner_text("#proof")
        shot("pair")
        saved=export()
        assert saved["screened"] and saved["r"]["key"]=="321/323"
        assert saved["end"]["x"]==36.375 and saved["cuts"][1] is None
        click("[data-move=locked]")
        check("Centers too close")
        assert not page.is_visible("#saveDuo")
        assert "0.5178" in page.inner_text("#proof")
        shot("locked")
        click("[data-move=slide]")
        check("Two bends connect")
        moved=export()
        assert .1428<moved["shift"]<.1429 and moved["yaw"]==0
        click("#flipPair")
        assert export()["shift"]<-.89
        page.select_option("#depth","5")
        click("#lowPair")
        check("First hub hits deck")
        assert not page.is_visible("#saveDuo")
        shot("low")
        page.select_option("#depth","5.0625")
        check("Two bends · tight")
        assert export()["screened"]
        page.select_option("#depth","8.75")
        page.select_option("#duoList","321/321")
        assert page.is_visible("#exposure")
        page.locator("#exposure").evaluate("el=>{el.value=0.5;el.dispatchEvent(new Event('input'))}")
        assert export()["cuts"][1]==2
        page.select_option("#duoList","323/321")
        assert not page.is_visible("#exposure")
        assert export()["cuts"][1] is None
        click("[data-set=street]")
        check("Nominal fit")
        click("[data-set=mix]")
        assert page.is_visible("#download")
        assert not page.is_visible("#saveDuo")
        assert not errors,errors
        print(width,"passed",flush=True)
        page.close()
    browser.close()
