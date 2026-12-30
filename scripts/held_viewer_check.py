"""The two ends of a pinned vent stay fixed during a linked cut recovery."""
import sys
import json
from playwright.sync_api import sync_playwright
from reverse_replay import replay

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox","--enable-unsafe-swiftshader"])
    for width,height in [(390,844),(1440,900)]:
        page=browser.new_page(viewport=dict(width=width,height=height),is_mobile=width==390,has_touch=width==390)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.set_default_timeout(12000)
        def export():
            with page.expect_download() as info:
                page.click("#save")
            packet = json.load(open(info.value.path()))
            replay(packet)
            return packet
        def button(name):
            page.click('[id="'+name+'"]')
        def shot(name):
            page.locator("#linkPanel").evaluate("el=>el.scrollIntoView({block:'center'})")
            page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            page.screenshot(path=f"/tmp/held-{name}-{width}.png")
            assert page.evaluate("innerWidth>=document.documentElement.scrollWidth")
        if sys.argv[1].startswith("/"):
            page.context.set_offline(True)
            page.set_content(open(sys.argv[1]).read())
            page.click("#hold")
            page.fill("#jointCut","1.5")
            button("back5.8125")
        else:
            page.goto(sys.argv[1])
        page.wait_for_selector("#heal")
        assert not page.is_visible("#save")
        shot("blocked")
        page.click("#heal")
        recovered=export()
        assert recovered["cuts"][3]==1.75
        shot("fit")
        button("back5.75")
        assert "0.00579" in page.inner_text("#roomRange")
        assert not page.is_visible("#heal") and not page.is_visible("#save")
        button("back6")
        page.click("#anchorCut")
        original=export()
        page.fill("#jointCut","1.5")
        small=export()
        assert small["cuts"][2]>recovered["cuts"][2]>original["cuts"][2]
        for key in ["tip","bore"]:
            assert original[key]==recovered[key]==small[key]
        assert original["cuts"][-1]==recovered["cuts"][-1]==small["cuts"][-1]
        page.click("#hold")
        assert not page.is_visible("#linkPanel")
        assert not errors,errors
        print(width,"PASS",flush=True)
        page.close()
    browser.close()
