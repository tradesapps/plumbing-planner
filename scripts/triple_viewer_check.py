"""Exercise the release build with the three-bend fixture in the local browser."""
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
            page.goto(sys.argv[1] if len(sys.argv)>1 else 'http://localhost:3000/landing.html')
        click=page.tap if phone else page.click
        def check(expected):
            assert expected in page.inner_text('#proof'),(expected,page.inner_text('#result'),errors)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        def shot(name):
            page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            page.screenshot(path=f"/tmp/mixed-{name}-{width}.png")
        def export():
            with page.expect_download() as data:
                click("#download")
            return json.load(open(data.value.path()))
        click("#try3")
        check("60° → 45° → 45°")
        shot("default")
        saved=export()
        assert saved["check"]["agrees"] and saved["clearance"]["separate"]
        assert "0.0917" in page.inner_text("#round")
        click("#precut")
        check("Both connector cuts held")
        assert "1 of 2" in page.inner_text("#number")
        assert export()["build"]["cuts"][1:3]==[2,1.8125]
        shot("tape")
        page.fill("#M","1.375")
        check("Too short")
        assert not page.is_visible("#download")
        page.fill("#M","")
        check("Check both lengths")
        page.fill("#M","2")
        check("Both connector cuts held")
        assert export()["build"]["cuts"][1:3]==[2,2]
        click("#precut")
        click("[data-set=two]")
        check("hubs overlap")
        click("[data-set=three]")
        check("Three 45s still miss")
        assert not page.is_visible("#download")
        shot("excluded")
        click("[data-set=mix]")
        page.select_option("#sequence","45,22.5,22.5")
        check("45° → 22.5° → 22.5°")
        assert "other setback" in page.inner_text("#stats")
        old=export()
        page.select_option("#version","revit324")
        now=export()
        assert now["build"]["cuts"]!=old["build"]["cuts"]
        assert now["wallLink"]==old["wallLink"]==saved["wallLink"]
        assert now["check"]["error"]<1e-8
        click("[data-view=room]")
        shot("revit")
        page.select_option("#sequence","60,60,45")
        page.locator("#alternative").evaluate("el=>{el.value=2;el.dispatchEvent(new Event('input'))}")
        assert "2 of " in page.inner_text("#number")
        click("#return")
        assert "Nominal connection" in page.inner_text("#result")
        click("#pin")
        assert not page.is_visible("#try3")
        assert not errors,errors
        print(width,"passed",flush=True)
        page.close()
    browser.close()
