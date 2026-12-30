"""Check rigid inlet choices and an independent outward-axis measurement."""
import sys
import json
from playwright.sync_api import sync_playwright
from riser_replay import extension, replay

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox","--enable-unsafe-swiftshader"])
    for w,h in [(390,844),(1440,900)]:
        page=b.new_page(viewport=dict(width=w,height=h),is_mobile=w==390,has_touch=w==390)
        page.set_default_timeout(12000)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        if sys.argv[1].startswith("/"):
            page.context.set_offline(True)
            page.set_content(open(sys.argv[1]).read())
        else:
            page.goto(sys.argv[1])
        def export():
            with page.expect_download() as dl:
                page.click("#save")
            rec=json.load(open(dl.value.path()))
            replay(rec,continuation=extension)
            return rec
        def shot(name):
            page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            page.screenshot(path=f"/tmp/direct-{name}-{w}.png")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        def check(msg):
            assert msg in page.inner_text("#result"),(page.inner_text("#result"),errors)
        def mode(name):
            page.click('[data-mode="'+name+'"]')
        check("Angular conflict")
        assert not page.is_visible("#save")
        shot("square")
        if not page.locator("#axes").evaluate("e=>e.open"):
            page.click("#axes summary")
        def measure(msg):
            assert msg in page.inner_text("#measure706"),(page.inner_text("#measure706"),errors)
        measure("Both angles")
        shot("figure")
        page.select_option("#px706","1")
        measure("No straight")
        page.select_option("#px706","1.25")
        measure("Pitched only")
        page.select_option("#origin706","pitched")
        measure("Both angles")
        page.select_option("#span706","24")
        measure("Pitched only")
        with page.expect_download() as dl:
            page.click("#template706")
        axes=dl.value.path().read_bytes()
        page.select_option("#origin706","square")
        measure("Square only")
        page.select_option("#origin706","local")
        page.set_input_files("#file706",dict(name="demo.json",mimeType="application/json",buffer=axes))
        page.wait_for_function("document.querySelector('#measure706').textContent.includes('Pitched only')")
        check("Angular conflict")
        assert not page.is_visible("#save")
        page.set_input_files("#file706",dict(name="bad.json",mimeType="application/json",buffer=b"{}"))
        page.wait_for_function("document.querySelector('#measure706').textContent.includes('Invalid axes')")
        page.click("#reset")
        measure("Both angles")
        page.click("#axes summary")
        mode("inclined")
        check("outlet")
        check("short")
        shot("inclined")
        a=export()
        assert a["inletMode"]=="inclined" and a["extension"]["name"]=="321"
        page.select_option("#size","2.375")
        check("Pipe hits")
        assert not page.is_visible("#save")
        page.select_option("#size","2.625")
        assert "short" not in page.inner_text("#result")
        mode("pitched")
        check("pitch")
        pitched=export()
        assert pitched["inletMode"]=="pitched" and pitched["offVertical"]==0 and pitched["r"]==a["r"]
        page.click('[data-lens="bore"]')
        shot("vent")
        page.click('[data-lens="far"]')
        page.select_option("#sourceRef","print")
        assert export()["settings"]["source"]=="print"
        mode("pair")
        check("22½")
        assert "inletMode" not in export()
        if len(sys.argv)>2:
            page.get_by_text("Local section",exact=True).click()
            page.set_input_files("#file",sys.argv[2])
            page.wait_for_function("document.querySelector('#source').textContent.includes('Local job')")
            mode("inclined")
            export()
        page.click("#reset")
        check("Angular conflict")
        assert not errors,errors
        print(w,"PASS",flush=True)
        page.close()
    b.close()
