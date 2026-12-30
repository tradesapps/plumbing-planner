"""Verify a fixed-hole conflict, recut and exit face."""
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
            page.screenshot(path=f"/tmp/post-{name}-{w}.png")
        def export():
            with page.expect_download() as d:
                page.click("#save")
            row=json.load(open(d.value.path()))
            check(row)
            return row["upper"]
        def focus(lens):
            page.click('[data-lens="'+lens+'"]')
        status("Pipe hits")
        assert "0.00173" in page.inner_text("#result")
        shot("miss")
        page.click('[data-cut="4"]')
        status("Only the pipe",True)
        a=export()
        assert a["status"]=="allowance"
        page.click('[data-slice="5"]')
        assert "exit" in page.inner_text("#faceCard")
        shot("exit")
        page.select_option("#preset","drawn")
        status("Allowance retained",True)
        b=export()
        assert a["fixed"]==b["fixed"]
        assert a["holes"][0]["p"]==b["holes"][0]["p"]
        assert a["holes"][2]["p"]["z"]-b["holes"][2]["p"]["z"]==.09375
        page.locator("#offset").press("End")
        status("Branch bend")
        page.click("#reset")
        status("Pipe hits")
        page.select_option("#preset","gap")
        assert "9 blocked" in page.inner_text("#summary")
        page.click('[data-result="0"]')
        status("Only the pipe",True)
        assert "0.00002" in page.inner_text("#result")
        assert "Excluded" in page.inner_text('[data-result="1"]')
        assert export()["link"]==4.59375
        shot("between")
        page.select_option("#preset","extra")
        assert "0 full" in page.inner_text("#summary")
        page.click('[data-result="1"]')
        status("Allowance retained",True)
        assert export()["link"]==4.59375
        page.select_option("#preset","out")
        status("Pipe hits")
        assert page.locator("#searches button:disabled").count()==2
        page.get_by_text("What changes?",exact=True).click()
        page.select_option("#budget","1")
        assert "Unfinished" in page.inner_text("#searches")
        page.click("#reset")
        status("Pipe hits")
        page.click("#survey summary")
        page.wait_for_selector("#reports [data-kind=flips]")
        assert page.locator("#reports [data-kind=excluded]").count()==1
        assert "stud 3" in page.inner_text("#reports")
        shot("uncertainty")
        page.select_option("#preset","drawn")
        assert page.locator("#reports [data-kind=stable]").count()==1
        assert page.locator("#reports [data-kind=unresolved]").count()==1
        with page.expect_download() as d:
            page.click("#reports [data-kind=stable] button")
        data=json.load(open(d.value.path()))
        check(data)
        assert data["survey"]["radius"]==.03125
        page.select_option("#radius","0.015625")
        assert page.locator("#reports [data-kind=stable]").count()==2
        page.select_option("#preset","out")
        assert page.locator("#reports [data-kind=excluded]").count()==2
        page.click("#reset")
        assert not page.is_visible("#reports")
        assert not errors,errors
        print(w,"PASS",flush=True)
        page.close()
    browser.close()
