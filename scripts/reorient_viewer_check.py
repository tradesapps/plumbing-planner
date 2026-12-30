"""Check alternate orders, held ends and a proposed cut on both displays."""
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
            with page.expect_download() as dl:page.click("#saveBox")
            row=json.load(open(dl.value.path()))
            q=cases[row["id"]]
            end=q["s"]["end"].copy()
            for k,v in zip("xyz",row["offsets"]):end[k]+=v
            source_id=row["s"]["source"]
            replay_chain(row,q|{"s":q["s"]|{"end":end}},source_id,printed if source_id=="print" else family)
            if row["pinned"]:
                assert row["pinned"]["start"]==[36,3.9375,0]
                assert row["pinned"]["end"]==[36,3.9375-row["build"]["cuts"][0],0]
            return row
        def trial(key):
            page.select_option("#spaceCase",key)
            page.select_option("#reference","family")
            page.click("#checkRise")
            page.click("#checkBox")
        page.select_option("#gap","0.25")
        trial("A22")
        page.click("#holdTop")
        nominal=download()
        check("#boxStatus","unresolved")
        page.click("#retryRoll")
        check("#retrySummary","Keep both ends pinned")
        page.click("#useOrder")
        check("#result","Full range covered")
        check("#target","60° · 45° · 22.5°")
        page.locator("#offset1").press("End")
        page.locator("#offset0").press("Home")
        page.select_option("#reference","print")
        option=download()
        assert nominal["pinned"]==option["pinned"] and option["pinned"]
        assert nominal["build"]["rolls"]!=option["build"]["rolls"]
        page.screenshot(path=f"/tmp/roll-alternative-{w}.png")
        page.click("#retryRoll")
        check("#boxStatus","unresolved")
        page.click("#origin")
        page.select_option("#reference","family")
        assert download()["build"]==nominal["build"]
        trial("B22")
        page.click("#holdTop")
        page.click("#retryRoll")
        check("#retrySummary","No verified alternative")
        assert not page.locator("#useOrder").count()
        page.click("#holdTop")
        page.click("#retryRoll")
        check("#retrySummary","7.08856")
        page.click("#useOrder")
        check("#result","Full range covered")
        fresh=download()
        assert abs(fresh["build"]["cuts"][0]-7.08855756)<1e-8
        trial("A14")
        page.click("#retryRoll")
        check("#retrySummary","other fittings are open")
        assert not page.locator("#useOrder").count()
        print("verified",w,source)
        page.close()
    browser.close()
