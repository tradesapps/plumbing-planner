"""Check the six-bend control against the release viewer or an offline copy."""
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
            page.goto(sys.argv[1] if len(sys.argv)>1 else 'http://localhost:3000/landing.html?case=street')
        click=page.tap if phone else page.click
        def check(expected):
            assert expected in page.inner_text('#proof'),(expected,page.inner_text('#result'),errors)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        def shot(name):
            page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            page.screenshot(path=f"/tmp/street-{name}-{width}.png")
        def export():
            with page.expect_download() as data:
                click("#streetDownload")
            return json.load(open(data.value.path()))
        if page.is_visible("#try3"):
            click("#try3")
            page.select_option("#depth","5")
            click("[data-set=street]")
        check("Fits on paper")
        shot("print")
        assert "0.00601" in page.inner_text("#proof")
        assert not page.is_visible("#download")
        job=export()
        assert job["check"]["screened"] and job["plan"]["cuts"][1:3]==[None,None]
        assert abs(job["check"]["deckGap"]-.00600586)<1e-8
        click('[data-choice="table"]')
        check("Too shallow")
        assert "0.08318" in page.inner_text("#proof")
        assert "conflict" in page.inner_text("#streetDownload")
        alt=export()
        assert alt["wallLink"]==job["wallLink"]
        assert not alt["check"]["screened"] and alt["input"]["source"]=="table"
        page.locator("#streetControls summary").first.click()
        assert "0 of 215" in page.inner_text("#limits")
        page.locator("#multi").evaluate("el=>el.scrollTop=0")
        page.evaluate("window.scrollTo(0,0)")
        shot("conflict")
        page.select_option("#depth","5.125")
        check("Fits on paper")
        page.select_option("#dimensionSet","print")
        check("Nominal fit")
        page.select_option("#depth","5")
        assert "2 of 215" in page.inner_text("#limits")
        page.locator("#shortRun").evaluate("el=>{el.value=5;el.dispatchEvent(new Event('input'))}")
        check("Fits on paper")
        click('[data-hand="-1"]')
        check("This layout misses")
        click('[data-view="plan"]')
        shot("below")
        assert not export()["check"]["screened"]
        page.select_option("#depth","4.99")
        check("This layout misses")
        page.select_option("#depth","4.9375")
        check("Too shallow")
        click('[data-set="mix"]')
        check("No verified connection")
        assert not page.is_visible("#streetDownload")
        page.select_option("#depth","8.75")
        assert page.is_visible("#download")
        assert not errors,errors
        print(width,"passed",flush=True)
        page.close()
    browser.close()
