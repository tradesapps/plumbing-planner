"""Check the clearance comparison and independent replay on desktop and phone."""
from playwright.sync_api import sync_playwright
from reverse_replay import replay
import json
import sys

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox","--enable-unsafe-swiftshader"])
    for width, height in [(390,844),(1440,900)]:
        page = b.new_page(viewport=dict(width=width,height=height),is_mobile=width==390,has_touch=width==390)
        errors = []
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.set_default_timeout(12000)
        url = sys.argv[1]
        if url.startswith("/"):
            page.context.set_offline(True)
            page.set_content(open(url).read())
            page.select_option("#layout","narrow")
            page.fill("#roll","37.5")
            page.click("#reservePanel summary")
        else:
            page.goto(url)
        def shot(name):
            page.locator("#reservePanel").scroll_into_view_if_needed()
            page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            page.screenshot(path=f"/tmp/margin-{name}-{width}.png")
        def collect(reserve):
            with page.expect_download() as info:
                page.click("#save")
            record=json.load(open(info.value.path()))
            replay(record,reserve)
            return record
        def options():
            return page.locator("#reserves button:enabled").evaluate_all("els=>els.map(b=>b.dataset.choice)")
        page.wait_for_selector("#reserves button")
        assert page.input_value("#layout")=="narrow"
        assert "Short by" in page.inner_text("#marginNote")
        assert options()==["table1","print1"]
        shot("before")
        before=collect(0)
        page.click("#hold")
        assert options()==[]
        assert "Release" in page.inner_text("#heldNote")
        assert collect(0)==before
        page.click("#hold")
        page.click('[data-choice="table1"]')
        assert "meet" in page.inner_text("#marginNote")
        t=collect(1/32)
        assert t["settings"]["source"]=="table" and t["settings"]["side"]==1
        assert t["bore"]!=before["bore"]
        page.select_option("#reserve","0.0625")
        assert options()==["print1"]
        assert page.input_value("#reference")=="table"
        assert page.input_value("#hand")=="1"
        assert collect(1/32)==t
        page.click('[data-choice="print1"]')
        assert page.input_value("#reference")=="print"
        shot("chosen")
        assert collect(1/16)["settings"]["source"]=="print"
        page.click("[data-case=closed]")
        assert options()==[] and not page.is_visible("#save")
        page.click("[data-case=vertical]")
        assert options()==[]
        page.click("[data-case=tilted]")
        assert options()==["print1"]
        if len(sys.argv)>2:
            page.get_by_text("Load a saved job",exact=True).click()
            page.set_input_files("#file",sys.argv[2])
            page.wait_for_function("document.querySelector('#source').textContent.includes('Local job')")
            page.click("#reservePanel summary")
            page.wait_for_selector("#reserves button")
            assert options()==[]
            page.select_option("#reserve","0.015625")
            assert "table1" in options()
            page.click('[data-choice="table1"]')
            collect(1/64)
        assert not errors,errors
        print(width,"PASS",flush=True)
        page.close()
    b.close()
