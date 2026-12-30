"""Walk from a 1/4-inch request to a smaller placement, then restore pins."""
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
        page.select_option("#gap","0.25")
        page.select_option("#reference","family")
        page.select_option("#spaceCase","B05")
        check("#result","Gap excluded")
        page.click("#addBend")
        check("#fourth","0.02872")
        page.click("#checkGap")
        check("#gapLimit","0.11554")
        assert page.is_disabled("#save")
        page.click("#checkGap")
        check("#readout","Smaller gap")
        check("#pipeFaces","0.25″ request still fails")
        check("#target","Preview")
        page.click("[data-view=bay]")
        check("#result","Gap excluded")
        assert page.is_disabled("#save")
        page.screenshot(path=f"/tmp/spacing-{w}.png")
        page.click("#checkGap")
        check("#readout","Gap excluded")
        page.click("#checkGap")
        page.select_option("#gap","0.125")
        check("#result","Gap excluded")
        page.click("#addBend")
        check("#fourth","below 0.146")
        check("#readout","Four elbows fit")
        check("#pipeFaces","Full ⅛″ request")
        with page.expect_download() as download:page.click("#saveFour")
        small=json.load(open(download.value.path()))
        assert small["id"]=="B05" and small["minimumExposed"]==.125
        replay(small)
        page.select_option("#gap","0.25")
        check("#result","Gap excluded")
        assert page.is_disabled("#save")
        page.select_option("#spaceCase","B26")
        check("#readout","Gap excluded")
        page.click("#checkGap")
        check("#gapLimit","Removing the preference alone")
        assert page.is_hidden("#checkGap")
        for key in ["B26","B29"]:
            if key=="B29":page.select_option("#spaceCase",key)
            page.click("#addBend")
            check("#readout","Four elbows fit")
            check("#pipeFaces","Full ¼″ request")
            assert page.is_hidden("#save")
            with page.expect_download() as download:page.click("#saveFour")
            row=json.load(open(download.value.path()))
            assert row["id"]==key and row["minimumExposed"]==.25
            replay(row)
            if key=="B26":
                page.screenshot(path=f"/tmp/four-{w}.png")
                page.click("#addBend")
                check("#readout","Gap excluded")
                assert page.is_disabled("#save") and not page.locator("#saveFour").count()
        page.select_option("#spaceCase","B26")
        page.select_option("#reference","print")
        page.click("#checkGap")
        check("#gapLimit","0.03655")
        page.click("#checkGap")
        check("#readout","Smaller gap")
        page.select_option("#gap","0")
        check("#result","Route recovered")
        assert page.is_hidden("#gapLimit") and page.is_enabled("#save")
        page.close()
        print("verified",w,source)
    browser.close()
