"""Check the self-contained report in Chromium. No live requests."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import shutil
import sys
from review import build

html=build()
assert Path('view.html').read_text(encoding='utf8')==html
with sync_playwright() as pw:
    b=pw.chromium.launch(headless=True,executable_path=shutil.which('chromium'))
    p=b.new_page()
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.on('request',lambda r: errors.append(r.url))
    p.set_default_timeout(2500)
    for width in (1280,390):
        p.set_viewport_size(dict(width=width,height=870))
        p.set_content(html)
        assert not errors,errors
        assert p.locator('#senders tbody tr').count()==6
        if len(sys.argv)>1:
            p.screenshot(path=str(Path(sys.argv[1])/f'report{width}.png'),full_page=True)
        for i in range(4):
            p.locator('button').nth(i).click()
            assert p.evaluate('document.documentElement.scrollWidth')<=width
        p.locator('button').first.click()
        for point in ['21','42','1810']:
            p.select_option('#point',point)
            for cap in [0,1,2]:
                p.select_option('#cap',index=cap)
                assert p.locator('#pairs tbody tr').count()==34
                assert p.locator('#hits tbody tr').count()==(3 if (cap,point) in [(0,'1810'),(1,'42')] else 0)
                assert p.locator('.bar').count()==(0 if (cap,point)==(0,'42') else 4)
        assert not errors,errors
        p.goto('about:blank')
    b.close()
    print('Chromium OK')
