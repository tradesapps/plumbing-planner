"""Read the adverse depth and stud cases without altering the nominal scene."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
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
            p.select_option("#challenge","P03-4")
        else:
            p.goto(sys.argv[1]+"?case=P03-4")
        for i in range(2):
            if i:p.select_option("#challenge","P02-2")
            p.click("#turnWye")
            before=p.inner_text("#inspect")
            p.click("#checkReading")
            assert p.locator(".stress").evaluate_all("rows=>rows.map(r=>r.dataset.status)")==["excluded","allowance","allowance" if i else "pass"]
            assert ("alone cannot" in p.inner_text("#errors"))==bool(i)
            assert before==p.inner_text("#inspect")
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
            if i==0:p.locator("#errors").screenshot(path=f"/tmp/survey-case-{w}.png")
            p.click("#marksHeight")
            assert ("Lower 1/64″" if i else "Keep height") in p.inner_text("#marked")
            assert "Nearest passing" in p.inner_text("#marked")
            assert before==p.inner_text("#inspect")
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
            p.click('[data-step="0"]')
            assert p.is_hidden("#runDetail") and not errors,errors
        p.close()
        print(w,"same geometry, nominal and three separate error tests")
    browser.close()
