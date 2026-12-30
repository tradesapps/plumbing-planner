"""Check the sideways return control against the release viewer or an offline copy."""
import json
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox","--enable-unsafe-swiftshader"])
    for width,height in [(1440,900),(390,844)]:
        phone=width<800
        page=browser.new_page(viewport=dict(width=width,height=height),is_mobile=phone,has_touch=phone)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.set_default_timeout(12000)
        if len(sys.argv)>1 and sys.argv[1].endswith(".html") and sys.argv[1].startswith("/"):
            page.context.set_offline(True)
            page.set_content(open(sys.argv[1]).read())
        else:
            page.goto(sys.argv[1] if len(sys.argv)>1 else 'http://localhost:3000/return.html')
        click=page.tap if phone else page.click
        def check(expected):
            assert expected in page.inner_text('#proof'),(expected,page.inner_text('#proof'),errors)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        def shot(name):
            page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            page.screenshot(path=f"/tmp/return-{name}-{width}.png")
        def export():
            with page.expect_download() as data:
                click("#download")
            return json.load(open(data.value.path()))
        check('Pass and return')
        shot('first')
        click('summary')
        saved=export()
        assert 1.4448<saved['trace']['outside']<=1.5
        assert saved['s']['turns']==[60,45,45]
        click('[data-space="0"]')
        check('Excluded for these bends')
        assert not page.is_visible('#download')
        assert 'Outside limits' in page.inner_text('#space')
        click('[data-preset="small"]')
        check('Pass and return')
        assert "2 of 27" in page.inner_text('#status')
        a=export()
        click('#next')
        b=export()
        assert a['trace']['mid']*b['trace']['mid']<0
        for plan in [a,b]:
            assert .0995<plan['trace']['outside']<=.125
            assert plan['s']['end']['x']==36.125
        click('[data-space="0"]')
        check('Excluded for these bends')
        assert "27 excluded" in page.inner_text('#status')
        click('[data-preset="direct"]')
        check('Inside the span')
        assert export()['trace']['outside']==0
        click('[data-view=room]')
        click('#wood')
        click('#tags')
        click('#reset')
        check('Pass and return')
        page.select_option('#depth','5')
        assert not page.is_visible('#download')
        assert not errors,errors
        print(width,'passed',flush=True)
        page.close()
    browser.close()
