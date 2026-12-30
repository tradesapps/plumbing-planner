"""Compare a same-height rotation and a free-stack trial on the same wall."""
from playwright.sync_api import sync_playwright
from cross_b_check import inspect
from pathlib import Path
import sys,json
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox","--enable-unsafe-swiftshader"])
    for w,h in [(1440,900),(390,844)]:
        p=browser.new_page(viewport=dict(width=w,height=h),is_mobile=w==390,has_touch=w==390)
        p.set_default_timeout(25000)
        errors=[]
        p.on("pageerror",lambda e:errors.append(str(e)))
        if sys.argv[1].startswith("/"):
            p.context.set_offline(True)
            p.set_content(Path(sys.argv[1]).read_text())
            p.select_option("#challenge","P02-2")
        else:
            p.goto(sys.argv[1]+"?case=P02-2")
        assert p.is_disabled("#save")
        p.click("#turnWye")
        assert "Full allowance" in p.inner_text("#runDetail") and p.is_hidden("#shift")
        assert p.is_enabled("#save") and p.is_disabled("#grade")
        with p.expect_download() as event:p.click("#save")
        saved=json.load(open(event.value.path()))
        assert inspect(saved,saved["crossingB"]["vent"])<1e-8 and saved["rotation"]["degrees"]>0
        p.select_option("#challenge","P01-4")
        p.click("#turnWye")
        assert p.is_disabled("#save") and "Full allowance excluded" in p.inner_text("#runDetail")
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        p.screenshot(path=f"/tmp/fixed-height-{w}.png")
        p.click('[data-step="2"]')
        assert p.is_hidden("#runDetail") and p.is_enabled("#grade")
        p.select_option("#grade","0.26")
        assert p.is_enabled("#save")
        p.set_input_files("#input",dict(name="saved.json",mimeType="application/json",buffer=json.dumps(saved).encode()))
        assert "P02-2" in p.inner_text("#runDetail") and p.is_disabled("#grade")
        with p.expect_download() as event:p.click("#save")
        assert saved==json.load(open(event.value.path()))
        p.click("#vent")
        assert p.is_hidden("#runDetail") and p.is_enabled("#grade") and not errors,errors
        print(w,"checked fixed height, free height, stored rotation and release")
        p.close()
    browser.close()
