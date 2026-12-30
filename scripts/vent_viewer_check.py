"""Exercise the release build including a user-supplied job in the local browser."""
import json
import sys
from vent_replay import replay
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
            page.goto(sys.argv[1] if len(sys.argv)>1 else 'http://localhost:3000/vent.html')
        click=page.tap if phone else page.click
        def check(expected):
            assert expected in page.inner_text('#result'),(expected,page.inner_text('#result'),errors)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        def shot(name):
            page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            page.screenshot(path=f"/tmp/vent-{name}-{width}.png")
        def export():
            with page.expect_download() as data:
                click("#save")
            content = json.load(open(data.value.path()))
            replay(content)
            return content
        def slider(name,n):
            page.locator('#'+name).evaluate("(el,n)=>{el.value=n;el.dispatchEvent(new Event('input'))}",n)
        check("Cannot reach wall")
        shot("wall")
        assert not page.is_visible("#save")
        click("[data-mode=low]")
        check("Return hub reaches deck")
        shot("low")
        click("[data-mode=local]")
        check("Local rise fits")
        shot("tee")
        first=export()
        click("[data-lock=hole]")
        assert page.is_disabled("#arm")
        slider("pitch",.51)
        check("Local rise fits")
        next_row=export()
        assert abs(next_row["tap"]["arm"]-first["tap"]["arm"])>.00001
        assert next_row["opening"]["center"]==first["opening"]["center"]
        page.select_option("#hand","-1")
        check("Held hole missed")
        click("[data-lens=bore]")
        shot("miss")
        assert not page.is_visible("#save")
        page.select_option("#hand","1")
        click("[data-lock=none]")
        click("[data-lock=pipe]")
        slider("pitch",.50)
        check("Held vent would move")
        shot("pin")
        slider("pitch",.51)
        slider("station",90)
        check("Local rise fits")
        assert "pipe" in export()["held"]
        click("[data-lock=none]")
        click("[data-lens=route]")
        shot("route")
        click("#reset")
        check("Cannot reach wall")
        if len(sys.argv)>2:
            page.get_by_text("Load a saved job",exact=True).click()
            page.set_input_files("#file",sys.argv[2])
            page.wait_for_function("document.querySelector('#source').textContent.includes('Local job')")
            check("Cannot reach wall")
            click("[data-mode=local]")
            check("Local rise fits")
            export()
            click("#restore")
        assert not errors,errors
        print(width,"PASS",flush=True)
        page.close()
    browser.close()
