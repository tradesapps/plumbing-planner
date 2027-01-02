"""Check the whole path from room presets to physical constraints and exports."""
import json,sys
from pathlib import Path
from playwright.sync_api import sync_playwright

target=sys.argv[1]
local=Path(target).is_file()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader'])
    for width in [1360,390]:
        page=browser.new_page(viewport=dict(width=width,height=880),offline=local,is_mobile=width==390,has_touch=width==390)
        page.set_default_timeout(60000)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        if local:
            page.on('request',lambda req:errors.append(req.url))
            page.set_content(Path(target).read_text())
        else:
            page.goto(target)
        def ready(*fragments):
            page.wait_for_selector('#wait',state='hidden')
            assert not errors,errors
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            assert page.evaluate("""()=>{
               const gl=document.querySelector('canvas').getContext('webgl2')
               const px=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4)
               gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,px)
               return px.filter((v,i)=>i%4===3&&v>200).length>60
            }""")
            txt=page.inner_text('main')
            for f in fragments:assert f in txt,(width,f,txt[:550])
        def choose(id,*words):
            page.click('[data-key="'+id+'"]')
            ready(*words)
        def change(selector,i,*words):
            page.select_option('#'+selector,str(i))
            ready(*words)
        ready("2 of 2","Conditional layout","Floor wye · 11","Wall route · 13","81.29")
        choose("Bores","J52","2.057")
        choose("Feed","Straight feed","3 of 4 cuts","J52")
        page.click('tr[data-index="3"] button')
        page.click('#focus')
        page.select_option("#outlet","upper")
        assert page.is_disabled('#save') and page.is_visible('#pending')
        page.click("#solve")
        ready("Floor wye · 7","separate plumb","Straight feed clears")
        choose("Terminals","Upper","Vent boundary")
        page.select_option("#outlet","stack")
        page.select_option("#drill","no")
        page.click('#solve')
        ready("2 of 2","Wall route · 13")
        assert "Floor wye" not in page.inner_text('#choices')
        page.fill("#wcX","64")
        page.click("#solve")
        ready("J52","Excluded under stated limits")
        choose("side","2 of 2","Conditional layout","Drain + vent","12")
        choose("Fittings","#331","#401","Clear in trial")
        assert page.locator('#table tbody tr').count()==11
        page.click('tr[data-index="0"] button')
        assert '#304' in page.inner_text('#inspect')
        page.click('#focus')
        for v in ['plan','side','front','orbit']:page.click('[data-view='+v+']')
        for toggle in ['frame','names','bodies']:
            page.click('#'+toggle)
            page.click('#'+toggle)
        with page.expect_download() as dl:
            page.click('#save')
        packet=json.loads(dl.value.path().read_text())
        assert packet['selected']['r']['order']==packet['result']['solutions'][0]['order']
        choose('Bores','Left12','Front28')
        assert page.locator('#table tbody tr').count()==12
        page.locator('.choice').nth(1).click()
        ready("vent open")
        choose('swap','J52','Excluded under stated limits')
        choose('opposite','Rejected trial','92 overlaps')
        change('phase',1,'2 of 2','Drain + vent')
        choose('collector','35.829','Shared','Separate')
        page.locator('.choice').nth(1).click()
        ready('more centerline')
        change('pad',1,'Separate','pad')
        change('load',2,'35 DFU limit')
        choose('offset','intermediate turn','¼″')
        change('spread',2,'Two elbows')
        choose('joists','drift')
        change('diameter',2,'Rejected trial','overlaps')
        choose('tight','15° roll step','Partial network')
        change('resolution',1,'3 of 3','Two 22½° bends')
        choose('limit','work budget reached' if page.locator('details[open]').count() else 'Restore search budget')
        choose('restore','35.829')
        if local and page.locator('[data-key=soil]').count():
            choose('soil','P4','4.1875')
            change('source',1,'Three of four')
            choose('wall','level','No complete')
            change('source',1,'4.749')
            change('source',2,'3 of 3','#331','5″')
            choose('Fittings','#401','#601')
        if not local:
            page.reload()
            ready('35.829')
        page.close()
        print(width,'passed',flush=True)
    browser.close()
