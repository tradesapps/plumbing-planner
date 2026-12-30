"""Check the four-elbow setup with a fixed second center on both displays."""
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
        trial("A14")
        page.click("#holdTop")
        nominal=download()
        check("#windowTest","0.039173")
        page.click("#lockMiddle")
        check("#retrySummary","Keep both ends pinned")
        page.click("#useOrder")
        check("#result","Full range covered")
        check("#boxCuts","37.78623")
        page.locator("#offset2").press("End")
        page.locator("#offset0").press("Home")
        page.select_option("#reference","print")
        check("#boxCuts","37.78623")
        option=download()
        assert nominal["pinned"]==option["pinned"] and option["pinned"]
        assert len(nominal["build"]["rolls"])==3 and len(option["build"]["rolls"])==4
        page.screenshot(path=f"/tmp/anchor-{w}.png")
        page.click("#retryRoll")
        check("#boxStatus","unresolved")
        trial("A17")
        page.click("#holdTop")
        page.click("#lockMiddle")
        check("#retrySummary","No verified alternative")
        assert not page.locator("#useOrder").count()
        page.click("#holdTop")
        page.click("#lockMiddle")
        check("#retrySummary","5.44264")
        page.click("#useOrder")
        check("#result","Full range covered")
        fresh=download()
        assert abs(fresh["build"]["cuts"][0]-5.44264437)<1e-8
        trial("A01")
        assert not page.locator("#lockMiddle").is_visible()
        print("verified",w,source)
        page.close()
    browser.close()
