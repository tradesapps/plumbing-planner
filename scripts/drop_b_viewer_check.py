"""Try the wall comparison, assembly changes and both exports at two widths."""
import json
import sys
from playwright.sync_api import sync_playwright
from drop_b_check import inspect

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox","--enable-unsafe-swiftshader"])
    for w,h in [(1440,900),(390,844)]:
        page=browser.new_page(viewport=dict(width=w,height=h),is_mobile=w==390,has_touch=w==390)
        page.set_default_timeout(18000)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        if sys.argv[1].startswith("/"):
            page.context.set_offline(True)
            page.set_content(open(sys.argv[1]).read())
            page.select_option("#preset","clean")
            page.check("#keep")
            page.select_option("#drop","street")
        else:
            page.goto(sys.argv[1]+"?case=clean&feed=held&drop=street")
        def shot(key):
            page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            page.screenshot(path=f"/tmp/dropB-{key}-{w}.png")
        def export():
            with page.expect_download() as save:
                page.click("#save")
            packet=json.load(open(save.value.path()))
            assert inspect(packet)<1e-8
            return packet
        assert "0.00189" in page.inner_text("#fitB"), errors
        shot("street")
        assert export()["wallB"]["coupling"]
        page.click('[data-view="b"]')
        assert "100 coupling" in page.inner_text("#readout")
        shot("coupling")
        page.select_option("#drop","shift")
        assert "0.0202″" in page.inner_text("#fitB")
        assert "0.015625″" in page.inner_text("#travelBand")
        page.locator("#travelBand").evaluate("e=>e.scrollIntoView({block:'center'})")
        shot("shift")
        moved=export()
        assert moved["wallB"]["shift"]==-3/64
        page.select_option("#travel","0")
        assert "hits deck" in page.inner_text("#fitB") and not page.is_visible("#save")
        page.select_option("#travel","1")
        assert not page.is_visible("#save")
        page.select_option("#travel","2")
        another=export()
        assert another["wallB"]["shift"]==-1/32
        assert moved["pins"]["fixedFeed"]==another["pins"]["fixedFeed"]
        assert moved["wallB"]["holeAxis"]==another["wallB"]["holeAxis"]
        page.select_option("#drop","disk")
        assert "0.00054″" in page.inner_text("#fitB")
        assert export()["wallB"]["forward"]==1/32
        page.locator("#diskMap").evaluate("e=>e.scrollIntoView({block:'center'})")
        shot("disk")
        for key in ("center","inside","both","across"):
            page.select_option("#disk",key)
            assert not page.is_visible("#save")
        page.select_option("#disk","edge")
        assert "0.00000066″" in page.inner_text("#fitB")
        edge=export()
        assert edge["pins"]["fixedFeed"]==moved["pins"]["fixedFeed"]
        assert edge["wallB"]["holeAxis"]==moved["wallB"]["holeAxis"]
        assert abs(edge["wallB"]["rolls"][1]-.282)<1e-10
        page.select_option("#drop","slide")
        assert "0.00002″" in page.inner_text("#fitB")
        assert "unresolved" in page.inner_text("#fitB") and not page.is_visible("#save")
        page.select_option("#travel","3")
        assert "Too short" in page.inner_text("#fitB")
        page.select_option("#drop","near")
        assert not page.is_visible("#moveControl")
        assert "246 catalog" in page.inner_text("#fitB")
        assert "0.00944" in page.inner_text("#fitB") and not page.is_visible("#save")
        page.select_option("#drop","five")
        assert "Six is the minimum" in page.inner_text("#fitB")
        assert "0.00011" in page.inner_text("#fitB") and not page.is_visible("#save")
        page.select_option("#drop","four")
        assert not page.is_visible("#save") and "up to four" in page.inner_text("#fitB")
        page.select_option("#drop","right")
        assert "0.02147" in page.inner_text("#fitB")
        assert page.is_visible("#fitB .pathPlan")
        page.locator("#fitB").evaluate("e=>e.scrollIntoView({block:'center'})")
        shot("plan")
        assert export()["wallB"]["parts"]==[319,323,324,324]
        shot("short")
        page.select_option("#drop","left")
        assert "0.01836" in page.inner_text("#fitB")
        page.select_option("#drop","table")
        assert "0.0005″ overlap" in page.inner_text("#fitB")
        assert not page.is_visible("#save")
        page.select_option("#drop","print")
        assert "0.08868" in page.inner_text("#fitB")
        assert page.is_visible("#save")
        page.uncheck("#keep")
        page.click('[data-pin="b"]')
        page.select_option("#preset","cross")
        assert not page.is_visible("#save")
        page.click("#combine")
        assert "600 wye" in page.inner_text("#fitB")
        assert export()["combined"]["b"]["feed"]["a"]["z"]<48
        page.select_option("#drop","street")
        page.locator("#rollB").press("End")
        assert "unresolved" in page.inner_text("#fitB") and not page.is_visible("#save")
        page.locator("#rollB").press("Home")
        assert "hits deck" in page.inner_text("#fitB")
        page.locator("#rollB").press("ArrowRight")
        page.locator("#rollB").press("ArrowRight")
        page.locator("#rollB").press("ArrowRight")
        assert page.is_visible("#save")
        page.click("#reset")
        assert not page.is_visible("#landing")
        assert not errors, errors
        print(w,"PASS",flush=True)
        page.close()
    browser.close()
