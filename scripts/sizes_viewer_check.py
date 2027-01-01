"""Check A/B switching, the stock toggle and a fixed 3-inch receiver."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

source=sys.argv[1]
local=Path(source).is_file()
with sync_playwright() as playwright:
    browser=playwright.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for width in (390,1280):
        page=browser.new_page(viewport={'width':width,'height':950}, offline=local)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        if local:
            page.on('request',lambda r:errors.append(r.url))
            page.set_content(Path(source).read_text())
        else:
            page.goto(source)
        page.wait_for_selector('svg',timeout=10000)
        def check(count,*words):
            assert not errors, errors
            text=page.locator("section").inner_text()
            assert all(w in text for w in words),text
            assert page.locator("tbody tr").count()==count
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            assert page.evaluate('''[...document.querySelectorAll('svg text')].every(e=>{
              const b=e.getBBox()
              return b.x>=0 && b.x+b.width<=412 && b.y>=0 && b.y+b.height<=222
            })''')
        check(4,"Increase before","4×4×2","35.758","2.094–69.423","0.601","36")
        page.check("#fixed")
        check(0,"fixed outlet is too small")
        assert '#102' not in page.locator('svg').text_content()
        page.click('[data-case=B]')
        check(3,"Keep the 3″ main","3×3×2","35")
        assert page.is_checked("#fixed")
        page.uncheck("#fixed")
        check(3,"Keep the 3″ main")
        page.click('[data-case=C]')
        check(3,"One wye","2×1½×1½","0.589")
        page.check("#separate")
        check(4,"Increase before","18.676","2×2×1½","#102")
        page.uncheck("#separate")
        check(3,"One wye","2×1½×1½")
        page.click('[data-case=A]')
        check(4,"4×4×2")
        if not local:
            page.goto(source+'?case=C')
            page.wait_for_selector('svg')
            check(3,"One wye")
        print('OK',width,'offline' if local else 'production')
        page.close()
    browser.close()
