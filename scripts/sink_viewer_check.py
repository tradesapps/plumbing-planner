"""Exercise the built example and its self-contained copy. No installation data."""
import sys
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

def exercise(page):
    def says(selector, phrase):
        actual = page.locator("#" + selector).inner_text()
        assert phrase in actual, (selector, actual, phrase)
    page.wait_for_selector("#diagram svg")
    says("verdict", "Too little fall")
    says("reason", "3″")
    says("tape", "3″")
    page.uncheck("#pin")
    says("tape", "0.75″")
    page.click("#tape")
    says("entry-val", "0.75″")
    says("tee-val", "0.75″")
    says("drift", "Loses")
    page.click("#opening")
    says("count", "7 pairs")
    says("buffer", "3 choices")
    says("range", "0.96584")
    page.click("#buffer")
    says("entry-val", "0.9375″")
    says("tee-val", "1.0625″")
    says("drift", "Keeps")
    page.select_option("#error", "0.015625")
    says("count", "2 pairs")
    assert page.is_disabled("#buffer")
    page.select_option("#error", "0.03125")
    says("count", "10 pairs")
    says("guide", "extra")
    page.click("#narrow")
    says("count", "0 pairs")
    assert page.is_disabled("#tape")
    says("range", "1.02833")
    page.click("#continuous")
    says("verdict", "allowance short")
    says("reason", "0.000454")
    says("drift", "Loses")
    entry = page.input_value("#entry")
    page.check("#pin")
    page.click("#continuous")
    assert page.input_value("#entry") == entry
    page.click("#reset")
    assert not page.is_checked("#bore") and page.is_checked("#pin")
    says("verdict", "Too little fall")
    assert page.inner_text("#drift") == ""
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox"])
    for target in sys.argv[1:]:
        offline = target.startswith("/")
        url = "http://localhost/entry.html" if offline else target
        for width,height in [(1360,960),(390,844)]:
            p=browser.new_page(viewport=dict(width=width,height=height), is_mobile=width==390,has_touch=width==390)
            p.set_default_timeout(15000)
            errors=[]
            p.on("pageerror",lambda e:errors.append(str(e)))
            def check(req):
                if (urlsplit(req.url).netloc != urlsplit(url).netloc or
                        (offline and not req.is_navigation_request())):
                    errors.append(req.url)
            p.on("request",check)
            if offline:
                html=Path(target).read_text()
                p.route(url+"*",lambda route:route.fulfill(body=html,content_type="text/html"))
                p.context.set_offline(True)
            p.goto(url)
            exercise(p)
            p.goto(url+"?case=narrow")
            p.reload()
            p.wait_for_selector("#chart svg")
            assert p.is_disabled("#tape") and not p.is_disabled("#continuous")
            assert not errors,errors
            print("offline" if offline else "production",width,"passed")
            p.close()
    browser.close()
