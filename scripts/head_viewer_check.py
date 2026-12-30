"""Check a held pipe, both roll choices, alternative marks and drill limits."""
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
        status("Conditional",True)
        shot("wall")
        a=export()
        page.select_option("#finish","323")
        status("Branch bend")
        shot("wye")
        page.select_option("#stationZ","in")
        status("Conditional",True)
        tied=export()
        assert tied["fixed"]==a["fixed"] and tied["tie"]["part"]=="323"
        shot("street")
        page.select_option("#finish","321")
        status("Branch bend")
        page.select_option("#finish","323")
        page.select_option("#rear","1")
        status("Branch bend")
        page.select_option("#stationZ","out")
        status("Conditional",True)
        export()
        page.click("#reset")
        page.click("#right")
        status("Bend outside")
        focus("turn")
        shot("wrong")
        page.click("#left")
        page.select_option("#link","3")
        b=export()
        assert a["fixed"]==b["fixed"] and a["run"]!=b["run"]
        page.select_option("#hole","2")
        status("Extra space",True)
        assert export()["status"]=="allowance"
        page.click("[data-index='1']")
        shot("post")
        page.select_option("#hole","1.875")
        status("Pipe hits")
        page.select_option("#hole","2.125")
        page.uncheck("#drill")
        status("New holes")
        page.check("#drill")
        page.select_option("#stationZ","face")
        status("Pipe outside")
        focus("end")
        shot("face")
        page.select_option("#stationZ","center")
        focus("plan")
        status("Conditional",True)
        if len(sys.argv)>2:
            page.get_by_text("Local section",exact=True).click()
            page.set_input_files("#file",sys.argv[2])
            page.wait_for_function("document.querySelector('#source').textContent.includes('Local section')")
            assert not page.is_visible("#save")
            page.click("#right")
            assert not page.is_visible("#save")
            page.select_option("#stationZ","center")
            assert "moved" in page.inner_text("#stamp")
            status("Conditional",True)
            export()
        page.click("#reset")
        status("Conditional",True)
        assert not errors,errors
        print(w,"PASS",flush=True)
        page.close()
    browser.close()
