"""Exercise the release build with the wall to floor fixture in the local browser."""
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
            assert expected in page.inner_text('#result'),(expected,page.inner_text('#result'),errors)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        def shot(name):
            page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            page.screenshot(path=f"/tmp/land-{name}-{width}.png")
        def export():
            with page.expect_download() as data:
                click("#save")
            return json.load(open(data.value.path()))
        check("Nominal connection")
        shot("start")
        click("#five")
        check("overlap")
        click('[data-grid="38"]')
        check("First hub")
        assert export()["connection"] is None
        shot("miss")
        click("#every")
        check("Nominal connection")
        click("#pin")
        a=export()
        assert len(a['requested']['choices'])==2
        click('[data-side="-1"]')
        check("Both ends stay fixed")
        b=export()
        for end in ("a","b"):
            assert max(abs(b["connection"]["outlet"][end][k]-a["connection"]["outlet"][end][k]) for k in "xyz")<1e-9
        assert abs(b["connection"]["drop"]["length"]-a["connection"]["drop"]["length"])>.03
        click("[data-view=bay]")
        shot("bay")
        click("[data-view=plan]")
        shot("below")
        click("#pin")
        page.select_option("#piece","link")
        click("#pin")
        assert page.locator("[data-side]").count()==1
        page.select_option("#deck","35.5")
        check("Held pipe blocks")
        click("#pin")
        check("Nominal connection")
        page.select_option("#deck","35.25")
        check("allowance short")
        click("[data-view=axis]")
        shot("edge")
        page.select_option("#deck","36")
        check("No pair through")
        assert export()["connection"] is None
        click("#reset")
        check("Nominal connection")
        click("#tags")
        click("#wood")
        shot("bare")
        assert not errors,errors
        print(width,"passed",flush=True)
        page.close()
    browser.close()
