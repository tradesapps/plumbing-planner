"""Check budget stops and source-sensitive upper controls."""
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
        def status(msg,download=False):
            assert msg in page.inner_text("#result h2"), (page.inner_text("#result"),errors)
            assert page.is_visible("#save")==download
        def shot(name):
            page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            page.screenshot(path=f"/tmp/head-{name}-{w}.png")
        def export():
            with page.expect_download() as d:
                page.click("#save")
            row=json.load(open(d.value.path()))
            check(row)
            return row["upper"]
        def focus(lens):
            page.click('[data-lens="'+lens+'"]')
        def choose(i):
            page.click(f"[data-index='{i}']")
        status("Candidate", True)
        assert "0.011048" in page.inner_text("#metrics")
        shot("hub")
        a=export()
        assert a["source"]=="print" and a["tie"]["part"]=="321"
        choose(0)
        status("Excluded")
        page.click("#fixed")
        assert page.locator("#choices [data-status=excluded]").count()==4
        page.click("#free")
        choose(1)
        page.select_option("#minimum","1.5")
        status("Excluded")
        choose(2)
        page.select_option("#reserve","0.03125")
        status("Candidate",True)
        b=export()
        assert b["fixed"]==a["fixed"] and b["source"]=="table"
        focus("wall")
        shot("street")
        page.select_option("#reserve","0.0625")
        status("Excluded")
        assert page.locator("#choices [data-status=excluded]").count()==4
        page.get_by_text("What is covered?",exact=True).click()
        page.select_option("#limit","4")
        status("Unresolved")
        page.click("#reset")
        if len(sys.argv)>2:
            page.get_by_text("Local section",exact=True).click()
            page.set_input_files("#file",sys.argv[2])
            page.wait_for_function("document.querySelector('#source').textContent.includes('Local section')")
            status("Excluded")
            page.click("#free")
            choose(2)
            status("Candidate",True)
            export()
        page.click("#reset")
        status("Candidate", True)
        assert not errors,errors
        print(w,"PASS",flush=True)
        page.close()
    browser.close()
