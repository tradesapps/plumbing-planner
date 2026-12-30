"""Exercise the release build including a user-supplied job in the local browser."""
import json
import sys
from around_replay import replay
from plumb_replay import replay as check_plumb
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
            page.goto(sys.argv[1] if len(sys.argv)>1 else 'http://localhost:3000/ends.html')
        click=page.tap if phone else page.click
        def check(expected):
            assert expected in page.inner_text('#result'),(expected,page.inner_text('#result'),errors)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        def shot(name):
            page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            page.screenshot(path=f"/tmp/ends-{name}-{width}.png")
        def export():
            with page.expect_download() as data:
                click("#save")
            content = json.load(open(data.value.path()))
            (check_plumb if "settings" in content else replay)(content)
            return content
        def slider(name,n):
            page.locator('#'+name).evaluate("(el,n)=>{el.value=n;el.dispatchEvent(new Event('input'))}",n)
        check("Trap below ceiling")
        assert "1 open · 63 excluded" in page.inner_text("#count")
        shot("route")
        sample=export()
        assert sample["diameterMargin"]<0
        click("[data-test=header]")
        check("runs into wood")
        assert not page.is_visible("#save")
        slider("station",0)
        check("runs into wood")
        slider("station",100)
        check("runs into wood")
        shot("header")
        click("[data-test=plumb]")
        check("Square trap misses")
        assert not page.is_visible("#save")
        shot("trap")
        click("[data-hand='1']")
        check("Plumb · part exception")
        assert page.is_disabled("[data-pitch=feed]")
        first=export()
        assert first["exception"] and first["settings"]["side"]==1
        shot("inlet")
        click("[data-hand='-1']")
        check("Plumb · part exception")
        other=export()
        assert other["settings"]["side"]==-1
        assert first["lengths"][0]>other["lengths"][0]
        slider("grade",.625)
        check("Hub hits deck")
        assert not page.is_visible("#save")
        slider("grade",.5)
        click("[data-test=header]")
        check("Feed runs into wood")
        click("[data-test=plumb]")
        click("[data-hand='0']")
        check("Square trap misses")
        click("[data-test=unknown]")
        click("[data-pitch=same]")
        shot("low")
        click("[data-pitch=feed]")
        check("Diagonal too flat")
        assert not page.is_visible("#save")
        shot("feed")
        slider("station",50)
        click("#find")
        check("allowance short")
        assert abs(export()["grades"]["diagonal"]-.25)<1e-9
        click("[data-pitch=diagonal]")
        check("allowance short")
        shot("raised")
        slider("grade",.25)
        check("Trap below ceiling")
        click("#find")
        check("allowance short")
        page.select_option("#opening","2.625")
        check("Centerlines meet")
        click("[data-lens=joint]")
        shot("joint")
        page.select_option("#reference","table")
        assert export()["source"]=="table"
        slider("station",0)
        click("[data-lens=plan]")
        shot("plan")
        assert export()["station"]<sample["station"]
        click("#match")
        assert "Trial shoulder" in page.inner_text("#active")
        slider("depth",4.5)
        assert "0 open · 64 excluded" in page.inner_text("#count")
        slider("depth",2)
        assert "4 open · 60 excluded" in page.inner_text("#count")
        click("[aria-label='BBB excluded']")
        assert "more fall" in page.inner_text("#detail")
        page.locator("#paths").scroll_into_view_if_needed()
        shot("words")
        click("#four")
        assert "1 open · 63 excluded" in page.inner_text("#count")
        click("#reset")
        check("Trap below ceiling")
        if len(sys.argv)>2:
            page.get_by_text("Load a saved job",exact=True).click()
            page.set_input_files("#file",sys.argv[2])
            page.wait_for_function("document.querySelector('#source').textContent.includes('Local job')")
            check("Trap below ceiling")
            assert "1 open · 63 excluded" in page.inner_text("#count")
            assert export()["site"]["section"]["source"]=="job"
            click("[data-pitch=diagonal]")
            page.select_option("#reference","table")
            check("allowance short")
            assert export()["trapScreen"]["lower"]>0
            click("[data-test=plumb]")
            click("[data-hand='1']")
            check("Plumb · part exception")
            assert export()["exception"]
            click("[data-test=header]")
            check("runs into wood")
            click("#restore")
            check("Trap below ceiling")
        assert not errors,errors
        print(width,"PASS",flush=True)
        page.close()
    browser.close()
