"""Check cuts, contacts and alternatives on both desktop and phone layouts."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

source=sys.argv[1]
offline=source.startswith("/")
url="http://localhost/transfer.html" if offline else source
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox","--enable-unsafe-swiftshader"])
    for w,h in [(1440,900),(390,844)]:
        page=browser.new_page(viewport=dict(width=w,height=h),is_mobile=w==390,has_touch=w==390)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        if offline:
            text=Path(source).read_text()
            page.route(url+"*",lambda r:r.fulfill(body=text,content_type="text/html"))
            page.on("request",lambda r:errors.append(r.url[:100]) if r.url.startswith("http") and r.url.split("?")[0]!=url else None)
            page.context.set_offline(True)
        page.set_default_timeout(30000)
        page.goto(url)
        def check(phrase):
            assert not errors,errors
            assert phrase in page.inner_text("#result"),page.inner_text("#result")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        check("Hub faces touch")
        assert page.locator("canvas").is_visible()
        assert page.locator("#site option").count()==108
        assert "0.007659" in page.inner_text("#target")
        page.screenshot(path=f"/tmp/transfer-{w}.png")
        page.click("#limits summary")
        assert "0.25″" in page.inner_text("#evidence")
        assert "Second center X" not in page.inner_text("#measurements")
        page.click('[data-mode="original"]')
        check("Original exact route")
        page.click('#cases button:text-is("A22")')
        check("27 triples excluded")
        assert not page.inner_text("#cuts")
        assert "27 of 27" in page.inner_text("#evidence")
        assert "Second center X" in page.inner_text("#measurements")
        page.click('#cases button:text-is("A20")')
        check("change elbows")
        assert "1.6875″" in page.inner_text("#cuts")
        page.click('[data-mode="adjacent"]')
        check("Choose before cutting")
        assert "1.625″" in page.inner_text("#cuts")
        page.select_option("#site","C15")
        check("Trial shoulders touch")
        page.click('[data-view="plan"]')
        page.click("#wood")
        page.click('#cases button:text-is("C18")')
        check("27 triples excluded")
        page.click('[data-mode="adjacent"]')
        check("Choose before cutting")
        page.select_option("#site","B19")
        check("Keep the two cuts")
        page.goto(url+"?case=A22")
        check("27 triples excluded")
        print("verified",w,source)
        page.close()
    browser.close()
