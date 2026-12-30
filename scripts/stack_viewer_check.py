"""Exercise the release build with the shared stack fixture in the local browser."""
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
            page.goto(sys.argv[1] if len(sys.argv)>1 else 'http://localhost:3000/stack.html')
        click=page.tap if phone else page.click
        def check(expected):
            assert expected in page.inner_text('#result'),(expected,page.inner_text('#result'),errors)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        def shot(name):
            page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            page.screenshot(path=f"/tmp/stack-{name}-{width}.png")
        def export():
            with page.expect_download() as data:
                click("#save")
            return json.load(open(data.value.path()))
        check("Fits the stated assumptions")
        assert "3 of 5" in page.inner_text("#summary")
        shot("initial")
        click("#pin")
        assert "1 of 5" in page.inner_text("#summary")
        click("[data-view=close]")
        page.locator("#station").evaluate("el=>{el.value=250;el.dispatchEvent(new Event('input'))}")
        check("Fits the stated assumptions")
        shot("hold")
        saved=export()
        assert saved["pin"]["pipe"]==saved["cuts"]["link"]
        page.select_option("#source","revit")
        check("Held ends would move")
        check("0.098")
        assert export()["pin"]==saved["pin"]
        click("[data-stack='34']")
        check("Held ends would move")
        shot("conflict")
        click("#pin")
        check("Fits the stated assumptions")
        click("#reset")
        page.select_option("#shift","0.0625")
        check("Pipe clears")
        page.select_option("#shift","0.125")
        check("interference")
        page.select_option("#shift","0")
        page.select_option("#pitch","mix")
        check("pitches differ")
        click("#reset")
        click("#plumb")
        check("Riser leans")
        click("#plumb")
        click("[data-part=diagonal]")
        click("#pin")
        assert page.is_disabled("#station")
        page.select_option("#bridge","3")
        check("Held ends would move")
        click("#reset")
        click("[data-stack='32']")
        check("Check the fitting profile")
        click("[data-view=full]")
        shot("full")
        click("#tags")
        click("#wood")
        click("[data-view=front]")
        shot("bare")
        assert not errors,errors
        page.close()
        print(width,"passed",flush=True)
    browser.close()
