"""Exercise the release build including a user-supplied job in the local browser."""
import json
import sys
from reverse_replay import replay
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
            page.goto(sys.argv[1] if len(sys.argv)>1 else 'http://localhost:3000/reverse.html')
        click=page.tap if phone else page.click
        def check(expected):
            assert expected in page.inner_text('#result'),(expected,page.inner_text('#result'),errors)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        def shot(name):
            page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            page.screenshot(path=f"/tmp/reverse-{name}-{width}.png")
        def export():
            with page.expect_download() as data:
                click("#save")
            content = json.load(open(data.value.path()))
            replay(content)
            return content
        def slider(name,n):
            page.locator('#'+name).evaluate("(el,n)=>{el.value=n;el.dispatchEvent(new Event('input'))}",n)
        check("Conditional fit")
        shot("bay")
        trial=export()
        click("[data-case=closed]")
        check("Header blocks")
        assert not page.is_visible("#save")
        shot("closed")
        click("[data-case=vertical]")
        check("Pipe overlaps")
        shot("vertical")
        click("[data-case=tilted]")
        check("Conditional fit")
        shot("tilted")
        for roll in [0,40]:
            click(f'[data-roll="{roll}"]')
            check("Vent reaches a stud")
            assert not page.is_visible("#save")
        click('[data-roll="39"]')
        slider('behind',5.5)
        check('More space needed')
        slider('behind',6)
        check('Conditional fit')
        slider("station",0)
        shot("far")
        moved=export()
        assert moved["tip"]==trial["tip"] and moved["station"]<trial["station"]
        page.select_option("#reference","print")
        export()
        click('[data-lens="trap"]')
        shot('trap')
        click('[data-lens="plan"]')
        shot('plan')
        click("#reset")
        assert page.locator("#choices button").count()==2
        page.select_option("#layout","narrow")
        assert "0/19" in page.inner_text("#count")
        assert page.locator("#choices button").count()==1
        assert not page.is_visible("#save")
        page.locator("#scan").scroll_into_view_if_needed()
        shot("narrow")
        click("#choices button")
        check("Conditional fit")
        click("#hold")
        assert "both ends" in page.inner_text("#pinState")
        assert all(page.is_disabled(sel) for sel in ("#reference","#roll","#hand","#layout","#choices button"))
        original=export()
        assert 37.50<original["choice"]["roll"]<37.52
        slider("station",100)
        altered=export()
        assert original["station"]<altered["station"]
        for k in ("bore","tip","choice"):
            assert original[k]==altered[k]
        assert original["cuts"][-1]==altered["cuts"][-1]
        click("[data-case=closed]")
        check("Header blocks")
        assert not page.is_visible("#save")
        click("[data-case=tilted]")
        check("Conditional fit")
        click("#hold")
        assert page.is_enabled("#layout")
        page.select_option("#layout","blocked")
        assert "Every roll fails" in page.inner_text("#count")
        assert not page.locator("#choices button").count() and not page.is_visible("#save")
        click("#reset")
        click("#choices button:first-child")
        check("Conditional fit")
        assert export()["choice"]["roll"]<0
        click("#reset")
        if len(sys.argv)>2:
            page.get_by_text("Load a saved job",exact=True).click()
            page.set_input_files("#file",sys.argv[2])
            page.wait_for_function("document.querySelector('#source').textContent.includes('Local job')")
            check("Conditional fit")
            export()
            assert not page.is_visible("#layout")
            page.select_option("#hand","1")
            click("#choices button:first-child")
            check("Conditional fit")
            export()
            click("#restore")
        assert not errors,errors
        print(width,"PASS",flush=True)
        page.close()
    browser.close()
