"""Check post-measurement roll choices, limits and pin preservation on both displays."""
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
        first=download()
        page.click("#tryBands")
        check("#surveyBands","Revit · 2 of 4")
        check("#result","Height range verified")
        page.locator("#surveyBands button").last.click()
        check("#result","Height range open")
        assert page.is_disabled("#saveBox")
        assert not page.locator("#planDrop").is_visible()
        page.select_option("#reference","print")
        assert not page.locator("#surveyBands button").count()
        assert page.get_attribute("#offset1","min")=="-16"
        page.click("#tryBands")
        check("#surveyBands","Catalog · 4 of 4")
        page.locator("#surveyBands button").first.click()
        page.locator("#offset0").press("End")
        page.locator("#offset1").press("Home")
        page.locator("#offset2").press("Home")
        check("#result","Catalog only")
        band=download()
        assert band["offsets"]==[1/16,-1/16,-1/16]
        assert band["surveyBand"]=={"low":-1/16,"high":-1/32,"source":"print"}
        assert first["pinned"]==band["pinned"] and first["pinned"]
        page.screenshot(path=f"/tmp/bands-{w}.png")
        page.click("#tryBands")
        check("#tryBands","Choose elbows")
        assert page.get_attribute("#offset1","max")=="16"
        trial("A17")
        page.click("#holdTop")
        page.select_option("#reference","print")
        page.click("#tryBands")
        check("#surveyBands","Catalog · 1 of 4")
        page.locator("#surveyBands button").first.click()
        check("#result","Height range verified")
        page.click("#holdTop")
        assert not page.locator("#tryBands").is_visible()
        check("#boxStatus","Drop can be recut")
        print("verified",w,source)
        page.close()
    browser.close()
