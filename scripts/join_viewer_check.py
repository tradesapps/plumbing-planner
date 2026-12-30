"""Exercise the release build including a user-supplied job in the local browser."""
import json
import sys
from bay_return_replay import replay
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
            page.goto(sys.argv[1] if len(sys.argv)>1 else 'http://localhost:3000/join.html')
        click=page.tap if phone else page.click
        def check(expected):
            assert expected in page.inner_text('#result'),(expected,page.inner_text('#result'),errors)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        def shot(name):
            page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            page.screenshot(path=f"/tmp/join-{name}-{width}.png")
        def export():
            with page.expect_download() as data:
                click("#save")
            content = json.load(open(data.value.path()))
            replay(content)
            return content
        def slider(name,n):
            page.locator('#'+name).evaluate("(el,n)=>{el.value=n;el.dispatchEvent(new Event('input'))}",n)
        check('Pipe hits wood')
        shot("original")
        assert not page.is_visible('#save')
        click('[data-side="-1"]')
        check('First turn misses')
        click('[data-side="1"]')
        click('[data-scenario=centers]')
        check('allowance short')
        shot("graded")
        first=export()
        assert '0.1636' in page.inner_text('#reuseNote')
        assert 'Too large' in page.inner_text('#reuseResult')
        click('[data-extra="0.125"]')
        assert '0.2274' in page.inner_text('#reuseNote')
        page.locator('#reuseSizes').scroll_into_view_if_needed()
        shot('reuse')
        click('[data-row="2"]')
        assert 'Within size' in page.inner_text('#reuseResult')
        click('[data-extra="0"]')
        click('[data-lens=joint]')
        shot("wye")
        click('[data-lens=turn]')
        shot("turn")
        click('[data-row="0"]')
        shot("bore")
        click('[data-lens=plan]')
        shot("plan")
        click('#hold')
        assert page.is_disabled('#cut')
        slider('station',60)
        page.select_option('#reference','table')
        check('allowance short')
        saved=export()
        assert abs(saved['lengths'][2]-2.02625)<1e-10
        assert '2.02625' in page.inner_text('#length')
        for end in ['a','b']:
            for k in 'xyz':
                assert abs(saved['pipes']['feed'][end][k]-first['pipes']['feed'][end][k])<1e-8
        click('[data-side="-1"]')
        check('Held pipe would move')
        assert not page.is_visible('#save')
        click('[data-side="1"]')
        click('[data-scenario=wider]')
        check('Opening checks pass')
        shot("held")
        click('#hold')
        slider('cut',10)
        check('Pipe hits wood')
        click('#reset')
        check('Pipe hits wood')
        if len(sys.argv)>2:
            page.get_by_text("Load a saved job",exact=True).click()
            page.set_input_files("#file",sys.argv[2])
            page.wait_for_function("document.querySelector('#source').textContent.includes('Local job')")
            check("Pipe hits wood")
            click('[data-scenario=centers]')
            check("allowance short")
            selected=export()
            assert selected['site']['section']['source']=='job'
            assert 'project' not in selected
            print(width,selected['screen']['gap'],selected['screen']['extra'],flush=True)
            click('#restore')
            check('Pipe hits wood')
        assert not errors,errors
        print(width,'PASS',flush=True)
        page.close()
    browser.close()
