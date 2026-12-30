"""Check guided starts and exact cut exports on both displays."""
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
            page.route(url+"*",lambda r:r.fulfill(body=text,content_type="text/html"))
            page.on("request",lambda r:errors.append(r.url[:100]) if r.url.startswith("http") and r.url.split("?")[0]!=url else None)
            page.context.set_offline(True)
        page.set_default_timeout(45000)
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
        def example(key):
            page.click('.exampleNav a[href="?example='+key+'"]')
            page.wait_for_selector('body[data-step="search"][data-example="'+key+'"]')
            check(".exampleNav a[aria-current]",key)
            assert page.input_value("#spaceCase")==key
            assert page.is_visible("canvas")
            page.screenshot(path=f"/tmp/ex-{key}-{w}.png")
        example("A14")
        check("#result","Full range covered")
        held=download()
        assert len(held["build"]["rolls"])==4
        page.click("#switchTrial")
        check("#boxStatus","unresolved")
        assert held["pinned"]==download()["pinned"]
        example("A17")
        check("#result","This reading fits")
        page.click("#switchTrial")
        check("#result","Reading excluded")
        assert page.is_disabled("#saveBox")
        page.click("#switchTrial")
        check("#result","Full range covered")
        assert download()["offsets"]==[0,1/16,1/16]
        example("B26")
        check("#surveyBands","Catalog · 4 of 4")
        x=download()
        page.click("#switchTrial")
        check("#surveyBands","Revit · 2 of 4")
        assert download()["pinned"]==x["pinned"]
        example("B05")
        check("#result","Four elbows fit")
        page.click("#switchTrial")
        check("#fourth","Short by")
        page.reload()
        page.wait_for_selector('body[data-example="B05"][data-step="search"]')
        check("#result","Four elbows fit")
        page.click(".exampleActions a")
        page.wait_for_selector('body[data-step="search"]:not([data-example])')
        check("#cases","A05")
        print("verified",w,source)
        page.close()
    browser.close()
