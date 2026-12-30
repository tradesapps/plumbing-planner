"""Check the gap exception and restoration of the original controls on both displays."""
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
        trial("B26")
        page.click("#holdTop")
        original=download()
        page.click("#tryNear")
        check("#nearStatus","0.1759″")
        check("#nearStatus","0.0741″ short")
        check("#boxStatus","5.51518")
        check("#result","Gap comparison")
        assert page.is_disabled("#saveBox")
        assert not page.locator("#tryBands").is_visible()
        page.select_option("#reference","print")
        page.locator("#offset1").press("Home")
        assert page.is_disabled("#saveBox")
        check("#boxStatus","5.51518")
        page.click("#tryNear")
        page.click("#origin")
        page.select_option("#reference","family")
        assert download()["pinned"]==original["pinned"]
        assert not page.inner_text("#nearStatus")
        trial("A17")
        page.click("#holdTop")
        page.click("#tryNear")
        check("#nearStatus","No setup found")
        assert download()["id"]=="A17"
        print("verified",w,source)
        page.close()
    browser.close()
