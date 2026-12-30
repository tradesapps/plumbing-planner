"""Exercise the release build including a user-supplied job in the local browser."""
import json
import sys
from low_replay import replay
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
            page.goto(sys.argv[1] if len(sys.argv)>1 else 'http://localhost:3000/low.html')
        click=page.tap if phone else page.click
        def check(expected):
            assert expected in page.inner_text('#result'),(expected,page.inner_text('#result'),errors)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        def shot(name):
            page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            page.screenshot(path=f"/tmp/low-{name}-{width}.png")
        def export():
            with page.expect_download() as data:
                click("#save")
            content = json.load(open(data.value.path()))
            replay(content)
            return content
        check("Both clear")
        assert "+0.0122" in page.inner_text("#atTrap")
        shot("bay")
        trial=export()
        if not page.locator("#faces").evaluate("el=>el.open"):
            click("#faces summary")
        def readings(phrase):
            page.wait_for_function("text=>document.querySelector('#faceResult').innerText.includes(text)",arg=phrase)
            assert phrase in page.inner_text("#faceResult"),page.inner_text("#faceResult")
        readings("6.0078")
        click("#uncertain")
        readings("Depends on the reading")
        shot("height")
        click("[data-source=table]")
        readings("No reading fits")
        readings("6.0033")
        page.fill("#trapSpan","")
        readings("Enter both")
        page.fill("#trapSpan","5.900")
        readings("With pitch adjustment · Every reading fits")
        click("[data-source=print]")
        assert float(page.input_value("#trapSpan"))==5.9
        click("#nominal")
        assert abs(float(page.input_value("#trapSpan"))-5.983348)<1e-6
        click("#faces summary")
        click("#atWall")
        shot("lip")
        click("#more")
        check("Hub reaches deck")
        assert not page.is_visible("#save")
        click("#best")
        click("#less")
        check("Trap misses")
        click("#best")
        click("#reserve")
        check("Reserve short")
        click("#reserve")
        click("[data-source=table]")
        check("Both limits missed")
        assert "0.055" in page.inner_text("#atWall")
        shot("table")
        click("[data-source=print]")
        click("[data-lens=rise]")
        shot("wye")
        page.locator("#cut").evaluate("(el)=>{el.value=2.5;el.dispatchEvent(new Event('input'))}")
        assert export()["cuts"][2]==2.5
        click("#atTrap")
        shot("trap")
        click("#reset")
        assert export()["tip"]==trial["tip"]
        if len(sys.argv)>2:
            page.get_by_text("Load a saved job",exact=True).click()
            page.set_input_files("#file",sys.argv[2])
            page.wait_for_function("document.querySelector('#source').textContent.includes('Local job')")
            check("Both clear")
            export()
            click("#restore")
        assert not errors,errors
        print(width,"PASS",flush=True)
        page.close()
    browser.close()
