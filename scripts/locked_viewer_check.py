"""Pin two real pieces on one proposal, then change the wall and release one."""
from playwright.sync_api import sync_playwright
from cross_b_check import inspect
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
        def download():
            with p.expect_download() as event:p.click("#save")
            row=json.load(open(event.value.path()))
            assert inspect(row,row["crossingB"]["vent"])<1e-8
            return row
        expect("inspect","Both clear")
        p.screenshot(path=f"/tmp/lock-in-{w}.png")
        before=download()
        p.click("#drop")
        p.click("#vent")
        hold=download()
        assert before["selection"]["ends"]==hold["selection"]["ends"]
        p.select_option("#depth","1.571")
        expect("inspect","0.00098232")
        assert p.is_disabled("#save") and p.is_disabled("#method")
        p.click("#vent")
        expect("inspect","4.5859375")
        expect("outcome","Drop B held")
        p.screenshot(path=f"/tmp/lock-fit-{w}.png")
        after=download()
        assert before["wallB"]==after["wallB"]
        assert before["pins"]|{"drop":after["pins"]["drop"]}==after["pins"]
        assert before["crossingB"]["vent"]!=after["crossingB"]["vent"]
        p.select_option("#method","marks")
        assert p.is_disabled("#save")
        p.select_option("#method","solve")
        assert p.is_enabled("#save")
        p.select_option("#depth","1.57")
        expect("inspect","Allowance short")
        assert p.is_disabled("#save") and p.is_disabled("#vent")
        p.click("#lossButton")
        expect("loss","0.097885")
        expect("loss","0.097893")
        expect("inspect","4.5583992")
        assert p.is_disabled("#save")
        p.locator("#loss").screenshot(path=f"/tmp/loss-{w}.png")
        p.select_option("#depth","1.567")
        assert p.is_hidden("#loss")
        expect("outcome","No fit in this menu")
        p.click("#drop")
        p.select_option("#depth","1.625")
        p.click('[data-view="drop"]')
        p.locator('[data-state="pass"]').last.click()
        assert p.is_enabled("#save") and not errors,errors
        def trial(id):
            p.select_option("#challenge",id)
            assert p.locator("#steps button").count()==3
        trial("P02-2")
        expect("readout","Crossing blocked")
        expect("outcome","Drop B held")
        assert p.is_disabled("#save")
        def drop():
            return p.locator("#endpoints").text_content().split("Pinned drop")[1]
        keep=drop()
        p.click('[data-step="1"]')
        expect("readout","Allowance short")
        assert p.is_disabled("#save") and drop()==keep
        p.click('[data-step="2"]')
        expect("readout","Both clear")
        assert keep==drop()
        p.screenshot(path=f"/tmp/pinch-{w}.png")
        fine=download()
        assert fine["selection"]["cut"]==4.5859375
        trial("P10-3")
        p.click('[data-step="1"]')
        expect("readout","Crossing blocked")
        p.click('[data-step="2"]')
        expect("readout","Allowance short")
        assert p.is_disabled("#save")
        trial("P02-1")
        saved=download()
        assert "vent" in saved["pins"] and "drop" in saved["pins"]
        if sys.argv[1].startswith("/"):
            p.goto("about:blank")
            p.set_content(open(sys.argv[1]).read())
        else:
            p.reload()
        def open_layout(data):
            p.set_input_files("#input",dict(name="saved.json",mimeType="application/json",buffer=json.dumps(data).encode()))
        open_layout(saved)
        expect("opened","Layout verified")
        assert download()==saved and p.is_disabled("#method")
        damaged=json.loads(json.dumps(saved))
        damaged["pins"]["drop"][0][0]+=0.00001
        open_layout(damaged)
        expect("opened","Current selection kept")
        assert download()==saved
        open_layout(fine)
        expect("opened","Layout verified")
        assert download()==fine and not p.is_disabled("#method")
        p.select_option("#method","marks")
        expect("readout","Allowance short")
        p.select_option("#method","solve")
        assert download()==fine and not errors,errors
        p.close()
        print(w,"both pins, re-cut, near miss and crossing checked")
    browser.close()
