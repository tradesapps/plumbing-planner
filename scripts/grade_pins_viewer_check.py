"""Compare the ¼″ exclusion with a steeper vent, then pin and reopen."""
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
            p.select_option("#challenge","P01-4")
        else:
            p.goto(sys.argv[1]+"?case=P01-4")
        assert p.is_disabled("#grade")
        def drop():
            return p.locator("#endpoints").text_content().split("Pinned drop")[1]
        keep=drop()
        p.click('[data-step="2"]')
        assert p.is_disabled("#save") and "No fit" in p.inner_text("#outcome")
        assert p.is_enabled("#grade")
        p.select_option("#grade","0.26")
        assert p.is_enabled("#save") and drop()==keep
        assert "0.26" in p.inner_text("#inspect")
        assert "stack" in p.inner_text("#shift").lower()
        p.select_option("#method","marks")
        assert p.is_enabled("#save")
        p.click("#vent")
        assert p.is_disabled("#grade")
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        p.screenshot(path=f"/tmp/grade-{w}.png")
        with p.expect_download() as event:p.click("#save")
        saved=json.load(open(event.value.path()))
        assert inspect(saved,saved["crossingB"]["vent"])<1e-8 and saved["upper"]["pitch"]==.26
        p.click('[data-step="0"]')
        assert p.input_value("#grade")=="0.25" and p.is_disabled("#save")
        p.set_input_files("#input",dict(name="saved.json",mimeType="application/json",buffer=json.dumps(saved).encode()))
        assert p.input_value("#grade")=="0.26" and drop()==keep and p.is_disabled("#grade")
        assert p.is_enabled("#save") and not errors, errors
        print(w,"replayed new grade and exact pins")
        p.close()
    browser.close()
