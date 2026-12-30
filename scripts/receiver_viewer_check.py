"""Exercise the release build including a user-supplied job in the local browser."""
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
            page.goto(sys.argv[1] if len(sys.argv)>1 else 'http://localhost:3000/receiver.html')
        click=page.tap if phone else page.click
        def check(expected):
            assert expected in page.inner_text('#result'),(expected,page.inner_text('#result'),errors)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        def shot(name):
            page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            page.screenshot(path=f"/tmp/field-{name}-{width}.png")
        def export():
            with page.expect_download() as data:
                click("#save")
            return json.load(open(data.value.path()))
        check('0.094″ short')
        shot('initial')
        assert '0.7591' in page.inner_text('#combined')
        page.select_option('#budget','print')
        check('0.1447')
        assert '0.8114' in page.inner_text('#combined')
        page.select_option('#budget','table')
        check('0.1482')
        assert '0.8149' in page.inner_text('#combined')
        page.select_option('#budget','free')
        assert page.evaluate("document.querySelector('#space').getBoundingClientRect().bottom <= document.querySelector('#plot').getBoundingClientRect().top+1")
        assert '0.5417' in page.inner_text('#whole')
        assert '0.0645' in page.inner_text('#plot')
        click('[data-stop="0"]')
        assert '0.2298' in page.inner_text('#meaning')
        assert '0.0714' in page.inner_text('#calculation')
        click('[data-view=plan]')
        shot('plan')
        click('[data-view=bore]')
        shot('bore')
        click('[data-row="0"]')
        check('J1')
        click('[data-row="2"]')
        page.select_option('#main','0.125')
        check('Recheck both')
        page.select_option('#budget','print')
        check('0.0197')
        page.select_option('#budget','free')
        assert '0.5417' in page.inner_text('#whole')
        page.select_option('#center','0.125')
        assert '0.2917' in page.inner_text('#whole')
        click('[data-stop="50"]')
        data=export()
        assert data['at']['distance']==72 and data['limit']['through']<0
        page.select_option('#center','0.3125')
        page.select_option('#main','0.3125')
        assert '0.1341' in page.inner_text('#combined')
        assert 'not rule out' in page.inner_text('#whole')
        click('#reset')
        check('0.094″ short')
        click('details:last-of-type summary')
        page.set_input_files("#file",dict(name='bad.json',mimeType='application/json',buffer=b'{}'))
        page.wait_for_function("!!document.getElementById('errorMessage').textContent")
        check('0.094″ short')
        if len(sys.argv)>2:
            page.set_input_files('#file',sys.argv[2])
            page.wait_for_function("document.querySelector('#source').textContent.includes('Saved job')")
            shot('job')
            loaded=export()
            assert loaded['site']['section']['source']=='job'
            assert loaded['at']['distance']==loaded['site']['main']['length']
            assert not page.inner_text('#errorMessage')
            print('Loaded',loaded['selected'],loaded['at']['gap'],loaded['at']['through'])
            click('#restore')
            check('0.094″ short')
        assert not errors, errors
        print(width,'passed',flush=True)
        page.close()
    browser.close()
