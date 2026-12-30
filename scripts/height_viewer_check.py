"""Check survey controls, recutting, reset, exports and angle retention."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,json
from four_return_check import check as replay

source=sys.argv[1]
offline=source.startswith("/")
url="http://localhost/walkthrough.html" if offline else source
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox","--enable-unsafe-swiftshader"])
    for w,h in [(1440,900),(390,844)]:
        page=browser.new_page(viewport=dict(width=w,height=h),is_mobile=w==390,has_touch=w==390)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        if offline:
            text=Path(source).read_text()
            page.route(url,lambda r:r.fulfill(body=text,content_type="text/html"))
            page.on("request",lambda r:errors.append(r.url[:100]) if r.url.startswith("http") and r.url!=url else None)
            page.context.set_offline(True)
        page.goto(url)
        def check(selector,phrase):
            assert phrase in page.inner_text(selector),(phrase,page.inner_text(selector))
            assert not errors,errors
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        from four_return_check import replay_chain,A as family
        from freeze_returns import A as printed
        cases={q["id"]:q for name in "AB" for q in json.load(open("tests/triple/returns/"+name+"-inputs.json"))}
        def download():
            with page.expect_download() as dl:page.click("#saveRise")
            row=json.load(open(dl.value.path()))
            q=cases[row["id"]]
            end=q["s"]["end"].copy()
            end["y"]+=row["rise"]
            src=row["s"]["source"]
            replay_chain(row,q|{"s":q["s"]|{"end":end}},src,printed if src=="print" else family)
            return row["build"]
        page.select_option("#gap","0.25")
        page.select_option("#spaceCase","A35")
        page.select_option("#reference","family")
        page.click("#checkRise")
        check("#result","Use a fourth")
        high=download()
        page.select_option("#rise","-0.0625")
        low=download()
        assert low["rolls"]==high["rolls"] and high["cuts"][1:]==low["cuts"][1:]
        assert abs(low["cuts"][0]-high["cuts"][0]-.125)<1e-9
        page.select_option("#reference","print")
        plan=download()
        assert low["rolls"]==plan["rolls"] and low["cuts"]!=plan["cuts"]
        page.screenshot(path=f"/tmp/height-{w}.png")
        page.click("#checkRise")
        assert not page.locator("#saveRise").count()
        page.select_option("#spaceCase","B05")
        page.click("#checkRise")
        check("#result","Too shallow")
        assert not page.locator("#saveRise").count()
        page.select_option("#spaceCase","B25")
        page.click("#checkRise")
        check("#result","Change the elbow order")
        page.select_option("#gap","0")
        check("#result","Route recovered")
        assert page.is_enabled("#save") and page.is_visible("#save")
        page.close()
        print("verified",w,source)
    browser.close()
