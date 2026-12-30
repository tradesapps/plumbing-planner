"""Follow the four chapters in production or a disconnected local HTML file."""
import json, sys
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
from triple_replay import report
from cross_b_check import inspect

target=sys.argv[1]
offline=target.startswith("/")
entry="http://localhost/standalone.html" if offline else target

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox","--enable-unsafe-swiftshader"])
    for w,h in [(1440,900),(390,844)]:
        page=browser.new_page(viewport=dict(width=w,height=h),is_mobile=w==390,has_touch=w==390)
        page.set_default_timeout(30000)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.on("request",lambda r:errors.append(r.url[:100]) if not (offline and r.is_navigation_request() and r.url.split("?")[0]==entry) and urlsplit(r.url).scheme in ("https","http") and (offline or urlsplit(r.url).netloc!=urlsplit(entry).netloc) else None)
        if offline:
            # Managed Chromium disallows file URLs. Supply only this document
            # from memory on navigation, with all networking disconnected.
            source=Path(target).read_text()
            def local(route):
                assert route.request.is_navigation_request()
                route.fulfill(body=source,content_type="text/html")
            page.route(entry+"*",local)
            page.context.set_offline(True)
        def chapter(key):
            page.wait_for_selector('body[data-step="'+key+'"]')
            assert not errors,errors
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            assert page.locator("canvas").first.is_visible()
            assert page.locator(".chapters a").count()==4
            assert page.locator(".chapters a[aria-current]").get_attribute("href")=="?step="+key
            assert page.get_attribute("#onward","href")==page.get_attribute(".continue","href")
            print(w,key)
        def check(selector,phrase):
            assert phrase in page.inner_text(selector),(phrase,page.inner_text(selector))
            assert not errors,errors
        def save():
            with page.expect_download() as download:page.click("#save")
            return json.load(open(download.value.path()))
        page.goto(entry)
        chapter("search")
        page.screenshot(path=f"/tmp/tour-{w}.png")
        for k in ["A05","A21","A27","B18","B31"]:
            if k!="A05":page.click("#cases button:text-is('"+k+"')")
            page.click('[data-mode="1"]')
            check("#result","No sampled route")
            assert page.is_disabled("#save")
            page.click('[data-mode="guide"]')
            check("#result","Route recovered")
            q=save()
            assert q["id"]==k
            report(q)
        page.select_option("#spaceCase","A05")
        original=save()
        page.select_option("#gap","0.25")
        check("#result","Different order fits")
        enlarged=save()
        assert enlarged["s"]["end"]==original["s"]["end"]
        assert enlarged["s"]["turns"]==[60,22.5,22.5]
        assert min(enlarged["build"]["cuts"][1:3])>=1.75
        report(enlarged)
        page.select_option("#reference","family")
        check("#result","centers held")
        check("#transfer","0.80782")
        recut=save()
        assert recut["s"]["source"]=="family"
        assert recut["build"]["rolls"]==enlarged["build"]["rolls"]
        report(recut)
        page.select_option("#spaceCase","A19")
        check("#transfer","hits framing")
        check("#result","Different order fits")
        report(save())
        page.select_option("#spaceCase","B05")
        check("#result","Gap excluded in 27 orders")
        assert page.is_disabled("#save")
        page.select_option("#reference","print")
        assert save()["s"]["source"]=="print"
        page.select_option("#spaceCase","B26")
        check("#result","Gap excluded in 27 orders")
        assert page.is_disabled("#save")
        page.select_option("#gap","0.0625")
        assert page.is_disabled("#save")
        page.select_option("#gap","0")
        check("#result","Route recovered")
        report(save())
        page.click("#onward")
        chapter("limit")
        check("#result","Work limit reached")
        page.select_option("#down","0")
        check("#result","Order excluded")
        assert page.is_disabled("#save")
        page.select_option("#down","0.326")
        check("#result","Route recovered")
        report(save())
        page.click(".continue")
        chapter("pin")
        page.click("#vent")
        page.click("#drop")
        hold=save()
        page.select_option("#depth","1.571")
        check("#inspect","Crossing blocked")
        page.click("#vent")
        check("#inspect","Both clear")
        after=save()
        assert hold["pins"]["drop"]==after["pins"]["drop"] and hold["wallB"]==after["wallB"]
        assert inspect(after,after["crossingB"]["vent"])<1e-8
        page.select_option("#method","marks")
        check("#inspect","Allowance short")
        page.click("#onward")
        chapter("wall")
        page.reload()
        chapter("wall")
        page.screenshot(path=f"/tmp/tour-wall-{w}.png")
        assert page.input_value("#challenge")=="P02-2"
        page.click("#turnWye")
        page.click("#checkReading")
        page.click("#marksHeight")
        check("#marked","Lower 1/64")
        page.click("#onward")
        chapter("search")
        assert not errors,errors
        page.close()
    browser.close()
