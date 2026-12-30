"""Exercise built bay.html on desktop and phone-sized Chromium. Pass a preview URL if needed."""
import json
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox", "--enable-unsafe-swiftshader"])
    for w,h in [(1440,900),(390,844)]:
        errors=[]
        page=browser.new_page(viewport=dict(width=w,height=h),is_mobile=w<800,has_touch=w<800)
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.set_default_timeout(15000)
        if len(sys.argv)>1 and sys.argv[1].endswith(".html") and sys.argv[1].startswith("/"):
            page.context.set_offline(True)
            page.set_content(open(sys.argv[1]).read())
        else:
            page.goto(sys.argv[1] if len(sys.argv)>1 else "http://localhost:3000/bay.html")
        page.wait_for_selector("canvas")
        click=page.tap if w<800 else page.click
        def check(text):
            assert text in page.inner_text("#result"),(text,page.inner_text("#result"),errors)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        def shot(name):
            page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            page.screenshot(path=f"/tmp/bay-{name}-{w}.png")
        def save():
            with page.expect_download() as data:
                click("#save")
            return json.load(open(data.value.path()))

        check("Bore allowance met")
        shot("initial")
        four=save()
        assert len(four["selected"]["turns"])==4
        click("#cap button:text-is('3')")
        check("At least 4")
        assert save()["selected"] is None
        click("#expand")
        assert save()["selected"]==four["selected"]
        click("#next")
        assert save()["selected"]["turns"]!=four["selected"]["turns"]
        click("#prev")
        for key,title in [("2.5","allowance short"),("2.375","intersects wood"),("2.625","allowance met")]:
            page.select_option("#diameter",key)
            check(title)
            assert save()["selected"]==four["selected"]
        click("[data-id=e2]")
        assert "Elbow 3" in page.inner_text("#readout")
        click("[data-view=bore]")
        shot("bore")
        page.select_option("#case","two")
        check("At least 6")
        click("#expand")
        check("allowance met")
        six=save()
        assert len(six["selected"]["turns"])==6
        assert six["job"]["end"]["x"]==48
        click("[data-view=top]")
        shot("six")
        click("#wood")
        click("#tags")
        click("#tags")
        click("#wood")
        page.select_option("#case","offset")
        click("#cap button:text-is('2')")
        check("straight pipe fits off center")
        click("#within")
        check("Straight pipe fits")
        direct=save()
        assert direct['selected']['turns']==[]
        assert direct['selected']['offsets']==[-.03125]
        click("#cap button:text-is('4')")
        page.select_option("#case","edge")
        check("Fits within the bores")
        edge=save()
        assert edge['selected']['floor']>0
        click("#center")
        check("off-center route fits")
        assert save()['job']==edge['job']
        click("#within")
        shot("edge")
        page.select_option("#case","miss")
        click("#cap button:text-is('2')")
        check("allowance short")
        miss=save()
        assert miss['coverage']['excluded'] and miss['exception']
        assert miss['selected']['floor']>0
        assert "Ruled out in this plane" in page.inner_text("#coverage")
        shot("short")
        page.select_option("#case","one")
        click("#cap button:text-is('4')")
        click("#limited")
        check("Stopped early")
        paused=save()
        assert paused["coverage"]["state"]=="incomplete" and not paused["coverage"]["excluded"]
        click("#finish")
        check("Fits within the bores")
        assert save()["coverage"]["state"]=="accounted"
        page.select_option("#case","diagonal")
        click("#cap button:text-is('6')")
        check("No allowance fit found")
        before=save()
        assert before['coverage']['excluded']
        click("#tryAngle")
        click("#cap button:text-is('4')")
        check("Fits within the bores")
        wide=save()
        assert wide["job"]==before["job"]
        assert wide['selected']['headings']==[22.5,0,-22.5]
        assert wide['coverage']['angular']
        page.evaluate("() => {document.querySelector('aside').scrollTop=0; scrollTo(0,0)}")
        shot("diagonal")
        page.select_option("#diameter","3.25")
        check("allowance short")
        tight=save()
        assert tight["exception"]
        assert tight["job"]["end"]==wide["job"]["end"]
        assert not errors,errors
        print(w,four["assessment"]["plans"],six["assessment"]["plans"],"PASS",flush=True)
        page.close()
    browser.close()
