"""Check all five frozen recoveries and a specified unresolved order."""
from playwright.sync_api import sync_playwright
from triple_replay import report
import sys,json

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox","--enable-unsafe-swiftshader"])
    for w,h in [(1440,900),(390,844)]:
        p=browser.new_page(viewport=dict(width=w,height=h),is_mobile=w==390,has_touch=w==390)
        p.set_default_timeout(16000)
        errors=[]
        p.on("pageerror",lambda e:errors.append(str(e)))
        if sys.argv[1].startswith("/"):
            p.context.set_offline(True)
            p.set_content(open(sys.argv[1]).read())
        else:
            p.goto(sys.argv[1])
        def expect(selector,s):
            assert not errors,errors
            assert s in p.inner_text("#"+selector),(w,s,p.inner_text("#"+selector))
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        def replay(case):
            with p.expect_download() as event:p.click("#save")
            q=json.load(open(event.value.path()))
            assert q["id"]==case
            result=report(q)
            x=result["positions"][1][0]
            if q["gate"]: assert q["gate"]["left"]<=x<=q["gate"]["right"]
        expect("result","Route recovered")
        expect("counts","1 unfinished")
        assert p.evaluate("document.querySelector('#cases').getBoundingClientRect().top >= document.querySelector('aside').getBoundingClientRect().top")
        p.screenshot(path=f"/tmp/misses-{w}.png")
        p.click("#orders .budget")
        expect("result","Work limit reached")
        assert p.is_disabled("#save")
        p.select_option("#down","0")
        expect("result","Order excluded")
        p.select_option("#down","0.325")
        expect("result","Order excluded")
        p.select_option("#down","0.326")
        expect("result","0.326″ lower")
        expect("changed","0.00001")
        replay("A05")
        p.select_option("#down","0.375")
        replay("A05")
        p.select_option("#down","")
        expect("result","Work limit reached")
        assert p.is_disabled("#save")
        p.locator("#orders .excluded").first.click()
        expect("result","Order excluded")
        assert p.is_disabled("#save")
        p.click("#reset")
        for case in ["A05","A21","A27","B18","B31"]:
            if case!="A05":p.click("#cases button:text-is('"+case+"')")
            p.click('[data-mode="1"]')
            expect("result","No sampled route")
            assert p.is_disabled("#save")
            p.click('[data-mode="0.25"]')
            expect("result","No sampled route" if case=="A05" else "Route recovered")
            p.click('[data-mode="guide"]')
            expect("result","Route recovered")
            replay(case)
            print(w,case,"replayed")
        p.click('[data-view="plan"]')
        p.click("#wood")
        p.click("#tags")
        assert not errors,errors
        p.close()
    browser.close()
