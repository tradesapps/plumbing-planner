"""Run against a production URL or the contents of a standalone copy."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

address = sys.argv[1]
local = Path(address).is_file()
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for width in (390, 1280):
        page = browser.new_page(viewport={'width':width, 'height':870}, offline=local)
        errors = []
        page.on('pageerror',lambda err: errors.append(str(err)))
        if local:
            page.on('request',lambda req: errors.append(req.url))
            page.set_content(Path(address).read_text())
        else:
            page.goto(address)
        result=page.locator('#result')
        def check(*words):
            assert not errors, errors
            body=result.inner_text()
            for word in words:
                assert word in body,(word,body)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.wait_for_selector('#result h2',timeout=5000)
        check('C joins B','#600','#601','Conditional','A + B + C','2 distinct layouts')
        page.locator('#share').uncheck()
        check('Two separate wyes','1 distinct layout')
        page.select_option('#run','72')
        check('No layout','Allow branches')
        page.locator('#share').check()
        check('C joins B','Conditional')
        page.locator('#conditional').uncheck()
        check('No layout','Enable')
        page.select_option('#grade','.25')
        check('C joins B','All straight sections')
        page.locator('#low').check()
        check('Inlet C is too low')
        page.locator('#low').uncheck()
        page.select_option('#grade','.1')
        check('No layout','0.75″','0.6″')
        page.click('#return')
        check('A return fits','2″ between faces','#300')
        page.locator('#width').fill('6')
        check('hub faces touch','0″ between faces')
        page.locator('#width').fill('4')
        check('hubs overlap','2.000″ more')
        page.click('#network')
        check('No layout','0.75″')
        print('OK',width,'offline' if local else 'production')
        page.close()
    browser.close()
