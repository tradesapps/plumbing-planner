"""Exercise the entire branch through both ends of the pinned riser."""
import sys
import json
from playwright.sync_api import sync_playwright
from head_replay import check

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox","--enable-unsafe-swiftshader"])
    for w,h in [(390,844),(1440,900)]:
        page=browser.new_page(viewport=dict(width=w,height=h),is_mobile=w==390,has_touch=w==390)
        page.set_default_timeout(14000)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        if sys.argv[1].startswith("/"):
            page.context.set_offline(True)
            page.set_content(open(sys.argv[1]).read())
        else:
            page.goto(sys.argv[1])
        def shot(name):
            page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            page.screenshot(path=f"/tmp/section-{name}-{w}.png")
        def export():
            with page.expect_download() as d:
                page.click("#save")
            row=json.load(open(d.value.path()))
            check(row)
            assert row["section"]["status"]==row["upper"]["status"]
            assert row["section"]["header"] is False
            assert row["section"]["join"]["highBottom"]>row["section"]["join"]["lowTop"]
            return row
        assert page.locator("#space canvas").count()==1, errors
        assert "0/9" in page.inner_text("#result") and not page.is_visible("#save")
        shot("start")
        page.click("#between")
        assert "Pipe only" in page.inner_text("#result")
        page.click('nav [data-lens="post"]')
        shot("post")
        a=export()
        assert a["upper"]["link"]==4.59375
        page.check("#header")
        assert "Header blocks" in page.inner_text("#result") and not page.is_visible("#save")
        shot("header")
        page.select_option("#preset","0")
        assert not page.is_visible("#save")
        page.uncheck("#header")
        b=export()
        assert b["upper"]["link"]==4.625 and b["upper"]["fixed"]==a["upper"]["fixed"]
        assert a["cuts"]==b["cuts"]
        assert b["section"]["status"]=="conditional"
        page.click('nav [data-lens="whole"]')
        shot("whole")
        page.click("#wood")
        page.click('[data-lens="bore"]')
        page.click("#tags")
        page.click("#plus")
        page.click("#reset")
        assert "0/9" in page.inner_text("#result")
        assert not errors,errors
        print(w,"PASS",flush=True)
        page.close()
    browser.close()
