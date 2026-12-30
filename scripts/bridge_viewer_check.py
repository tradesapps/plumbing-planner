"""Exercise recovery after a complete fixed-span exclusion."""
import sys
import json
from playwright.sync_api import sync_playwright
from reverse_replay import replay

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox","--enable-unsafe-swiftshader"])
    for w,h in [(390,844),(1440,900)]:
        page=b.new_page(viewport=dict(width=w,height=h),is_mobile=w==390,has_touch=w==390)
        errors=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.set_default_timeout(12000)
        if sys.argv[1].startswith("/"):
            page.context.set_offline(True)
            page.set_content(open(sys.argv[1]).read())
            page.select_option("#layout","narrow")
            page.select_option("#hand","1")
            page.fill("#roll","40.625")
            page.click("#reservePanel summary")
            page.select_option("#reserve","0.0625")
        else:
            page.goto(sys.argv[1])
        def shot(name):
            page.locator("#bridgeTool").evaluate("el=>el.scrollIntoView({block:'center'})")
            page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            page.screenshot(path=f"/tmp/bridge-{name}-{w}.png")
            assert page.evaluate("innerWidth>=document.documentElement.scrollWidth")
        def packet(extra):
            with page.expect_download() as dl:
                page.click("#save")
            obj=json.load(open(dl.value.path()))
            replay(obj,extra)
            return obj
        page.wait_for_selector("#bridgeTool")
        assert "Short" in page.inner_text("#marginNote")
        assert page.is_disabled('[data-choice="table1"]')
        start=packet(0)
        page.click("#findBridge")
        assert "1.625" in page.inner_text("#bridgeNote")
        shot("found")
        assert packet(0)==start
        page.click("#hold")
        assert not page.is_visible("#useBridge")
        assert page.is_disabled("#findBridge")
        page.click("#hold")
        page.click("#findBridge")
        page.click("#useBridge")
        assert "meet" in page.inner_text("#marginNote")
        assert page.is_enabled('[data-choice="table1"]')
        assert page.input_value("#reference")=="table" and page.input_value("#hand")=="1"
        shot("applied")
        result=packet(1/16)
        assert result["choice"]["span"]==8.125 and result["choice"]["roll"]==40.625
        assert result["bore"]!=start["bore"]
        page.click("#hold")
        assert page.is_disabled("#restoreBridge")
        page.click("#hold")
        page.click("#restoreBridge")
        assert packet(0)==start
        page.select_option("#hand","-1")
        page.click("#findBridge")
        assert "No cut" in page.inner_text("#bridgeNote")
        assert not page.is_visible("#useBridge")
        page.select_option("#reserve","0.015625")
        assert page.inner_text("#bridgeNote")==""
        assert not errors,errors
        print(w,"PASS",flush=True)
        page.close()
    b.close()
